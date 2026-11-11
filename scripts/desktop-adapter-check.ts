import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { AgentDesktopAdapter } from '../electron/master/desktop-agent';

async function main() {
  const digest = createHash('sha256').update(readFileSync(process.execPath)).digest('hex');
  const window = { id: 'w-42', title: 'Owned fixture', app_name: 'fixture', pid: 42, process_instance: 'generation-1' };
  let mode = 'normal', calls: string[][] = [], mutations = 0;
  const launch = ((_file: string, argv: string[], options: { shell: boolean; windowsHide: boolean }) => {
    assert.equal(options.shell, false); assert.equal(options.windowsHide, true); assert.ok(!argv.slice(0, argv.indexOf('--') < 0 ? undefined : argv.indexOf('--')).includes('--headed'));
    calls.push(argv); const child: any = new EventEmitter(); child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.kill = () => { child.stdout.end(); child.stderr.end(); child.emit('close'); return true; };
    setImmediate(() => {
      child.emit('spawn'); const args = argv.slice(2), command = args[0];
      if (mode === 'hang' && command === 'click') { mutations++; return; }
      let reply: any = { ok: true, data: {} };
      if (command === 'list-windows') reply.data = mode === 'recycled' ? [{ ...window, process_instance: 'generation-2' }] : [window];
      if (command === 'snapshot') reply.data = { window: { id: window.id }, complete: false, tree: { role: 'window', children: [{ role: 'button', name: 'Apply', ref_id: '@snapshot:e1', available_actions: ['Click'] }, { role: 'textfield', name: 'PRIVATE_EDIT_VALUE', value: 'SECRET', native_id: { value: 'field' }, ref_id: '@snapshot:e2', available_actions: ['SetValue'] }, { role: 'text', name: 'Saved confirmation' }] } };
      if (command === 'get') reply.data = { value: [] };
      if (command === 'set-value' || command === 'click') {
        mutations++; if (mode === 'uncertain') reply = { ok: false, error: { code: 'TIMEOUT', message: 'PRIVATE_ERROR_DATA', disposition: { delivery: 'delivery_uncertain' } } };
        else reply.data = mode === 'missing-disposition' ? {} : { disposition: { delivery: command === 'set-value' ? 'delivered_verified' : 'delivered_unverified' } };
      }
      child.stdout.end(JSON.stringify(reply)); child.stderr.end(); child.emit('close');
    }); return child;
  }) as any;
  const adapter = new AgentDesktopAdapter(process.execPath, digest, launch), signal = new AbortController().signal;
  const selected = (await adapter.windows())[0]; assert.ok(selected);
  const page = await adapter.observe(selected.id, signal); assert.equal(page.completeness?.complete, false); assert.ok(!JSON.stringify(page).includes('PRIVATE_EDIT_VALUE')); assert.ok(!JSON.stringify(page).includes('SECRET'));
  const field = page.controls.find(c => c.name === 'field')!, button = page.controls.find(c => c.name === 'Apply')!;
  const fact = page.facts.find(f => f.text === 'Saved confirmation')!; assert.ok(fact.selector); assert.equal((await adapter.observe(selected.id, signal)).facts.find(f => f.text === fact.text)?.selector, fact.selector, 'Read-only no-ref facts must retain selectors across re-observation.');
  const fieldIdentity = await adapter.identity(selected.id, field.selector, signal);
  const typed = await adapter.perform(selected.id, { type: 'type', target: field.selector, text: '--headed' }, fieldIdentity.identity, signal);
  assert.equal(typed.delivery, 'delivered_verified'); assert.equal(typed.verification.scope, 'element_value'); assert.equal(typed.verification.applicationCommit, 'not_verified');
  const argv = calls.find(args => args[2] === 'set-value')!; assert.deepEqual(argv.slice(2), ['set-value', '--', '@snapshot:e2', '--headed']);
  mode = 'recycled'; const before = mutations; await assert.rejects(adapter.perform(selected.id, { type: 'click', target: button.selector }, 'wrong', signal), (e: any) => e.receipt.delivery === 'not_delivered'); assert.equal(mutations, before);
  mode = 'normal'; const identity = await adapter.identity(selected.id, button.selector, signal); mode = 'uncertain';
  await assert.rejects(adapter.perform(selected.id, { type: 'click', target: button.selector }, identity.identity, signal), (e: any) => e.mayHaveRun && e.receipt.retry === 'unsafe' && !e.message.includes('PRIVATE_ERROR_DATA'));
  const uncertain = mutations; assert.equal(uncertain, before + 1, 'Uncertain mutation must never be replayed.');
  mode = 'missing-disposition'; const missing = await adapter.perform(selected.id, { type: 'click', target: button.selector }, identity.identity, signal); assert.equal(missing.delivery, 'delivery_uncertain'); assert.equal(missing.verification.scope, 'none');
  mode = 'hang'; const controller = new AbortController(); const pending = adapter.perform(selected.id, { type: 'click', target: button.selector }, identity.identity, controller.signal);
  const expected = mutations + 1; while (mutations < expected) await new Promise(r => setTimeout(r, 1));
  controller.abort(); await assert.rejects(pending, (e: any) => e.mayHaveRun && e.receipt.retry === 'unsafe');
  const invalid = new AgentDesktopAdapter(process.execPath, '0'.repeat(64), launch); const count = calls.length; await assert.rejects(invalid.windows(), /pinned SHA-256/); assert.equal(calls.length, count);
  adapter.dispose(); console.log('Desktop sidecar check passed: pinning, exact window generation, private values, partial observations, argv isolation, uncertain delivery/no replay, and cancellation.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
