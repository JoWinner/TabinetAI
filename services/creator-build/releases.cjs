const { idPattern, platform, releaseIdPattern, signManifest } = require('../../shared/creator/manifest.cjs');
const { normalizeReview, reviewDigest } = require('../../shared/creator/review.cjs');
const { digestPattern, sha256 } = require('./source.cjs');

/**
 * Single-process release broker for a development pilot. The transport must
 * authenticate the installation and supply the principal, independently of
 * request body fields. Supply durable transactional state for hosted delivery.
 */
function createReleaseBroker({ privateKey, currentRelease, now = Date.now, store = new Map() }) {

  function register(candidate, { expectedApprovedChanges } = {}) {
    const { installationId, candidateId, releaseId, archive, changeDigests, packageDigest } = candidate;
    if (candidate.status !== 'ready' || !idPattern.test(installationId) || !idPattern.test(candidateId)
        || !releaseIdPattern.test(releaseId) || !Buffer.isBuffer(archive) || !archive.length
        || sha256(archive) !== packageDigest || !Array.isArray(changeDigests)
        || !changeDigests.every((digest) => digestPattern.test(digest))) {
      throw new Error('Invalid private build candidate');
    }
    const review = candidate.review === undefined ? undefined : normalizeReview(candidate.review);
    const previous = store.get(installationId, { metadataOnly: true });
    if (candidate.releaseId !== currentRelease()) throw new Error('The official release changed before registration');
    if (expectedApprovedChanges && JSON.stringify(expectedApprovedChanges) !== JSON.stringify(previous?.approvedChanges ?? [])) {
      throw new Error('Approved personal changes changed before registration');
    }
    if (previous?.candidate?.candidateId === candidateId) throw new Error('Candidate already registered');
    store.set(installationId, {
      revision: previous?.revision ?? 0,
      approvedChanges: previous?.approvedChanges ?? [],
      approvedReleaseId: previous?.approvedReleaseId,
      candidate: { candidateId, releaseId, archive: Buffer.from(archive), packageDigest, review, changeDigests: [...changeDigests],
        changeDigest: sha256(Buffer.from(JSON.stringify(changeDigests))) },
    });
  }

  function approve(principal, candidateId, packageDigest) {
    const installationId = principal?.installationId;
    const installation = store.get(installationId, { metadataOnly: true });
    const candidate = installation?.candidate;
    if (candidate?.candidateId !== candidateId || !candidate || candidate.packageDigest !== packageDigest
        || candidate.releaseId !== currentRelease()) {
      throw Object.assign(new Error('Approval must match the current candidate for this installation'), { code: 'RELEASE_CONFLICT' });
    }
    if (installation.approval?.expiresAt > now()) return installation.approval.manifest;
    const expiresAt = now() + 24 * 60 * 60 * 1000;
    const revision = installation.revision + 1;
    const manifest = signManifest({
      version: 1, installationId, releaseId: candidate.releaseId, candidateId, revision, platform,
      changeDigest: candidate.changeDigest, packageDigest, expiresAt,
      ...(candidate.review ? { reviewDigest: reviewDigest(candidate.review) } : {}),
    }, privateKey);
    store.set(installationId, { ...installation, revision, approvedChanges: candidate.changeDigests ?? [], approvedReleaseId: candidate.releaseId, approval: { expiresAt, manifest } });
    return manifest;
  }

  function download(principal, candidateId) {
    const installation = store.get(principal?.installationId);
    const candidate = installation?.candidate;
    if (candidate?.candidateId !== candidateId || !installation?.approval
        || installation.approval.expiresAt <= now() || candidate.releaseId !== currentRelease()) {
      throw Object.assign(new Error('Private release unavailable'), { code: 'RELEASE_UNAVAILABLE' });
    }
    return { manifest: installation.approval.manifest, archive: Buffer.from(candidate.archive) };
  }

  function describe(principal) {
    const installation = store.get(principal?.installationId, { metadataOnly: true });
    const candidate = installation?.candidate;
    if (!candidate || candidate.releaseId !== currentRelease()) return undefined;
    const { candidateId, releaseId, packageDigest } = candidate;
    return { candidateId, releaseId, packageDigest, approved: Boolean(installation.approval?.expiresAt > now()),
      ...(candidate.review ? { review: structuredClone(candidate.review) } : {}) };
  }

  return { register, approve, download, describe,
    approvedReleaseId: (installationId) => store.get(installationId, { metadataOnly: true })?.approvedReleaseId,
    approvedChanges: (installationId) => [...(store.get(installationId, { metadataOnly: true })?.approvedChanges ?? [])] };
}

module.exports = { createReleaseBroker };
