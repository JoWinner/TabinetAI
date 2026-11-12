const { spawn, execFile } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { constants } = require('node:fs');
const { copyFile, lstat, mkdir, mkdtemp, readFile, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { archiveDigest } = require('./staging.cjs');

const execute = promisify(execFile);
const system = (name) => path.join(process.env.SystemRoot, 'System32', name);

function childEnvironment(profile) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(ALLUSERSPROFILE|APPDATA|COMMONPROGRAMFILES(\(X86\)|W6432)?|COMPUTERNAME|COMSPEC|HOMEDRIVE|HOMEPATH|LOCALAPPDATA|NUMBER_OF_PROCESSORS|OS|PATH|PATHEXT|PROCESSOR_ARCHITECTURE|PROGRAMDATA|PROGRAMFILES(\(X86\)|W6432)?|PUBLIC|SYSTEMDRIVE|SYSTEMROOT|TEMP|TMP|USERDOMAIN|USERNAME|USERPROFILE|WINDIR)$/i.test(key)));
  return { ...env, TABINET_PROFILE: profile, TABINETAI_MANAGED_INSTANCE: '1' };
}

async function runBuild({ archive, build, profile }, run) {
  if (process.platform !== 'win32' || !process.env.SystemRoot) throw new Error('The personal launcher requires Windows');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'tabinetai-boot-'));
  try {
    const copy = path.join(directory, 'package.zip');
    await copyFile(archive, copy, constants.COPYFILE_EXCL);
    if (await archiveDigest(copy) !== build.digest) throw new Error('The launch package digest does not match');
    const destination = path.join(directory, 'app');
    await mkdir(destination);
    const isolatedProfile = profile ?? path.join(directory, 'profile');
    await mkdir(isolatedProfile, { recursive: true });
    const env = childEnvironment(isolatedProfile);
    const script = await readFile(path.join(__dirname, 'expand.ps1'), 'utf8');
    await execute(system('WindowsPowerShell/v1.0/powershell.exe'), [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64'),
    ], {
      env: { ...env, TABINETAI_EXTRACT_ARCHIVE: copy, TABINETAI_EXTRACT_DESTINATION: destination },
      windowsHide: true, timeout: 180_000,
    });
    const executable = path.join(destination, 'TabinetAI.exe');
    if (!(await lstat(executable)).isFile()) throw new Error('The personal package does not contain TabinetAI.exe');
    return await run(executable, { cwd: destination, env }, directory);
  } finally {
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
}

function waitForExit(child) {
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code));
  });
}

function probeWindowsBuild(context) {
  return runBuild(context, async (executable, options, directory) => {
    const file = path.join(directory, 'ready');
    const nonce = randomBytes(32).toString('hex');
    const child = spawn(executable, [], {
      ...options, stdio: 'ignore', windowsHide: true,
      env: { ...options.env, TABINETAI_BOOT_PROBE_FILE: file, TABINETAI_BOOT_PROBE_NONCE: nonce },
    });
    const timeout = setTimeout(() => {
      if (child.pid) {
        void execute(system('taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], {
          windowsHide: true, env: options.env,
        }).catch(() => child.kill());
      }
    }, 45_000);
    try {
      return await waitForExit(child) === 0 && await readFile(file, 'utf8').catch(() => '') === nonce;
    } finally {
      clearTimeout(timeout);
    }
  });
}

function openWindowsBuild(context) {
  return runBuild(context, async (executable, options) => {
    const code = await waitForExit(spawn(executable, [], { ...options, stdio: 'ignore' }));
    if (code !== 0) throw new Error('The personal version exited unexpectedly');
  });
}

module.exports = { probeWindowsBuild, openWindowsBuild };
