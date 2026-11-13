const { execFile, spawn } = require('node:child_process');
const { existsSync, lstatSync } = require('node:fs');
const { mkdtemp, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { sha256Pattern } = require('../../shared/creator/manifest.cjs');
const execute = promisify(execFile);

const xml = (value) => value.replace(/[<>&"']/g, (character) =>
  ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[character]);

function offlineSandboxConfiguration(mappings, command) {
  const folders = mappings.map(({ host, guest, readOnly }) => {
    if (!path.win32.isAbsolute(host) || !path.win32.isAbsolute(guest)) {
      throw new Error('Windows Sandbox folders must be absolute.');
    }
    return [
      '    <MappedFolder>',
      '      <HostFolder>' + xml(host) + '</HostFolder>',
      '      <SandboxFolder>' + xml(guest) + '</SandboxFolder>',
      '      <ReadOnly>' + (readOnly ? 'true' : 'false') + '</ReadOnly>',
      '    </MappedFolder>',
    ].join('\n');
  });
  return [
    '<Configuration>',
    '  <vGPU>Disable</vGPU>',
    '  <Networking>Disable</Networking>',
    '  <ClipboardRedirection>Disable</ClipboardRedirection>',
    '  <PrinterRedirection>Disable</PrinterRedirection>',
    '  <AudioInput>Disable</AudioInput>',
    '  <VideoInput>Disable</VideoInput>',
    '  <ProtectedClient>Enable</ProtectedClient>',
    '  <MappedFolders>',
    ...folders,
    '  </MappedFolders>',
    '  <LogonCommand><Command>' + xml(command) + '</Command></LogonCommand>',
    '</Configuration>',
  ].join('\n');
}

function sandboxConfiguration({ directory, digest }) {
  if (!path.win32.isAbsolute(directory) || !sha256Pattern.test(digest)) {
    throw new Error('Invalid staged build for Windows Sandbox.');
  }
  const guest = 'C:\\TabinetAITrial';
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "$archive = '" + guest + "\\package.zip'",
    "if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne '" + digest + "') { throw 'Archive verification failed.' }",
    "$appFolder = Join-Path $env:TEMP ('TabinetAI-' + [guid]::NewGuid())",
    'Expand-Archive -LiteralPath $archive -DestinationPath $appFolder',
    "$env:TABINET_PROFILE = Join-Path $env:TEMP ('TabinetAI-profile-' + [guid]::NewGuid())",
    "Start-Process -FilePath (Join-Path $appFolder 'TabinetAI.exe') -WorkingDirectory $appFolder",
  ].join('; ');
  const command = 'powershell.exe -NoLogo -NoProfile -NonInteractive -Command "& { ' + script + ' }"';
  return offlineSandboxConfiguration([{ host: directory, guest, readOnly: true }], command);
}

function sandboxExecutable() {
  if (process.platform !== 'win32' || !process.env.SystemRoot) return undefined;
  const executable = path.join(process.env.SystemRoot, 'System32', 'WindowsSandbox.exe');
  return existsSync(executable) ? executable : undefined;
}

function sandboxAvailable() {
  return !!sandboxExecutable();
}

function sandboxCliAvailable(cli) {
  // Windows app execution aliases must be inspected without following the reparse point.
  return process.platform === 'win32' && !!lstatSync(cli, { throwIfNoEntry: false });
}

function sandboxSessionStatus(stdout, personalId, buildId) {
  const inventory = JSON.parse(stdout);
  const entries = Array.isArray(inventory) ? inventory
    : inventory?.WindowsSandboxEnvironments ?? inventory?.sessions ?? inventory?.items;
  if (!Array.isArray(entries)) throw new Error('Windows returned an unfamiliar Sandbox session list.');
  const ids = new Set();
  for (const entry of entries) {
    const id = entry?.Id ?? entry?.id ?? entry?.ID;
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) {
      throw new Error('Windows returned an invalid Sandbox session ID.');
    }
    const state = entry.State ?? entry.state ?? entry.Status ?? entry.status;
    if (String(state).toLowerCase() !== 'stopped') ids.add(id.toLowerCase());
  }
  if (ids.has(personalId?.toLowerCase())) return 'personal';
  if (ids.has(buildId?.toLowerCase())) return 'building';
  return ids.size ? 'other' : 'closed';
}

async function querySandboxSession(cli, personalId, buildId) {
  const { stdout } = await execute(cli, ['list', '--raw'], { windowsHide: true, timeout: 4000 });
  return sandboxSessionStatus(stdout, personalId, buildId);
}

async function stopOwnedSandbox(cli, id, run = execute) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Invalid Windows Sandbox session ID.');
  const options = { windowsHide: true, timeout: 30_000 };
  try {
    await run(cli, ['stop', '--id', id], options);
  } catch (error) {
    const { stdout } = await run(cli, ['list', '--raw'], options);
    if (sandboxSessionStatus(stdout, id) === 'personal') throw error;
  }
}

async function openSandboxTrial(staged) {
  const executable = sandboxExecutable();
  if (!executable) throw new Error('Windows Sandbox is required to open a personal build.');
  const config = sandboxConfiguration(staged);
  const directory = await mkdtemp(path.join(os.tmpdir(), 'tabinetai-sandbox-'));
  const file = path.join(directory, 'TabinetAI-personal-trial.wsb');
  await writeFile(file, config, { flag: 'wx', mode: 0o600, flush: true });
  await new Promise((resolve, reject) => {
    const child = spawn(executable, [file], { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

module.exports = { sandboxAvailable, sandboxCliAvailable, sandboxConfiguration, openSandboxTrial, offlineSandboxConfiguration, stopOwnedSandbox,
  sandboxSessionStatus, querySandboxSession };
