const { spawnSync } = require('node:child_process');
const { readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const verify = require('../services/creator-build/acceptance.cjs');

async function main() {
  const checkout = path.resolve(__dirname, '..');
  const registry = path.join(checkout, 'electron/creator/personal-text.json');
  const base = await readFile(registry);
  if (JSON.parse(base).capabilities.length !== 0) throw new Error('The official package already has the pilot capability.');
  try {
    // A deterministic fixture runs in CI. Live model patches stay on the enrolled PC.
    await writeFile(registry, JSON.stringify({
      capabilities: [{ operation: 'Count nonblank lines', steps: ['split-lines', 'discard-blank', 'count'] }],
    }));
    const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    const build = spawnSync(process.execPath, [npmCli, 'run', 'package:win'], { cwd: checkout, stdio: 'inherit' });
    if (build.error || build.status !== 0) throw build.error ?? new Error('The candidate did not package.');
    const { version } = require('../package.json');
    const appDirectory = path.join(checkout, 'release', version, 'win-unpacked');
    for (const check of await verify({ appDirectory, checkout })) console.log(check);
  } finally {
    await writeFile(registry, base);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
