const { execFileSync } = require('node:child_process');
const { cp, mkdir, mkdtemp, readFile, rename, rm } = require('node:fs/promises');
const path = require('node:path');
const { archiveDigest } = require('../../tools/personal-launcher/staging.cjs');
const { atomicWrite } = require('./jobs.cjs');
const { checkoutOfficial, git, sha256 } = require('./source.cjs');

async function prepareSeed({ root, mirror, commit, releaseId }) {
  if (process.platform !== 'win32' || process.arch !== 'x64' || !/^v22\.\d+\.\d+$/.test(process.version)
      || !/^[a-f0-9]{40}$/.test(commit) || !/^[A-Za-z0-9_.-]{1,128}$/.test(releaseId)) {
    throw new Error('Use Windows x64 Node 22, a full official commit SHA, and a release identifier.');
  }
  if (/^v\d+\./.test(releaseId) && git(mirror, ['rev-parse', '--verify', 'refs/tags/' + releaseId + '^{commit}']).trim() !== commit) {
    throw Error('The official tag does not point to the selected commit.');
  }
  await mkdir(root, { recursive: true });
  const recordFile = path.join(root, 'official.json');
  const releaseDirectory = path.join(root, 'official-releases');
  const releasePin = path.join(releaseDirectory, sha256(releaseId) + '.json');
  const pinnedCommit = await readFile(releasePin, 'utf8').then(JSON.parse, error => {
    if (error.code !== 'ENOENT') throw error;
  });
  const current = await readFile(recordFile, 'utf8').then(JSON.parse, error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if ((pinnedCommit && pinnedCommit.commit !== commit) || (current?.id === releaseId && current.commit !== commit)) {
    throw new Error('A pinned release ID cannot be reassigned to a different commit.');
  }
  const canonicalLock = sha256(git(mirror, ['show', commit + ':package-lock.json']));
  if (current?.id === releaseId && current.lockDigest === canonicalLock && current.nodeVersion === process.version && /^[a-f0-9]{64}$/.test(current.seedDigest)) {
    const archive = path.join(root, 'seeds', current.seedDigest, 'seed.tar');
    if (await archiveDigest(archive).catch(() => '') === current.seedDigest) return current;
  }
  const work = await mkdtemp(path.join(root, '.seed-'));
  try {
    const checkout = path.join(work, 'source');
    checkoutOfficial(work, mirror, checkout, commit);
    const lockDigest = sha256(await readFile(path.join(checkout, 'package-lock.json')));
    if (lockDigest !== canonicalLock) throw Error('Checkout lockfile bytes do not match the selected commit.');
    const { version } = JSON.parse(await readFile(path.join(checkout, 'package.json'), 'utf8'));
    const seed = path.join(work, 'seed');
    const node = path.join(seed, 'node');
    const nodeHome = path.dirname(process.execPath);
    const npm = path.join(nodeHome, 'node_modules', 'npm');
    await mkdir(path.join(node, 'node_modules'), { recursive: true });
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      /^(APPDATA|COMSPEC|LOCALAPPDATA|OS|PATH|PATHEXT|PROCESSOR_ARCHITECTURE|SYSTEMROOT|TEMP|TMP|USERPROFILE|WINDIR)$/i.test(key)));
    Object.assign(env, {
      ELECTRON_CACHE: path.join(seed, 'electron-cache'),
      ELECTRON_BUILDER_CACHE: path.join(seed, 'builder-cache'),
      npm_config_userconfig: path.join(work, 'empty-npmrc'),
      npm_config_globalconfig: path.join(work, 'empty-global-npmrc'),
      CSC_IDENTITY_AUTO_DISCOVERY: 'false',
    });
    const run = (executable, args) => execFileSync(executable, args, { cwd: checkout, env, stdio: 'inherit', windowsHide: true });
    const npmCli = path.join(npm, 'bin', 'npm-cli.js');
    // Install and prime the tool cache from the operator-selected official commit only.
    run(process.execPath, [npmCli, 'ci', '--no-audit', '--no-fund']);
    run(process.execPath, [npmCli, 'run', 'package:win']);
    await Promise.all([
      cp(process.execPath, path.join(node, 'node.exe')),
      cp(npm, path.join(node, 'node_modules', 'npm'), { recursive: true, verbatimSymlinks: true }),
      rename(path.join(checkout, 'node_modules'), path.join(seed, 'node_modules')),
    ]);
    const bundle = path.join(work, 'bundle');
    await mkdir(bundle);
    const archive = path.join(bundle, 'seed.tar');
    run(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-cf', archive, '-C', seed, '.']);
    const seedDigest = await archiveDigest(archive);
    const destination = path.join(root, 'seeds', seedDigest);
    await mkdir(path.dirname(destination), { recursive: true });
    try { await rename(bundle, destination); }
    catch (error) {
      if (!['EEXIST', 'EPERM', 'ENOTEMPTY'].includes(error.code)
          || await archiveDigest(path.join(destination, 'seed.tar')) !== seedDigest) throw error;
    }
    const record = { id: releaseId, version, commit, lockDigest, seedDigest, nodeVersion: process.version };
    await mkdir(releaseDirectory, { recursive: true });
    atomicWrite(releasePin, JSON.stringify({ id: releaseId, commit }));
    atomicWrite(recordFile, JSON.stringify(record, null, 2));
    return record;
  } finally {
    await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
}

if (require.main === module) {
  const [root, commit, releaseId, mirror = path.resolve(__dirname, '../..')] = process.argv.slice(2);
  if (!root || !path.isAbsolute(root) || !commit || !releaseId) {
    console.error('Usage: node services/creator-build/seed.cjs <absolute pilot directory> <official commit SHA> <official release ID>');
    process.exitCode = 1;
  } else {
    prepareSeed({ root, mirror, commit, releaseId })
      .then(record => console.log('Pinned offline Windows build inputs for ' + record.id + '.'))
      .catch(error => { console.error(error.message); process.exitCode = 1; });
  }
}

module.exports = { prepareSeed };
