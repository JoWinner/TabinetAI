const { execFile } = require('node:child_process');
const { cp, mkdtemp, readFile, rm, stat } = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { sha256 } = require('./source.cjs');

const execute = promisify(execFile);

/**
 * Use only inside a disposable Windows build environment. The seed and
 * verification callback come from the operator, independently of the patch.
 */
function createWindowsPackager({ npmCli, dependencySeed, lockDigest, verifyCandidate, run = execute }) {
  if (!path.isAbsolute(npmCli) || !path.isAbsolute(dependencySeed) || typeof verifyCandidate !== 'function') {
    throw new Error('Windows packaging requires an operator toolchain and an independent check');
  }
  return async function packageCandidate(context) {
    const { checkout } = context;
    const lockfile = await readFile(path.join(checkout, 'package-lock.json'));
    if (sha256(lockfile) !== lockDigest) throw new Error('The dependency seed does not match the release lockfile');
    const { version } = JSON.parse(await readFile(path.join(checkout, 'package.json'), 'utf8'));
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?(?:\+[a-z0-9.-]+)?$/i.test(version)) {
      throw new Error('Invalid package version');
    }
    await cp(dependencySeed, path.join(checkout, 'node_modules'), { recursive: true, verbatimSymlinks: true });
    const options = { cwd: checkout, windowsHide: true, maxBuffer: 16 * 1024 * 1024 };
    await run(process.execPath, [npmCli, 'run', 'package:win'], options);
    const appDirectory = path.join(checkout, 'release', version, 'win-unpacked');
    const executable = await stat(path.join(appDirectory, 'TabinetAI.exe'));
    if (!executable.isFile() || !executable.size) throw new Error('Windows package is missing its executable');
    await verifyCandidate({ ...context, appDirectory });

    const archiveDirectory = await mkdtemp(path.join(path.dirname(checkout), 'archive-'));
    try {
      const archivePath = path.join(archiveDirectory, 'tabinetai.zip');
      await run('tar.exe', ['-a', '-cf', archivePath, '-C', appDirectory, '.'], options);
      return await readFile(archivePath);
    } finally {
      await rm(archiveDirectory, { recursive: true, force: true });
    }
  };
}

module.exports = { createWindowsPackager };
