import '../electron/profile';
import {app,BrowserWindow} from 'electron';
import assert from 'node:assert/strict';
import {MasterRuntime} from '../electron/master/runtime';

app.whenReady().then(async()=>{
  const owner=new BrowserWindow({show:false});
  let requests=0;
  (globalThis as any).__artifactReason=async(_settings:unknown,instructions:string,input:any)=>{
    assert.ok(instructions.includes('artifacts'),'Master must tell the selected AI how to create actual files');
    requests++;
    if(requests>2)return {value:{reply:"Acknowledged.",question:null,plan:null},usage:{inputTokens:1,outputTokens:1,cachedInputTokens:0}};
    if(requests===2)assert.equal(input.generatedFiles[0].spec.content,'# Original report\nA grounded result.','Revisions need the original content');
    return {value:{reply:'Here is your file.',question:null,plan:null,artifacts:[{name:'Report.md',format:'md',content:requests===1?'# Original report\nA grounded result.':'# Revised report\nShorter.',...(requests===2?{previousId:input.generatedFiles[0].id}:{})}]},usage:{inputTokens:10,outputTokens:20,cachedInputTokens:0}};
  };
  const runtime=new MasterRuntime(owner);
  const watchdog=setTimeout(()=>app.exit(1),30000);
  try{
    await runtime.send('Create a Markdown report.');
    const first=runtime.state.messages.flatMap((m:any)=>m.artifacts??[]);
    assert.equal(first.length,1,'Master must create and attach the file returned by its AI');
    assert.equal(runtime.state.stage,'finished');
    await runtime.send('Make that report shorter.');
    const all=runtime.state.messages.flatMap((m:any)=>m.artifacts??[]);
    assert.equal(all.length,2,'A revision must preserve the earlier output');
    assert.equal(all[1].previousId,first[0].id);
    runtime.dispose();
    const restored=new MasterRuntime(owner);
    assert.equal(restored.state.messages.flatMap((m:any)=>m.artifacts??[]).length,2,'File cards must survive restart');
    for(let index=0;index<205;index++)await restored.send("Follow up on the same goal.");
    assert.equal((await restored.previewArtifact(first[0].id)).text,"# Original report\nA grounded result.","An earlier file must remain available after chat history compaction");
    restored.dispose();
    console.log('PASS composer AI file creation, revision context, immutable versions and restart persistence');
  }catch(error){console.error(error);process.exitCode=1;}
  finally{clearTimeout(watchdog);owner.destroy();app.exit(process.exitCode??0);}
});
