import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ActionReceipt, PageObservation } from '../../src/master/types';
import { desktopNative } from './desktop-native';
import { AgentDesktopAdapter } from './desktop-agent';
import { DesktopActionError, desktopReceipt } from './desktop-outcome';

export interface DesktopWindow { id: string; title: string; application: string }
export interface DesktopAction { type: 'click' | 'type' | 'select' | 'scroll'; target: string; text?: string; value?: string; direction?: 'up' | 'down' }
interface Pending { resolve(value: unknown): void; reject(error: Error): void; cleanup(): void; mutation: boolean }
interface Session { child: ChildProcessWithoutNullStreams; directory: string; pending: Map<string, Pending>; output: string; error: string }
let current: Session | undefined;
let external: AgentDesktopAdapter | undefined;
function adapter(): AgentDesktopAdapter | undefined {
  if (external) return external;
  const executable = process.env.TABINET_AGENT_DESKTOP_BIN;
  const digest = process.env.TABINET_AGENT_DESKTOP_SHA256;
  if (!executable && !digest) return undefined;
  external = new AgentDesktopAdapter(executable || '', digest || '');
  return external;
}

function close(session: Session, message: string) {
  if (current === session) current = undefined;
  session.child.kill();
  for (const pending of session.pending.values()) { pending.cleanup(); pending.reject(new DesktopActionError(message, pending.mutation)); }
  session.pending.clear();
  // The helper reads its fixed source at startup. No app or user files are removed.
  const resolved = path.resolve(session.directory);
  if (path.dirname(resolved) === path.resolve(tmpdir()) && path.basename(resolved).startsWith('tabinet-desktop-')) {
    try { rmSync(resolved, { recursive: true, force: true }); } catch { /* Process may still hold the script until exit. */ }
  }
}

function session(): Session {
  if (process.platform !== 'win32') throw Error('Desktop application automation currently requires Windows.');
  if (current) return current;
  const directory = mkdtempSync(path.join(tmpdir(), 'tabinet-desktop-'));
  const file = path.join(directory, 'native.ps1');
  writeFileSync(file, desktopNative, 'utf8');
  // shell:false and fixed arguments; all observed/action parameters go through JSON stdin.
  const child = spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Mta', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true, shell: false, stdio: 'pipe' });
  const state: Session = { child, directory, pending: new Map(), output: '', error: '' };
  current = state;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    state.output += chunk;
    if (state.output.length > 1_048_576) return close(state, 'The desktop observation exceeded its bounded output limit.');
    let newline: number;
    while ((newline = state.output.indexOf('\n')) >= 0) {
      const line = state.output.slice(0, newline).trim();
      state.output = state.output.slice(newline + 1);
      if (!line) continue;
      try {
        const reply = JSON.parse(line) as { id: string; result?: unknown; error?: string; mayHaveRun?: boolean };
        const pending = state.pending.get(reply.id);
        if (!pending) continue;
        state.pending.delete(reply.id); pending.cleanup();
        if (reply.error) pending.reject(new DesktopActionError(reply.error, reply.mayHaveRun === true)); else pending.resolve(reply.result);
      } catch { close(state, 'The native desktop helper returned an invalid response.'); return; }
    }
  });
  child.stderr.on('data', chunk => { state.error = (state.error + String(chunk)).slice(-2500); });
  child.on('error', () => close(state, 'The native desktop helper could not start.'));
  child.on('exit', () => close(state, 'The native desktop session ended. Select its window again.'));
  child.stdin.on('error', () => close(state, 'The native desktop session ended. Select the window again.'));
  return state;
}

function request<T>(operation: string, parameters: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) return Promise.reject(Error('Desktop action cancelled.'));
  let state: Session;
  try { state = session(); } catch (error) { return Promise.reject(error); }
  if (state.pending.size >= 8) return Promise.reject(Error('Too many desktop operations are waiting.'));
  const id = randomUUID();
  return new Promise<T>((resolve, reject) => {
    // UIA providers can hang inside foreign processes. Kill the isolated helper on
    // cancellation/timeout; retired window and control tokens cannot silently rebind.
    const abort = () => close(state, 'Desktop action cancelled. Select the desktop window again before continuing.');
    const timer = setTimeout(() => close(state, 'The desktop application did not respond in time. Select its window again.'), 20_000);
    state.pending.set(id, { resolve: value => resolve(value as T), reject, mutation: operation === 'perform', cleanup: () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); } });
    signal?.addEventListener('abort', abort, { once: true });
    state.child.stdin.write(JSON.stringify({ ...parameters, id, operation }) + '\n');
  });
}

/** IDs come only from manually selected windows; no name-based or model-chosen lookup. */
export function windows(): Promise<DesktopWindow[]> { try { return adapter()?.windows() ?? request('windows', {}); } catch (error) { return Promise.reject(error); } }
export function observe(id: string, signal: AbortSignal): Promise<PageObservation> { try { return adapter()?.observe(id, signal) ?? request('observe', { window: id }, signal); } catch (error) { return Promise.reject(error); } }
export function identity(id: string, target: string, signal: AbortSignal): Promise<{ identity: string; name: string; password: boolean }> { try { return adapter()?.identity(id, target, signal) ?? request('identity', { window: id, target }, signal); } catch (error) { return Promise.reject(error); } }
export async function perform(id: string, action: DesktopAction, expectedIdentity: string, signal: AbortSignal): Promise<ActionReceipt> {
  const started = new Date().toISOString();
  try {
  if (!action || !['click', 'type', 'select', 'scroll'].includes(action.type) || typeof action.target !== 'string' || !action.target.startsWith('tabinet-uia:')) throw new DesktopActionError('Use an exact observed desktop control and a supported native action.');
  if ((action.text?.length || 0) > 12000 || (action.value?.length || 0) > 1000) throw new DesktopActionError('The desktop action input is too long.');
  if (action.type === 'scroll' && action.direction !== undefined && !['up', 'down'].includes(action.direction)) throw new DesktopActionError('Unsupported desktop scroll direction.');
  const selected = adapter();
  if (selected) return await selected.perform(id, action, expectedIdentity, signal);
  const result = await request<{ delivery?: ActionReceipt['delivery']; scope?: ActionReceipt['verification']['scope'] }>('perform', { window: id, type: action.type, target: action.target, text: action.text, value: action.value, direction: action.direction, expectedIdentity }, signal);
  return desktopReceipt(action.type, id, action.target, started, result?.delivery || 'delivered_unverified', result?.scope || 'input_dispatch');
  } catch (error) {
    const failure = error instanceof DesktopActionError ? error : new DesktopActionError(error instanceof Error ? error.message : 'Desktop action failed.');
    failure.receipt ??= desktopReceipt(action?.type || 'unknown', id, action?.target || '', started, failure.mayHaveRun ? 'delivery_uncertain' : 'not_delivered', 'none', failure.message);
    throw failure;
  }
}
export function disposeDesktop(): void { if (current) close(current, 'The native desktop session ended.'); external?.dispose(); external = undefined; }
