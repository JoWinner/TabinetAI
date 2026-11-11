import '../electron/profile';
import { app, BrowserWindow, webContents } from 'electron';
import Store from 'electron-store';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { registerIPCHandlers } from '../electron/IPC/IPCHandlers';
import { registerMissions } from '../electron/mission/runtime';
import { registerMaster } from '../electron/master/runtime';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let owner: BrowserWindow;
const server = createServer((request, response) => {
  response.setHeader('content-type', 'text/html');
  response.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Live fixture ${request.url}</title><style>body{font:20px system-ui;padding:32px;background:#f6f8fb;color:#142b49}input{font:inherit;padding:12px}main{height:2400px}</style><h1>Live page ${request.url}</h1><input id="draft" placeholder="Keep this draft"><a href="/next">Next</a><main>State must survive expansion.</main><script>window.documentIdentity=Math.random();document.cookie='expanded=session-kept';</script>`);
});
const watchdog = setTimeout(() => { console.error('Expanded tabs check timed out'); app.exit(1); }, 45000);
app.on('window-all-closed', () => {});

async function checkSelectionRaces() {
  const fixture = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false } });
  try {
    await fixture.loadFile(path.join(process.env.TABINET_PROFILE!, 'selection-fixture.html'));
    const ui = (script: string) => fixture.webContents.executeJavaScript(script);
    async function untilSelected(id: string | null) {
      for (let i = 0; i < 50; i++) {
        if (await ui(`window.expandedSelection?.activeTabId===${JSON.stringify(id)}`)) return;
        await sleep(10);
      }
      throw Error(`Selection fixture did not select ${id}`);
    }
    for (let i = 0; i < 50 && !await ui('!!window.expandedSelection'); i++) await sleep(10);
    for (const id of ['a', 'b']) {
      await ui(`window.expandedSelection.expandTab({id:'${id}',title:'${id}',url:'https://example.test/${id}',boardId:'fixture'})`);
      await untilSelected(id);
    }
    await ui(`window.expandedSelection.selectTab('a')`); await untilSelected('a');
    await ui(`(()=>{
      window.pendingGuestReads=[];
      window.flushGuestReads=()=>window.pendingGuestReads.splice(0).forEach(resolve=>resolve(null));
      for(const id of ['a','b']) {
        const pane=document.createElement('section');pane.id='browser-'+id;
        const guest=document.createElement('webview');
        guest.executeJavaScript=()=>new Promise(resolve=>window.pendingGuestReads.push(resolve));
        pane.appendChild(guest);document.body.appendChild(pane);
      }
    })()`);
    await ui(`window.expandedSelection.selectTab('b');window.expandedSelection.selectTab('a');window.flushGuestReads()`);
    await sleep(160);
    assert.equal(await ui('window.expandedSelection.activeTabId'), 'a', 'Reselecting current A cancels an older pending B selection');
    await ui(`window.expandedSelection.selectTab(null);window.flushGuestReads()`); await untilSelected(null);
    await ui(`window.expandedSelection.selectTab('b');window.expandedSelection.selectTab(null);window.flushGuestReads()`);
    await sleep(160);
    assert.equal(await ui('window.expandedSelection.activeTabId'), null, 'Returning to current Workspace cancels pending B');
    await ui(`window.expandedSelection.selectTab('a');window.flushGuestReads()`); await untilSelected('a');
    await ui(`window.expandedSelection.selectTab('b');window.expandedSelection.closeTab('b');window.flushGuestReads()`);
    await sleep(160);
    assert.equal(await ui('window.expandedSelection.activeTabId'), 'a', 'Closing pending B preserves current A');
    assert.equal(await ui(`window.expandedSelection.tabs.some(tab=>tab.id==='b')`), false);
    await ui(`window.expandedSelection.selectTab('b');window.flushGuestReads()`); await sleep(160);
    assert.equal(await ui('window.expandedSelection.activeTabId'), 'a', 'A closed expanded tab cannot be selected by a stale handler');
    console.log('PASS: delayed guest reads cannot override reselection, Workspace return or closing the pending tab.');
  } finally { fixture.destroy(); }
}

