const { buildSync } = require('esbuild');
const { spawnSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, realpathSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const temp = realpathSync(os.tmpdir());
const profile = mkdtempSync(path.join(temp, 'tabinetai-local-tool-profile-'));
const output = path.resolve('dist-electron/creator-local-resume-smoke.cjs');
buildSync({ entryPoints: ['scripts/creator-local-resume-smoke.ts'], outfile: output,
  bundle: true, platform: 'node', target: 'node18', external: ['electron'], logLevel: 'warning' });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.VITE_DEV_SERVER_URL;
try {
  const electron = require('electron');
  const modes = process.argv.includes('--handoff') ? ['export', 'import'] : ['restart'];
  const inputProfile = path.join(profile, modes[0]);
  for (const mode of modes) {
    const userData = path.join(profile, mode);
    mkdirSync(userData);
    const child = spawnSync(electron, [output], {
      env: {
        ...env, TABINET_PROFILE: userData, TABINETAI_SMOKE_HANDOFF: mode === 'restart' ? '' : mode,
        TABINETAI_SMOKE_TRANSFER_FILE: path.join(profile, 'goal.tabinet-checkpoint'),
        TABINETAI_SMOKE_INPUT_PROFILE: inputProfile,
      },
      stdio: 'inherit', windowsHide: true, timeout: 60_000,
    });
    if (child.error) throw child.error;
    if (child.status !== 0) throw new Error('Creator Electron smoke failed in ' + mode + ' mode');
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  if (path.dirname(profile) === temp && path.basename(profile).startsWith('tabinetai-local-tool-profile-')) {
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}
