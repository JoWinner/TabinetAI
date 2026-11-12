const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtemp, readFile, readdir, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { generateKeyPairSync, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { createReleaseBroker } = require('../services/creator-build/releases.cjs');
const { createDeliveryServer } = require('../services/creator-build/delivery.cjs');
const { sha256 } = require('../services/creator-build/source.cjs');
const { createReleaseClient } = require('../electron/creator/release-client.cjs');
const { createPackageStaging } = require('../tools/personal-launcher/staging.cjs');

test('stage an approved archive and reject changed files before handing it to the isolated runner', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'tabinetai-stage-test-'));
  const token = randomBytes(32).toString('base64url');
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const archive = Buffer.from('PK fixture archive');
  const broker = createReleaseBroker({ privateKey, currentRelease: () => 'base' });
  broker.register({ status: 'ready', installationId: 'alice', candidateId: 'build', releaseId: 'base',
    packageDigest: sha256(archive), archive, changeDigests: [],
    review: { title: 'Keep groups', summary: 'Includes group names.', checks: ['Fixture passed.'] } });
  const server = createDeliveryServer({ broker, enrollments: [{ installationId: 'alice', tokenDigest: sha256(token) }] });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const client = createReleaseClient({ origin: 'http://127.0.0.1:' + server.address().port,
      token, publicKey, installationId: 'alice' });
    const staging = createPackageStaging({ root, client });
    const initial = await client.get();
    await assert.rejects(staging.stage(initial), /Approve/);
    const approved = await client.approve(initial);
    const staged = await staging.stage(approved);
    const verified = await staging.verify(approved);
    assert.equal(verified.directory, staged.directory);
    assert.deepEqual(await readFile(path.join(staged.directory, 'package.zip')), archive);
    assert.equal((await staging.stage(approved)).directory, staged.directory);
    await writeFile(path.join(staged.directory, 'package.zip'), 'modified archive');
    await assert.rejects(staging.verify(approved), /digest/);
    const download = broker.download;
    broker.download = (...args) => ({ ...download(...args), archive: Buffer.from('modified in transit') });
    const secondRoot = path.join(root, 'second');
    const second = createPackageStaging({ root: secondRoot, client });
    await assert.rejects(second.stage(approved), /download.*digest/);
    assert.deepEqual(await readdir(secondRoot), []);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});

test('the Sandbox trial maps only its staged package and verifies it again in the guest', () => {
  const { sandboxConfiguration } = require('../tools/personal-launcher/windows-sandbox.cjs');
  const config = sandboxConfiguration({ directory: 'C:\\Test & Build\\release', digest: 'a'.repeat(64) });
  assert.match(config, /<HostFolder>C:\\Test &amp; Build\\release<\/HostFolder>/);
  assert.match(config, /<ReadOnly>true<\/ReadOnly>/);
  assert.match(config, /<Networking>Disable<\/Networking>/);
  assert.match(config, /<ClipboardRedirection>Disable<\/ClipboardRedirection>/);
  assert.match(config, /Get-FileHash.*a{64}/);
  assert.match(config, /TABINET_PROFILE/);
  assert.equal((config.match(/<MappedFolder>/g) || []).length, 1);
});
