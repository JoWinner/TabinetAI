const { buildSync } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const temporaryRoot = path.resolve(tmpdir());
const profile = mkdtempSync(path.join(temporaryRoot, 'tabinet-browser-check-'));
const output = path.join(profile, 'browser-core-check.cjs');
buildSync({ entryPoints: ['scripts/browser-core-check.ts'], bundle: true, platform: 'node', target: 'node18', external: ['electron'], outfile: output, logLevel: 'warning' });
const env = { ...process.env, TABINET_PROFILE: profile };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [output], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => {
  const resolved = path.resolve(profile);
  if (path.dirname(resolved) === temporaryRoot && path.basename(resolved).startsWith('tabinet-browser-check-')) rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  process.exit(code ?? 1);
});
