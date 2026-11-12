const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { idPattern, sha256Pattern } = require('../../shared/creator/manifest.cjs');
const { sha256 } = require('./source.cjs');

function atomicWrite(file, data) {
  const temporary = path.join(path.dirname(file), randomUUID() + '.tmp');
  try {
    fs.writeFileSync(temporary, data, { flag: 'wx', flush: true, mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

/** Local pilot store. Give its directory to one broker process under a private ACL. */
function createFileReleaseStore(root) {
  const directory = path.resolve(root);

  function installationPath(installationId) {
    if (typeof installationId !== 'string' || !idPattern.test(installationId)) return undefined;
    return path.join(directory, sha256(Buffer.from(installationId)));
  }

  function get(installationId, { metadataOnly = false } = {}) {
    const installation = installationPath(installationId);
    if (!installation) return undefined;
    let state;
    try {
      state = JSON.parse(fs.readFileSync(path.join(installation, 'release.json'), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }
    const { packageDigest } = state.candidate;
    if (!sha256Pattern.test(packageDigest)) throw new Error('Invalid stored release digest');
    if (metadataOnly) return state;
    const archive = fs.readFileSync(path.join(installation, packageDigest + '.zip'));
    if (sha256(archive) !== packageDigest) throw new Error('Stored release artifact did not match its digest');
    return { ...state, candidate: { ...state.candidate, archive } };
  }

  function set(installationId, state) {
    const installation = installationPath(installationId);
    if (!installation) throw new Error('Invalid installation identity');
    fs.mkdirSync(installation, { recursive: true, mode: 0o700 });
    const { archive, ...candidate } = state.candidate;
    const artifact = path.join(installation, candidate.packageDigest + '.zip');
    if (!fs.existsSync(artifact)) atomicWrite(artifact, archive);
    atomicWrite(path.join(installation, 'release.json'), JSON.stringify({ ...state, candidate }));
  }

  return { get, set };
}

module.exports = { atomicWrite, createFileReleaseStore };