app.whenReady().then(async () => {
  let code = 0;
  try {
    await checkSelectionRaces();
    if (process.env.TABINET_EXPANDED_SELECTION_ONLY) return;
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const column = (id: string, deviceView?: string) => ({ id, boardId: 'expanded-fixture', title: id === 'first' ? 'First live page' : 'Mobile live page', columnUrl: `${base}/${id}`, incognito: false, navigationHistory: [], currentHistoryIndex: -1, deviceView, agentUserAgent: 'Tabinet-Expanded-Fixture/1.0' });
    new Store().set('tabColumnBoards', [{ id: 'expanded-fixture', name: 'Fixture', columns: [column('first'), column('second', 'mobile')] }]);
    registerIPCHandlers();
    owner = new BrowserWindow({ show: false, width: 1440, height: 960, webPreferences: { preload: path.join(process.env.TABINET_PROFILE!, 'preload.cjs'), webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: false } });
    registerMissions(owner); registerMaster(owner);
    await owner.loadFile(path.resolve('dist/index.html'));
    const ui = (script: string) => owner.webContents.executeJavaScript(script);
    async function until(script: string, description: string) {
      const deadline = Date.now() + 7000;
      while (Date.now() < deadline) { if (await ui(script)) return; await sleep(50); }
      throw Error(description);
    }
    await until(`document.querySelectorAll('webview').length===2 && Array.from(document.querySelectorAll('webview')).every(tab=>{try{return !!tab.getWebContentsId()}catch{return false}})`, 'Fixture guests attach');
    const firstId = await ui(`document.querySelector('#browser-first webview').getWebContentsId()`);
    const secondId = await ui(`document.querySelector('#browser-second webview').getWebContentsId()`);
    const first = webContents.fromId(firstId)!, second = webContents.fromId(secondId)!;
    await sleep(300);
    const identity = await first.executeJavaScript(`document.querySelector('#draft').value='An unsaved draft';window.scrollTo(0,650);({identity:window.documentIdentity,scroll:scrollY,ua:navigator.userAgent,cookie:document.cookie})`);
    assert.equal(await ui(`!!document.querySelector('#browser-first [aria-label="Expand tab"]')`), true, 'Every source tab offers the approved live Expand tab control');
    await ui(`document.querySelector('#browser-first [aria-label="Expand tab"]').click()`); await sleep(250);
    const bounds = await ui(`(()=>{const r=document.querySelector('#browser-first').getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight}})()`);
    assert.equal(bounds.left, 0); assert.ok(Math.abs(bounds.right - bounds.width) < 1); assert.ok(Math.abs(bounds.bottom - bounds.height) < 1); assert.ok(bounds.top <= 64);
    assert.equal(await ui(`document.querySelector('#browser-first webview').getWebContentsId()`), firstId);
    assert.deepEqual(await first.executeJavaScript(`({identity:window.documentIdentity,scroll:scrollY,ua:navigator.userAgent,cookie:document.cookie})`), identity);
    assert.equal(await first.executeJavaScript(`document.querySelector('#draft').value`), 'An unsaved draft');
    assert.equal(await ui(`document.querySelectorAll('webview').length`), 2, 'Expansion creates no duplicate guest');
    await ui(`document.querySelector('#master-toggle').click()`); await sleep(80);
    assert.equal(await ui(`!!document.querySelector('#master-assistant:not([hidden])')`), true, 'Master opens over the live page');
    await ui(`document.querySelector('#master-toggle').click();document.querySelector('[aria-label="Show workspace"]').click()`); await sleep(80);
    assert.equal(await first.executeJavaScript(`document.querySelector('#draft').value`), 'An unsaved draft');
    await ui(`document.querySelector('#browser-second [aria-label="Expand tab"]').click()`); await sleep(250);
    assert.equal(await second.executeJavaScript(`innerWidth`), 390, 'Expanded mobile page retains its declared 390px viewport');
    assert.equal(await ui(`document.querySelectorAll('.expanded-page-tab').length`), 2, 'Expanded pages remain available as horizontal tabs');
    await ui(`document.querySelector('[data-expanded-tab="first"] .expanded-page-select').click()`);
    await until(`document.querySelector('#browser-first').classList.contains('is-expanded')`, 'First expanded page selected before navigation');
    let requestedSearch = '';
    first.session.webRequest.onBeforeRequest({ urls: ['https://www.google.com/search*'] }, (request, callback) => {
      requestedSearch = request.url; callback({ redirectURL: `${base}/query` });
    });
    await ui(`(()=>{const field=document.querySelector('#browser-first [aria-label="Website address or search"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'blue wireless mouse');field.dispatchEvent(new Event('input',{bubbles:true}));})()`); await sleep(40);
    await ui(`document.querySelector('#browser-first [aria-label="Search or open address"]').click()`);
    await until(`document.querySelector('#browser-first webview').getURL()===${JSON.stringify(`${base}/query`)}`, 'Search icon submits natural-language searches');
    assert.equal(new URL(requestedSearch).searchParams.get('q'), 'blue wireless mouse');
    await ui(`(()=>{const field=document.querySelector('#browser-first [aria-label="Website address or search"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,${JSON.stringify(`${base}/searched`)});field.dispatchEvent(new Event('input',{bubbles:true}));})()`); await sleep(40);
    await ui(`document.querySelector('#browser-first [aria-label="Search or open address"]').click()`);
    await until(`document.querySelector('#browser-first webview').getURL()===${JSON.stringify(`${base}/searched`)}`, 'Rightmost Search submits and navigates the existing guest');
    assert.equal(await ui(`document.querySelector('#browser-first webview').getWebContentsId()`), firstId);
    if (!process.env.TABINET_EXPANDED_SKIP_CAPTURES) {
      mkdirSync(path.resolve('output/playwright'), { recursive: true });
      await sleep(150);
      await owner.webContents.capturePage(); await sleep(80);
      writeFileSync(path.resolve('output/playwright/expanded-tabs-live.png'), (await owner.webContents.capturePage()).toPNG());
    }
    await ui(`document.querySelector('[aria-label="Close expanded First live page"]').click()`); await sleep(100);
    assert.equal(await ui(`document.querySelectorAll('webview').length`), 2, 'Closing expanded view preserves source guests');
    await ui(`document.querySelector('[aria-label="Show workspace"]').click()`); await sleep(80);
    assert.equal(await ui(`document.querySelector('#browser-first webview').getURL()`), `${base}/searched`);
    assert.equal(await second.executeJavaScript(`navigator.userAgent`), 'Tabinet-Expanded-Fixture/1.0');
    await ui(`document.querySelector('[data-expanded-tab="second"] .expanded-page-select').click()`);
    await until(`document.querySelector('#browser-second').classList.contains('is-expanded')`, 'Mobile tab is visibly selected before review');
    owner.setSize(440, 850); await sleep(250);
    const narrow = await ui(`(()=>{const page=document.querySelector('#browser-second').getBoundingClientRect();return {left:page.left,right:page.right,width:innerWidth,scroll:document.documentElement.scrollWidth}})()`);
    assert.equal(narrow.left, 0); assert.ok(Math.abs(narrow.right - narrow.width) < 1); assert.ok(narrow.scroll <= narrow.width);
    if (!process.env.TABINET_EXPANDED_SKIP_CAPTURES) {
      await owner.webContents.capturePage(); await sleep(80);
      writeFileSync(path.resolve('output/playwright/expanded-tabs-narrow.png'), (await owner.webContents.capturePage()).toPNG());
    }
    await ui(`document.querySelector('[aria-label="Show workspace"]').click()`); await sleep(80);
    const controlled = { ...column('controlled'), title: 'Controlled Space', spaceId: 'controlled-fixture', minionSnapshot: { number: 7, status: 'working', activity: 'Fixture browser work', result: '' } };
    await ui(`window.ipcAPI.saveColumn(${JSON.stringify(controlled)})`);
    await until(`!!document.querySelector('#browser-controlled webview')`, 'Controlled Space mounts');
    await ui(`document.querySelector('#browser-controlled [aria-label="Expand tab"]').click()`);
    await until(`document.querySelector('#browser-controlled').classList.contains('is-expanded')`, 'Controlled Space expands');
    assert.equal(await ui(`document.querySelector('#browser-controlled [aria-label="Search or open address"]').disabled`), true, 'AI-controlled Spaces retain disabled manual navigation');
    assert.equal(await ui(`getComputedStyle(document.querySelector('#browser-controlled webview')).pointerEvents`), 'none');
    assert.equal(await ui(`document.querySelector('#browser-controlled webview').tabIndex`), -1);
    await ui(`document.querySelector('#browser-controlled form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`);
    console.log('PASS: live guest/form/scroll/session preserved through expand, tab switching and return; declared mobile viewport and identity retained; Search handles queries and URL navigation in the same guest; Master overlays the page; closing expanded view keeps source; controlled Spaces block manual browser input.');
  } catch (error) { code = 1; console.error(error); }
  finally { clearTimeout(watchdog); owner?.destroy(); server.close(); app.exit(code); }
});
