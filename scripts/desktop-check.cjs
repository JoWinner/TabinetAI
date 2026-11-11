const { buildSync } = require('esbuild');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const directory = mkdtempSync(path.join(tmpdir(), 'tabinet-desktop-check-'));
try {
  const output = path.join(directory, 'check.cjs');
  buildSync({ entryPoints: ['scripts/desktop-check.ts'], bundle: true, platform: 'node', target: 'node18', outfile: output, logLevel: 'warning' });
  require(output);
} finally {
  const resolved = path.resolve(directory);
  if (path.dirname(resolved) === path.resolve(tmpdir()) && path.basename(resolved).startsWith('tabinet-desktop-check-')) rmSync(resolved, { recursive: true, force: true });
}
