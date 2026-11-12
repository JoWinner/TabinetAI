const { createPrivateKey } = require('node:crypto');
const { readFileSync, watchFile, unwatchFile } = require('node:fs');
const path = require('node:path');
const { createCreatorJobs } = require('./creator-jobs.cjs');
const { createDeliveryServer } = require('./delivery.cjs');
const { createFileReleaseStore } = require('./jobs.cjs');
const { createCompatiblePatchAuthor } = require('./model-author.cjs');
const { createReleaseBroker } = require('./releases.cjs');
const { createSandboxPackager } = require('./sandbox.cjs');

/**
 * Start in a trusted coordinator. The supplied packaging adapter must transfer
 * the candidate to a disposable Windows runner that cannot read this config
 * or its signing and model credentials.
 */
function createCreatorService({ root, officialMirror, releaseRecord, privateKey, enrollments,
  allowedFiles, author, packageInIsolatedRunner, sandbox }) {
  const packageCandidate = packageInIsolatedRunner ?? (sandbox && createSandboxPackager(sandbox));
  if (![root, officialMirror, releaseRecord].every((file) => typeof file === 'string' && path.isAbsolute(file))
      || privateKey?.type !== 'private' || privateKey.asymmetricKeyType !== 'ed25519'
      || !Array.isArray(allowedFiles) || !allowedFiles.length || !Array.isArray(enrollments) || !enrollments.length
      || typeof author !== 'function' || typeof packageCandidate !== 'function') {
    throw new Error('Creator service needs an official mirror, enrollment, signing key, and isolated packaging adapter.');
  }
  function currentRelease() {
    const release = JSON.parse(readFileSync(releaseRecord, 'utf8'));
    if (typeof release.id !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(release.id)
        || typeof release.version !== 'string' || !/^[a-f0-9]{40}$/.test(release.commit)) {
      throw new Error('Invalid official release record.');
    }
    return release;
  }
  currentRelease();
  const broker = createReleaseBroker({
    privateKey, currentRelease: () => currentRelease().id, store: createFileReleaseStore(path.join(root, 'releases')),
  });
  const jobs = createCreatorJobs({
    root: path.join(root, 'jobs'), officialMirror, currentRelease, broker, allowedFiles, author,
    packageCandidate,
  });
  const server = createDeliveryServer({ broker, enrollments, jobs });
  const queueRebuilds = () => {
    void Promise.allSettled(enrollments.map(({ installationId }) => jobs.rebuildApproved(installationId)));
  };
  server.once('listening', () => {
    queueRebuilds();
    watchFile(releaseRecord, { persistent: false, interval: 3000 }, queueRebuilds);
  });
  server.once('close', () => unwatchFile(releaseRecord, queueRebuilds));
  return server;
}

if (require.main === module) {
  try {
    const configPath = process.argv[2];
    if (!configPath || !path.isAbsolute(configPath)) throw new Error('Provide an absolute operator config file.');
    const config = require(configPath);
    const port = config.port ?? 8788;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid service port.');
    const server = createCreatorService({
      ...config,
      privateKey: createPrivateKey(readFileSync(config.signingKeyFile)),
      author: createCompatiblePatchAuthor(config.model),
    });
    server.on('error', () => { console.error('Creator service could not listen.'); process.exitCode = 1; });
    server.listen(port, '127.0.0.1', () => console.log('Creator service listening on loopback port ' + port));
  } catch {
    console.error('Creator service could not start. Verify the operator configuration, official release, and isolated runner.');
    process.exitCode = 1;
  }
}

module.exports = { createCreatorService };
