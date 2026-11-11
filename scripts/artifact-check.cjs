const assert = require('node:assert/strict');
const { build } = require('esbuild');
const { mkdtempSync, rmSync, existsSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
assert.ok(existsSync(path.resolve('electron/master/artifacts.ts')), 'ArtifactStore file generation engine exists');
const profile = mkdtempSync(path.join(tmpdir(), 'tabinet-artifact-check-'));
(async () => { try {
  const outfile = path.join(profile, 'check.cjs');
  await build({ entryPoints: ['scripts/artifact-check.ts'], bundle: true, platform: 'node', target: 'node18', outfile, logLevel: 'warning',
    plugins: [{ name: 'stored-key', setup(build) {
      build.onResolve({ filter: /mission\/store$/ }, () => ({ path: 'stored-key', namespace: 'check' }));
      build.onLoad({ filter: /.*/, namespace: 'check' }, () => ({ contents: 'export const readApiKey = () => "saved-test-key";', loader: 'js' }));
    }}],
  });
  await require(outfile).run(profile);
} finally { rmSync(profile, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
