import '../electron/profile';
import { app, BrowserWindow } from 'electron';
import assert from 'node:assert/strict';
import path from 'node:path';
import Store from 'electron-store';
import { mkdirSync, writeFileSync } from 'node:fs';
import { registerIPCHandlers } from '../electron/IPC/IPCHandlers';
import { registerMissions } from '../electron/mission/runtime';
import { registerMaster, validateAction, type MasterRuntime } from '../electron/master/runtime';
import { capturePage, compactWorkers, ReadRecipes } from '../electron/master/recipes';
import { observation } from '../electron/master/page';
import { reason } from '../electron/mission/provider';
import { readSettings } from '../electron/mission/store';
import { exampleUrls } from '../electron/mission/example';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function finished(runtime: MasterRuntime) {
  const deadline = Date.now() + 150000;
  while (Date.now() < deadline) {
    if (runtime.state.stage === 'finished') return;
    if (runtime.state.stage === 'attention' || runtime.state.approval) throw Error(JSON.stringify({ activity: runtime.state.activity, messages: runtime.state.messages.slice(-2), minions: runtime.state.minions.map(m => ({ status: m.status, activity: m.activity })) }));
    await sleep(150);
  }
  throw Error('The browser workflow did not finish in time.');
}

app.whenReady().then(async () => {
  registerIPCHandlers();
  const owner = new BrowserWindow({ show: false, width: 1380, height: 900, webPreferences: { preload: path.resolve('dist-electron/preload.js'), webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: false } });
  registerMissions(owner);
  const runtime = registerMaster(owner);
  owner.webContents.on('did-attach-webview', (_event, guest) => guest.setWindowOpenHandler(({ url }) => {
    try { runtime.workspace.openLink(guest.id, url); } catch { /* Unsupported popup URL. */ }
    return { action: 'deny' };
  }));
  const watchdog = setTimeout(() => { console.error('Master workflow exceeded its time limit.'); app.exit(1); }, 240000);
  try {
    await owner.loadFile(path.resolve('dist/index.html'));
    await sleep(700);
    const ui = (script: string) => owner.webContents.executeJavaScript(script);
    assert.equal(await ui(`document.querySelector('#master-assistant').hidden`), true);
    await ui(`document.querySelector('#master-toggle').click()`);
    await sleep(100);
    assert.equal(await ui(`document.querySelector('#master-assistant').hidden`), false);
    await ui(`(() => { const input=document.querySelector('.master-composer textarea'); const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; setter.call(input,'Keep my draft'); input.dispatchEvent(new Event('input',{bubbles:true})); })()`);
    await sleep(100);
    await ui(`document.querySelector('.master-dock [aria-label="Hide Master"]').click()`);
    await sleep(100);
    assert.equal(await ui(`document.querySelector('#master-assistant').hidden && document.activeElement.id==='master-toggle'`), true);
    runtime.example();
    await sleep(200);
    assert.equal(await ui(`document.querySelector('#master-assistant').hidden`), true, 'An approach must not reopen hidden chat');
    assert.equal(await ui(`document.querySelector('.master-toolbar-review').textContent`), 'Review approach');
    await ui(`document.querySelector('.master-toolbar-review').click()`);
    await sleep(100);
    assert.equal(await ui(`document.querySelector('.master-composer textarea').value`), 'Keep my draft');
    await ui(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
    await sleep(100);
    assert.equal(await ui(`document.querySelector('#master-assistant').hidden`), true);
    runtime.start();
    runtime.control('pause');
    await sleep(200);
    assert.equal(await ui(`document.querySelector('#master-assistant').hidden && !!document.querySelector('.master-toolbar [aria-label="Resume Minions"]')`), true);
    await ui(`document.querySelector('.master-toolbar [aria-label="Resume Minions"]').click()`);
    await finished(runtime);
    await sleep(300);
    assert.equal(await ui(`document.querySelector('#master-assistant').hidden`), true, 'Finishing work must leave chat hidden');
    assert.equal(await ui(`document.querySelector('.master-toolbar-count').textContent`), '6/6 finished');
    assert.ok((await ui(`document.querySelector('.master-toolbar-detail').textContent`)).includes('6 of 6 Minions finished'));
    assert.equal(await ui(`getComputedStyle(document.querySelector('.tabinet-app')).paddingBottom`), '24px');
    const screenshotDir = path.resolve('output/playwright');
    mkdirSync(screenshotDir, { recursive: true });
    writeFileSync(path.join(screenshotDir, 'master-hidden-desktop.png'), (await owner.webContents.capturePage()).toPNG());
    owner.setSize(820, 900);
    await sleep(200);
    assert.equal(await ui(`document.querySelector('.master-toolbar').getBoundingClientRect().bottom <= document.querySelector('.tabinet-navbar').getBoundingClientRect().bottom`), true);
    writeFileSync(path.join(screenshotDir, 'master-hidden-tablet.png'), (await owner.webContents.capturePage()).toPNG());
    owner.setSize(1380, 900);
    console.log(JSON.stringify({ hideShowMaster: 'PASS', draftPreserved: 'PASS', approvalStaysHidden: 'PASS', escapeFocusReturn: 'PASS', toolbarResume: 'PASS', toolbarLiveCompletion: 'PASS', reclaimedBrowserSpace: 'PASS' }));
    assert.equal(runtime.state.minions.length, 6);
    assert.equal(runtime.workspace.boards().flatMap(b => b.columns).length, 6);
    assert.ok(runtime.state.minions.every(m => m.status === 'done' && m.result.includes('pack')));
    assert.equal(new Set(runtime.state.minions.map(m => m.result)).size, 6);
    const store = new Store();
    const tasks = store.get('tasks') as { taskColumnId: string }[];
    const lanes = store.get('taskColumns') as { id: string; title: string }[];
    assert.equal(tasks.filter(t => lanes.find(l => l.id === t.taskColumnId)?.title === 'Done').length, 6);
    const first = runtime.state.minions[0];
    const wc = await runtime.workspace.tab(first.columnId!, new AbortController().signal);
    await runtime.workspace.view(first.columnId!, wc, 'mobile');
    assert.equal(await wc.executeJavaScript('window.innerWidth'), 390);
    runtime.workspace.userAgent(first.columnId!, wc, 'Example identity', 'Tabinet-Example/1.0');
    assert.equal(wc.getUserAgent(), 'Tabinet-Example/1.0');
    console.log(JSON.stringify({ visibleTabFlow: 'PASS', distinctResults: 6, existingKanban: 'PASS', deviceView: 'PASS', browserIdentity: 'PASS' }));
    if (process.env.TABINET_RECIPE_CHECK === '1') {
      const sample = await observation(wc);
      const controller = new AbortController(), deadline = setTimeout(() => controller.abort(), 90000);
      let response;
      try { response = await reason({ ...readSettings(), provider: 'codex' }, 'Return one JSON capture action only: {"type":"capture","fields":[{"label":"fact name","selector":"exact selector from page.facts","attribute":"text"}],"finish":true}. Choose exactly four fields: product name, price, availability, weight. Use only selectors listed in page.facts. Do not use tools.', { page: sample }, controller.signal); }
      finally { clearTimeout(deadline); }
      const action = validateAction(response!.value);
      assert.equal(action.type, 'capture');
      if (action.type !== 'capture') throw Error('Expected a read workflow.');
      assert.equal(action.fields.length, 4);
      const recipes = new ReadRecipes(), instruction = 'Read product name, price, availability and weight.';
      recipes.remember(instruction, sample, action);
      const results: string[] = [], pages: { minion: typeof first; page: typeof sample }[] = [];
      const pool = await Promise.all(runtime.state.minions.slice(0, 4).map(m => runtime.workspace.tab(m.columnId!, controller.signal)));
      for (let index = 0; index < 16; index++) {
        const tab = pool[index % pool.length];
        await tab.loadURL(exampleUrls[index]);
        let page = await observation(tab, false), recipe = recipes.find(instruction, page);
        if (!recipe) { await sleep(2000); page = await observation(tab, false); recipe = recipes.find(instruction, page); }
        assert.ok(recipe, `Page ${index + 1} did not match its observed workflow.`);
        const result = await capturePage(tab, recipe!);
        assert.ok(result.text.includes(`$${39 + (index + 1) * 7}.00`));
        assert.equal(result.truncated, false);
        results.push(result.text);
        if (index < 4) pages.push({ minion: { ...first, id: `read-${index}`, result: '', intent: { ...first.intent, instruction, readOnly:true } }, page: { ...page, text: sample.text } });
      }
      assert.equal(new Set(results).size, 16);
      const compact = compactWorkers(pages, new Set());
      assert.equal(compact.abbreviated.size, 3);
      const rawBytes = Buffer.byteLength(JSON.stringify(pages.map(p => ({ id: p.minion.id, intent: instruction, page: p.page }))));
      const compactBytes = Buffer.byteLength(JSON.stringify(compact.workers));
      assert.ok(compactBytes < rawBytes);
      await pool[3].executeJavaScript('document.querySelector(".price").remove()');
      assert.equal(recipes.find(instruction, await observation(pool[3], false)), undefined);
      console.log(JSON.stringify({ learnedReadWorkflow: 'PASS', aiCalls: 1, independentPages: 16, delayedPage: 'PASS', changedPageRejected: true, observationBytes: { full: rawBytes, compact: compactBytes }, actualAiUsage: response!.usage }));
      recipes.dispose();
    }
    if (process.env.TABINET_AI_CHECK === '1') {
      await runtime.send('Open https://example.com and https://example.org in two separate tabs. Read the heading and description on each page and put an individual finding with its source URL on my Kanban board. These are the complete instructions; no clarification is needed.');
      assert.equal(runtime.state.stage, 'approval', JSON.stringify(runtime.state.messages.slice(-2)));
      assert.equal(runtime.state.minions.length, 0);
      assert.equal(runtime.state.plan!.intents.length, 2);
      runtime.start();
      await finished(runtime);
      assert.ok(runtime.state.minions.every(m => m.result.includes('Example Domain') && m.result.includes('https://example.')));
      console.log(JSON.stringify({ liveCodexGoalToBrowser: 'PASS', aiCalls: runtime.state.calls, finishedMinions: runtime.state.minions.length }));
    }
    const beforePopup=new Set(runtime.workspace.boards().flatMap(b=>b.columns).map(c=>c.id));
    await wc.executeJavaScript('window.open("https://example.com", "_blank")');
    await sleep(400);
    const opened = runtime.workspace.boards().flatMap(b => b.columns).find(c => !beforePopup.has(c.id)&&c.columnUrl.startsWith('https://example.com'));
    assert.ok(opened, 'The browser link did not create a Tabinet tab.');
    assert.equal(opened.agentUserAgent, wc.getUserAgent());
    assert.equal(opened.deviceView, 'mobile');
    const popup = await runtime.workspace.tab(opened.id, new AbortController().signal);
    assert.ok(opened.spaceId,'Popup retains its originating Space ownership');
    assert.equal(popup.session,wc.session,'Popup remains in its Minion’s isolated browser session');
    assert.equal(popup.getUserAgent(), wc.getUserAgent());
    console.log(JSON.stringify({ linksOpenInTabinet: 'PASS', inheritedBrowserIdentity: 'PASS' }));
    runtime.dispose(); owner.destroy(); app.exit(0);
  } catch (error) { console.error(error); runtime.dispose(); owner.destroy(); app.exit(1); }
  finally { clearTimeout(watchdog); }
});
