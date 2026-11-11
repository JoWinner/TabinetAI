import { app, BrowserWindow } from 'electron';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MasterRuntime } from '../electron/master/runtime';
import { saveSettings } from '../electron/mission/store';
import { codexModel } from '../electron/master/models';
import { defaultLimits, defaultPolicy } from '../electron/master/policy';
import { AgentWorkspace } from '../electron/master/workspace';
import { BrowserActionError } from '../electron/master/page';
import type { Decision, MasterState, Minion } from '../src/master/types';
import '../electron/main';

const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const directory=path.resolve('output/live-browser-goal');mkdirSync(directory,{recursive:true});
const goal='Use exactly ten Minions to compare Yellowstone, Yosemite, Grand Canyon, Zion, Rocky Mountain, Acadia, Olympic, Glacier, Everglades, and Joshua Tree national parks. Give each Minion one park. Start on that park’s English Wikipedia article. Each Minion must actually scroll down the article, click at least two relevant on-page section or article links, and scroll again to inspect what opened. Find one distinctive landscape feature and one specific plant or animal, with the actual page URLs. Keep each park’s findings separate and put them on the existing Kanban board, then give me a concise comparison. This is a browser interaction check as well as research, so perform the scrolling and clicks rather than only capturing the starting page. Use public pages only; do not sign in, send messages, download files, or buy anything.';
const actions:{number:number;type:string;at:string;ok?:boolean;error?:string;details?:unknown;urlBefore?:string;urlAfter?:string;viewport?:{width:number;height:number;scrollHeight:number}}[]=process.env.TABINET_LIVE_RESUME&&existsSync(path.join(directory,'progress.json'))?JSON.parse(readFileSync(path.join(directory,'progress.json'),'utf8')).actions:[];
const prototype=MasterRuntime.prototype as unknown as {act:(...args:unknown[])=>Promise<void>};
const original=prototype.act;
prototype.act=async function(...args:unknown[]){
  const minion=args[0] as Minion,decision=args[2] as Decision;
  const wc=args[1] as Electron.WebContents;
  const action={number:minion.number,type:decision.action.type,at:new Date().toISOString(),urlBefore:wc.getURL()} as typeof actions[number];actions.push(action);
  try{action.viewport=await wc.mainFrame.executeJavaScript('({width:innerWidth,height:innerHeight,scrollHeight:document.scrollingElement.scrollHeight})');await original.apply(this,args);action.ok=true;action.urlAfter=wc.getURL();}catch(error){action.ok=false;action.error=error instanceof Error?error.message:String(error);action.details=error instanceof BrowserActionError?error.details:undefined;throw error;}
};

app.whenReady().then(async()=>{
  const owner=BrowserWindow.getAllWindows().find(window=>window.webContents.getType()==='window')!;
  owner.setTitle('Tabinet · live 10-Minion browser check');
  owner.showInactive();
  const ui=(script:string)=>owner.webContents.executeJavaScript(script);
  const screenshot=async(file:string)=>{
    owner.webContents.debugger.attach('1.3');
    try{const shot=await owner.webContents.debugger.sendCommand('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});writeFileSync(path.join(directory,file),Buffer.from(shot.data,'base64'));}
    finally{owner.webContents.debugger.detach();}
  };
  const controlFile=path.join(directory,'control.json');
  const controls=setInterval(()=>{
    if(!existsSync(controlFile))return;
    const command=JSON.parse(readFileSync(controlFile,'utf8'));unlinkSync(controlFile);
    if(command.action==='close')void ui("window.master.control('stop')").finally(()=>app.quit());
  },500);app.once('before-quit',()=>clearInterval(controls));
  while(owner.webContents.isLoadingMainFrame())await sleep(100);
  saveSettings({provider:'codex',baseUrl:'https://api.openai.com/v1',model:codexModel(),concurrency:10,masterConcurrency:10,timeoutSeconds:35,autoRepair:true});
  const limits={...defaultLimits};
  const policy={...defaultPolicy,allowedSites:['en.wikipedia.org'],approvalMode:'auto',allowVisual:true};
  writeFileSync(path.join(directory,'goal.txt'),goal);
  if(process.env.TABINET_LIVE_RESUME){
    const state=await ui('window.master.state()') as MasterState;
    const keep=new Set(state.minions.map(minion=>minion.columnId));
    const workspace=new AgentWorkspace(owner);
    for(const tab of workspace.inventory())if(!keep.has(tab.id))workspace.manage({type:'workspace',operation:'closeTab',id:tab.id});
    workspace.dispose();
    await ui(`window.master.configure(${JSON.stringify(limits)},${JSON.stringify(policy)})`);await ui('window.master.retry()');
  }
  else {await ui("window.master.setApprovalMode('ask')");await ui(`window.master.newGoal(${JSON.stringify(goal)})`);await ui(`window.master.configure(${JSON.stringify(limits)},${JSON.stringify(policy)})`);await ui("window.master.setApprovalMode('auto')");}
  const end=Date.now()+15*60000;let last='',nextScreenshot=Date.now()+10000;
  while(Date.now()<end&&!owner.isDestroyed()){
    const state=await ui('window.master.state()') as MasterState;
    const summary={stage:state.stage,activity:state.activity,calls:state.calls,minions:state.minions.map(m=>({number:m.number,status:m.status,activity:m.activity,steps:m.steps,result:m.result,visited:m.visited})),actions};
    writeFileSync(path.join(directory,'progress.json'),JSON.stringify(summary,null,2));
    const status=JSON.stringify({stage:state.stage,calls:state.calls,done:state.minions.filter(m=>m.status==='done').length,total:state.minions.length,actions:actions.length});
    if(status!==last){console.log('LIVE',status);last=status;}
    if(Date.now()>=nextScreenshot){await screenshot('latest.png');nextScreenshot=Date.now()+15000;}
    if(state.approval){console.log('LIVE_REQUIRES_APPROVAL',JSON.stringify(state.approval));break;}
    if(['finished','attention','clarifying','stopped'].includes(state.stage)){
      writeFileSync(path.join(directory,'result.json'),JSON.stringify({goal,state,actions},null,2));
      await screenshot('final.png');
      console.log('LIVE_GOAL_RESULT',status);app.quit();break;
    }
    await sleep(1000);
  }
}).catch(error=>{console.error(error);writeFileSync(path.join(directory,'error.txt'),String(error));});
