const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { generateKeyPairSync } = require('node:crypto');
const { copyFile, mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { signManifest } = require('../shared/creator/manifest.cjs');
const { archiveDigest } = require('../tools/personal-launcher/staging.cjs');

async function main() {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'tabinet-managed-smoke-'));
  try {
    const appDirectory = path.resolve(process.argv[2]);
    const staging = path.join(temp, 'staged');
    const archive = path.join(temp, 'app.zip');
    execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), [
      '--format', 'zip', '--options', 'zip:compression=store', '-cf', archive, '-C', appDirectory, '.',
    ]);
    const packageDigest = await archiveDigest(archive);
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const configPath = path.join(temp, 'launcher.json');
    const publicKeyFile = path.join(temp, 'key.pem');
    await writeFile(publicKeyFile, publicKey.export({ type: 'spki', format: 'pem' }));
    await writeFile(configPath, JSON.stringify({
      staging, root: path.join(temp, 'managed'), publicKeyFile, installationId: 'smoke',
    }));
    const cliPath = path.resolve(__dirname, '../tools/personal-launcher/cli.cjs');
    function cli(command, ...args) {
      return JSON.parse(execFileSync(process.execPath, [cliPath, configPath, command, ...args], {
        encoding: 'utf8', windowsHide: true, timeout: 240_000,
      }));
    }
    for (const [candidateId, revision] of [['candidate-one', 1], ['candidate-two', 2]]) {
      const directory = path.join(staging, candidateId + '-' + packageDigest);
      await mkdir(directory, { recursive: true });
      await copyFile(archive, path.join(directory, 'package.zip'));
      await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(signManifest({
        version: 1, platform: 'win32-x64', installationId: 'smoke', candidateId, releaseId: 'smoke-1',
        packageDigest, changeDigest: packageDigest, revision, expiresAt: Date.now() + 900_000,
      }, privateKey)));
      assert.equal(cli('activate', candidateId, packageDigest).id, candidateId);
    }
    assert.equal(cli('status').active.id, 'candidate-two');
    assert.equal(cli('rollback').id, 'candidate-one');
    const status = cli('status');
    assert.equal(status.active.id, 'candidate-one');
    assert.equal(status.highestRevision, 2);
    console.log('Packaged Windows boot, persisted activation, and rollback passed.');
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
