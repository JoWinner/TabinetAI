const { buildSync } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const profile = mkdtempSync(path.join(tmpdir(), 'tabinet-desktop-product-check-'));
const output = path.join(profile, 'check.cjs');
const preload = path.join(profile, 'preload.cjs');
buildSync({ entryPoints: ['scripts/desktop-product-check.ts'], bundle: true, platform: 'node', target: 'node18', external: ['electron'], outfile: output, logLevel: 'warning' });
buildSync({ entryPoints: ['electron/preload.ts'], bundle: true, platform: 'node', target: 'node18', external: ['electron'], outfile: preload, logLevel: 'warning' });
const env = { ...process.env, TABINET_PROFILE: profile, TABINET_DESKTOP_PRELOAD: preload };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [output], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => {
  const resolved = path.resolve(profile);
  if (path.dirname(resolved) === path.resolve(tmpdir()) && path.basename(resolved).startsWith('tabinet-desktop-product-check-')) rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  process.exit(code ?? 1);
});
