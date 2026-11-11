const { buildSync } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const root = path.resolve(tmpdir());
const profile = mkdtempSync(path.join(root, 'tabinet-expanded-tabs-'));
for (const [entry, output] of [['scripts/expanded-tabs-check.ts', 'check.cjs'], ['electron/preload.ts', 'preload.cjs']]) {
  buildSync({ entryPoints: [entry], bundle: true, platform: 'node', target: 'node18', external: ['electron'], outfile: path.join(profile, output), logLevel: 'warning' });
}
buildSync({ entryPoints: ['scripts/expanded-selection-fixture.tsx'], bundle: true, platform: 'browser', target: 'chrome116', outfile: path.join(profile, 'selection-fixture.js'), logLevel: 'warning' });
writeFileSync(path.join(profile, 'selection-fixture.html'), '<!doctype html><div id="fixture"></div><script src="selection-fixture.js"></script>');
const env = { ...process.env, TABINET_PROFILE: profile }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(profile, 'check.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => {
  if (path.dirname(path.resolve(profile)) === root && path.basename(profile).startsWith('tabinet-expanded-tabs-')) rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  process.exit(code ?? 1);
});
