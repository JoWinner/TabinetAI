import '../electron/profile';
import { app, BrowserWindow } from 'electron';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { registerIPCHandlers } from '../electron/IPC/IPCHandlers';
import { registerMissions } from '../electron/mission/runtime';
import { registerMaster } from '../electron/master/runtime';
import { savedDate } from '../src/master/date';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let owner: BrowserWindow;
const watchdog = setTimeout(() => { console.error('UI repair check timed out'); app.exit(1); }, 60000);
app.whenReady().then(async () => {
  let code = 0;
  try {
    for (const value of [undefined, '', 'not-a-date']) assert.equal(savedDate(value), 'Date unavailable');
    assert.notEqual(savedDate('2026-10-28T12:00:00Z'), 'Date unavailable');
    registerIPCHandlers();
    owner = new BrowserWindow({ show: false, width: 1380, height: 900, webPreferences: { preload: path.resolve('dist-electron/preload.js'), webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: false } });
    registerMissions(owner);
    const runtime = registerMaster(owner);
    Object.assign(runtime.state, { stage: 'finished', activity: 'Fixture goal complete', updatedAt: '', summary: 'The fixture was reviewed.', messages: [{ id: 'fixture-message', actor: 'You', text: 'Review the fixture', at: '2026-10-28T12:00:00Z' }], minions: [{ id: 'fixture-minion', number: 1, intent: { title: 'Review fixture', instruction: 'Read the fixture', url: 'https://example.test', view: 'desktop' }, status: 'done', activity: 'Review complete', result: 'Fixture result', steps: 1, visited: [] }] });
    await owner.loadFile(path.resolve('dist/index.html'));
    const ui = (script: string) => owner.webContents.executeJavaScript(`(async()=>(${script}))()`);
    const rect = (selector: string) => ui(`(()=>{const element=document.querySelector(${JSON.stringify(selector)});if(!element)throw Error('Missing fixture control: '+${JSON.stringify(selector)});return JSON.parse(JSON.stringify(element.getBoundingClientRect()));})()`);
    await sleep(500); await ui(`document.querySelector('#master-toggle').click()`); await sleep(80); await ui(`document.querySelector('[aria-label="Expand Master"]')?.click()`); await sleep(80);
    owner.webContents.debugger.attach('1.3');
    async function mouse(type: string, x: number, y: number, down = false) { await owner.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !down ? 'none' : 'left', buttons: down ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }); }
    async function drag(selector: string, dx: number, dy: number, corner = false) {
      const box = await rect(selector), x = corner ? box.right - 3 : box.x + box.width / 2, y = corner ? box.bottom - 3 : box.y + box.height / 2;
      await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, true);
      for (let step = 1; step <= 8; step++) { await mouse('mouseMoved', x + dx * step / 8, y + dy * step / 8, true); await sleep(15); }
      await mouse('mouseReleased', x + dx, y + dy); await sleep(80);
    }
    mkdirSync(path.resolve('output/playwright'), { recursive: true });
    async function screenshot(name: string) {
      // Let existing modal transitions finish before saving review evidence.
      await sleep(300);
      await owner.webContents.capturePage();
      await sleep(50);
      writeFileSync(path.resolve('output/playwright', name), (await owner.webContents.capturePage()).toPNG());
    }
    const before = await rect('.master-composer textarea');
    await drag('.master-composer textarea', 0, 90, true);
    const after = await rect('.master-composer textarea');
    console.log('Textarea pointer resize', JSON.stringify({ before, after }));
    assert.ok(Math.abs(after.height - before.height) > 30, 'A real pointer drag on the composer resize affordance must change its height');
    await ui(`(()=>{const field=document.querySelector('.master-composer textarea');const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;setter.call(field,'A follow-up after resizing');field.dispatchEvent(new Event('input',{bubbles:true}));})()`); await sleep(80);
    const afterTyping = await rect('.master-composer textarea');
    assert.ok(afterTyping.height >= after.height - 2, `Typing must preserve the user's chosen composer height: ${JSON.stringify({after,afterTyping})}`);
    assert.ok(await ui(`document.querySelector('#master-assistant').getBoundingClientRect().bottom<=innerHeight`), 'Resizing the input must keep the dock inside the viewport');
    await screenshot('ui-composer-resized.png');
    await ui(`document.querySelector('[aria-label="Expand input"]').click()`); await sleep(50);
    const expandedMinimum = await ui(`matchMedia('(max-height:700px)').matches ? Math.min(180, innerHeight * .28) : 180`);
    assert.ok((await rect('.master-composer textarea')).height >= expandedMinimum - 1, 'Expand respects the short viewport height cap after a manual resize');
    await ui(`document.querySelector('[aria-label="Shrink input"]').click()`); await sleep(50);
    assert.ok((await rect('.master-composer textarea')).height < 100, 'Shrink restores automatic input sizing');
    async function noBlanketHover(selector: string) {
      const box = await rect(selector); await mouse('mouseMoved', box.x + 12, box.y + 10); await sleep(30);
      const style = await ui(`(()=>{const element=document.querySelector(${JSON.stringify(selector)}),style=getComputedStyle(element);return {background:style.backgroundColor,shadow:style.boxShadow,hover:element.matches(':hover')};})()`);
      assert.equal(style.hover, true, `A real pointer must hover ${selector}`);
      assert.equal(style.background, 'rgba(0, 0, 0, 0)', `${selector} should retain its transparent background`);
      assert.equal(style.shadow, 'none', `${selector} should not gain an inset hover outline`);
    }
    await noBlanketHover('.master-heading');
    await noBlanketHover('.master-goals>button');
    await noBlanketHover('.master-worker>summary');
    await screenshot('ui-master-hover.png');
    await ui(`document.querySelector('.master-heading').focus()`);
    await owner.webContents.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await owner.webContents.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    assert.equal(await ui(`getComputedStyle(document.activeElement).outlineWidth`), '2px', 'Keyboard navigation keeps a visible focus outline');
    const dockBefore = await rect('#master-assistant');
    await drag('[aria-label="Resize Master"]', -100, -80);
    const dockAfter = await rect('#master-assistant');
    assert.ok(dockAfter.width < dockBefore.width - 70 && dockAfter.height < dockBefore.height - 50, `Pointer resize must change the dock: ${JSON.stringify({dockBefore,dockAfter})}`);
    await ui(`document.querySelector('[aria-label="Reset Master position and size"]').click()`); await sleep(50);
    runtime.state.updatedAt = '';
    await ui(`Array.from(document.querySelectorAll('.master-goals>button')).find(button=>button.textContent==='History').click()`); await sleep(150);
    assert.match(await ui(`document.querySelector('.tabinet-history-list').textContent`), /Date unavailable/);
    assert.doesNotMatch(await ui(`document.querySelector('.tabinet-history-list').textContent`), /Invalid Date/);
    await noBlanketHover('.tabinet-history-row>button:first-child');
    await screenshot('ui-history-hover.png');
    await owner.webContents.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await owner.webContents.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(100);
    const approval = await rect('[aria-label="Approval options"]');
    await mouse('mouseMoved', approval.x + 20, approval.y + 12); await mouse('mousePressed', approval.x + 20, approval.y + 12, true); await mouse('mouseReleased', approval.x + 20, approval.y + 12); await sleep(100);
    const menuItem = '[role="menuitemradio"]:last-child';
    const menuBefore = await ui(`getComputedStyle(document.querySelector(${JSON.stringify(menuItem)})).backgroundColor`);
    const item = await rect(menuItem); await mouse('mouseMoved', item.x + 30, item.y + item.height / 2); await sleep(50);
    assert.equal(await ui(`document.querySelector(${JSON.stringify(menuItem)}).matches(':hover')`), true);
    assert.notEqual(await ui(`getComputedStyle(document.querySelector(${JSON.stringify(menuItem)})).backgroundColor`), menuBefore, 'Actionable menu items keep their contextual hover highlight');
    await screenshot('ui-menu-hover.png');
    await owner.webContents.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await owner.webContents.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(80);
    owner.setSize(430, 850); await sleep(150);
    const narrow = await rect('#master-assistant'), viewport = await ui(`({width:innerWidth,height:innerHeight})`); assert.ok(narrow.left >= 0 && narrow.right <= viewport.width && narrow.bottom <= viewport.height, JSON.stringify({narrow,viewport}));
    await screenshot('ui-master-narrow.png');
    console.log(JSON.stringify({ composerPointerResizeAndTyping: 'PASS', expandAndShrink: 'PASS', dockPointerResize: 'PASS', restrainedHover: 'PASS', menuHover: 'PASS', missingHistoryDate: 'PASS', narrowDock: 'PASS' }));
  } catch (error) { code = 1; console.error(error); }
  finally { clearTimeout(watchdog); owner?.destroy(); app.exit(code); }
});
