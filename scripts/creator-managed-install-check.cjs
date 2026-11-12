const assert = require('node:assert/strict');
const { createHash, generateKeyPairSync } = require('node:crypto');
const { mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { signManifest } = require('../shared/creator/manifest.cjs');
const { createManagedInstallation } = require('../tools/personal-launcher/managed.cjs');

test('a managed installation retains its active version across failed boots, restarts and rollback', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'tabinet-managed-'));
  try {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    let time = 1000;
    const now = () => time;
    const root = path.join(temp, 'managed');
    const staging = path.join(temp, 'staged');
    const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
    async function stage(candidateId, revision, installationId = 'alice') {
      const packageDigest = sha256(candidateId);
      const directory = path.join(staging, candidateId + '-' + packageDigest);
      await mkdir(directory, { recursive: true });
      const manifest = signManifest({
        version: 1, platform: 'win32-x64', installationId, candidateId, releaseId: '2.0.0',
        packageDigest, changeDigest: sha256('changes'), revision, expiresAt: 2000,
      }, privateKey);
      const archive = path.join(directory, 'package.zip');
      await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
      await writeFile(archive, candidateId);
      return { candidateId, packageDigest, archive };
    }
    const first = await stage('first', 1);
    const second = await stage('second', 2);
    const other = await stage('other', 3, 'bob');
    let healthy = true;
    const opened = [];
    const make = () => createManagedInstallation({
      root, staging, installationId: 'alice', publicKey, now,
      probe: async () => healthy,
      open: async ({ build, profile }) => opened.push({ id: build.id, profile }),
    });
    await assert.rejects(make().activate(other.candidateId, other.packageDigest), /another installation/);
    await make().activate(first.candidateId, first.packageDigest);
    healthy = false;
    await assert.rejects(make().activate(second.candidateId, second.packageDigest), /readiness/);
    assert.equal((await make().status()).active.id, 'first');
    await writeFile(second.archive, 'tampered');
    await assert.rejects(make().activate(second.candidateId, second.packageDigest), /digest/);
    await writeFile(second.archive, 'second');
    healthy = true;
    await make().activate(second.candidateId, second.packageDigest);
    await make().launch();
    time = 3000;
    await make().rollback();
    await make().launch();
    const state = await make().status();
    assert.deepEqual(opened.map(({ id }) => id), ['second', 'first']);
    assert.notEqual(opened[0].profile, opened[1].profile);
    assert.equal(state.active.id, 'first');
    assert.equal(state.highestRevision, 2);
    time = 1000;
    await assert.rejects(make().activate(second.candidateId, second.packageDigest), /revision/);
    await writeFile(path.join(root, 'alice', 'journal', '.interrupted'), 'partial state');
    assert.equal((await make().status()).active.id, 'first');
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
