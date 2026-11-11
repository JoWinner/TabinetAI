const assert = require('node:assert/strict');
const { once } = require('node:events');
const { generateKeyPairSync, randomBytes } = require('node:crypto');
const { test } = require('node:test');
const { createReleaseBroker } = require('../services/creator-build/releases.cjs');
const { createDeliveryServer } = require('../services/creator-build/delivery.cjs');
const { sha256 } = require('../services/creator-build/source.cjs');

test('only an enrolled installation can review, approve, and retrieve its exact release', async () => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const token = () => randomBytes(32).toString('base64url');
  const alice = token();
  const bob = token();
  const archive = Buffer.from('package bytes');
  const packageDigest = sha256(archive);
  const broker = createReleaseBroker({ privateKey, currentRelease: () => 'official' });
  broker.register({ status: 'ready', installationId: 'alice', candidateId: 'candidate',
    releaseId: 'official', packageDigest, archive, changeDigests: [] });
  const server = createDeliveryServer({ broker, enrollments: [
    { installationId: 'alice', tokenDigest: sha256(alice) },
    { installationId: 'bob', tokenDigest: sha256(bob) },
  ] });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/v1/personal-release';
  const get = (suffix, credential, options = {}) => fetch(url + suffix, { ...options,
    headers: { ...options.headers, ...(credential ? { authorization: 'Bearer ' + credential } : {}) } });
  const post = (credential, digest) => get('/candidate/approve', credential, {
    method: 'POST', body: JSON.stringify({ packageDigest: digest }),
  });
  try {
    assert.equal((await get('', null)).status, 401);
    assert.equal((await get('', bob)).status, 404);
    assert.deepEqual(await (await get('', alice)).json(), {
      candidateId: 'candidate', releaseId: 'official', packageDigest, approved: false,
    });
    assert.equal((await get('/candidate/archive', alice)).status, 404);
    assert.equal((await post(bob, packageDigest)).status, 409);
    assert.equal((await post(alice, '0'.repeat(64))).status, 409);
    const approval = await post(alice, packageDigest);
    assert.equal(approval.status, 200);
    const approved = await approval.json();
    assert.deepEqual(await (await get('/candidate/manifest', alice)).json(), approved);
    assert.equal((await get('/candidate/archive', bob)).status, 404);
    const download = await get('/candidate/archive', alice);
    assert.equal(download.status, 200);
    assert.equal(download.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), archive);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
