const assert = require('node:assert/strict');
const { generateKeyPairSync } = require('node:crypto');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createReleaseBroker } = require('../services/creator-build/releases.cjs');
const { sha256 } = require('../services/creator-build/source.cjs');
const { createFileReleaseStore } = require('../services/creator-build/jobs.cjs');

test('private releases and revision counters survive a service restart', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'tabinetai-release-store-'));
  try {
    const { privateKey } = generateKeyPairSync('ed25519');
    const makeBroker = () => createReleaseBroker({ privateKey, currentRelease: () => 'release-1', store: createFileReleaseStore(root) });
    const alice = { installationId: 'alice' };
    const bytes = Buffer.from('first');
    const candidate = (id, archive) => ({ status: 'ready', installationId: 'alice', releaseId: 'release-1',
      candidateId: id, archive, packageDigest: sha256(archive), changeDigests: [] });
    const firstBroker = makeBroker();
    firstBroker.register(candidate('one', bytes));
    const approved = firstBroker.approve(alice, 'one', sha256(bytes));
    const secondBroker = makeBroker();
    assert.deepEqual(secondBroker.download(alice, 'one'), { manifest: approved, archive: bytes });
    assert.throws(() => secondBroker.download({ installationId: 'bob' }, 'one'), /unavailable/);
    const updated = Buffer.from('second');
    secondBroker.register(candidate('two', updated));
    const next = makeBroker().approve(alice, 'two', sha256(updated));
    const release = JSON.parse(Buffer.from(next.payload, 'base64url'));
    assert.equal(release.revision, 2);
    assert.equal(release.candidateId, 'two');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
