const assert = require('node:assert/strict');
const { generateKeyPairSync } = require('node:crypto');
const { test } = require('node:test');
const { sha256 } = require('../services/creator-build/source.cjs');
const { createReleaseBroker } = require('../services/creator-build/releases.cjs');
const { createPersonalLauncher } = require('../tools/personal-launcher/launcher.cjs');

test('reviewed packages are installation-bound, verified before activation, and reversible', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const now = () => 1_800_000_000_000;
  const broker = createReleaseBroker({ privateKey, now, currentRelease: () => 'official-2.5' });
  const packageBytes = Buffer.from('built application');
  const candidate = (id, bytes = packageBytes, releaseId = 'official-2.5') => ({
    status: 'ready', installationId: 'alice', candidateId: id, releaseId,
    changeDigests: [], archive: bytes, packageDigest: sha256(bytes),
  });
  const alice = { installationId: 'alice' };
  const bob = { installationId: 'bob' };
  broker.register(candidate('stale'));
  broker.register(candidate('reviewed'));
  assert.throws(() => broker.approve(alice, 'stale', sha256(packageBytes)), /current candidate/);
  assert.throws(() => broker.approve(bob, 'reviewed', sha256(packageBytes)), /current candidate/);
  assert.throws(() => broker.approve(alice, 'reviewed', sha256(Buffer.from('other'))), /current candidate/);
  assert.throws(() => broker.download(alice, 'reviewed'), /unavailable/);
  const manifest = broker.approve(alice, 'reviewed', sha256(packageBytes));
  assert.throws(() => broker.download(bob, 'reviewed'), /unavailable/);
  const download = broker.download(alice, 'reviewed');
  assert.deepEqual(download.manifest, manifest);
  const state = { active: null, previous: null, highestRevision: 0 };
  const staged = new Map();
  let ready = true;
  const makeLauncher = (installationId) => createPersonalLauncher({
    installationId, publicKey, now,
    readState: async () => structuredClone(state),
    writeState: async (next) => Object.assign(state, next),
    stage: async (id, bytes) => staged.set(id, Buffer.from(bytes)),
    checkReady: async () => ready,
    verifyStaged: async (id, digest) => staged.has(id) && sha256(staged.get(id)) === digest,
  });
  const launcher = makeLauncher('alice');
  await assert.rejects(makeLauncher('bob').install(manifest, download.archive), /installation/);
  await assert.rejects(launcher.install(manifest, Buffer.from('changed')), /digest/);
  assert.equal(staged.size, 0);
  await launcher.install(manifest, download.archive);
  assert.equal(state.active.id, 'reviewed');
  await assert.rejects(launcher.install(manifest, download.archive), /revision/);
  const update = Buffer.from('new version');
  broker.register(candidate('next', update));
  const nextManifest = broker.approve(alice, 'next', sha256(update));
  ready = false;
  await assert.rejects(launcher.install(nextManifest, update), /readiness/);
  assert.equal(state.active.id, 'reviewed');
  ready = true;
  await launcher.install(nextManifest, update);
  assert.equal(state.active.id, 'next');
  await launcher.rollback();
  assert.equal(state.active.id, 'reviewed');
  assert.equal(state.highestRevision, 2);
  await assert.rejects(launcher.install(nextManifest, update), /revision/);
});
