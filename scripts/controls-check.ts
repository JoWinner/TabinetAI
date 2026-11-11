import '../electron/profile';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { registerIPCHandlers } from '../electron/IPC/IPCHandlers';
import { registerMissions } from '../electron/mission/runtime';
import { registerMaster, validatePlan } from '../electron/master/runtime';
import { readSettings, saveSettings } from '../electron/mission/store';
import { defaultLimits, requiresApproval } from '../electron/master/policy';
import { observation, showTarget } from '../electron/master/page';
import type { MasterState } from '../src/master/types';

app.commandLine.appendSwitch('host-resolver-rules', 'MAP tabinet.test 127.0.0.1');
app.commandLine.appendSwitch('no-proxy-server');
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let owner: BrowserWindow, base = '', attachedText = false, attachedImage = false;
const watchdog = setTimeout(() => { console.error('Controls check timed out'); app.exit(1); }, 120000);
const server = createServer(async (request, response) => {
  if (request.url === '/v1/models') { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify({ data: [{ id: 'fixture-model-v2' }] })); return; }
  if (request.url === '/v1/chat/completions') {
    try {
      let body = '';for await (const chunk of request) body += chunk;
      const envelope = JSON.parse(body), content = envelope.messages[1].content;
      const user = typeof content === 'string' ? content : content[0].text;
      const input = JSON.parse(user.slice(user.indexOf('\n') + 1).replace(/\nReturn only valid JSON\.$/, ''));
      let result: unknown;
      if (envelope.messages[0].content.includes('completion check')) result={checks:input.assignments.map((check:{id:string;page:{text:string}})=>({id:check.id,complete:check.page.text.includes('Deleted'),reason:'The fixture displays the observed final control state.'}))};
      else if (envelope.messages[0].content.includes('final answer')) result = { answer: `The fixture controls were operated and the real image captured. Source: ${base}/work` };
      else if (input.conversation) {
        attachedText ||= input.conversation.some((m: { files?: { text?: string }[] }) => m.files?.some(f => f.text?.includes('owner attachment evidence')));
        attachedImage ||= Array.isArray(content) && content.some((part: { type: string }) => part.type === 'image_url');
        result = { reply: 'I will operate the fixture controls.', question: null, plan: { title: 'Approval and feedback check', explanation: 'Operate real fixture controls, capture its image and report the result.', createBoard: false, intents: [1,2,3].map(number=>({ title: `Fixture ${number}`, instruction: `Use the fixture controls independently ${number}`, url: `${base}/work`, view: 'desktop' })) } };
      } else result = { decisions: input.workers.map((worker: { id: string; steps: number; page: { controls: { name: string; selector: string }[]; images: { selector: string }[] } }) => {
        const target = (name: string) => { const control = worker.page.controls.find(c => c.name === name);assert.ok(control, name);return control.selector; };
        const actions = [
          () => ({ type: 'type', target: target('Search fixture'), text: `actual typed query ${worker.id}` }),
          () => ({ type: 'click', target: target('Continue') }),
          () => ({ type: 'select', target: target('Choice'), value: 'two' }),
          () => ({ type: 'click', target: target('Delete item') }),
          () => ({ type: 'screenshot' }),
          () => ({ type: 'captureImage', target: worker.page.images[0].selector }),
          () => ({ type: 'done', result: `Observed fixture complete. Source: ${base}/work` }),
        ];
        return { ids: [worker.id], activity: `Fixture action ${worker.steps + 1}`, action: actions[worker.steps]() };
      }) };
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      response.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: JSON.stringify(result) } }] })}\n\ndata: [DONE]\n\n`);
    } catch (error) { console.error(error);response.writeHead(500);response.end(); }
    return;
  }
  response.setHeader('Content-Type', 'text/html');
  response.end(`<html><head><title>Tabinet controls fixture</title></head><body style="font:18px system-ui;padding:24px;background:white"><main><h1>Browser control evidence</h1><input type="search" aria-label="Search fixture"><button type="button" onclick="document.querySelector('#status').textContent='Continued'">Continue</button><select aria-label="Choice"><option value="one">One</option><option value="two">Two</option></select><button type="button" onclick="document.querySelector('#status').textContent='Deleted'">Delete item</button><p id="status">Ready</p><canvas width="280" height="160" aria-label="Generated fixture image"></canvas></main><script>const ctx=document.querySelector('canvas').getContext('2d');ctx.fillStyle='#0872dc';ctx.fillRect(0,0,280,160);ctx.fillStyle='white';ctx.font='24px sans-serif';ctx.fillText('Actual page image',24,88);</script></body></html>`);
});

function pdfFixture() {
  const stream = 'BT /F1 12 Tf 40 100 Td (PDF attachment evidence) Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let data = '%PDF-1.4\n';const offsets = [0];objects.forEach((object, i) => { offsets.push(Buffer.byteLength(data)); data += `${i + 1} 0 obj\n${object}\nendobj\n`; });const xref = Buffer.byteLength(data);data += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset => String(offset).padStart(10,'0')+' 00000 n ').join('\n')}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;return [...Buffer.from(data)];
}

app.whenReady().then(async () => {
  let code = 0;
  try {
    for (const mode of ['ask','auto','full'] as const) for (const sensitive of [false,true]) assert.equal(requiresApproval(mode,sensitive),mode==='ask'||(mode==='auto'&&sensitive));
    await new Promise<void>(resolve => server.listen(0,'127.0.0.1',resolve));
    const port = (server.address() as { port: number }).port;base = `http://tabinet.test:${port}`;
    assert.equal(readSettings().masterConcurrency,100,'The default must not become a ceiling');
    saveSettings({ provider:'compatible',baseUrl:`http://127.0.0.1:${port}/v1`,model:'fixture-model',concurrency:1,timeoutSeconds:15,autoRepair:false });
    assert.equal(saveSettings({...readSettings(),masterConcurrency:512}).masterConcurrency,512);
    assert.equal(saveSettings({...readSettings(),masterConcurrency:null}).masterConcurrency,null,'No limit must survive persistence');
    assert.equal(validatePlan({title:'User selected large goal',explanation:'Preserve all assignments',createBoard:false,intents:Array.from({length:1001},(_,index)=>({title:`Assignment ${index}`,instruction:`Distinct work ${index}`,url:`${base}/work`,view:'desktop'}))}).intents.length,1001,'No hidden 100/1000 assignment ceiling');
    registerIPCHandlers();owner = new BrowserWindow({ show:false,width:1380,height:900,webPreferences:{preload:path.resolve('dist-electron/preload.js'),webviewTag:true,contextIsolation:true,nodeIntegration:false,sandbox:false} });
    registerMissions(owner);const runtime = registerMaster(owner);
    // Hold the first real text action at a barrier. All three independently
    // targeted Minions must enter before any action can complete.
    const originalAct=(runtime as any).act.bind(runtime);let concurrentInputs=0;
    let releaseInputs:()=>void;const inputBarrier=new Promise<void>(resolve=>{releaseInputs=resolve;});
    (runtime as any).act=async(...args:any[])=>{if(args[2].action.type==='type'&&concurrentInputs<3){concurrentInputs++;if(concurrentInputs===3)releaseInputs();await Promise.race([inputBarrier,sleep(5000).then(()=>{throw Error('Independent browser input was serialized');})]);}return originalAct(...args);};
    await owner.loadFile(path.resolve('dist/index.html'));
    const ui = async (script: string) => {try{return await owner.webContents.executeJavaScript(`(async()=>(${script}))()`);}catch(error){throw Error(`${script.slice(0,160)}: ${String(error)}`);}};
    async function until(predicate: (state: MasterState) => boolean) { const deadline=Date.now()+30000;while(Date.now()<deadline){const state=await ui('window.master.state()') as MasterState;if(predicate(state))return state;if(state.stage==='attention')throw Error(JSON.stringify(state));await sleep(60);}throw Error('State wait timed out: '+JSON.stringify(runtime.state)); }
    await sleep(400);await ui(`document.querySelector('#master-toggle').click()`);
    const models = await ui('window.master.models()');assert.equal(models.current,'fixture-model');assert.ok(models.models.some((m:{id:string})=>m.id==='fixture-model-v2'));
    await ui(`window.master.setApprovalMode('auto')`);
    await ui(`window.master.configure(${JSON.stringify(defaultLimits)}, {...(await window.master.state()).policy, allowVisual:true})`);
    const file = await ui(`window.master.prepareAttachment('note.txt',new Uint8Array(${JSON.stringify([...Buffer.from('owner attachment evidence')])}))`);assert.equal(file.text,'owner attachment evidence');
    const pdf = await ui(`window.master.prepareAttachment('source.pdf',new Uint8Array(${JSON.stringify(pdfFixture())}))`);assert.match(pdf.text,/PDF attachment evidence/);
    const zip=new JSZip();zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');zip.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');zip.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Word attachment evidence</w:t></w:r></w:p></w:body></w:document>');const docx=await zip.generateAsync({type:'uint8array'});assert.match((await ui(`window.master.prepareAttachment('source.docx',new Uint8Array(${JSON.stringify([...docx])}))`)).text,/Word attachment evidence/);
    await assert.rejects(ui(`window.master.prepareAttachment('bad.exe',new Uint8Array([1,2,3]))`),/file type/i);
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    const image = await ui(`window.master.prepareAttachment('upload.png',new Uint8Array(${JSON.stringify([...Buffer.from(png,'base64')])}))`);
    await ui(`window.master.send('Operate the fixture',${JSON.stringify([file,image])})`);
    const pending = await until(s=>!!s.approval);assert.equal(pending.approval!.sensitive,true);assert.match(pending.approval!.description,/Delete item/);assert.equal(pending.minions[0].steps,4,'Routine typing, clicks and selection must not interrupt auto mode');
    const wc = await runtime.workspace.tab(pending.minions[0].columnId!,new AbortController().signal);
    assert.equal(concurrentInputs,3,'All three browser input actions must be in flight together');
    assert.equal(new Set(runtime.state.minions.map(m=>runtime.workspace.live(m.columnId!)?.session)).size,3,'Minions need separate browser sessions');
    assert.equal(await wc.executeJavaScript(`document.querySelector('input').value`),`actual typed query ${pending.minions[0].id}`);
    assert.equal(await wc.executeJavaScript(`document.querySelector('select').value`),'two');
    const observed = await observation(wc);await showTarget(wc,observed.controls.find(c=>c.name==='Continue')!.selector);
    assert.equal(await wc.executeJavaScript(`!!document.getElementById('__tabinet-action-pointer')`),true);
    mkdirSync(path.resolve('output/playwright'),{recursive:true});writeFileSync(path.resolve('output/playwright/controls-pointer.png'),(await wc.capturePage()).toPNG());
    await ui(`window.missions.saveSettings({...await window.missions.settings(),masterConcurrency:1})`);
    await ui(`window.master.setApprovalMode('full')`);const completed = await until(s=>s.stage==='finished');assert.ok(completed.minions.every(m=>m.status==='done'),'Lower admission limit must drain already-running Minions');assert.equal(completed.minions[0].evidence?.filter(e=>e.image).length,2);assert.equal(await wc.executeJavaScript(`document.querySelector('#status').textContent`),'Deleted');assert.ok(attachedText&&attachedImage,'Files must actually reach the provider');
    await ui(`window.missions.saveSettings({...await window.missions.settings(),masterConcurrency:null})`);
    await sleep(250);
    assert.match(await ui(`document.querySelector('.master-model-trigger').textContent`),/fixture-model/);
    await ui(`(()=>{const transfer=new DataTransfer();transfer.items.add(new File(['drop file evidence'],'dropped.txt',{type:'text/plain'}));document.querySelector('.master-input-area').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));})()`);await sleep(180);assert.match(await ui(`document.querySelector('.master-input-area .master-attachment').textContent`),/dropped.txt/);
    await ui(`document.querySelector('[aria-label="Remove dropped.txt"]').click()`);
    await ui(`document.querySelector('[aria-label="Mute alert sounds"]').click()`);assert.equal(await ui(`localStorage.getItem('tabinet.master.sound')`),'off');await ui(`document.querySelector('[aria-label="Enable alert sounds"]').click()`);
    await ui(`document.querySelector('[aria-label="Expand input"]').click()`);await sleep(60);assert.ok(await ui(`document.querySelector('.master-composer textarea').clientHeight>=170`));
    await ui(`document.querySelector('[aria-label="Shrink input"]').click()`);
    const before = await ui(`JSON.parse(JSON.stringify(document.querySelector('#master-assistant').getBoundingClientRect()))`);
    const grip = await ui(`JSON.parse(JSON.stringify(document.querySelector('[aria-label="Move Master"]').getBoundingClientRect()))`);
    if(!owner.webContents.debugger.isAttached())owner.webContents.debugger.attach('1.3');
    await owner.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:grip.x+25,y:grip.y+8});await owner.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',x:grip.x+25,y:grip.y+8,button:'left',clickCount:1});await owner.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:grip.x+85,y:grip.y-55,button:'left',buttons:1});await owner.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x:grip.x+85,y:grip.y-55,button:'left',clickCount:1});await sleep(100);
    const after = await ui(`JSON.parse(JSON.stringify(document.querySelector('#master-assistant').getBoundingClientRect()))`);assert.ok(Math.abs(after.x-before.x)>20||Math.abs(after.y-before.y)>20,`Pointer dragging must move the dock: ${JSON.stringify({before,after,grip})}`);
    await ui(`document.querySelector('[aria-label="Resize Master"]').focus()`);owner.webContents.sendInputEvent({type:'keyDown',keyCode:'LEFT'});owner.webContents.sendInputEvent({type:'keyUp',keyCode:'LEFT'});await sleep(100);assert.ok(await ui(`document.querySelector('#master-assistant').getBoundingClientRect().width<${after.width}`));
    await ui(`document.querySelector('[aria-label="Reset Master position and size"]').click()`);
    const approvalButton=await ui(`JSON.parse(JSON.stringify(document.querySelector('[aria-label="Approval options"]').getBoundingClientRect()))`);
    await owner.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',x:approvalButton.x+20,y:approvalButton.y+12,button:'left',clickCount:1});await owner.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x:approvalButton.x+20,y:approvalButton.y+12,button:'left',clickCount:1});await sleep(120);assert.equal(await ui(`document.querySelectorAll('[role="menuitemradio"]').length`),3);
    await sleep(180);writeFileSync(path.resolve('output/playwright/controls-approval.png'),(await owner.webContents.capturePage()).toPNG());
    await owner.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await owner.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await sleep(180);
    assert.equal(await ui(`document.querySelector('#master-assistant').hidden`),false,'Escape closes the menu before hiding Master');
    writeFileSync(path.resolve('output/playwright/controls-desktop.png'),(await owner.webContents.capturePage()).toPNG());
    owner.setSize(430,850);await sleep(180);const narrow = await ui(`({width:innerWidth,box:JSON.parse(JSON.stringify(document.querySelector('#master-assistant').getBoundingClientRect()))})`);assert.ok(narrow.box.right<=narrow.width+1&&narrow.box.left>=0);writeFileSync(path.resolve('output/playwright/controls-narrow.png'),(await owner.webContents.capturePage()).toPNG());
    await ui(`window.master.setApprovalMode('ask')`);await ui(`window.master.newGoal('Operate the fixture')`);const plan = await until(s=>s.stage==='approval');assert.equal(plan.minions.length,0);await ui('window.master.start()');const ask = await until(s=>!!s.approval);assert.equal(ask.approval!.sensitive,false);await ui(`window.master.control('stop')`);assert.equal((await ui('window.master.state()')).policy?.approvalMode,'ask');
    console.log(JSON.stringify({approvalModes:'PASS',routineActions:'PASS',sensitiveAction:'PASS',pendingFullAccess:'PASS',askBeforeStart:'PASS',stopWhileAsking:'PASS',default100:'PASS',custom512:'PASS',unlimitedPersistence:'PASS',plan1001:'PASS',independentBrowserInputs:3,modelCatalog:'PASS',attachmentsToProvider:'PASS',pdfAndWordText:'PASS',imagePreviews:'PASS',actualPointer:'PASS',expandInput:'PASS',dragAndResize:'PASS',responsiveDock:'PASS'}));
  } catch(error) { code=1;console.error(error); }
  finally {clearTimeout(watchdog);server.close();owner?.destroy();app.exit(code);}
});
