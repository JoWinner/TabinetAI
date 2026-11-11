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
import { performPage, observation } from '../electron/master/page';
import type { MasterState, PageObservation } from '../src/master/types';

app.commandLine.appendSwitch('host-resolver-rules', 'MAP tabinet.test 127.0.0.1, MAP stalled.tabinet.test 127.0.0.1');
app.commandLine.appendSwitch('no-proxy-server');
app.disableHardwareAcceleration();
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const mail = (number: number) => ({ recipient: `person-${number}@fixture.invalid`, subject: `Subject ${number}`, body: `Individual message ${number}` });
const sent: { recipient: string; subject: string; body: string }[] = [];
let owner: BrowserWindow, runtime: ReturnType<typeof registerMaster>, base = '', staleTargetInjected = false, reviews = 0, reviewCalls = 0, rejectedCompletions = 0, firstSendAt = 0, slowResponseAt = 0;
let sourceTabId = '';
let policyRecoveryInjected=false;
const startedAt=Date.now();let firstFormOpenedAt=0;
const timers = new Set<ReturnType<typeof setTimeout>>();
function later(callback: () => void, ms: number) { const timer = setTimeout(() => { timers.delete(timer); callback(); }, ms); timers.add(timer); }
const watchdog = setTimeout(() => { console.error('Mail flow check timed out'); app.exit(1); }, 90000);
const server = createServer(async (request, response) => {
  if (request.url === '/stalled-image') { later(() => response.end(), 60000); return; }
  if (request.url === '/send') {
    let body = ''; for await (const chunk of request) body += chunk;
    sent.push(JSON.parse(body));
    firstSendAt ||= Date.now();
    later(() => { response.setHeader('content-type', 'application/json'); response.end(JSON.stringify({ sent: true })); }, 1200);
    return;
  }
  if (request.url === '/v1/chat/completions') {
    try {
      let body = ''; for await (const chunk of request) body += chunk;
      const envelope = JSON.parse(body), content = envelope.messages[1].content;
      const user = typeof content === 'string' ? content : content[0].text;
      const input = JSON.parse(user.slice(user.indexOf('\n') + 1).replace(/\nReturn only valid JSON\.$/, ''));
      const instructions = envelope.messages[0].content;
      if(input.conversation) assert.ok(input.openTabs.some((tab:{id:string;deviceView?:string;userAgent?:string})=>tab.id===sourceTabId&&tab.deviceView==='mobile'&&tab.userAgent==='TabinetFixture/1.0'));
      let result: unknown;
      if (instructions.includes('completion check')) {
        reviewCalls++;
        result = {checks:input.assignments.map((check:{id:string;page:PageObservation;assignment:{inputs:{recipient:string}}})=>{
          reviews++;
          const complete = check.page.text.includes(`Sent to ${check.assignment.inputs.recipient}`);
          if (!complete) rejectedCompletions++;
          return {id:check.id,complete,reason:complete?'The sent receipt names this assignment’s recipient.':'The page still says Sending. Wait and inspect the receipt; do not send again.'};
        })};
      } else if (instructions.includes('final answer')) result = { answer: input.findings.map((finding: { result: string }) => finding.result).join('\n') };
      else if (input.conversation) result = { reply: 'Send one message for each supplied recipient, then verify every sent receipt.', question: null, plan: { title: 'Ten individual fixture messages', explanation: 'Use ten independent mail pages and verify each recipient’s sent confirmation.', createBoard: false, intents: Array.from({ length: 10 }, (_, index) => ({ title: `Message ${index + 1}`, instruction: 'Send the assigned message once and verify its recipient-specific sent receipt', workflow: 'individual-mail', inputs: mail(index + 1), url: `${base}/mail/${index + 1}`, tabId:index===0?sourceTabId:undefined, view: 'desktop' })) } };
      else result = { decisions: await Promise.all(input.workers.map(async (worker: { id: string; captured: string; page: PageObservation; feedback?: { error: string }; lastAction?: string }) => {
        const target = (name: string) => { const control = worker.page.controls.find(c => c.name === name); assert.ok(control, name); return control.selector; };
        const page = worker.page;
        assert.ok(!page.text.includes('Loading mail'), 'Leader must not be asked to act on a loading shell');
        if(!firstFormOpenedAt&&page.controls.some(control=>control.name==='Send message')){
          const minion=runtime.state.minions.find(minion=>minion.id===worker.id)!;
          const wc=await runtime.workspace.tab(minion.columnId!,new AbortController().signal);
          assert.ok(await wc.mainFrame.executeJavaScript('window.nativeClicks>0'),'The ready worker actually received native input');firstFormOpenedAt||=Date.now();
        }
        let action: unknown;
        if(worker.captured&&!policyRecoveryInjected){policyRecoveryInjected=true;action={type:'click',target:target('Different site')};}
        else if (!worker.captured) action = { type: 'capture', fields: [{ label: 'Initial page', selector: 'h1' }], finish: false };
        else if (page.text.includes('Sent to')) action = { type: 'done', result: page.text };
        else if (page.text.includes('Sending')) action = worker.feedback ? { type: 'wait', milliseconds: 250 } : { type: 'done', result: 'Message sent.' };
        else if (page.controls.some(c => c.name === 'Send message')) {
          const previous = worker.lastAction ? JSON.parse(worker.lastAction) : undefined;
          if (previous?.type === 'click') action = { type: 'type', target: target('To'), input: 'recipient' };
          else if (previous?.input === 'recipient') action = { type: 'type', target: target('Subject'), input: 'subject' };
          else if (previous?.input === 'subject') action = { type: 'type', target: target('Message'), input: 'body' };
          else action = { type: 'click', target: target('Send message') };
        } else if (!page.controls.some(c => c.name === 'Compose')) action = { type: 'hover', target: target('Mail menu') };
        else {
          action = { type: 'click', target: target('Compose') };
          if (!staleTargetInjected) {
            staleTargetInjected = true;
            const minion = runtime.state.minions.find(m => m.id === worker.id)!;
            const wc = await runtime.workspace.tab(minion.columnId!, new AbortController().signal);
            await wc.mainFrame.executeJavaScript("document.querySelector('#compose').outerHTML=document.querySelector('#compose').outerHTML;void 0");
          }
        }
        return { ids: [worker.id], activity: 'Working on this recipient’s message', action };
      })) };
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      response.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: JSON.stringify(result) } }] })}\n\ndata: [DONE]\n\n`);
    } catch (error) { console.error(error); response.writeHead(500); response.end('fixture failure'); }
    return;
  }
  response.setHeader('content-type', 'text/html');
  const html = `<!doctype html><title>Mail fixture</title><main aria-busy="true">Loading mail…</main><img src="${base.replace('tabinet.test','stalled.tabinet.test')}/stalled-image" hidden><script>
    window.nativeClicks=0;window.nativeMoves=0;
    document.addEventListener('pointermove',e=>{if(e.isTrusted)window.nativeMoves++});
    document.addEventListener('click',e=>{if(e.isTrusted)window.nativeClicks++});
    window.compose=()=>{document.querySelector('main').innerHTML='<h1>Compose message</h1><label>To<input aria-label="To"></label><label>Subject<input aria-label="Subject"></label><label>Message<textarea aria-label="Message"></textarea></label><button id="send" type="button">Send message</button><p id="status">Draft</p>';document.querySelector('#send').addEventListener('click',async e=>{if(!e.isTrusted)return;const fields=document.querySelectorAll('input,textarea');const data={recipient:fields[0].value,subject:fields[1].value,body:fields[2].value};document.querySelector('#status').textContent='Sending…';document.querySelector('#send').disabled=true;await fetch('/send',{method:'POST',body:JSON.stringify(data)});document.querySelector('main').innerHTML='<h1>Mail</h1><p>Sent to '+data.recipient+' | '+data.subject+' | '+data.body+'</p>'})};
    setTimeout(()=>{const main=document.querySelector('main');main.setAttribute('aria-busy','false');main.innerHTML='<h1>Mail</h1><button id="menu">Mail menu</button><button id="compose" hidden onclick="window.compose()">Compose</button><a href="https://blocked.fixture.invalid/">Different site</a>';document.querySelector('#menu').addEventListener('pointerenter',e=>{if(e.isTrusted)document.querySelector('#compose').hidden=false})},800);
  </script>`;
  // A real response longer than the former 25-second attach window. Other pages
  // keep loading an unrelated resource even after their app is usable.
  if (request.url === '/mail/1') later(() => { slowResponseAt = Date.now(); response.end(html); }, 27000);
  else response.end(html);
});

app.whenReady().then(async () => {
  let code = 0;
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port; base = `http://tabinet.test:${port}`;
    saveSettings({ provider: 'compatible', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'mail-fixture', concurrency: 10, masterConcurrency: 10, timeoutSeconds: 10, autoRepair: true });
    registerIPCHandlers();
    owner = new BrowserWindow({ show: false, width: 1440, height: 950, webPreferences: { preload: path.resolve('dist-electron/preload.js'), webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: false } });
    owner.webContents.setBackgroundThrottling(false);
    registerMissions(owner); runtime = registerMaster(owner);
    await owner.loadFile(path.resolve('dist/index.html'));
    const ui = (script: string) => owner.webContents.executeJavaScript(script);
    async function screenshot(file: string) {
      owner.showInactive();
      await sleep(180);
      const target = path.resolve('output/playwright', file);
      mkdirSync(path.dirname(target), { recursive: true });
      owner.webContents.debugger.attach('1.3');
      try {
        const shot = await owner.webContents.debugger.sendCommand('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
        writeFileSync(target, Buffer.from(shot.data, 'base64'));
        writeFileSync(target.replace(/\.png$/, '.json'), JSON.stringify(await ui('({width:innerWidth,height:innerHeight,dialog:document.querySelector("[role=dialog]")?.textContent,text:document.body.innerText})'), null, 2));
      } finally { owner.webContents.debugger.detach(); }
      owner.hide();
    }
    async function untilUI(script:string){const end=Date.now()+3000;while(Date.now()<end){if(await ui(script))return;await sleep(30);}throw Error('Goal settings did not update.');}
    await ui('document.querySelector("#master-toggle").click()');
    await untilUI("!!document.querySelector('[aria-label=\"Goal limits and privacy\"]')");
    await ui("document.querySelector('[aria-label=\"Goal limits and privacy\"]').click()");
    await untilUI('!!document.querySelector(".master-goal-settings input[type=number]")');
    assert.deepEqual(await ui('[...document.querySelectorAll(".master-goal-settings input[type=number]")].slice(0,5).map(input=>({value:input.value,placeholder:input.placeholder}))'),Array.from({length:5},()=>({value:'',placeholder:'Unlimited'})));
    await screenshot('unlimited-goal-settings.png');
    const changeStep=(value:string)=>ui(`(()=>{const input=document.querySelectorAll('.master-goal-settings input[type=number]')[1];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await changeStep('77');await ui('document.querySelector(".master-goal-settings form").requestSubmit()');
    await untilUI('(async()=> (await window.master.state()).limits.maxSteps===77)()');
    await ui("document.querySelector('[aria-label=\"Goal limits and privacy\"]').click()");
    await untilUI('!!document.querySelector(".master-goal-settings input[type=number]")');
    await changeStep('');await ui('document.querySelector(".master-goal-settings form").requestSubmit()');
    await untilUI('(async()=> (await window.master.state()).limits.maxSteps===0)()');
    await ui(`window.master.configure(${JSON.stringify(defaultLimits)},${JSON.stringify({ ...defaultPolicy, approvalMode: 'full', allowedSites: ['tabinet.test'] })})`);
    const source=runtime.workspace.newTab('User device source',`${base}/mail/1`);source.deviceView='mobile';source.agentUserAgent='TabinetFixture/1.0';sourceTabId=source.id;runtime.workspace.flush();
    await ui('window.master.send("Send ten separate fixture emails, one to each assigned address")');
    const end = Date.now() + 65000;
    let state: MasterState = runtime.state;
    while (Date.now() < end) {
      state = await ui('window.master.state()');
      assert.ok(state.minions.every(m=>m.status!=='attention'),JSON.stringify(state.minions.filter(m=>m.status==='attention').map(m=>({number:m.number,activity:m.activity}))));
      assert.notEqual(state.stage, 'attention', JSON.stringify(state.minions.map(m => ({ status: m.status, activity: m.activity }))));
      assert.equal(state.approval, undefined);
      if (state.stage === 'finished') break;
      await sleep(80);
    }
    assert.equal(state.stage, 'finished', 'All ten Minions should finish without owner retries: '+JSON.stringify(state.minions.map(m=>({number:m.number,status:m.status,activity:m.activity,steps:m.steps}))));
    assert.equal(state.minions.length, 10);
    assert.equal(sent.length, 10, 'Uncertain sending must never produce a duplicate');
    assert.equal(new Set(sent.map(message => message.recipient)).size, 10);
    for (let number = 1; number <= 10; number++) assert.deepEqual(sent.find(message => message.recipient === mail(number).recipient), mail(number));
    const sessions = new Set();
    for (const minion of state.minions) {
      assert.equal(minion.status, 'done');
      assert.ok((minion.browserProgress?.clicks??0)>=2,'Leader retains actual dispatched click progress');
      if(minion.number===1){const copied=await runtime.workspace.tab(minion.columnId!,new AbortController().signal);assert.equal(copied.getUserAgent(),'TabinetFixture/1.0','A source identity is cloned into the Minion Space');}
      assert.ok(minion.result.includes(mail(minion.number).recipient));
      const wc = await runtime.workspace.tab(minion.columnId!, new AbortController().signal); sessions.add(wc.session);
      assert.deepEqual(await wc.mainFrame.executeJavaScript('({width:innerWidth,height:innerHeight})'),{width:1600,height:1000},'A desktop assignment keeps its full viewport inside a narrow preview');
      assert.ok(await wc.mainFrame.executeJavaScript('window.nativeMoves > 0 && window.nativeClicks >= 2'), 'Each page received native mouse input');
    }
    assert.equal(runtime.workspace.boards().flatMap(board=>board.columns).find(column=>column.id===sourceTabId)?.deviceView,'mobile','The personal source keeps its device view');
    assert.equal(runtime.workspace.live(sourceTabId)?.getUserAgent(),'TabinetFixture/1.0','The personal source keeps its identity');
    assert.equal(sessions.size, 10); assert.ok(staleTargetInjected); assert.ok(policyRecoveryInjected);assert.ok(reviews >= 10); assert.ok(rejectedCompletions > 0);
    assert.ok(reviewCalls<reviews,'Completion checks should batch independent results instead of spending one call per Minion');
    assert.ok(slowResponseAt>0,'The delayed route was actually requested');
    assert.ok(firstFormOpenedAt>0&&firstFormOpenedAt<slowResponseAt&&firstSendAt<slowResponseAt,'Ready workers receive native input and finish messages while another page is still loading: '+JSON.stringify({firstFormOpenedMs:firstFormOpenedAt-startedAt,firstSendMs:firstSendAt-startedAt,slowResponseMs:slowResponseAt-startedAt}));
    const first=state.minions[0],firstPage=await runtime.workspace.tab(first.columnId!,new AbortController().signal);
    owner.showInactive();
    await ui(`(()=>{const pane=document.getElementById(${JSON.stringify('browser-'+first.columnId)}).parentElement;pane.style.width='520px';pane.style.height='500px';})()`);
    const preview=await ui(`(()=>{const view=document.getElementById(${JSON.stringify('browser-'+first.columnId)}).querySelector('webview');return {width:view.clientWidth,height:view.clientHeight}})()`);
    const expectedScale=Math.min(1,preview.width/1600,preview.height/1000),resizeDeadline=Date.now()+3000;
    while(Math.abs(((await observation(firstPage)).viewport?.previewScale??1)-expectedScale)>0.001&&Date.now()<resizeDeadline)await sleep(30);
    assert.ok(Math.abs(((await observation(firstPage)).viewport?.previewScale??1)-expectedScale)<0.001,'The preview resize reaches its browser Space');
    assert.deepEqual(await firstPage.mainFrame.executeJavaScript('({width:innerWidth,height:innerHeight})'),{width:1600,height:1000},'Resizing the preview preserves the desktop viewport');
    await firstPage.mainFrame.executeJavaScript("const probe=document.createElement('button');probe.id='scaled-probe';probe.textContent='Scaled target';probe.style.cssText='position:fixed;right:8px;bottom:8px';probe.onclick=event=>{window.scaledClick=event.isTrusted};document.body.append(probe);void 0");
    await performPage(firstPage,{type:'click',target:'#scaled-probe'});
    assert.equal(await firstPage.mainFrame.executeJavaScript('window.scaledClick'),true,'Native input reaches the bottom corner after preview resizing');
    const pointerWidth=await firstPage.mainFrame.executeJavaScript('document.getElementById("__tabinet-action-pointer").getBoundingClientRect().width');
    assert.ok(Math.abs(pointerWidth*Math.min(1,preview.width/1600,preview.height/1000)-26)<1,'The blue pointer keeps a readable on-screen size in scaled previews: '+JSON.stringify({pointerWidth,preview}));
    await untilUI('document.body.innerText.includes("person-10@fixture.invalid")');
    await screenshot('mail-flow-complete.png');
    const report={status:'PASS',at:new Date().toISOString(),independentSpaces:10,nativeMouse:'PASS',desktopViewport:'1600x1000',resizedPreview:'PASS',sourceIdentityClone:'PASS',delayedResponsePast25Seconds:'PASS',stalledResources:'PASS',freshTextAfterCapture:'PASS',changedControlRecovery:'PASS',checkedCompletions:reviews,reviewCalls,refusedPrematureCompletions:rejectedCompletions,distinctMessages:sent.length,duplicates:0,firstFormOpenedMs:firstFormOpenedAt-startedAt,firstSendMs:firstSendAt-startedAt,slowResponseMs:slowResponseAt-startedAt};
    writeFileSync(path.resolve('output/playwright/mail-flow-result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
  } catch (error) { code = 1;mkdirSync(path.resolve('output/playwright'),{recursive:true});writeFileSync(path.resolve('output/playwright/mail-flow-result.json'),JSON.stringify({status:'FAIL',at:new Date().toISOString(),error:String(error)},null,2));console.error(error); }
  finally { clearTimeout(watchdog); for (const timer of timers) clearTimeout(timer); owner?.destroy(); server.closeAllConnections(); server.close(); app.exit(code); }
});
