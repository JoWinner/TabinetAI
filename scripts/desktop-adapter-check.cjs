const { buildSync } = require('esbuild');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const directory = mkdtempSync(path.join(tmpdir(), 'tabinet-desktop-adapter-check-'));
const output = path.join(directory, 'check.cjs');
buildSync({ entryPoints: ['scripts/desktop-adapter-check.ts'], bundle: true, platform: 'node', target: 'node18', outfile: output, logLevel: 'warning' });
require(output);
process.on('exit', () => rmSync(directory, { recursive: true, force: true }));
