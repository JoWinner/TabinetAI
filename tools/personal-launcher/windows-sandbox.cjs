const { execFile, spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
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

async function stopOwnedSandbox(cli, id, run = execute) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Invalid Windows Sandbox session ID.');
  const options = { windowsHide: true, timeout: 30_000 };
  try {
    await run(cli, ['stop', '--id', id], options);
  } catch (error) {
    const { stdout } = await run(cli, ['list', '--raw'], options);
    if (JSON.stringify(JSON.parse(stdout)).toLowerCase().includes(id.toLowerCase())) throw error;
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

module.exports = { sandboxAvailable, sandboxConfiguration, openSandboxTrial, offlineSandboxConfiguration, stopOwnedSandbox };
