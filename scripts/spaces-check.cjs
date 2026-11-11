const { buildSync } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const profile = mkdtempSync(path.join(tmpdir(), 'tabinet-spaces-check-'));
const output = path.join(profile, 'check.cjs');
buildSync({ entryPoints: ['scripts/spaces-check.ts'], bundle: true, platform: 'node', target: 'node18', external: ['electron'], outfile: output, logLevel: 'warning' });
async function run(restart) {
  const env = { ...process.env, TABINET_PROFILE: profile, TABINET_SPACES_RESTART: restart ? '1' : '0' };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(require('electron'), [output], { env, stdio: 'inherit', windowsHide: true });
  return new Promise(resolve => child.on('exit', code => resolve(code ?? 1)));
}
(async () => {
  let code = await run(false);
  if (code === 0) code = await run(true);
  const resolved = path.resolve(profile);
  if (path.dirname(resolved) === path.resolve(tmpdir()) && path.basename(resolved).startsWith('tabinet-spaces-check-')) rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  process.exit(code);
})();
