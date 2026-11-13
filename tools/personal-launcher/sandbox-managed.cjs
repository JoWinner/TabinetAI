const { execFile } = require('node:child_process');
const { constants, createPublicKey, publicEncrypt, randomBytes, randomUUID } = require('node:crypto');
const { copyFile, lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { promisify } = require('node:util');
const { archiveDigest } = require('./staging.cjs');
const { offlineSandboxConfiguration, sandboxCliAvailable, stopOwnedSandbox, querySandboxSession } = require('./windows-sandbox.cjs');
const { atomicWrite } = require('../../services/creator-build/jobs.cjs');

const execute = promisify(execFile);
const source = 'C:\\TabinetBuildInput';
const profileFolder = 'C:\\TabinetPersonalProfile';
const result = 'C:\\TabinetLaunchResult';

function createSandboxLauncher({ sandboxCli, root }) {
  const available = () => sandboxCliAvailable(sandboxCli);
  const sessionFile = path.join(root, 'sandbox-session.json');
  const buildSessionFile = path.join(root, '..', 'sandbox-jobs', 'pending-build.json');
  let pending = Promise.resolve();
  let activity;

  async function readSession(file) {
    const session = await readFile(file, 'utf8').then(JSON.parse, error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (session && !/^[a-f0-9-]{36}$/.test(session.id)) throw new Error('The saved Windows Sandbox session is invalid.');
    return session;
  }

  async function querySession(personal) {
    try {
      const build = await readSession(buildSessionFile);
      return await querySandboxSession(sandboxCli, personal?.id, build?.id);
    } catch {
      return 'unknown';
    }
  }

  async function run({ build, archive, profile, handoff }, probe) {
    if (!available()) throw new Error('Windows Sandbox is required for personal builds.');
    let session = await readSession(sessionFile);
    const state = await querySession(session);
    if (session && !['personal', 'unknown'].includes(state)) {
      await rm(sessionFile, { force: true });
      session = undefined;
    }
    if (state === 'building') throw new Error('Creator is using Windows Sandbox to build an update. Try again when the build finishes.');
    if (state === 'other') throw new Error('Another Windows Sandbox session is open. Close it before opening a personal version.');
    const options = { windowsHide: true, timeout: 90_000 };
    if (session) {
      if (probe || handoff || session.buildId !== build.id) {
        throw new Error('Close the open personal version from Creator’s Yard before continuing.');
      }
      await execute(sandboxCli, ['connect', '--id', session.id], options);
      return true;
    }
    const directory = await mkdtemp(path.join(os.tmpdir(), 'tabinet-personal-'));
    const sandbox = randomUUID();
    const input = path.join(directory, 'input');
    const output = path.join(directory, 'output');
    const nonce = randomBytes(32).toString('hex');
    let requested = false;
    let keep = false;
    try {
      await mkdir(input);
      await mkdir(output);
      const copy = path.join(input, 'package.zip');
      await copyFile(archive, copy);
      if (await archiveDigest(copy) !== build.digest) throw new Error('The launch package digest does not match.');
      if (handoff) await writeFile(path.join(input, 'checkpoint.bin'), handoff.checkpoint, { flag: 'wx', mode: 0o600 });
      const command = guestCommand({ digest: build.digest, nonce, probe, handoff: !!handoff });
      const mappings = [
        { host: input, guest: source, readOnly: true },
        { host: output, guest: result, readOnly: false },
      ];
      if (!probe) mappings.push({ host: profile, guest: profileFolder, readOnly: false });
      requested = true;
      await execute(sandboxCli, ['start', '--id', sandbox, '--config', offlineSandboxConfiguration(mappings, command)], options);
      await execute(sandboxCli, ['connect', '--id', sandbox], options);
      const marker = path.join(output, 'ready');
      const deadline = Date.now() + 90_000;
      let keySent = false;
      while (Date.now() < deadline) {
        if (handoff && !keySent) keySent = await deliverKey(handoff.key, input, output);
        const value = await lstat(marker).then(info => info.isFile() && info.size <= 64 ? readFile(marker, 'utf8') : 'failed').catch(error => {
          if (['ENOENT', 'EBUSY', 'EPERM'].includes(error.code)) return '';
          throw error;
        });
        if (value === nonce) {
          if (!probe) {
            await mkdir(root, { recursive: true, mode: 0o700 });
            atomicWrite(sessionFile, JSON.stringify({ id: sandbox, buildId: build.id }));
            keep = true;
          }
          return true;
        }
        if (value === 'failed') break;
        await delay(500);
      }
      return false;
    } finally {
      if (requested && !keep) {
        await stopOwnedSandbox(sandboxCli, sandbox).catch(() => {});
      }
      await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 }).catch(() => {});
    }
  }

  function queue(task, state) {
    const operation = pending.then(async () => {
      activity = state;
      try { return await task(); }
      finally { activity = undefined; }
    });
    pending = operation.catch(() => {});
    return operation;
  }

  return {
    available,
    async status() {
      if (!available()) return { session: 'setup', isOpen: false };
      if (activity) return { session: activity, isOpen: false };
      const personal = await readSession(sessionFile);
      const session = await querySession(personal);
      return { session, isOpen: session === 'personal' || (session === 'unknown' && !!personal) };
    },
    probe: context => queue(() => run(context, true), 'checking'),
    async open(context) {
      if (!await queue(() => run(context, false), 'opening')) throw new Error('The selected build did not start in Windows Sandbox.');
    },
    close: () => queue(async () => {
      const session = await readSession(sessionFile);
      if (!session) return;
      await stopOwnedSandbox(sandboxCli, session.id);
      await rm(sessionFile, { force: true });
    }, 'closing'),
  };
}

