import '../electron/profile';
import { app, BrowserWindow } from 'electron';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { registerMaster } from '../electron/master/runtime';
import { saveSettings } from '../electron/mission/store';
import { defaultLimits, defaultPolicy } from '../electron/master/policy';
import { observe, identity, perform, disposeDesktop } from '../electron/master/desktop';
import type { BrowserAction, MasterState, PageObservation } from '../src/master/types';
import { startDesktopFixture } from './desktop-fixture';

let owner: BrowserWindow;
let fixture: Awaited<ReturnType<typeof startDesktopFixture>> | undefined;
let providerCalls = 0;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const ui = (script: string) => owner.webContents.executeJavaScript(script);
const state = (): Promise<MasterState> => ui('window.master.state()');
const watchdog = setTimeout(() => { console.error('Desktop product check timed out'); fixture?.child.kill(); disposeDesktop(); app.exit(1); }, 90000);
const server = createServer(async (request, response) => {
  try {
    let body = ''; for await (const chunk of request) body += chunk;
    const envelope = JSON.parse(body);
    providerCalls++;
    const content = envelope.messages[1].content;
    const user = typeof content === 'string' ? content : content[0].text;
    const input = JSON.parse(user.slice(user.indexOf('\n') + 1).replace(/\nReturn only valid JSON\.$/, ''));
    let result: unknown;
    if (envelope.messages[0].content.includes('final answer')) {
      result = { answer: input.findings.map((finding: { result: string }) => finding.result).join('\n') };
    } else if (input.conversation) {
      const stop = input.conversation.at(-1).text.includes('stop');
      result = { reply: 'I will use your selected application and ask before every change.', question: null, plan: { title: 'Native application workflow', explanation: 'Use the owned desktop fixture and capture its observed result.', createBoard: false, intents: [{ title: 'Update application', instruction: stop ? 'stop' : 'native', url: 'tabinet-desktop://selected', desktopOnly: true, view: 'desktop' }] } };
    } else {
      result = { decisions: input.workers.map((worker: { id: string; steps: number; intent: string; page: PageObservation }) => {
        const target = (name: string) => { const control = worker.page.controls.find(item => item.name === name); assert.ok(control, `Missing native control: ${name}`); return control.selector; };
        let action: BrowserAction;
        if (worker.steps === 0) action = { type: 'type', target: target('checkInput'), text: worker.intent === 'stop' ? 'must not be typed' : 'product success' };
        else if (worker.steps === 1) action = { type: 'click', target: target('Apply fixture') };
        else if (worker.steps === 2) action = { type: 'scroll', direction: 'down' };
        else if (worker.steps === 3) action = { type: 'read' };
        else {
          const fact = worker.page.facts.find(item => item.text === 'Applied: product success');
          assert.ok(fact, 'Completion must capture the actual observed application result.');
          action = { type: 'capture', fields: [{ label: 'Application result', selector: fact.selector }], finish: true };
        }
        return { ids: [worker.id], activity: `Native ${action.type}`, action };
      }) };
    }
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    const text = JSON.stringify(result);
    for (let index = 0; index < text.length; index += 24) { response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text.slice(index, index + 24) } }] })}\n\n`); await sleep(1); }
    response.end('data: [DONE]\n\n');
  } catch (error) { console.error(error); response.writeHead(500); response.end('fixture provider failed'); }
});

async function until(condition: (value: MasterState) => boolean, description: string): Promise<MasterState> {
  const end = Date.now() + 25000;
  let latest = await state();
  while (Date.now() < end) { latest = await state(); if (condition(latest)) return latest; await sleep(60); }
  throw Error(`${description}: ${JSON.stringify(latest)}`);
}

app.whenReady().then(async () => {
  let code = 0;
  try {
    fixture = await startDesktopFixture();
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    saveSettings({ provider: 'compatible', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'native-fixture', concurrency: 1, timeoutSeconds: 15, autoRepair: false });
    owner = new BrowserWindow({ show: false, webPreferences: { preload: process.env.TABINET_DESKTOP_PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: false } });
    const runtime = registerMaster(owner);
    await owner.loadURL('data:text/html,<title>Desktop runtime fixture</title>');
    await ui('window.master.send("update the desktop fixture")');
    await until(value => value.stage === 'approval', 'Desktop plan approval');
    await assert.rejects(ui('window.master.start()'), /Select the application window/i);
    await assert.rejects(ui(`window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify({ ...defaultPolicy, desktopWindow: 'invented' })})`), /Refresh and select/i);
    let selected: { id: string; title: string; application: string } | undefined;
    for (let attempt = 0; attempt < 25; attempt++) {
      const available = await ui('window.master.desktopWindows()') as { id: string; title: string; application: string }[];
      selected = available.find(window => window.title === fixture!.title);
      if (selected) break;
      await sleep(100);
    }
    assert.ok(selected, 'Renderer preload must enumerate the owned standalone desktop application.');
    const policy = { ...defaultPolicy, desktopWindow: selected.id, desktopTitle: 'ignored forged title' };
    await ui(`window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify(policy)})`);
    assert.match((await state()).policy!.desktopTitle!, /Tabinet desktop check fixture/);
    const tabsBefore = runtime.workspace.inventory().length;
    await ui('window.master.start()');
    const approved = new Set<string>();
    while (true) {
      const progress = await until(value => value.stage === 'finished' || value.stage === 'attention' || (!!value.approval && !approved.has(value.approval.id)), 'Native action or completion');
      if (progress.stage === 'attention') throw Error(JSON.stringify(progress));
      if (progress.stage === 'finished') {
        assert.equal(approved.size, 3, 'Typing, invoking and scrolling each require explicit approval.');
        assert.match(progress.summary!, /Applied: product success/);
        assert.ok(progress.minions[0].evidence?.some(item => item.value === 'Applied: product success' && item.url.startsWith('tabinet-desktop://window/')));
        assert.equal(runtime.workspace.inventory().length, tabsBefore, 'Desktop assignments must not create a browser tab.');
        break;
      }
      const approval = progress.approval!;
      approved.add(approval.id);
      await ui(`window.master.answer(${JSON.stringify(approval.id)},true)`);
    }
    await ui('window.master.newGoal("stop desktop fixture before typing")');
    await until(value => value.stage === 'approval', 'Stop plan');
    await ui(`window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify(policy)})`);
    await ui('window.master.start()');
    const pending = await until(value => !!value.approval, 'Pending desktop write approval');
    await ui('window.master.control("stop")');
    await until(value => value.stage === 'stopped', 'Stopped native assignment');
    await assert.rejects(ui(`window.master.answer(${JSON.stringify(pending.approval!.id)},true)`), /already been answered/);
    // Pressing the fixture's button exposes its private edit value as a label,
    // proving that the stopped write never changed the application behind the UI.
    const signal = new AbortController().signal;
    const page = await observe(selected.id, signal);
    const button = page.controls.find(item => item.name === 'Apply fixture')!;
    await perform(selected.id, { type: 'click', target: button.selector }, (await identity(selected.id, button.selector, signal)).identity, signal);
    assert.match((await observe(selected.id, signal)).text, /Applied: product success/);

    // Set up an inactive failed assignment without another native failure cycle.
    // Resume must enforce ownership before it retries this original runtime.
    const originalGoal = runtime.state.id;
    const originalMinion = runtime.state.minions[0].id;
    runtime.state.stage = 'attention';
    runtime.state.minions[0].status = 'attention';
    await ui('window.master.newGoal("hold desktop ownership while another goal is inactive")');
    await until(value => value.stage === 'approval', 'Window-owning goal plan');
    await ui(`window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify(policy)})`);
    await ui('window.master.start()');
    const owningGoal = await until(value => !!value.approval, 'Another active goal owns the selected application');
    await ui(`window.master.selectGoal(${JSON.stringify(originalGoal)})`);
    await ui(`window.master.takeover(${JSON.stringify(originalMinion)},false)`);
    assert.equal((await state()).minions[0].status, 'manual');
    const callsBeforeResume = providerCalls;
    await assert.rejects(ui(`window.master.takeover(${JSON.stringify(originalMinion)},true)`), /Another active goal is using this desktop window/i);
    assert.equal((await state()).minions[0].status, 'manual', 'Rejected resume must leave the inactive assignment in manual control.');
    assert.equal(providerCalls, callsBeforeResume, 'Rejected resume must not dispatch a Leader request.');
    await ui(`window.master.selectGoal(${JSON.stringify(owningGoal.id)})`);
    assert.equal((await state()).approval?.id, owningGoal.approval!.id, 'The original window owner must keep its pending approval.');
    await ui('window.master.control("stop")');
    console.log('Desktop product check passed: renderer preload → manual window selection → SSE Master/Leader → per-action approvals → real native edit/invoke/scroll → read/capture/evidence → stop invalidates pending write → resume cannot steal another active goal’s application.');
  } catch (error) { code = 1; console.error(error); }
  finally { clearTimeout(watchdog); disposeDesktop(); await fixture?.stop(); owner?.destroy(); server.close(); app.exit(code); }
});
