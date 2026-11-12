const { buildSync } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, realpathSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const temp = realpathSync(os.tmpdir());
const profile = mkdtempSync(path.join(temp, 'tabinetai-local-tool-profile-'));
const output = path.resolve('dist-electron/creator-local-resume-smoke.cjs');
buildSync({ entryPoints: ['scripts/creator-local-resume-smoke.ts'], outfile: output,
  bundle: true, platform: 'node', target: 'node18', external: ['electron'], logLevel: 'warning' });
const env = { ...process.env, TABINET_PROFILE: profile };
delete env.ELECTRON_RUN_AS_NODE;
delete env.VITE_DEV_SERVER_URL;
const child = spawn(require('electron'), [output], { env, stdio: 'inherit', windowsHide: true });
child.on('error', (error) => { console.error(error); process.exitCode = 1; });
child.on('close', (code) => {
  if (path.dirname(profile) === temp && path.basename(profile).startsWith('tabinetai-local-tool-profile-')) {
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
  process.exitCode = code ?? 1;
});
