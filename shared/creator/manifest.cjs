const { sign, verify } = require('node:crypto');

const sha256Pattern = /^[a-f0-9]{64}$/;
const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const releaseIdPattern = /^[A-Za-z0-9_.-]{1,128}$/;
const platform = 'win32-x64';

function signManifest(payload, privateKey) {
  const encoded = Buffer.from(JSON.stringify(payload));
  return Object.freeze({
    payload: encoded.toString('base64url'),
    signature: sign(null, encoded, privateKey).toString('base64url'),
  });
}

function verifyManifest(manifest, { publicKey, installationId, now }) {
  if (!manifest || typeof manifest.payload !== 'string' || manifest.payload.length > 4096
      || typeof manifest.signature !== 'string' || manifest.signature.length !== 86) {
    throw new Error('Invalid personal release manifest');
  }
  const encoded = Buffer.from(manifest.payload, 'base64url');
  if (!verify(null, encoded, publicKey, Buffer.from(manifest.signature, 'base64url'))) {
    throw new Error('Invalid personal release signature');
  }
  const payload = JSON.parse(encoded.toString('utf8'));
  if (payload?.installationId !== installationId) throw new Error('Personal release belongs to another installation');
  if (payload.version !== 1 || payload.platform !== platform || !idPattern.test(payload.candidateId)
      || !releaseIdPattern.test(payload.releaseId) || !sha256Pattern.test(payload.packageDigest)
      || !sha256Pattern.test(payload.changeDigest) || !Number.isSafeInteger(payload.revision)
      || payload.revision < 1 || !Number.isSafeInteger(payload.expiresAt)) {
    throw new Error('Invalid personal release fields');
  }
  if (payload.expiresAt <= now()) throw new Error('Personal release has expired');
  return payload;
}

module.exports = { idPattern, platform, releaseIdPattern, sha256Pattern, signManifest, verifyManifest };
