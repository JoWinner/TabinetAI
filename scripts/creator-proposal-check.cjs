const assert = require('node:assert/strict');
const { once } = require('node:events');
const { generateKeyPairSync, randomBytes } = require('node:crypto');
const { test } = require('node:test');
const { createReleaseBroker } = require('../services/creator-build/releases.cjs');
const { createDeliveryServer } = require('../services/creator-build/delivery.cjs');
const { sha256 } = require('../services/creator-build/source.cjs');
const { createReleaseClient } = require('../electron/creator/release-client.cjs');

test('Yard verifies the reviewed proposal and signed approval against its installation and key', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const token = randomBytes(32).toString('base64url');
  const archive = Buffer.from('test update');
  const review = { title: 'Keep tab groups', summary: 'Keeps columns in exported goals.', checks: ['Export fixture preserves group order.'] };
  const broker = createReleaseBroker({ privateKey, currentRelease: () => 'base-1' });
  const candidate = (id) => ({ status: 'ready', installationId: 'alice', candidateId: id, releaseId: 'base-1',
    archive, packageDigest: sha256(archive), changeDigests: [], review });
  broker.register(candidate('old'));
  const server = createDeliveryServer({ broker, enrollments: [{ installationId: 'alice', tokenDigest: sha256(token) }] });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const client = (key = publicKey, installationId = 'alice') => createReleaseClient({ origin, token, installationId, publicKey: key });
  try {
    const initial = await client().get();
    assert.deepEqual(initial.review, review);
    broker.register(candidate('new'));
    await assert.rejects(client().approve(initial), /changed/);
    const current = await client().get();
    const approved = await client().approve(current);
    assert.equal(approved.approved, true);
    assert.equal((await client().get()).candidateId, 'new');
    await assert.rejects(client(generateKeyPairSync('ed25519').publicKey).get(), /signature/);
    await assert.rejects(client(publicKey, 'bob').get(), /installation/);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