async function deliverKey(key, input, output) {
  const file = path.join(output, 'public.json');
  let raw;
  try {
    const info = await lstat(file);
    if (!info.isFile() || info.size > 4096) throw new Error('Invalid Sandbox handoff key.');
    raw = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (['ENOENT', 'EBUSY', 'EPERM'].includes(error.code)) return false;
    throw error;
  }
  const modulus = Buffer.from(raw.n, 'base64');
  const exponent = Buffer.from(raw.e, 'base64');
  if (modulus.length !== 256 || !exponent.equals(Buffer.from([1, 0, 1]))) throw new Error('Invalid Sandbox handoff key.');
  const publicKey = createPublicKey({ format: 'jwk', key: {
    kty: 'RSA', n: modulus.toString('base64url'), e: exponent.toString('base64url'),
  } });
  const wrapped = publicEncrypt({ key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(key, 'hex'));
  const temporary = path.join(input, 'key.tmp');
  await writeFile(temporary, wrapped, { flag: 'wx' });
  await rename(temporary, path.join(input, 'key.bin'));
  return true;
}

function guestCommand({ digest, nonce, probe, handoff }) {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    `$marker = '${result}\\ready'`,
    'try {',
    `  $archive = '${source}\\package.zip'`,
    `  if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne '${digest}') { throw 'Archive digest mismatch.' }`,
    "  $application = Join-Path $env:TEMP ('TabinetAI-' + [guid]::NewGuid())",
    '  Expand-Archive -LiteralPath $archive -DestinationPath $application',
    "  $env:TABINETAI_MANAGED_INSTANCE = '1'",
    probe ? "  $env:TABINET_PROFILE = Join-Path $env:TEMP 'TabinetAI-probe'" : `  $env:TABINET_PROFILE = '${profileFolder}'`,
    "  $exe = Join-Path $application 'TabinetAI.exe'",
    ...(probe ? [
      "  $env:TABINETAI_BOOT_PROBE_FILE = Join-Path $env:TEMP 'TabinetAI-ready'",
      `  $env:TABINETAI_BOOT_PROBE_NONCE = '${nonce}'`,
      '  $process = Start-Process -FilePath $exe -WorkingDirectory $application -PassThru -Wait',
      '  if ($process.ExitCode -ne 0 -or (Get-Content -LiteralPath $env:TABINETAI_BOOT_PROBE_FILE -Raw) -ne $env:TABINETAI_BOOT_PROBE_NONCE) { throw "Readiness failed." }',
      `  '${nonce}' | Set-Content -LiteralPath $marker -NoNewline -Encoding ascii`,
    ] : [
      '  $env:TABINETAI_CREATOR_LAUNCH_FILE = $marker',
      `  $env:TABINETAI_CREATOR_LAUNCH_NONCE = '${nonce}'`,
      ...(handoff ? [
        '  $rsa = [Security.Cryptography.RSACng]::new(2048)',
        '  $public = $rsa.ExportParameters($false)',
        `  $publicFile = '${result}\\public.json'`,
        '  @{ n = [Convert]::ToBase64String($public.Modulus); e = [Convert]::ToBase64String($public.Exponent) } | ConvertTo-Json -Compress | Set-Content -LiteralPath ($publicFile + ".tmp") -Encoding ascii',
        '  Move-Item -LiteralPath ($publicFile + ".tmp") -Destination $publicFile',
        `  $wrapped = '${source}\\key.bin'`,
        '  $deadline = [DateTime]::UtcNow.AddSeconds(75)',
        '  while (!(Test-Path -LiteralPath $wrapped) -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 250 }',
        '  $key = $rsa.Decrypt([IO.File]::ReadAllBytes($wrapped), [Security.Cryptography.RSAEncryptionPadding]::OaepSHA256)',
        '  $env:TABINETAI_CREATOR_HANDOFF_KEY = [BitConverter]::ToString($key).Replace("-", "").ToLowerInvariant()',
        '  $rsa.Dispose()',
        `  $env:TABINETAI_CREATOR_HANDOFF_FILE = '${source}\\checkpoint.bin'`,
      ] : []),
      '  Start-Process -FilePath $exe -WorkingDirectory $application',
    ]),
    "} catch { 'failed' | Set-Content -LiteralPath $marker -NoNewline -Encoding ascii }",
  ].join('\n');
  return 'powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ' + Buffer.from(script, 'utf16le').toString('base64');
}

module.exports = { createSandboxLauncher };
