const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { copyFile, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const url = 'https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis%402.0.4/nsis-bundle-3.13.tar.gz';
const expected = 'c18e9ad9684cf4c5bbd7b768cbf1b056d40771d7bd9ae1b513346452decf89d2';

async function main() {
  if (process.platform !== 'win32') throw new Error('Build the Windows installer on Windows.');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'tabinet-installer-'));
  try {
    const archive = path.join(directory, 'nsis.tar.gz');
    let bytes;
    if (process.env.TABINET_NSIS_ARCHIVE) bytes = await readFile(process.env.TABINET_NSIS_ARCHIVE);
    else {
      const response = await fetch(url, {signal: AbortSignal.timeout(120000)});
      if (!response.ok) throw new Error('NSIS download failed with HTTP ' + response.status);
      bytes = Buffer.from(await response.arrayBuffer());
    }
    if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('Incorrect NSIS bundle digest.');
    await writeFile(archive, bytes);
    execFileSync('tar.exe', ['-xf', archive, '-C', directory, 'nsis-bundle/windows', 'nsis-bundle/elevate.exe']);
    const root = path.join(directory, 'nsis-bundle', 'windows');
    // electron-builder 24 expects the compiler in Bin and the elevation helper beside Include.
    await copyFile(path.join(root, 'makensis.exe'), path.join(root, 'Bin', 'makensis.exe'));
    await copyFile(path.join(directory, 'nsis-bundle', 'elevate.exe'), path.join(root, 'elevate.exe'));
    const appDirectory = path.resolve('release', require('../package.json').version, 'win-unpacked');
    execFileSync(process.execPath, [require.resolve('electron-builder/cli.js'), '--win', 'nsis', '--prepackaged', appDirectory, '--publish', 'never'], {
      env: { ...process.env, ELECTRON_BUILDER_NSIS_DIR: root }, stdio: 'inherit',
    });
  } finally {
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
