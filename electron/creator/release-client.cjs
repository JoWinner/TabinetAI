const { createWriteStream, readFileSync } = require('node:fs');
const { createHash, createPublicKey } = require('node:crypto');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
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
  const jobEndpoint = new URL('/v1/creator-job', base).href;
  const rebuildEndpoint = new URL('/v1/personal-rebuild', base).href;
  const auth = { authorization: 'Bearer ' + token };
  const valid = (value, pattern) => typeof value === 'string' && pattern.test(value);

  async function request(suffix, body, archive = false, route = endpoint, allowMissing = !suffix && !body) {
    const response = await fetch(route + suffix, {
      method: body ? 'POST' : 'GET',
      headers: body ? { ...auth, 'content-type': 'application/json' } : auth,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(archive ? 300_000 : 12_000),
    });
    if (response.status === 404 && allowMissing) return null;
    if (response.status === 409 || response.status === 404) {
      throw new Error('The proposal changed. Refresh and review the current build.');
    }
    if (!response.ok) throw new Error('The personal release service could not complete the request.');
    return archive ? response : response.json();
  }

  function checkManifest(proposal, manifest) {
    const payload = verifyManifest(manifest, { publicKey, installationId, now: Date.now });
    if (payload.candidateId !== proposal.candidateId || payload.releaseId !== proposal.releaseId
        || payload.packageDigest !== proposal.packageDigest || payload.reviewDigest !== reviewDigest(proposal.review)) {
      throw new Error('The signed approval does not match the reviewed proposal.');
    }
    return payload;
  }

  async function readCandidate() {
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
    return proposal;
  }

  async function get() {
    const proposal = await readCandidate();
    if (proposal?.approved) checkManifest(proposal, await request('/' + proposal.candidateId + '/manifest'));
    return proposal;
  }

  async function currentProposal(reviewed) {
    const current = await readCandidate();
    if (!current || current.candidateId !== reviewed?.candidateId || current.releaseId !== reviewed.releaseId
        || current.packageDigest !== reviewed.packageDigest || reviewDigest(current.review) !== reviewDigest(reviewed.review)) {
      throw new Error('The proposal changed. Refresh and review the current build.');
    }
    return current;
  }

  async function approve(reviewed) {
    const current = await currentProposal(reviewed);
    const candidatePath = '/' + current.candidateId;
    const manifest = current.approved
      ? await request(candidatePath + '/manifest')
      : await request(candidatePath + '/approve', { packageDigest: current.packageDigest });
    checkManifest(current, manifest);
    return { ...current, approved: true };
  }

  async function approvedManifest(reviewed) {
    if (!reviewed?.approved) throw new Error('Approve this build before staging it.');
    const current = await currentProposal(reviewed);
    if (!current.approved) throw new Error('Approve the current build before staging it.');
    const manifest = await request('/' + current.candidateId + '/manifest');
    return { manifest, payload: checkManifest(current, manifest) };
  }

  async function downloadArchive(payload, destination) {
    if (!valid(payload?.candidateId, idPattern) || !valid(payload.packageDigest, sha256Pattern)) {
      throw new Error('Invalid personal archive identity.');
    }
    const response = await request('/' + payload.candidateId + '/archive', undefined, true);
    if (!response.body) throw new Error('The archive response was empty.');
    const hash = createHash('sha256');
    const hashing = new Transform({ transform(chunk, _encoding, done) {
      hash.update(chunk);
      done(null, chunk);
    } });
    await pipeline(Readable.fromWeb(response.body), hashing, createWriteStream(destination, { flags: 'wx', mode: 0o600 }));
    if (hash.digest('hex') !== payload.packageDigest) throw new Error('The download did not match the signed digest.');
  }

  function validateJob(job, id) {
    if (job === null) return null;
    if (job?.id !== id || !['queued', 'authoring', 'checking', 'ready', 'blocked', 'interrupted'].includes(job.status)
        || typeof job.updatedAt !== 'string' || !Number.isFinite(Date.parse(job.updatedAt))) {
      throw new Error('The release service returned an invalid Creator job.');
    }
    const stage = ['starting-sandbox', 'preparing-inputs', 'packaging', 'verifying', 'verifying-archive'].includes(job.stage) ? job.stage : undefined;
    const reason = typeof job.reason === 'string' && /^[a-z-]{1,80}$/.test(job.reason) ? job.reason : undefined;
    const candidateId = valid(job.candidateId, idPattern) ? job.candidateId : undefined;
    return { id, status: job.status, updatedAt: job.updatedAt, stage, reason, candidateId, superseded: job.superseded === true };
  }

  async function getJob(id) {
    if (!valid(id, idPattern)) throw new Error('Invalid Creator report ID.');
    return validateJob(await request('/' + id, undefined, false, jobEndpoint, true), id);
  }

  async function requestJob(report) {
    if (!valid(report.id, idPattern)) throw new Error('Invalid Creator report ID.');
    const job = validateJob(await request('', { requestId: report.id, operation: report.operation,
      expectedOutput: report.expectedOutput, retry: true }, false, jobEndpoint), report.id);
    if (!job) throw new Error('The build service did not accept the report.');
    return job;
  }

  async function rebuildJob(retry) {
    const job = await request('', retry === undefined ? undefined : { repair: retry === 'repair' }, false, rebuildEndpoint);
    if (job !== null && (!valid(job.id, idPattern) || !job.id.startsWith('rebase-'))) {
      throw new Error('The service returned an invalid rebuild job.');
    }
    return validateJob(job, job?.id);
  }

  return { get, approve, approvedManifest, downloadArchive, verifyApproval: checkManifest, getJob, requestJob, rebuildJob };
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
