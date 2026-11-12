const { readFileSync } = require('node:fs');
const { createPublicKey } = require('node:crypto');
const { idPattern, releaseIdPattern, sha256Pattern, verifyManifest } = require('../../shared/creator/manifest.cjs');
const { normalizeReview, reviewDigest } = require('../../shared/creator/review.cjs');

function createReleaseClient({ origin, token, installationId, publicKey }) {
  const base = new URL(origin);
  const loopback = base.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(base.hostname);
  if ((!loopback && base.protocol !== 'https:') || base.username || base.password
      || base.pathname !== '/' || base.search || base.hash || !idPattern.test(installationId)
      || !/^[A-Za-z0-9_-]{43}$/.test(token) || publicKey?.asymmetricKeyType !== 'ed25519') {
    throw new Error('Invalid Creator release service configuration.');
  }
  const endpoint = new URL('/v1/personal-release', base).href;
  const auth = { authorization: 'Bearer ' + token };
  const valid = (value, pattern) => typeof value === 'string' && pattern.test(value);

  async function request(suffix, body) {
    const response = await fetch(endpoint + suffix, {
      method: body ? 'POST' : 'GET',
      headers: body ? { ...auth, 'content-type': 'application/json' } : auth,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12_000),
    });
    if (response.status === 404 && !suffix) return null;
    if (response.status === 409 || response.status === 404) {
      throw new Error('The proposal changed. Refresh and review the current build.');
    }
    if (!response.ok) throw new Error('The personal release service could not complete the request.');
    return response.json();
  }

  function checkManifest(proposal, manifest) {
    const payload = verifyManifest(manifest, { publicKey, installationId, now: Date.now });
    if (payload.candidateId !== proposal.candidateId || payload.releaseId !== proposal.releaseId
        || payload.packageDigest !== proposal.packageDigest || payload.reviewDigest !== reviewDigest(proposal.review)) {
      throw new Error('The signed approval does not match the reviewed proposal.');
    }
  }

  async function get() {
    const candidate = await request('');
    if (candidate === null) return null;
    if (!valid(candidate.candidateId, idPattern) || !valid(candidate.releaseId, releaseIdPattern)
        || !valid(candidate.packageDigest, sha256Pattern) || typeof candidate.approved !== 'boolean') {
      throw new Error('The release service returned an invalid proposal.');
    }
    const proposal = {
      candidateId: candidate.candidateId, releaseId: candidate.releaseId, packageDigest: candidate.packageDigest,
      approved: candidate.approved, review: normalizeReview(candidate.review),
    };
    if (proposal.approved) checkManifest(proposal, await request('/' + proposal.candidateId + '/manifest'));
    return proposal;
  }

  async function approve(reviewed) {
    const current = await get();
    if (!current || current.candidateId !== reviewed?.candidateId || current.releaseId !== reviewed.releaseId
        || current.packageDigest !== reviewed.packageDigest || reviewDigest(current.review) !== reviewDigest(reviewed.review)) {
      throw new Error('The proposal changed. Refresh and review the current build.');
    }
    if (current.approved) return current;
    const manifest = await request('/' + current.candidateId + '/approve', { packageDigest: current.packageDigest });
    checkManifest(current, manifest);
    return { ...current, approved: true };
  }

  return { get, approve };
}

function releaseClientFromEnvironment(env = process.env) {
  const { TABINETAI_CREATOR_RELEASE_URL: origin, TABINETAI_CREATOR_RELEASE_TOKEN: token,
    TABINETAI_CREATOR_INSTALLATION_ID: installationId, TABINETAI_CREATOR_PUBLIC_KEY_FILE: keyFile } = env;
  if (!origin && !token && !installationId && !keyFile) return undefined;
  try {
    return createReleaseClient({ origin, token, installationId, publicKey: createPublicKey(readFileSync(keyFile)) });
  } catch {
    throw new Error('Creator’s Yard could not load the release service configuration.');
  }
}

module.exports = { createReleaseClient, releaseClientFromEnvironment };
