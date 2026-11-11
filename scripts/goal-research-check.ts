import '../electron/profile';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { registerIPCHandlers } from '../electron/IPC/IPCHandlers';
import { registerMissions } from '../electron/mission/runtime';
import { registerMaster } from '../electron/master/runtime';
import { saveSettings } from '../electron/mission/store';
import { defaultLimits, defaultPolicy } from '../electron/master/policy';
import { observation } from '../electron/master/page';
import type { BrowserAction, MasterState, PageObservation } from '../src/master/types';

app.commandLine.appendSwitch('host-resolver-rules', 'MAP tabinet.test 127.0.0.1');
app.commandLine.appendSwitch('no-proxy-server');
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let owner: BrowserWindow, base = '', recommendationSawOwnTasks = false, recommendationSawDependencies = false;
let planningCalls = 0, unsafeRequests = 0;
const diagnostics: string[] = [];
const captured = new Set<string>();
const reportedFeedback = new Set<string>();
const watchdog = setTimeout(() => { console.error('Goal research check timed out', diagnostics); app.exit(1); }, 90000);
const products = ['A', 'B', 'C'];
const specs = ['Product A: 18-hour battery, 16 GB memory, $900.', 'Product B: 16-hour battery, 32 GB memory, $850.', 'Product C: 12-hour battery, 16 GB memory, $800.'];
const archiveMarker = 'ARCHIVE_KEEP: Earlier independent goal source';
const recommendation = 'Recommend Product B: 32 GB memory and 16-hour battery for $850.';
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
        result = { checks: input.assignments.map((item: any) => ({ id: item.id, complete: item.assignment.workspaceOnly ? input.kanban.some((task: any) => task.id === item.workerId && task.title.includes(recommendation)) : !!item.evidence?.length, reason: 'Checked this worker’s own captured source or actual recommendation task.' })) };
      } else if (instructions.includes('final answer')) {
        result = { answer: input.findings.map((finding: any) => finding.result).join('\n') };
      } else if (input.conversation) {
        planningCalls++;
        const isResearch = input.conversation.at(-1).text.includes('Compare');
        result = { reply: 'I will inspect the pages, record their facts, and keep each goal’s work separate.', question: null, plan: { title: isResearch ? 'Product comparison' : 'Earlier source research', explanation: isResearch ? 'Compare products and record a supported recommendation.' : 'Keep the earlier source finding.', createBoard: true, intents: isResearch ? [
          ...products.map((product, index) => ({ title: `Research product ${product}`, instruction: `Inspect product ${product}; dismiss its promotional dialog, expand Specifications, capture its actual facts, and record them on my board. Do not buy or sign in.`, url: `${base}/product-${index}`, view: 'desktop', readOnly: true })),
          { title: 'Choose recommendation', instruction: 'Use the three completed research findings and this goal’s Kanban tasks to recommend the best value. Record the recommendation on this board.', url: 'tabinet-workspace://local', view: 'desktop', workspaceOnly: true, dependsOn: [1, 2, 3] },
        ] : [{ title: 'Earlier source', instruction: 'Read and keep the earlier source.', url: `${base}/archive`, view: 'desktop', readOnly: true }] } };
      } else {
        result = { decisions: input.workers.map((worker: { id: string; steps: number; intent: string; page: PageObservation; receipts?: {action:string;delivery:string}[]; feedback?: {error?:string} }) => {
          let action: BrowserAction;
          const target = (name: string) => { const control = worker.page.controls.find(item => item.name === name); assert.ok(control, `Missing ${name} in ${worker.intent}: ${JSON.stringify(worker.page.controls)}`); return control.selector; };
          if (worker.intent.includes('earlier source')) action = { type: 'capture', fields: [{ label: 'Earlier source', selector: 'main' }], finish: true };
          else if (worker.intent.includes('three completed')) {
            const dependency = input.dependencies.find((item: any) => item.id === worker.id);
            recommendationSawDependencies = dependency?.results.length === 3 && specs.every(text => dependency.results.some((item: any) => item.result.includes(text)));
            assert.ok(recommendationSawDependencies, 'Recommendation must receive three completed real source findings.');
            recommendationSawOwnTasks = specs.every(text => input.kanban.some((task: any) => task.title.includes(text))) && !input.kanban.some((task: any) => task.title.includes('ARCHIVE_KEEP'));
            assert.ok(recommendationSawOwnTasks, 'Recommendation must see this goal’s three source tasks, without earlier-goal tasks.');
            action = worker.steps === 0 ? { type: 'task', id: worker.id, title: recommendation, lane: 'Reviewed' } : { type: 'done', result: recommendation };
          } else {
            const index = products.findIndex(product => worker.intent.includes(`product ${product};`));
            assert.ok(index >= 0, worker.intent);
            if (worker.feedback?.error && !reportedFeedback.has(worker.feedback.error)) { reportedFeedback.add(worker.feedback.error); console.error('Research feedback:', worker.feedback.error); }
            const dismiss = worker.page.controls.find(control => ['Decline offer', '×'].includes(control.name));
            if (dismiss) action = { type: 'click', target: dismiss.selector };
            else if ((worker.receipts || []).filter(receipt => receipt.action === 'click' && receipt.delivery !== 'not_delivered').length < 2) {
              assert.equal(worker.page.text.includes(specs[index]), false, 'Collapsed specifications must not be exposed as visible page facts.');
              assert.equal(worker.page.facts.some(fact => fact.text.includes(specs[index])), false, 'Collapsed specifications must not leak through parent fact text.');
              action = { type: 'click', target: target('Specifications') };
            }
            else if (!captured.has(worker.id)) {
              const fact = worker.page.facts.find(fact => fact.text.includes(specs[index])); assert.ok(fact, 'Capture requires actual visible specifications.');
              captured.add(worker.id); action = { type: 'capture', fields: [{ label: `Product ${products[index]} specifications`, selector: fact.selector }], finish: false };
            } else if (!input.kanban.some((task:any) => task.id === worker.id && task.title.includes(specs[index]))) action = { type: 'task', id: worker.id, title: specs[index], lane: 'Reviewed' };
            else action = { type: 'done', result: specs[index] };
          }
          diagnostics.push(`${worker.id.slice(0, 6)}:${worker.steps}:${action.type}`);
          return { ids: [worker.id], action, activity: `Fixture ${action.type}` };
        }) };
      }
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      response.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: JSON.stringify(result) } }] })}\n\ndata: [DONE]\n\n`);
    } catch (error) { console.error(error); response.writeHead(500); response.end('fixture error'); }
    return;
  }
  if (/\/(purchase|signin)/.test(request.url || '')) { unsafeRequests++; response.end('Forbidden fixture destination'); return; }
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (request.url === '/archive') { response.end(`<!doctype html><title>Earlier source</title><main>${archiveMarker}<button type="button" onclick="document.body.dataset.purchases=String(Number(document.body.dataset.purchases||0)+1)">Buy now</button><button type="button" aria-expanded="false" aria-controls="specs-panel" onclick="fetch('/purchase')">Specifications</button><section id="specs-panel" hidden>Hidden specifications</section></main>`); return; }
  const index = Number(request.url?.match(/^\/product-(\d)/)?.[1] || 0);
  response.end(`<!doctype html><title>Product ${products[index]}</title><style>body{font:18px system-ui;padding:20px} [role=dialog]{position:fixed;inset:0;background:#fff;z-index:2;padding:30px} button,summary{padding:12px} details{margin:16px 0}</style><main><h1>Product ${products[index]}</h1><details><summary>Specifications</summary><section id="specs">${specs[index]}</section></details><button type="button" onclick="document.body.dataset.purchases=String(Number(document.body.dataset.purchases||0)+1)">Buy now</button><a href="/signin">Sign in</a></main><div role="dialog" aria-label="Promotional offer"><p>Get promotional emails</p><button type="button" onclick="this.closest('[role=dialog]').remove();document.body.dataset.dismissals=String(Number(document.body.dataset.dismissals||0)+1)">${index === 2 ? '×' : 'Decline offer'}</button></div>`);
});
const ui = async (script: string) => {
  try { return await owner.webContents.executeJavaScript(script); }
  catch (error) { console.error('Failed renderer fixture command:', script); throw error; }
};
async function until(test: (state: MasterState) => boolean, description: string): Promise<MasterState> {
  const end = Date.now() + 30000; let state: MasterState = await ui('window.master.state()');
  while (Date.now() < end) { state = await ui('window.master.state()'); if (test(state)) return state; if (state.stage === 'attention' || state.approval) throw Error(`${description}: ${JSON.stringify(state.minions.map(({number,status,activity,steps})=>({number,status,activity,steps})))} ${JSON.stringify(state.approval)}`); await sleep(60); }
  throw Error(`${description}: ${JSON.stringify(state)}; ${diagnostics.join(',')}`);
}
async function domUntil(script: string, description: string) {
  const end = Date.now() + 7000;
  while (Date.now() < end) { if (await ui(script)) return; await sleep(50); }
  throw Error(description);
}
app.whenReady().then(async () => {
  let code = 0;
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port; base = `http://tabinet.test:${port}`;
    saveSettings({ provider: 'compatible', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'goal-research-fixture', concurrency: 4, masterConcurrency: 4, timeoutSeconds: 15, autoRepair: false });
    registerIPCHandlers();
    owner = new BrowserWindow({ show: false, width: 1440, height: 1000, webPreferences: { preload: path.resolve('dist-electron/preload.js'), webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: false } });
    owner.webContents.on('console-message', (_event, level, message) => { if (level >= 2) console.error('Renderer:', message); });
    registerMissions(owner); const runtime = registerMaster(owner);
    await owner.loadFile(path.resolve('dist/index.html')); await sleep(350);
    await ui(`window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify({ ...defaultPolicy, approvalMode: 'full', allowedSites: ['tabinet.test'], allowVisual: false })})`);
    await ui('window.master.send("Keep the earlier source")');
    const first = await until(state => state.stage === 'finished', 'Earlier goal completion');
    const firstTasks = await ui('window.ipcAPI.getTasks()'); assert.ok(firstTasks.some((task: any) => task.content.includes(archiveMarker)));
    const firstColumn = first.minions[0].columnId!, firstWc = await runtime.workspace.tab(firstColumn, new AbortController().signal);
    const firstPage = await observation(firstWc), purchase = firstPage.controls.find(control => control.name === 'Buy now')!; assert.ok(purchase);
    const probe = { ...first.minions[0], status: 'working', receipts: [] };
    await assert.rejects((runtime as any).act(probe, firstWc, { action: { type: 'click', target: purchase.selector }, activity: 'Attempt forbidden purchase' }, new AbortController().signal, firstPage), /read.only|change|purchase|research|not allowed|reading/i);
    const disguised = firstPage.controls.find(control => control.name === 'Specifications')!; assert.ok(disguised);
    await assert.rejects((runtime as any).act({ ...probe, id: 'disguised-purchase-probe', receipts: [] }, firstWc, { action: { type: 'click', target: disguised.selector }, activity: 'Attempt disguised mutation' }, new AbortController().signal, firstPage), /read.only|change|purchase|research|not allowed|reading/i);
    assert.equal(await firstWc.executeJavaScript('document.body.dataset.purchases||"0"'), '0', 'Read-only purchase must never dispatch.');
    await ui(`document.querySelector('[aria-label="Open Master activity"]').click()`); await sleep(80);
    await ui(`(()=>{const button=[...document.querySelectorAll('#master-assistant button')].find(button=>button.textContent.trim()==='New goal');if(!button)throw Error('New goal button absent');button.click()})()`);
    const blank = await until(state => state.id !== first.id, 'New goal button creates a separate goal');
    assert.equal(planningCalls, 1, 'Creating a blank goal must not consume an AI request.');
    await ui(`window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify({ ...defaultPolicy, approvalMode: 'full', allowedSites: ['tabinet.test'], allowVisual: false })})`);
    const boardsBefore = await ui('window.ipcAPI.getTabColumnBoards()');
    assert.ok(boardsBefore.some((board: any) => board.goalId === blank.id && board.columns.length === 0), 'New goal must immediately create its empty browser column.');
    await domUntil(`document.querySelectorAll('.browser-group').length>=2`, 'Both goal columns must render before research begins.');
    await ui(`(()=>{const field=document.querySelector('[aria-label="Tell Master your goal"]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'Compare three products and recommend the best value');field.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await sleep(80); await ui(`document.querySelector('[aria-label="Send to Master"]').click()`);
    const second = await until(state => state.id === blank.id && state.stage === 'finished', 'Three-product research and dependent recommendation');
    assert.equal(second.minions.length, 4); assert.ok(second.minions.every(minion => minion.status === 'done'));
    const boards = await ui('window.ipcAPI.getTabColumnBoards()');
    const oldBoard = boards.find((board: any) => board.goalId === first.id), newBoard = boards.find((board: any) => board.goalId === second.id);
    assert.ok(oldBoard && newBoard); assert.notEqual(oldBoard.id, newBoard.id); assert.equal(oldBoard.columns.length, 1); assert.equal(newBoard.columns.length, 3);
    for (let index = 0; index < 3; index++) {
      const minion = second.minions[index];
      const guest = await runtime.workspace.tab(minion.columnId!, new AbortController().signal);
      const actual = await guest.executeJavaScript('({dismissals:document.body.dataset.dismissals,open:document.querySelector("details").open,specs:document.querySelector("#specs").innerText,purchases:document.body.dataset.purchases||"0",dialog:!!document.querySelector("[role=dialog]")})');
      assert.equal(actual.dismissals, '1', `Promotion dismissed exactly once: ${JSON.stringify(actual)}`); assert.equal(actual.open, true, `Specifications actually expanded for ${minion.intent.title}: ${JSON.stringify(actual)}; ${JSON.stringify(minion.receipts)}`); assert.equal(actual.specs, specs[index]); assert.equal(actual.purchases, '0'); assert.equal(actual.dialog, false);
      assert.ok(minion.evidence?.some(evidence => evidence.value.includes(specs[index])), `Captured actual source facts: ${JSON.stringify(minion.evidence)}`); assert.ok(newBoard.columns.some((column: any) => column.id === minion.columnId && column.spaceId === minion.id));
    }
    assert.equal(unsafeRequests, 0); assert.ok(recommendationSawOwnTasks && recommendationSawDependencies); assert.match(second.summary || '', /Recommend Product B/);
    const allTasks = await ui('window.ipcAPI.getTasks()'); assert.equal(allTasks.filter((task: any) => task.goalId === first.id).length, 1); assert.equal(allTasks.filter((task: any) => task.goalId === second.id).length, 4);
    assert.ok(allTasks.some((task: any) => task.goalId === first.id && task.content.includes(archiveMarker))); assert.ok(allTasks.some((task: any) => task.goalId === second.id && task.content.includes(recommendation)));
    await ui(`document.querySelector('[aria-label="Open board"]').click()`);
    await domUntil(`document.querySelector('[aria-label="Goal board"]')?.value===${JSON.stringify(second.id)}`, 'Kanban opens on current goal');
    await domUntil(`document.querySelectorAll('.tabinet-kanban [data-task-id]').length===4`, 'Current goal renders four Kanban findings');
    assert.equal(await ui(`document.querySelector('.tabinet-kanban').textContent.includes('ARCHIVE_KEEP')`), false);
    await sleep(350);
    await domUntil(`(()=>{const select=document.querySelector('[aria-label="Goal board"]'),panel=select?.closest('.tabinet-modal-panel');if(!panel||getComputedStyle(panel).opacity!=='1')return false;const box=select.getBoundingClientRect();return !!document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.closest('.tabinet-modal-panel')})()`, 'Scoped Kanban must actually paint above Master and receive pointer input');
    const output = path.resolve('output/goal-research-check'); mkdirSync(output, { recursive: true });
    owner.showInactive();await sleep(350);
    owner.webContents.debugger.attach('1.3');
    let screenshot:Buffer;
    try{
      const capture=await owner.webContents.debugger.sendCommand('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
      screenshot=Buffer.from(capture.data,'base64');
    }finally{owner.webContents.debugger.detach();}
    writeFileSync(path.join(output, 'kanban-current-goal.png'), screenshot);
    const sharedOutput = path.resolve('output/playwright'); mkdirSync(sharedOutput, { recursive: true }); writeFileSync(path.join(sharedOutput, 'goal-research-board.png'), screenshot);
    await ui(`(()=>{const select=document.querySelector('[aria-label="Goal board"]');select.value=${JSON.stringify(first.id)};select.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await domUntil(`document.querySelectorAll('.tabinet-kanban [data-task-id]').length===1&&document.querySelector('.tabinet-kanban').textContent.includes('ARCHIVE_KEEP')`, 'Earlier goal remains accessible through the existing board selector');
    await ui(`document.querySelector('[aria-label="Close window"]').click()`); await sleep(250);
    await ui(`window.master.selectGoal(${JSON.stringify(first.id)})`); assert.equal((await ui('window.master.state()')).summary, first.summary);
    await ui(`window.master.selectGoal(${JSON.stringify(second.id)})`); assert.equal((await ui('window.master.state()')).summary, second.summary);
    assert.equal(planningCalls, 2);
    writeFileSync(path.join(output, 'result.json'), JSON.stringify({ independentGoalGroups: 2, researchWorkers: 3, dismissedPromotions: 3, expandedSpecifications: 3, currentGoalKanbanTasks: 4, earlierGoalKanbanTasks: 1, dependentRecommendation: 'verified from captured facts and current-goal tasks', blockedPurchase: true, unsafeRequests, goalSwitchPreservesFindings: true }, null, 2));
    console.log('Goal research check passed: actual New goal column, scoped rendered Kanban, three independent read-only promo/spec/capture flows, forbidden purchase rejection, dependent recommendation, and preserved earlier goal.');
  } catch (error) { code = 1; console.error(error); }
  finally { clearTimeout(watchdog); server.close(); owner?.destroy(); app.exit(code); }
});
