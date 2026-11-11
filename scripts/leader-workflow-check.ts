import '../electron/profile';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { registerIPCHandlers } from '../electron/IPC/IPCHandlers';
import { registerMissions } from '../electron/mission/runtime';
import { registerMaster } from '../electron/master/runtime';
import { LeaderWorkflows } from '../electron/master/workflows';
import { saveSettings } from '../electron/mission/store';
import { defaultLimits, defaultPolicy } from '../electron/master/policy';
import { BrowserActionError, observation } from '../electron/master/page';
import type { MasterState, Minion, PageObservation } from '../src/master/types';

app.commandLine.appendSwitch('host-resolver-rules', 'MAP tabinet.test 127.0.0.1');
app.commandLine.appendSwitch('no-proxy-server');
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let owner: BrowserWindow, base = '', generation = 0, workerDecisions = 0, imageParts = 0;
const decisionWorkers = new Set<string>();
const values = (batch: number, number: number) => ({ recipient: `recipient-${batch}-${number}@fixture.invalid`, body: `Distinct fixture body ${batch}/${number}` });
const watchdog = setTimeout(() => { console.error('Leader workflow check timed out'); app.exit(1); }, 90000);
const server = createServer(async (request, response) => {
  if (request.url === '/v1/chat/completions') {
    try {
      let body = ''; for await (const chunk of request) body += chunk;
      const envelope = JSON.parse(body), content = envelope.messages[1].content;
      imageParts += Array.isArray(content) ? content.filter((part: { type: string }) => part.type === 'image_url').length : 0;
      const user = typeof content === 'string' ? content : content[0].text;
      const input = JSON.parse(user.slice(user.indexOf('\n') + 1).replace(/\nReturn only valid JSON\.$/, ''));
      let result: unknown;
      if (envelope.messages[0].content.includes('completion check')) result={checks:input.assignments.map((check:{id:string;page:PageObservation;assignment:{inputs:{recipient:string;body:string}}})=>({id:check.id,complete:check.page.text.includes(check.assignment.inputs.recipient)&&check.page.text.includes(check.assignment.inputs.body),reason:'The receipt contains this assignment’s own recipient and body.'}))};
      else if (envelope.messages[0].content.includes('final answer')) result = { answer: input.findings.map((finding: { result: string }) => finding.result).join('\n') };
      else if (input.conversation) {
        generation++;
        result = { reply: 'Use the same form with each assignment’s own values.', question: null, plan: { title: 'Learn and reuse a form workflow', explanation: 'Fill each isolated form and verify its receipt.', createBoard: false, intents: [1, 2, 3].map(number => ({ title: `Form ${number}`, instruction: 'Complete the fixture form and capture its receipt', workflow: 'fixture-recipient-body', inputs: values(generation, number), url: `${base}/form`, view: 'desktop' })) } };
      } else result = { decisions: input.workers.map((worker: { id: string; steps: number; page: PageObservation }) => {
        workerDecisions++; decisionWorkers.add(worker.id);
        const target = (name: string) => { const control = worker.page.controls.find(c => c.name === name); assert.ok(control, name); return control.selector; };
        const actions = [
          () => ({ type: 'type', target: target('Recipient'), input: 'recipient' }),
          () => ({ type: 'type', target: target('Body'), input: 'body' }),
          () => ({ type: 'click', target: target('Create receipt') }),
          () => ({ type: 'capture', fields: [{ label: 'Verified receipt', selector: 'main' }], finish: true }),
        ];
        assert.ok(actions[worker.steps], `Unexpected step ${worker.steps}`);
        return { ids: [worker.id], activity: `Teaching form step ${worker.steps + 1}`, action: actions[worker.steps]() };
      }) };
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      response.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: JSON.stringify(result) } }] })}\n\ndata: [DONE]\n\n`);
    } catch (error) { console.error(error); response.writeHead(500); response.end('fixture failure'); }
    return;
  }
  response.setHeader('Content-Type', 'text/html');
  response.end(`<!doctype html><title>Workflow fixture</title><main><h1>Independent form</h1><label>Recipient<input aria-label="Recipient" type="text"></label><label>Body<textarea aria-label="Body"></textarea></label><button type="button" onclick="const main=document.querySelector('main');main.dataset.count=String(Number(main.dataset.count||0)+1);document.querySelector('output').textContent='Receipt: '+document.querySelector('input').value+' | '+document.querySelector('textarea').value">Create receipt</button><output>Awaiting receipt</output></main>`);
});

app.whenReady().then(async () => {
  let code = 0;
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port; base = `http://tabinet.test:${port}`;
    saveSettings({ provider: 'compatible', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'workflow-fixture', concurrency: 3, masterConcurrency: 3, timeoutSeconds: 15, autoRepair: false });
    registerIPCHandlers();
    owner = new BrowserWindow({ show: false, width: 1380, height: 900, webPreferences: { preload: path.resolve('dist-electron/preload.js'), webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: false } });
    registerMissions(owner); const runtime = registerMaster(owner);
    const actions: string[] = [], originalAct = (runtime as any).act.bind(runtime);
    (runtime as any).act = (...args: any[]) => { actions.push(args[2].action.type); return originalAct(...args); };
    await owner.loadFile(path.resolve('dist/index.html')); await sleep(400);
    const ui = (script: string) => owner.webContents.executeJavaScript(script);
    async function finished(): Promise<MasterState> {
      const end = Date.now() + 30000;
      while (Date.now() < end) {
        const state = await ui('window.master.state()') as MasterState;
        if (state.stage === 'finished') return state;
        if (state.stage === 'attention' || state.approval) throw Error(JSON.stringify(state));
        await sleep(60);
      }
      throw Error('Workflow completion timed out: ' + JSON.stringify(await ui('window.master.state()')));
    }
    async function checkPages(state: MasterState, batch: number) {
      assert.equal(state.minions.length, 3);
      const sessions = new Set();
      for (const minion of state.minions) {
        assert.equal(minion.status, 'done'); assert.equal(minion.steps, 4);
        const wc = await runtime.workspace.tab(minion.columnId!, new AbortController().signal); sessions.add(wc.session);
        assert.deepEqual(await wc.executeJavaScript(`({recipient:document.querySelector('input').value,body:document.querySelector('textarea').value})`), values(batch, minion.number));
        assert.equal(await wc.executeJavaScript(`document.querySelector('main').dataset.count`), '1', 'Each form must commit exactly once');
        assert.ok(minion.result.includes(values(batch, minion.number).recipient));
        assert.ok(minion.result.includes(values(batch, minion.number).body));
        assert.equal(minion.evidence?.some(e => !!e.image), false, 'Semantic workflow must not capture screenshots');
        assert.equal(minion.receipts?.length,3,'Typing and click operations retain their actual execution receipts');
        for(const receipt of minion.receipts??[]){
          assert.equal(receipt.target.minionId,minion.id);assert.equal(receipt.target.spaceId,minion.id);assert.equal(receipt.target.tabId,minion.columnId);
          assert.equal(receipt.retry,'unsafe','Delivered input must not be automatically replayed');
          assert.equal(receipt.verification.applicationCommit,'not_verified','Native input does not prove application persistence');
          for(const value of Object.values(values(batch,minion.number)))assert.equal(JSON.stringify(receipt).includes(value),false,'Receipts do not retain private input values');
        }
      }
      assert.equal(sessions.size, 3, 'Each Minion must own an independent browser session');
    }
    await ui(`window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify({ ...defaultPolicy, approvalMode: 'full', allowedSites: ['tabinet.test'], allowVisual: false })})`);
    await ui('window.master.send("Complete three distinct fixture forms")');
    const first = await finished(); await checkPages(first, 1);
    assert.equal(workerDecisions, 4, 'One scout teaches the four steps once');
    assert.equal(decisionWorkers.size, 1, 'Only the scout should need Leader decisions');
    assert.equal(first.localReuses, 8, 'Two followers locally execute four learned transitions each');
    assert.equal(actions.length, 12); assert.equal(actions.some(type => ['screenshot', 'captureImage', 'coordinate'].includes(type)), false);
    await sleep(1300);
    const persisted = readFileSync(path.join(app.getPath('userData'), 'master-workflows-v1.json'), 'utf8');
    const saved = JSON.parse(persisted); assert.equal(saved.rules.length, 4);
    for (const number of [1, 2, 3]) for (const value of Object.values(values(1, number))) assert.equal(persisted.includes(value), false, 'Workflow templates must not store assignment values');
    assert.ok(saved.rules.filter((rule: { action: { type: string; text?: string } }) => rule.action.type === 'type').every((rule: { action: { text: string } }) => rule.action.text === ''));

    // A new goal constructs a new LeaderWorkflows instance from persisted transitions.
    await ui('window.master.newGoal("Complete another three distinct fixture forms")');
    const second = await finished(); await checkPages(second, 2);
    assert.equal(workerDecisions, 4, 'Persisted workflow must avoid new Leader action decisions');
    assert.equal(second.localReuses, 12, 'New goal reuses every transition for all three assignments');
    assert.equal(imageParts, 0, 'No provider request should carry image parts');

    const workflows = new LeaderWorkflows();
    const probe: Minion = { ...first.minions[0], id: 'ambiguity-probe', steps: 0, status: 'working' };
    const observed = await observation(await runtime.workspace.tab(first.minions[0].columnId!, new AbortController().signal));
    const controls = observed.controls.map((control, index) => ({ ...control, selector: `#probe-${index}` }));
    const page: PageObservation = { ...observed, controls };
    assert.ok(workflows.find(probe, page), 'Persisted semantic target resolves to the current document');
    const duplicated: PageObservation = { ...page, controls: [...controls, { ...controls[0], selector: '#duplicate' }] };
    assert.equal(workflows.find({ ...probe, id: 'duplicate-probe' }, duplicated), undefined, 'Ambiguous page must return to Leader');
    const changed: PageObservation = { ...page, controls: controls.map((control: PageObservation['controls'][number], index: number) => index ? control : { ...control, name: 'Different control' }) };
    assert.equal(workflows.find({ ...probe, id: 'changed-probe' }, changed), undefined, 'Changed controls must return to Leader');
    workflows.dispose();
    const uncertain:Minion={...first.minions[0],id:'uncertain-delivery',status:'working',receipts:[]};
    const decision={action:{type:'click',target:observed.controls[0].selector},activity:'Checking uncertain delivery'};
    const wc=await runtime.workspace.tab(first.minions[0].columnId!,new AbortController().signal);
    const originalExecute=(runtime as any).executeAction;
    let dispatchAttempts=0;
    (runtime as any).executeAction=async()=>{dispatchAttempts++;throw new BrowserActionError('Cancelled after sending input',true);};
    const cancelled=new AbortController();cancelled.abort();
    await assert.rejects((runtime as any).act(uncertain,wc,decision,cancelled.signal,observed),/Cancelled/);
    assert.equal(uncertain.receipts?.at(-1)?.delivery,'delivery_uncertain','Cancellation keeps uncertain delivery evidence');
    assert.equal(uncertain.receipts?.at(-1)?.retry,'unsafe');
    const restored=JSON.parse(JSON.stringify(uncertain)) as Minion;restored.status='working';restored.steps=0;
    await assert.rejects((runtime as any).act(restored,wc,decision,new AbortController().signal,observed),/repeating the same effect is unsafe/);
    assert.equal(dispatchAttempts,1,'Restored/retried workers cannot replay an uncertain effect');
    const pending:Minion={...uncertain,id:'pending-navigation',receipts:[]};
    (runtime as any).executeAction=async()=>{(runtime as any).pendingDispatch.add(pending.id);throw Error('Page load interrupted after navigation');};
    await assert.rejects((runtime as any).act(pending,wc,{action:{type:'navigate',url:base+'/next'},activity:'Navigate'},new AbortController().signal,observed),/interrupted/);
    assert.equal(pending.receipts?.at(-1)?.delivery,'delivery_uncertain');assert.equal(pending.receipts?.at(-1)?.retry,'unsafe','Navigation interruption cannot claim safe non-delivery');
    const takeover:Minion={...uncertain,id:'manual-before-input',receipts:[]};
    (runtime as any).executeAction=async()=>{takeover.status='manual';};
    await (runtime as any).act(takeover,wc,decision,new AbortController().signal,observed);
    assert.equal(takeover.receipts?.at(-1)?.delivery,'not_delivered','Taking over before input must not claim dispatch');
    assert.equal(takeover.receipts?.at(-1)?.retry,'safe');
    (runtime as any).executeAction=originalExecute;
    console.log(JSON.stringify({ independentSpaces: 3, firstGoalWorkerDecisions: workerDecisions, firstGoalLocalReuses: first.localReuses, secondGoalLocalReuses: second.localReuses, ownInputValues: 'PASS', exactlyOnceCommits: 'PASS', inputFreeTemplates: 'PASS', noImages: 'PASS', changedAndAmbiguousFallback: 'PASS' }));
  } catch (error) { code = 1; console.error(error); }
  finally { clearTimeout(watchdog); server.close(); owner?.destroy(); app.exit(code); }
});
