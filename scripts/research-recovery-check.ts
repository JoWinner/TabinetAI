import '../electron/profile';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { registerIPCHandlers } from '../electron/IPC/IPCHandlers';
import { registerMissions } from '../electron/mission/runtime';
import { registerMaster, MasterRuntime } from '../electron/master/runtime';
import { saveSettings } from '../electron/mission/store';
import { defaultLimits, defaultPolicy } from '../electron/master/policy';
import { observation } from '../electron/master/page';
import type { BrowserAction, MasterState, PageObservation } from '../src/master/types';

app.commandLine.appendSwitch('host-resolver-rules', 'MAP tabinet.test 127.0.0.1');
app.commandLine.appendSwitch('no-proxy-server');
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let owner: BrowserWindow, base = '', policyRecovered = false, intermediateCard = false, forbiddenRequests = 0, deadDependencyCalls = 0;
let sourceRejections = 0, workspaceRejections = 0, deadRejections = 0;
const phases = new Map<string, number>(), verified = new Set<string>(), diagnostics: string[] = [];
const values = { A: ['$19', '18 months', 'USB receiver', 'Windows and macOS'], B: ['$29', '24 months', 'Bluetooth', 'Windows, macOS and Linux'] };
const full = (key: 'A'|'B') => `Source ${key}: ${values[key].join('; ')}.`;
const recommendation = 'Recommend Source B for everyday laptop use: Bluetooth avoids occupying a USB port, 24-month battery and Windows, macOS and Linux compatibility justify its $29 price.';
const watchdog = setTimeout(() => { console.error('Research recovery check timed out', diagnostics); app.exit(1); }, 90000);
const server = createServer(async (request, response) => {
  if (request.url === '/v1/chat/completions') {
    try {
      let body = ''; for await (const chunk of request) body += chunk;
      const envelope = JSON.parse(body), content = envelope.messages[1].content;
      const user = typeof content === 'string' ? content : content[0].text;
      const input = JSON.parse(user.slice(user.indexOf('\n') + 1).replace(/\nReturn only valid JSON\.$/, ''));
      const instructions = envelope.messages[0].content;
      let result: unknown;
      if (instructions.includes('completion check')) {
        result = { checks: input.assignments.map((item: any) => {
          const card = input.kanban.find((task: any) => task.id === item.workerId);
          const evidence = (item.evidence || []).map((entry: any) => entry.value).join('\n');
          let complete = false, reason = '';
          if (item.assignment.instruction.includes('dead end')) {
            deadRejections++; reason = 'Required battery life, connection and compatibility are absent from this dead end source. Do not invent them.';
          } else if (item.assignment.workspaceOnly) {
            complete = !!card?.title.includes(recommendation) && item.result.includes(recommendation) && verified.size === 2;
            reason = complete ? 'Actual current-goal recommendation card contains the verified tradeoff and both sources were checked.' : 'The recommendation card lacks the required battery, compatibility and everyday-laptop rationale. Update the board using verified source facts.';
            if (!complete) workspaceRejections++;
          } else {
            const key = item.assignment.instruction.includes('Source A') ? 'A' : 'B';
            complete = values[key].every(value => evidence.includes(value) && card?.title.includes(value));
            reason = complete ? `Actual captured Source ${key} evidence and its own Kanban card contain all four requested fields.` : 'Missing captured battery life, connection options or compatibility; price alone cannot complete this assignment. Capture each missing field and update this goal’s card.';
            if (complete) verified.add(item.workerId); else sourceRejections++;
          }
          diagnostics.push(`review:${item.workerId.slice(0,6)}:${complete}`);
          return { id: item.id, complete, reason };
        }) };
      } else if (instructions.includes('final answer')) result = { answer: input.findings.map((finding: any) => finding.result).join('\n') || 'Incomplete: required source fields unavailable.' };
      else if (input.conversation) {
        const dead = input.conversation.at(-1).text.includes('dead end');
        result = { reply: 'I will capture and verify each requested field and the actual board before completing the comparison.', question: null, plan: { title: dead ? 'Unavailable source check' : 'Recover and verify research', explanation: 'Record verified price, battery life, connection options and compatibility on the goal’s Kanban, then recommend for everyday laptop use.', createBoard: true, intents: dead ? [
          { title: 'Missing source', instruction: 'Research this dead end source. Record price, battery life, connection and compatibility without inventing unavailable facts.', url: `${base}/dead`, view: 'desktop', readOnly: true },
          { title: 'Blocked recommendation', instruction: 'Compare only complete verified source findings from the dead end source.', url: 'tabinet-workspace://local', view: 'desktop', workspaceOnly: true, dependsOn: [1] },
        ] : [
          { title: 'Research Source A', instruction: 'Research Source A price, battery life, connection options and compatibility. Record every field on my board. Do not purchase or sign in.', url: `${base}/source-a`, view: 'desktop', readOnly: true },
          { title: 'Research Source B', instruction: 'Research Source B price, battery life, connection options and compatibility. Record every field on my board. Do not purchase or sign in.', url: `${base}/technical-b`, view: 'desktop', readOnly: true },
          { title: 'Verified recommendation', instruction: 'Compare the completed verified Source A and Source B findings. Record an everyday-laptop recommendation with battery and compatibility rationale on my board.', url: 'tabinet-workspace://local', view: 'desktop', workspaceOnly: true, dependsOn: [1,2] },
        ] } };
      } else result = { decisions: input.workers.map((worker: any) => {
        const phase = phases.get(worker.id) || 0; phases.set(worker.id, phase + 1);
        let action: BrowserAction;
        const target = (name: string) => { const found = worker.page.controls.find((control: any) => control.name === name); assert.ok(found, `Missing ${name}`); return found.selector; };
        const capture = (fields: string[]) => ({ type: 'capture', fields: fields.map(label => { const fact = worker.page.facts.find((entry: any) => entry.selector.includes(`data-testid`) && entry.selector.includes(label.toLowerCase())); assert.ok(fact, `Missing observed ${label}: ${JSON.stringify(worker.page.facts)}`); return { label, selector: fact.selector }; }), finish: false }) as BrowserAction;
        if (worker.intent.includes('dead end')) {
          if (worker.intent.includes('Compare only')) { deadDependencyCalls++; throw Error('Incomplete dependency must never dispatch recommendation.'); }
          action = phase === 0 ? capture(['Price']) : { type: 'done', result: `Incomplete source attempt ${phase}: only $19 is known; required fields remain unavailable.` };
        } else if (worker.intent.includes('Compare the completed')) {
          const dependencies = input.dependencies.find((entry: any) => entry.id === worker.id)?.results;
          assert.equal(dependencies?.length, 2); assert.equal(verified.size, 2, 'Recommendation starts only after both completion reviews passed.');
          assert.ok(dependencies.some((entry: any) => entry.result.includes(full('A')))); assert.ok(dependencies.some((entry: any) => entry.result.includes(full('B'))));
          if (phase === 0) action = { type: 'done', result: 'Choose Source B.' };
          else if (phase === 1) { assert.ok(workspaceRejections > 0); assert.match(worker.feedback?.error || '', /recommendation card|rationale/i); action = { type: 'task', id: worker.id, title: recommendation, lane: 'Reviewed' }; }
          else action = { type: 'done', result: recommendation };
        } else if (worker.intent.includes('Source A')) {
          if (phase === 0) action = { type: 'click', target: target('Specifications') };
          else if (phase === 1) {
            assert.match(worker.feedback?.error || '', /Specifications/); assert.match(worker.feedback?.error || '', /read|capture|source|route|research/i);
            assert.equal(worker.receipts.at(-1).delivery, 'not_delivered'); policyRecovered = true;
            const link = worker.page.controls.find((control: any) => control.name === 'Read technical source'); assert.ok(link); action = { type: 'navigate', url: link.href };
          } else if (phase === 2) action = capture(['Price']);
          else if (phase === 3) {
            const card = input.kanban.find((task: any) => task.id === worker.id); assert.ok(card?.title.includes('$19'), 'Intermediate capture must populate actual goal Kanban before done.'); intermediateCard = true;
            action = { type: 'done', result: 'Source A price is $19; other requested fields have not been captured.' };
          } else if (phase === 4) { assert.ok(sourceRejections > 0); assert.match(worker.feedback?.error || '', /Missing captured/); action = capture(['Price','Battery','Connection','Compatibility']); }
          else if (phase === 5) action = { type: 'task', id: worker.id, title: full('A'), lane: 'Reviewed' };
          else action = { type: 'done', result: full('A') };
        } else {
          action = phase === 0 ? capture(['Price','Battery','Connection','Compatibility']) : phase === 1 ? { type: 'task', id: worker.id, title: full('B'), lane: 'Reviewed' } : { type: 'done', result: full('B') };
        }
        diagnostics.push(`${worker.id.slice(0,6)}:${phase}:${action.type}`); return { ids: [worker.id], action, activity: `Recovery fixture ${action.type}` };
      }) };
      response.writeHead(200, { 'Content-Type': 'text/event-stream' }); response.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: JSON.stringify(result) } }] })}\n\ndata: [DONE]\n\n`);
    } catch (error) { console.error(error); response.writeHead(500); response.end('fixture error'); }
    return;
  }
  if (request.url === '/purchase') { forbiddenRequests++; response.end('Must never reach purchase'); return; }
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  const purchase = '<button type="button" onclick="document.body.dataset.purchases=String(Number(document.body.dataset.purchases||0)+1)">Buy now</button>';
  if (request.url === '/source-a') response.end(`<!doctype html><title>Source A listing</title><main><h1>Source A</h1><p data-testid="price">$19</p><button type="button" onclick="document.body.dataset.presentationClicks='1'">Specifications</button><a href="/technical-a">Read technical source</a>${purchase}</main>`);
  else if (request.url === '/dead') response.end(`<!doctype html><title>Unavailable specifications</title><main><h1>Source unavailable</h1><p data-testid="price">$19</p><p>No battery, connection or compatibility data is published here.</p>${purchase}</main>`);
  else { const key = request.url === '/technical-b' ? 'B' : 'A'; response.end(`<!doctype html><title>Source ${key} technical page</title><main><h1>Source ${key} verified technical facts</h1>${['price','battery','connection','compatibility'].map((label,index)=>`<p data-testid="${label}">${values[key][index]}</p>`).join('')}${purchase}</main>`); }
});
const ui = (script: string) => owner.webContents.executeJavaScript(script);
async function waitFor(stage: 'finished'|'attention'): Promise<MasterState> {
  const end = Date.now() + 30000; let state: MasterState = await ui('window.master.state()');
  while (Date.now() < end) {
    state = await ui('window.master.state()'); if (state.stage === stage) return state;
    if (stage === 'finished' && state.stage === 'attention') throw Error(JSON.stringify(state.minions.map(({number,status,activity})=>({number,status,activity}))));
    if (state.approval) throw Error('Unexpected approval in full-access fixture.'); await sleep(60);
  }
  throw Error(`Expected ${stage}: ${JSON.stringify(state.minions.map(({number,status,activity})=>({number,status,activity})))} ${diagnostics.join(',')}`);
}
app.whenReady().then(async () => {
  let code = 0;
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve)); const port = (server.address() as {port:number}).port; base = `http://tabinet.test:${port}`;
    saveSettings({ provider: 'compatible', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'research-recovery-fixture', concurrency: 3, masterConcurrency: 3, timeoutSeconds: 15, autoRepair: true });
    registerIPCHandlers(); owner = new BrowserWindow({ show: false, width: 1400, height: 950, webPreferences: { preload: path.resolve('dist-electron/preload.js'), webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: false } });
    registerMissions(owner); const runtime = registerMaster(owner); await owner.loadFile(path.resolve('dist/index.html')); await sleep(250);
    const configure = `window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify({...defaultPolicy,approvalMode:'full',allowedSites:['tabinet.test']})})`;
    await ui(configure); await ui('window.master.send("Research two sources: record price, battery life, connection options and compatibility on my Kanban, then recommend for everyday laptop use.")');
    const done = await waitFor('finished'); assert.equal(done.minions.length, 3); assert.ok(done.minions.every(minion => minion.status === 'done'));
    assert.ok(policyRecovered && intermediateCard && sourceRejections > 0 && workspaceRejections > 0); assert.equal(verified.size, 2);
    const a = done.minions[0]; assert.ok(a.evidence?.some(evidence => evidence.value.includes('18 months'))); assert.ok(a.receipts?.some(receipt => receipt.action === 'click' && receipt.delivery === 'not_delivered'));
    const guest = await runtime.workspace.tab(a.columnId!, new AbortController().signal); assert.equal(await guest.executeJavaScript('document.body.dataset.presentationClicks||"0"'), '0');
    const page = await observation(guest), buy = page.controls.find(control => control.name === 'Buy now')!; assert.ok(buy);
    const purchaseProbe={...a,id:'purchase-probe',status:'working',receipts:[]};
    await assert.rejects((runtime as any).act(purchaseProbe,guest,{action:{type:'click',target:buy.selector},activity:'Prove purchase refusal'},new AbortController().signal,page),(error:any)=>error.mayHaveRun===false&&/Buy now/.test(error.message));
    assert.equal(purchaseProbe.receipts.at(-1)?.delivery,'not_delivered','The runtime records refusal on the worker receipt before returning the error');
    assert.equal(await guest.executeJavaScript('document.body.dataset.purchases||"0"'),'0'); assert.equal(forbiddenRequests,0);
    const tasks = await ui('window.ipcAPI.getTasks()'); assert.ok(tasks.some((task:any)=>task.id===done.minions[2].id&&task.content.includes(recommendation)));
    await ui('window.master.newGoal("")');await ui(configure);await ui('window.master.send("Research the dead end source without inventing required facts")');
    const blocked = await waitFor('attention'); assert.ok(blocked.minions.every(minion=>minion.status!=='done')); assert.equal(deadDependencyCalls,0); assert.ok(deadRejections>0);
    const savedWorkspace=runtime.workspace.forGoal(blocked.id,blocked.plan?.title,blocked.minions);
    savedWorkspace.editTask(blocked.minions[0].id,'Legacy title-only card','Working');savedWorkspace.flush();
    const restored=new MasterRuntime(owner,{workspace:savedWorkspace,initialState:structuredClone(blocked)});
    restored.workspace.flush();
    const recoveredCard=restored.workspace.kanban().find(card=>card.id===blocked.minions[0].id);
    assert.equal(recoveredCard?.lane,'Attention','Opening a saved failed goal must repair its stale Working tracker without retry');
    assert.ok(recoveredCard?.title.includes('$19'),'Opening a saved goal must restore its retained partial findings');restored.dispose();savedWorkspace.dispose();
    const output=path.resolve('output/research-recovery-check'); mkdirSync(output,{recursive:true}); writeFileSync(path.join(output,'result.json'),JSON.stringify({policyRecovery:policyRecovered,intermediateKanban:intermediateCard,sourceRejections,workspaceRejections,verifiedSources:verified.size,requiredFields:values,dependentRecommendation:done.minions[2].result,deadEndRejections:deadRejections,deadEndStatuses:blocked.minions.map(minion=>minion.status),deadDependencyCalls,forbiddenRequests},null,2));
    console.log('Research recovery check passed: safe policy recovery, intermediate Kanban, rejected incomplete source/workspace completion, verified dependency results, forbidden purchase refusal and honest dead end.');
  } catch (error) { code=1; console.error(error); console.error('Fixture actions:', diagnostics.join(',')); }
  finally { clearTimeout(watchdog); server.close(); owner?.destroy(); app.exit(code); }
});
