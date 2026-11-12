import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const checkpointSizeLimit = 16 * 1024 * 1024;

function powershell(): string | undefined {
  const root = process.env.SystemRoot;
  if (process.platform === 'win32' && root) {
    return path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  }
}

export function checkpointProtectionAvailable(): boolean {
  const executable = powershell();
  return !!executable && existsSync(executable);
}

export function protectCheckpoint(bytes: Buffer, operation: 'Protect' | 'Unprotect'): Promise<Buffer> {
  return protectWithWindowsAccount(bytes, operation, 'goal checkpoint');
}

export function protectWithWindowsAccount(
  bytes: Buffer, operation: 'Protect' | 'Unprotect', purpose: 'goal checkpoint' | 'Creator enrollment',
): Promise<Buffer> {
  const executable = powershell();
  if (!executable || bytes.length > checkpointSizeLimit) {
    throw new Error('Windows account encryption is unavailable for this data.');
  }
  const entropy = purpose === 'Creator enrollment' ? 'TabinetAI Creator enrollment v1' : 'TabinetAI goal checkpoint v1';
  // Use the Windows account key independently of Chromium's profile key.
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$buffer = New-Object IO.MemoryStream',
    '[Console]::OpenStandardInput().CopyTo($buffer)',
    "$context = [Text.Encoding]::UTF8.GetBytes('" + entropy + "')",
    '$bytes = [Security.Cryptography.ProtectedData]::' + operation
      + '($buffer.ToArray(), $context, [Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::OpenStandardOutput().Write($bytes, 0, $bytes.Length)',
  ].join('\n');
  return new Promise((resolve, reject) => {
    const child = execFile(executable, [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand',
      Buffer.from(script, 'utf16le').toString('base64'),
    ], { windowsHide: true, timeout: 20_000, maxBuffer: checkpointSizeLimit, encoding: 'buffer' },
    (error, output) => {
      if (error || !output.length) reject(new Error('Windows could not ' + operation.toLowerCase() + ' this data for the current account.'));
      else resolve(output);
    });
    child.stdin?.on('error', (error) => reject(error));
    child.stdin?.end(bytes);
  });
}
