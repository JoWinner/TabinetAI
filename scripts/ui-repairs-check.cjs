const { buildSync } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const root = path.resolve(tmpdir());
const profile = mkdtempSync(path.join(root, 'tabinet-ui-repairs-'));
const output = path.join(profile, 'ui-repairs-check.cjs');
buildSync({ entryPoints: ['scripts/ui-repairs-check.ts'], bundle: true, platform: 'node', target: 'node18', external: ['electron'], outfile: output, logLevel: 'warning' });
const env = { ...process.env, TABINET_PROFILE: profile }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [output], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => {
  if (path.dirname(path.resolve(profile)) === root && path.basename(profile).startsWith('tabinet-ui-repairs-')) rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  process.exit(code ?? 1);
});
