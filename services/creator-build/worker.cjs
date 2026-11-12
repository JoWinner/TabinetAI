const { randomUUID } = require('node:crypto');
const { mkdir, mkdtemp, rm } = require('node:fs/promises');
const path = require('node:path');
const { normalizeReview } = require('../../shared/creator/review.cjs');
const { applyPrivatePatch, checkoutOfficial, digestPattern, sha256 } = require('./source.cjs');

/**
 * Run inside the worker's isolation boundary. Adapters are trusted infrastructure.
 * The installation ID must already come from authentication at the job boundary.
 */
async function buildPersonal({
  request, officialMirror, workRoot, resolveRelease, loadPatch, allowedFiles, packageCandidate, review,
}) {
  const { installationId, releaseId, changeDigests } = request;
  if (typeof installationId !== 'string' || !installationId || typeof releaseId !== 'string'
      || !Array.isArray(changeDigests) || !changeDigests.every((digest) => digestPattern.test(digest))) {
    return { status: 'blocked', reason: 'invalid-request' };
  }
  const release = await resolveRelease(releaseId);
  if (!release || release.id !== releaseId) return { status: 'blocked', reason: 'unknown-release' };
  const patches = [];
  for (const digest of changeDigests) {
    const patch = await loadPatch(installationId, digest);
    if (!Buffer.isBuffer(patch) || sha256(patch) !== digest) {
      return { status: 'blocked', reason: 'private-change-unavailable' };
    }
    patches.push(Buffer.from(patch));
  }

  await mkdir(workRoot, { recursive: true });
  const directory = await mkdtemp(path.join(path.resolve(workRoot), 'personal-'));
  const checkout = path.join(directory, 'source');
  let stage = 'source-unavailable';
  try {
    checkoutOfficial(directory, path.resolve(officialMirror), checkout, release.commit);
    stage = 'patch-conflict-or-policy';
    const allowed = new Set(allowedFiles);
    for (const patch of patches) applyPrivatePatch(checkout, patch, allowed);
    stage = 'candidate-check-failed';
    const archive = await packageCandidate({ checkout, release, installationId });
    if (!Buffer.isBuffer(archive) || !archive.length) throw new Error('Candidate archive is empty');
    return {
      status: 'ready',
      candidateId: randomUUID(),
      installationId,
      releaseId,
      baseCommit: release.commit,
      changeDigests: [...changeDigests],
      packageDigest: sha256(archive),
      archive: Buffer.from(archive),
      ...(review ? { review: normalizeReview(review) } : {}),
    };
  } catch {
    return { status: 'blocked', reason: stage };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

module.exports = { buildPersonal };
