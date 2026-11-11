const { buildSync } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const temporaryRoot = path.resolve(tmpdir());
const profile = mkdtempSync(path.join(temporaryRoot, 'tabinet-workspace-check-'));
buildSync({ entryPoints: ['scripts/workspace-check.ts'], bundle: true, platform: 'node', target: 'node18', external: ['electron'], outfile: path.join(profile, 'workspace-check.cjs'), logLevel: 'warning' });
buildSync({ entryPoints: ['electron/preload.ts'], bundle: true, platform: 'node', target: 'node18', external: ['electron'], outfile: path.join(profile, 'preload.cjs'), logLevel: 'warning' });
const env = { ...process.env, TABINET_PROFILE: profile };
delete env.ELECTRON_RUN_AS_NODE;
function finish(code) {
  const resolved = path.resolve(profile);
  if (path.dirname(resolved) === temporaryRoot && path.basename(resolved).startsWith('tabinet-workspace-check-')) rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  process.exit(code ?? 1);
}
const child = spawn(require('electron'), [path.join(profile, 'workspace-check.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => {
  if (code !== 0) return finish(code);
  if (env.TABINET_SPACE_CLEANUP_ONLY) return finish(0);
  const restarted = spawn(require('electron'), [path.join(profile, 'workspace-check.cjs')], { env: { ...env, TABINET_WORKSPACE_RESTART: '1' }, stdio: 'inherit', windowsHide: true });
  restarted.on('exit', finish);
});
