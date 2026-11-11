import '../electron/profile';
import {app} from 'electron';
import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import path from 'node:path';
import {readSettings} from '../electron/mission/store';
import {reason} from '../electron/mission/provider';

app.whenReady().then(async()=>{
  const settings=readSettings(),batch=process.argv.includes('--batch');
  let temporaryKey='';
  if(process.env.TABINET_LIVE_KEY_FILE){temporaryKey=readFileSync(process.env.TABINET_LIVE_KEY_FILE,'utf8').trim();unlinkSync(process.env.TABINET_LIVE_KEY_FILE);}
  const report:Record<string,unknown>={at:new Date().toISOString(),model:settings.model,endpoint:new URL(settings.baseUrl).origin,case:batch?'ten-worker decisions':'smoke'};
  const original=globalThis.fetch;let wireBytes=0;
  globalThis.fetch=async(input,init)=>{
    const body=JSON.parse(String(init?.body));report.hasOutputCap=body.max_tokens!==undefined;
    if(new URL(String(input)).origin!=='https://api.deepseek.com')throw Error('Live verification is restricted to the official DeepSeek endpoint.');
    if(temporaryKey&&(/[\r\n]/.test(temporaryKey)||temporaryKey.length>2000))throw Error('The temporary key must contain one API key on a single line.');
    const headers=new Headers(init?.headers);if(temporaryKey)headers.set('Authorization','Bearer '+temporaryKey);
    const response=await original(input,{...init,headers});report.httpStatus=response.status;
    return new Response(response.body?.pipeThrough(new TransformStream({transform(chunk,controller){wireBytes+=chunk.byteLength;controller.enqueue(chunk);}})),{status:response.status,headers:response.headers});
  };
  let code=0;
  try{
    const input=batch?{workers:Array.from({length:10},(_,index)=>({id:String(index+1),assignment:'Read this product price from its page.',page:{title:'Product '+(index+1),text:'Product '+(index+1)+' costs $'+(index+10),facts:[{selector:'[data-price]',text:'$'+(index+10)}],controls:[]}}))}:{};
    const instructions=batch?'You are Leader. Return JSON {"decisions":[{"id":"worker id","action":{"type":"capture","fields":[{"label":"Price","selector":"[data-price]"}],"finish":true}}]}, exactly one decision for each supplied worker. Use only observed fields.':'Return exactly JSON {"ok":true}.';
    const start=Date.now();
    const result=await reason(settings,instructions,input,AbortSignal.timeout(180000));
    const value=result.value as {ok?:boolean;decisions?:{id:string}[]};
    if(batch?value.decisions?.length!==10||new Set(value.decisions.map(d=>d.id)).size!==10:value.ok!==true)throw Error('The live answer did not match the requested JSON.');
    Object.assign(report,{status:'PASS',elapsedMs:Date.now()-start,usage:result.usage,decisions:batch?10:undefined});
  }catch(error){code=1;let message=error instanceof SyntaxError?'The provider returned malformed JSON.':error instanceof Error?error.message:'Live request failed';if(temporaryKey)message=message.split(temporaryKey).join('[redacted]');message=message.replace(/sk-[A-Za-z0-9_-]+/g,'[redacted]').replace(/Bearer\s+\S+/gi,'Bearer [redacted]');Object.assign(report,{status:'FAIL',error:message.slice(0,500)});}
  finally{
    globalThis.fetch=original;report.wireBytes=wireBytes;
    const directory=path.resolve('output/deepseek-live');mkdirSync(directory,{recursive:true});writeFileSync(path.join(directory,batch?'batch.json':'smoke.json'),JSON.stringify(report,null,2));
    console.log(JSON.stringify(report));app.exit(code);
  }
});
