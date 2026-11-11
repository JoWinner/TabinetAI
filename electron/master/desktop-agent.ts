import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { ActionReceipt, PageObservation } from '../../src/master/types';
import type { DesktopAction, DesktopWindow } from './desktop';
import { DesktopActionError, desktopReceipt } from './desktop-outcome';

interface WindowRecord { id: string; title: string; app_name: string; pid: number; process_instance: string }
interface Node { role: string; name?: string; description?: string; native_id?: { value?: string }; ref_id?: string; states?: string[]; available_actions?: string[]; children?: Node[]; subtree_truncated?: boolean; children_count?: number }
interface Bound { window: string; ref: string; role: string; name: string; password: boolean; identity: string }
interface Envelope { ok: boolean; data?: any; error?: { code?: string; disposition?: { delivery?: string } } }

/** An explicitly pinned native executable; never searches PATH or downloads code. */
export class AgentDesktopAdapter {
  private namespace = `tabinet-${randomUUID()}`;
  private windowsById = new Map<string, WindowRecord>();
  private controls = new Map<string, Bound>();
  private children = new Set<ReturnType<typeof spawn>>();
  constructor(private executable: string, private digest: string, private launch: typeof spawn = spawn) {
    if (!path.isAbsolute(executable) || !/^[a-f0-9]{64}$/i.test(digest)) throw new DesktopActionError('Configure an absolute agent-desktop executable and its SHA-256 digest.');
  }
  private verifyBinary(): void {
    try {
      if (!statSync(this.executable).isFile() || createHash('sha256').update(readFileSync(this.executable)).digest('hex') !== this.digest.toLowerCase()) throw Error();
    } catch { throw new DesktopActionError('The configured agent-desktop executable is missing or does not match its pinned SHA-256 digest.'); }
  }
  private run(args: string[], signal?: AbortSignal, mutation = false): Promise<Envelope> {
    signal?.throwIfAborted(); this.verifyBinary();
    return new Promise((resolve, reject) => {
      let output = '', settled = false, started = false;
      const child = this.launch(this.executable, ['--session', this.namespace, ...args], { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      this.children.add(child);
      const finish = (error?: Error, result?: Envelope) => {
        if (settled) return; settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); this.children.delete(child);
        if (error) { child.kill(); reject(error); } else resolve(result!);
      };
      const abort = () => finish(new DesktopActionError('Desktop action cancelled. Inspect the application before continuing.', mutation && started));
      const timer = setTimeout(() => finish(new DesktopActionError('The desktop application did not respond. Inspect it before continuing.', mutation && started)), 20_000);
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
      child.on('spawn', () => { started = true; });
      child.on('error', () => finish(new DesktopActionError('The configured agent-desktop executable could not start.')));
      child.stdout!.setEncoding('utf8'); child.stdout!.on('data', (chunk: string) => {
        output += chunk; if (output.length > 4 * 1024 * 1024) finish(new DesktopActionError('The desktop observation exceeded its output budget.', mutation && started));
      });
      child.stderr!.resume();
      child.on('close', () => {
        if (settled) return;
        try {
          const envelope = JSON.parse(output) as Envelope;
          if (typeof envelope.ok !== 'boolean') throw Error();
          if (!envelope.ok) {
            const code = /^[A-Z_]+$/.test(envelope.error?.code || '') ? envelope.error!.code : 'ACTION_FAILED';
            return finish(new DesktopActionError(`Desktop operation refused (${code}). Inspect the selected window before continuing.`, mutation && envelope.error?.disposition?.delivery !== 'not_delivered'));
          }
          finish(undefined, envelope);
        } catch { finish(new DesktopActionError('The desktop adapter returned an invalid response. Inspect the application before continuing.', mutation && started)); }
      });
    });
  }
  async windows(): Promise<DesktopWindow[]> {
    const { data } = await this.run(['list-windows']);
    if (!Array.isArray(data)) throw new DesktopActionError('The desktop adapter returned an invalid window inventory.');
    const result: DesktopWindow[] = [];
    for (const candidate of data) {
      if (!candidate || typeof candidate.id !== 'string' || !candidate.id || typeof candidate.app_name !== 'string' || typeof candidate.title !== 'string' || !Number.isInteger(candidate.pid) || typeof candidate.process_instance !== 'string' || !candidate.process_instance) continue;
      let id = [...this.windowsById].find(([, old]) => old.id === candidate.id && old.pid === candidate.pid && old.process_instance === candidate.process_instance)?.[0];
      if (!id) id = `agent-desktop:${randomUUID()}`;
      this.windowsById.set(id, candidate); result.push({ id, title: candidate.title.slice(0, 240), application: candidate.app_name.slice(0, 120) });
    }
    return result;
  }
  private async window(id: string, signal: AbortSignal): Promise<WindowRecord> {
    const saved = this.windowsById.get(id);
    if (!saved) throw new DesktopActionError('The selected desktop window is stale. Choose it again.');
    const { data } = await this.run(['list-windows', '--app', saved.app_name], signal);
    if (!Array.isArray(data) || !data.some(w => w.id === saved.id && w.pid === saved.pid && w.process_instance === saved.process_instance)) throw new DesktopActionError('The selected desktop window changed or closed. Choose it again.');
    return saved;
  }
  async observe(id: string, signal: AbortSignal): Promise<PageObservation> {
    const window = await this.window(id, signal);
    const { data } = await this.run(['snapshot', '--app', window.app_name, '--window-id', window.id, '--max-depth', '18', '--timeout-ms', '10000', '--compact'], signal);
    if (!data || data.window?.id !== window.id || !data.tree || typeof data.complete !== 'boolean') throw new DesktopActionError('The desktop observation did not identify the selected window.');
    const controls: PageObservation['controls'] = [], facts: PageObservation['facts'] = [], reasons = new Set<string>(); let textLength = 0;
    if (!data.complete) reasons.add('The native observation reached its deadline.');
    if (data.identity_unproven) reasons.add('The adapter could not prove whole-window control identity.');
    const visit = (node: Node) => {
      if (node.subtree_truncated || node.children_count) reasons.add('Some native descendants were omitted.');
      const password = node.states?.includes('secure') || false;
      const editable = password || ['textfield', 'combobox'].includes(node.role);
      const name = password ? 'Password field' : editable ? node.native_id?.value || '' : node.name || node.description || '';
      let selector = '';
      if (node.ref_id && /^@[^\s:]+:e\d+$/.test(node.ref_id)) {
        selector = `tabinet-uia:agent-${randomUUID()}`;
        const bound: Bound = { window: id, ref: node.ref_id, role: node.role, name: name.slice(0, 240), password, identity: randomUUID() };
        this.controls.set(selector, bound);
        if (node.available_actions?.length && controls.length < 500) controls.push({ tag: 'native', role: node.role === 'textfield' ? 'textbox' : node.role, name: bound.name, selector, href: '', inputType: password ? 'password' : editable ? 'text' : node.available_actions.includes('Scroll') ? 'scrollable' : '' });
        else if (node.available_actions?.length) reasons.add('The native control presentation was truncated.');
      }
      if (!editable && node.name && ['text', 'statictext', 'heading', 'label'].includes(node.role)) {
        if (facts.length < 200 && textLength < 14000) {
          const text = node.name.slice(0, 2000);
          if (!selector) {
            selector = [...this.controls].find(([, entry]) => entry.window === id && !entry.ref && entry.role === node.role && entry.name === text)?.[0] || `tabinet-uia:fact-${randomUUID()}`;
            this.controls.set(selector, { window: id, ref: '', role: node.role, name: text, password: false, identity: selector });
          }
          facts.push({ selector, text }); textLength += text.length;
        }
        else reasons.add('The native text presentation was truncated.');
      }
      if (!editable) for (const child of node.children || []) visit(child);
    };
    visit(data.tree);
    while (this.controls.size > 10000) this.controls.delete(this.controls.keys().next().value!);
    return { url: `tabinet-desktop://window/${encodeURIComponent(id)}`, title: window.title, text: facts.map(f => f.text).join('\n'), controls, facts, completeness: { complete: reasons.size === 0, scope: 'desktop', reasons: [...reasons], controlsObserved: controls.length } };
  }
  async identity(id: string, target: string, signal: AbortSignal): Promise<{ identity: string; name: string; password: boolean }> {
    await this.window(id, signal);
    const bound = this.controls.get(target);
    if (!bound || bound.window !== id) throw new DesktopActionError('The observed desktop control is stale or belongs to another window.');
    if (!bound.ref) throw new DesktopActionError('Read-only desktop text cannot receive an action. Choose an observed control.');
    const { data } = await this.run(['get', bound.ref, '--property', 'states'], signal);
    if (!Array.isArray(data?.value) || data.value.some((s: string) => ['hidden', 'offscreen', 'disabled'].includes(s))) throw new DesktopActionError('The observed desktop control is unavailable.');
    return { identity: bound.identity, name: bound.name, password: bound.password };
  }
  async perform(id: string, action: DesktopAction, expected: string, signal: AbortSignal): Promise<ActionReceipt> {
    const started = new Date().toISOString();
    try {
      const identity = await this.identity(id, action.target, signal), bound = this.controls.get(action.target)!;
      if (identity.identity !== expected) throw new DesktopActionError('The desktop control identity changed. Inspect it again.');
      if (identity.password) throw new DesktopActionError('Password fields require manual input.');
      if (!bound.ref) throw new DesktopActionError('Read-only desktop text cannot receive an action. Choose an observed control.');
      const args = action.type === 'type' ? ['set-value', '--', bound.ref, action.text || ''] : action.type === 'select' ? ['select', '--', bound.ref, action.value || ''] : action.type === 'scroll' ? ['scroll', '--direction', action.direction || 'down', '--', bound.ref] : ['click', '--', bound.ref];
      const { data } = await this.run(args, signal, true);
      const reported = data?.disposition?.delivery;
      const delivery = ['delivered_verified', 'delivered_unverified', 'not_delivered'].includes(reported) ? reported as ActionReceipt['delivery'] : 'delivery_uncertain';
      return desktopReceipt(action.type, id, action.target, started, delivery, delivery === 'delivered_verified' && action.type === 'type' ? 'element_value' : delivery === 'delivered_unverified' || delivery === 'delivered_verified' ? 'input_dispatch' : 'none');
    } catch (error) {
      const failure = error instanceof DesktopActionError ? error : new DesktopActionError('Desktop operation failed. Inspect the application before continuing.');
      failure.receipt = desktopReceipt(action.type, id, action.target, started, failure.mayHaveRun ? 'delivery_uncertain' : 'not_delivered', 'none', failure.message); throw failure;
    }
  }
  dispose(): void { for (const child of this.children) child.kill(); this.children.clear(); this.windowsById.clear(); this.controls.clear(); }
}
