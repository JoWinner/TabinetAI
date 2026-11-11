import '../electron/profile';
import { app, BrowserWindow, dialog, type WebContents } from 'electron';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { MasterRuntime } from '../electron/master/runtime';
import { observation } from '../electron/master/page';
import type { AgentWorkspace } from '../electron/master/workspace';
import type { BrowserAction, Decision, Minion, PageObservation } from '../src/master/types';

interface Internals {
  act(m:Minion,wc:WebContents,d:Decision,signal:AbortSignal,page:PageObservation):Promise<void>;
  run(revision:number,signal:AbortSignal):Promise<void>;
  ask:(...args:unknown[])=>Promise<unknown>;
  live:Map<string,WebContents>;
  manual:Set<string>;
  visuals:Map<string,{dataUrl:string;sent:boolean}>;
}
const server=createServer((_request,response)=>{
  response.setHeader('content-type','text/html');
  response.end(`<!doctype html><title>Runtime visual fixture</title><style>body{margin:0}button,input{position:absolute;width:150px;height:40px;left:60px}#normal{top:50px}#other{top:110px}#submit{top:170px}#password{top:230px}#file{top:290px}#animation{position:absolute;left:500px;top:20px;width:60px;height:60px;background:red}</style><button id="normal" onclick="window.normalClicks=(window.normalClicks||0)+1">Continue</button><button id="other" onclick="window.otherClicks=(window.otherClicks||0)+1">Explore</button><form onsubmit="event.preventDefault();window.sent=(window.sent||0)+1"><button id="submit" type="submit">Send message</button></form><input id="password" type="password" aria-label="Password" value="PRIVATE_PASSWORD"><input id="file" type="file" aria-label="Upload"><div id="animation"></div>`);
});
let owner:BrowserWindow|undefined,runtime:MasterRuntime|undefined;
const watchdog=setTimeout(()=>{console.error('Runtime visual fixture timed out');app.exit(1)},30000);
const signal=new AbortController().signal;
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function pendingApproval(){const end=Date.now()+3000;while(!runtime!.state.approval&&Date.now()<end)await sleep(10);assert(runtime!.state.approval,'Sensitive action waits for actual approval');return runtime!.state.approval!;}
app.whenReady().then(async()=>{
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  owner=new BrowserWindow({show:false,width:900,height:650,webPreferences:{offscreen:true,contextIsolation:true,nodeIntegration:false}});
  const wc=owner.webContents,url=`http://127.0.0.1:${(server.address() as {port:number}).port}/`;
  await owner.loadURL(url);
  const workspace={activity(){},stop(){},focus(){},kanban(){return []},inventory(){return []},groups(){return []},flush(){}} as unknown as AgentWorkspace;
  runtime=new MasterRuntime(owner,{workspace,changed(){}});
  const internal=runtime as unknown as Internals;
  const minion:Minion={id:'fixture',number:1,intent:{title:'Fixture',instruction:'Use the isolated fixture.',url,view:'desktop'},status:'working',activity:'Fixture',result:'',steps:0,visited:[url]};
  runtime.state.stage='working';runtime.state.minions=[minion];runtime.state.policy={allowVisual:true,allowedSites:['127.0.0.1'],blockedSites:[],approvalMode:'auto'};
  runtime.state.plan={title:'Fixture',explanation:'Use the isolated fixture.',intents:[minion.intent],createBoard:false};
  const act=(action:BrowserAction,page:PageObservation)=>internal.act(minion,wc,{action,activity:'Fixture'},signal,page);
  const capture=async()=>{const page=await observation(wc);await act({type:'screenshot'},page);return page;};
  let page=await capture();
  assert(!JSON.stringify(runtime.state).includes('data:image/'),'Transient screenshot does not enter saved messages/evidence/state');
  await wc.executeJavaScript("document.getElementById('animation').style.background='green'");
  await act({type:'coordinate',x:100,y:70},page);assert.equal(await wc.executeJavaScript('window.normalClicks'),1);
  assert.equal(runtime.state.approval,undefined,'Normal DOM coordinate uses semantic action risk');
  page=await capture();
  const sensitive=act({type:'coordinate',x:100,y:190},page);const approved=await pendingApproval();
  assert.equal(approved.sensitive,true);assert.equal(await wc.executeJavaScript('window.sent||0'),0);
  runtime.answer(approved.id,true);await sensitive;assert.equal(await wc.executeJavaScript('window.sent'),1);
  runtime.state.policy!.approvalMode='ask';page=await capture();
  const replaced=act({type:'coordinate',x:100,y:70},page);const rejected=assert.rejects(replaced,/changed|not visible/);
  const waiting=await pendingApproval();await wc.executeJavaScript("document.getElementById('normal').outerHTML='<button id=normal>Continue</button>'");runtime.answer(waiting.id,true);await rejected;
  runtime.state.policy!.approvalMode='auto';page=await capture();
  await act({type:'coordinate',x:100,y:250},page);assert.equal(minion.status,'manual');assert(!JSON.stringify(runtime.state).includes('PRIVATE_PASSWORD'));
  internal.manual.delete(minion.id);minion.status='working';
  page=await capture();await assert.rejects(act({type:'coordinate',x:100,y:310},page),/upload action/);
  let pickerCalls=0;const picker=dialog.showOpenDialog;dialog.showOpenDialog=(async()=>{pickerCalls++;return {canceled:true,filePaths:[]};}) as typeof dialog.showOpenDialog;
  try{const upload=act({type:'upload',target:page.controls.find(control=>control.inputType==='file')!.selector},page);const canceled=assert.rejects(upload,/No file was selected/);const request=await pendingApproval();assert.equal(pickerCalls,0);runtime.answer(request.id,true);await canceled;assert.equal(pickerCalls,1);}finally{dialog.showOpenDialog=picker;}
  minion.status='working';page=await capture();internal.live.set(minion.id,wc);
  const images:unknown[][]=[];let calls=0;
  internal.ask=async(...args:unknown[])=>{if(String(args[0]).includes('completion check'))return {checks:(args[1] as {assignments:{id:string}[]}).assignments.map(check=>({id:check.id,complete:true,reason:'The isolated visual fixture assertions passed.'}))};if(String(args[0]).includes('final answer'))return {answer:'Fixture completed.'};images.push((args[4]??[]) as unknown[]);return {decisions:[{ids:[minion.id],activity:'Fixture',action:++calls===1?{type:'wait',milliseconds:100}:{type:'done',result:'Fixture completed.'}}]};};
  await internal.run(0,signal);assert.equal(images.length,2);assert.equal(images[0].length,1);assert.equal(images[1].length,0,'Transient screenshot reaches Leader once');
  assert(!JSON.stringify(runtime.state).includes('data:image/'),'Transient screenshot never becomes persisted evidence');
  console.log('PASS: unrelated animation; normal semantic coordinate; sensitive submit approval; changed target rejection; password takeover; native-picker upload; transient screenshots delivered once and not persisted.');
  // Regression for coordinates from a stale screenshot: both controls are observed,
  // but exchanging their positions must not authorize the newly hit control.
  minion.status='working';runtime.state.stage='working';runtime.state.policy!.approvalMode='auto';
  await wc.executeJavaScript("document.getElementById('normal').onclick=()=>window.normalClicks=(window.normalClicks||0)+1;document.getElementById('normal').style.top='50px';document.getElementById('other').style.top='110px';void 0");
  page=await capture();await wc.executeJavaScript("document.getElementById('normal').style.top='110px';document.getElementById('other').style.top='50px'");
  await assert.rejects(act({type:'coordinate',x:100,y:70},page),/changed|inspect|screenshot/,'An already-observed control moving under old screenshot coordinates must be refused');
  await wc.executeJavaScript("document.getElementById('normal').style.top='50px';document.getElementById('other').style.top='110px'");
  page=await capture();await wc.executeJavaScript("document.getElementById('normal').textContent='Browse'");
  await assert.rejects(act({type:'coordinate',x:100,y:70},page),/changed|inspect|screenshot/,'Same-node label change cannot inherit screenshot targeting');
  console.log('PASS: stale screenshot cannot promote a moved/swapped or renamed control.');
}).then(()=>{clearTimeout(watchdog);runtime?.dispose();owner?.destroy();server.close();app.exit(0);}).catch(error=>{console.error(error);clearTimeout(watchdog);runtime?.dispose();owner?.destroy();server.close();app.exit(1);});
