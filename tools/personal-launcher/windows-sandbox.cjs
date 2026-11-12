const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { mkdtemp, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { sha256Pattern } = require('../../shared/creator/manifest.cjs');

const xml = (value) => value.replace(/[<>&"']/g, (character) =>
  ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[character]);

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
  return [
    '<Configuration>',
    '  <VGpu>Disable</VGpu>',
    '  <Networking>Disable</Networking>',
    '  <ClipboardRedirection>Disable</ClipboardRedirection>',
    '  <PrinterRedirection>Disable</PrinterRedirection>',
    '  <AudioInput>Disable</AudioInput>',
    '  <VideoInput>Disable</VideoInput>',
    '  <ProtectedClient>Enable</ProtectedClient>',
    '  <MappedFolders><MappedFolder>',
    '    <HostFolder>' + xml(directory) + '</HostFolder>',
    '    <SandboxFolder>' + xml(guest) + '</SandboxFolder>',
    '    <ReadOnly>true</ReadOnly>',
    '  </MappedFolder></MappedFolders>',
    '  <LogonCommand><Command>' + xml(command) + '</Command></LogonCommand>',
    '</Configuration>',
  ].join('\n');
}

function sandboxExecutable() {
  if (process.platform !== 'win32' || !process.env.SystemRoot) return undefined;
  const executable = path.join(process.env.SystemRoot, 'System32', 'WindowsSandbox.exe');
  return existsSync(executable) ? executable : undefined;
}

function sandboxAvailable() {
  return !!sandboxExecutable();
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

module.exports = { sandboxAvailable, sandboxConfiguration, openSandboxTrial };
