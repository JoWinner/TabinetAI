const { createHash } = require('node:crypto');
const { verifyManifest } = require('../../shared/creator/manifest.cjs');

/**
 * Activation policy for a trusted launcher. Stage must unpack in an isolated,
 * versioned location and writeState must replace its pointer atomically.
 */
function createPersonalLauncher({
  installationId, publicKey, now = Date.now, readState, writeState, stage, verifyStaged, checkReady,
}) {
  let pending = Promise.resolve();

  function serialize(operation) {
    const next = pending.then(operation);
    pending = next.catch(() => {});
    return next;
  }

  function activate(manifest, prepare) {
    return serialize(async () => {
      const payload = verifyManifest(manifest, { publicKey, installationId, now });
      const state = await readState();
      if (payload.revision <= state.highestRevision) throw new Error('Personal release revision has already been used');
      const build = { id: payload.candidateId, digest: payload.packageDigest, revision: payload.revision, releaseId: payload.releaseId };
      await prepare(build);
      if (!await verifyStaged(build.id, build.digest, build) || !await checkReady(build.id, build)) {
        throw new Error('Personal build did not pass the readiness check');
      }
      await writeState({ active: build, previous: state.active, highestRevision: build.revision }, state);
      return build;
    });
  }

  function install(manifest, archive) {
    const bytes = Buffer.isBuffer(archive) ? Buffer.from(archive) : null;
    return activate(manifest, async (build) => {
      const digest = bytes && createHash('sha256').update(bytes).digest('hex');
      if (digest !== build.digest) throw new Error('Personal package digest does not match');
      await stage(build.id, bytes);
    });
  }

  function rollback() {
    return serialize(async () => {
      const state = await readState();
      const previous = state.previous;
      if (!previous || !await verifyStaged(previous.id, previous.digest, previous) || !await checkReady(previous.id, previous)) {
        throw new Error('Previous verified build is unavailable');
      }
      await writeState({ active: previous, previous: state.active, highestRevision: state.highestRevision }, state);
      return previous;
    });
  }

  return { install, activate, rollback };
}

module.exports = { createPersonalLauncher };
