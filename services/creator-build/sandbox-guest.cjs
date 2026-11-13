const { readFile, rename, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { createWindowsPackager } = require('./windows.cjs');
const { sha256 } = require('./source.cjs');

const output = 'C:\\TabinetCreatorResult';

async function status(stage, details) {
  const temporary = path.join(output, 'status.tmp');
  await writeFile(temporary, JSON.stringify({ stage, ...details }));
  await rename(temporary, path.join(output, 'status.json'));
}

async function main() {
  const job = JSON.parse(await readFile(path.join(__dirname, 'job.json'), 'utf8'));
  if (process.version !== job.nodeVersion || process.arch !== 'x64') throw new Error('Build toolchain version mismatch.');
  const work = process.argv[2];
  const seed = path.join(work, 'seed');
  const verify = require('./acceptance.cjs');
  let checks;
  let failure = 'sandbox-packaging-failed';
  try {
    const packageCandidate = createWindowsPackager({
      npmCli: path.join(seed, 'node', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
      dependencySeed: path.join(seed, 'node_modules'),
      moveDependencies: true,
      lockDigest: job.lockDigest,
      async verifyCandidate(context) {
        failure = 'acceptance-check-failed';
        await status('verifying');
        checks = await verify(context);
        if (!Array.isArray(checks) || !checks.length) throw new Error('The acceptance check returned no results.');
        failure = 'sandbox-packaging-failed';
      },
    });
    await status('packaging');
    const archive = await packageCandidate({ checkout: path.join(work, 'source') });
    await writeFile(path.join(output, 'package.zip'), archive, { flag: 'wx' });
    await status('complete', { digest: sha256(archive), checks: ['Windows x64 package built offline', ...checks] });
  } catch {
    await status('failed', { reason: failure });
  }
}

main().catch(async () => {
  await status('failed', { reason: 'sandbox-packaging-failed' });
});
