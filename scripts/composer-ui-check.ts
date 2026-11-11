import '../electron/profile';
import {app,BrowserWindow,dialog,webContents} from 'electron';
import Store from 'electron-store';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {registerIPCHandlers} from '../electron/IPC/IPCHandlers';
import {registerMissions} from '../electron/mission/runtime';
import {registerMaster} from '../electron/master/runtime';
import {protectAppNavigation} from '../electron/master/preview-security';
import {saveSettings} from '../electron/mission/store';

const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
app.on('window-all-closed',()=>{});
app.whenReady().then(async()=>{
  let owner:BrowserWindow|undefined,code=0,seenCurrentPage=false;
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jT1kAAAAASUVORK5CYII=','base64');
  const wav=Buffer.alloc(1644);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(1600,40);
  const server=createServer((_request,response)=>{if(_request.url==='/v1/images/generations'){response.setHeader('content-type','application/json');response.end(JSON.stringify({data:[{b64_json:png.toString('base64')}]}));return;}if(_request.url==='/v1/audio/speech'){response.setHeader('content-type','audio/wav');response.end(wav);return;}response.setHeader('content-type','text/html');response.end('<title>Fixture source</title><h1>Actual source: Aurora costs 42 units</h1><input id="draft" value="saved input">');});
  const watchdog=setTimeout(()=>{console.error('Composer UI check timed out');app.exit(1);},60000);
  try{
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url=`http://127.0.0.1:${(server.address() as {port:number}).port}/`;
    new Store().set('tabColumnBoards',[{id:'source-board',name:'Source',columns:[{id:'source-tab',boardId:'source-board',title:'Fixture source',columnUrl:url,incognito:false,navigationHistory:[],currentHistoryIndex:-1}]}]);
    registerIPCHandlers();
    owner=new BrowserWindow({show:false,width:1440,height:960,webPreferences:{preload:path.join(process.env.TABINET_PROFILE!,'preload.cjs'),webviewTag:true,contextIsolation:true,nodeIntegration:false,sandbox:false}});
    owner.webContents.setBackgroundThrottling(false);
    protectAppNavigation(owner.webContents);registerMissions(owner);const runtime=registerMaster(owner);
    (globalThis as any).__composerReason=async(_settings:unknown,instructions:string,input:any,signal:AbortSignal)=>{
      assert.ok(instructions.includes('artifacts'));
      const request=input.conversation?.at(-1)?.text??'';
      if(request.includes('Cancel me')){await new Promise((resolve,reject)=>{const timer=setTimeout(resolve,3000);signal.addEventListener('abort',()=>{clearTimeout(timer);reject(Error('Stopped'));},{once:true});});}
      if(request.includes('local media'))return {value:{reply:'Media fixture outputs.',question:null,plan:null,artifacts:[{name:'Image.png',format:'png',prompt:'Fixture image'},{name:'Summary.wav',format:'wav',content:'Fixture narration'}]},usage:{inputTokens:1,outputTokens:1,cachedInputTokens:0}};
      if(request.includes('unsupported image'))return {value:{reply:'I will try creating this image.',question:null,plan:null,artifacts:[{name:'Image.png',format:'png',prompt:'A blue mouse'}]},usage:{inputTokens:1,outputTokens:1,cachedInputTokens:0}};
      assert.equal(input.currentPage.id,'source-tab');
      assert.ok(input.currentPage.observation.text.includes('Aurora costs 42'),'Master must see actual page content');seenCurrentPage=true;
      return {value:{reply:'Your source report and data are ready.',question:null,plan:null,artifacts:[
        {name:'Report.pdf',format:'pdf',content:'# Aurora report\nAurora costs 42 units.'},
        {name:'Report.docx',format:'docx',content:'# Aurora report\nAurora costs 42 units.'},
        {name:'Prices.csv',format:'csv',rows:[['Item','Price'],['Aurora',42]]},
        {name:'Preview.html',format:'html',content:'<meta http-equiv="refresh" content="0;url=https://example.com"><script>parent.document.body.innerHTML="BAD"</script><h1>Read-only report</h1><a href="https://example.com" target="_top">Unsafe link</a><form action="https://example.com"><input autofocus><button>Send</button></form>'}
      ]},usage:{inputTokens:10,outputTokens:20,cachedInputTokens:0}};
    };
    await owner.loadFile(path.resolve('dist/index.html'));
    const ui=(script:string)=>owner!.webContents.executeJavaScript(script);
    async function until(script:string,label:string){const deadline=Date.now()+10000;while(Date.now()<deadline){if(await ui(script))return;await sleep(60);}throw Error(label);}
    await until(`!!document.querySelector('#browser-source-tab webview')`,'Source browser renders');
    await sleep(400);
    await ui(`document.querySelector('[aria-label="Expand tab"]').click()`);
    await until(`!!document.querySelector('.browser-pane.is-expanded')`,'Expanded page opens');
    const sourceGuest=await ui(`document.querySelector('#browser-source-tab webview').getWebContentsId()`);
    await ui(`document.querySelector('#master-toggle').click()`);
    await until(`!document.querySelector('#master-assistant').hidden`,'Master opens over page');
    await ui(`(()=>{const field=document.querySelector('.master-composer textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'Create a PDF, Word file and CSV from this page.');field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await sleep(80);await ui(`document.querySelector('.master-send').click()`);
    await until(`document.querySelectorAll('.master-file-row').length===4`,'Real generated file cards render');
    assert.equal(seenCurrentPage,true);
    const files=runtime.state.messages.flatMap(m=>m.artifacts??[]);assert.equal(files.length,4);
    assert.equal(await ui(`document.querySelector('.master-file-action').textContent`),'','Inline controls must be icon-only');
    await ui(`document.querySelector('[aria-label="Preview Prices.csv"]').click()`);
    await until(`document.querySelector('.master-file-preview table')?.textContent.includes('Aurora')`,'CSV preview displays saved data');
    await ui(`document.querySelector('.master-file-preview > button').click()`);await until(`!document.querySelector('.master-file-preview')`,'Preview closes fully');
    const destination=path.join(process.env.TABINET_PROFILE!,'downloaded.csv');
    (dialog as any).showSaveDialog=async()=>({canceled:false,filePath:destination});
    await ui(`document.querySelector('[aria-label="Download Prices.csv"]').click()`);
    await until(`document.querySelector('.master-file-status')?.textContent.includes('Saved Prices.csv')`,'Download confirms saved file');
    assert.equal(await readFile(destination,'utf8'),'Item,Price\r\nAurora,42\r\n');
    await ui(`document.querySelector('[aria-label="Preview Report.docx"]').click()`);
    await until(`document.querySelector('.master-file-text')?.textContent.includes('Aurora costs 42')`,'Word preview reads actual DOCX bytes');
    await ui(`document.querySelector('.master-file-preview > button').click()`);await until(`!document.querySelector('.master-file-preview')`,'Preview closes fully');
    await ui(`document.querySelector('[aria-label="Preview Report.pdf"]').click()`);
    await until(`document.querySelector('.master-file-preview h2')?.textContent==='Report.pdf' && document.querySelector('.master-pdf-canvas')?.dataset.rendered==='true'`,'PDF page actually renders');
    assert.ok(await ui(`document.querySelector('.master-pdf-pages .sr-only').textContent.includes('Aurora costs 42')`),'PDF preview extracts real document text');
    assert.ok(await ui(`(()=>{const c=document.querySelector('.master-pdf-canvas');const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let ink=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]<180&&pixels[i+1]<180&&pixels[i+2]<180&&pixels[i+3]>200)ink++;return ink>100})()`),'PDF preview paints document ink, not a blank page');
    await ui(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);await sleep(250);
    await mkdir(path.resolve('output/playwright'),{recursive:true});await writeFile(path.resolve('output/playwright/composer-pdf-live.png'),await owner.webContents.capturePage().then(image=>image.toPNG()));
    await ui(`document.querySelector('.master-file-preview > button').click()`);await until(`!document.querySelector('.master-file-preview')`,'Preview closes fully');
    await ui(`document.querySelector('[aria-label="Preview Preview.html"]').click()`);
    await until(`!!document.querySelector('.master-file-html')`,'Read-only HTML preview opens');
    const html=await ui(`document.querySelector('.master-file-html').srcdoc`);
    assert.ok(!/<script|http-equiv="refresh"|href="https|action="https/i.test(html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i,'')),'Preview strips scripts and navigation');
    assert.equal(await ui(`document.querySelector('.master-file-html').getAttribute('sandbox')`),'');
    await sleep(150);assert.ok(owner.webContents.getURL().startsWith('file:'));
    await ui(`document.querySelector('.master-file-preview > button').click()`);await until(`!document.querySelector('.master-file-preview')`,'Preview closes fully');
    await sleep(350);await ui(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
    assert.equal(await ui(`document.querySelector('.master-file-preview')===null`),true);
    const folder=path.resolve('output/playwright');await mkdir(folder,{recursive:true});await writeFile(path.join(folder,'composer-files-live.png'),await owner.webContents.capturePage().then(image=>image.toPNG()));
    const settings={provider:'compatible' as const,model:'fixture',baseUrl:`${url}v1`,concurrency:1,masterConcurrency:100,timeoutSeconds:35,autoRepair:false};
    saveSettings(settings);
    await ui(`window.master.send('Create local media')`);
    await until(`!!document.querySelector('[aria-label="Preview Image.png"]')`,'Media API returns actual file cards');
    await ui(`document.querySelector('[aria-label="Preview Image.png"]').click()`);
    await until(`document.querySelector('.master-file-image')?.naturalWidth===1`,'Image preview decodes real PNG');
    await ui(`document.querySelector('.master-file-preview > button').click()`);await until(`!document.querySelector('.master-file-preview')`,'Image preview closes');
    await ui(`document.querySelector('[aria-label="Preview Summary.wav"]').click()`);
    await until(`document.querySelector('.master-file-audio audio')?.readyState>=1`,'Audio preview loads real WAV');
    await ui(`document.querySelector('.master-file-preview > button').click()`);await until(`!document.querySelector('.master-file-preview')`,'Audio preview closes');
    saveSettings({...settings,provider:'none'});
    const before=runtime.state.messages.flatMap(m=>m.artifacts??[]).length;
    await ui(`window.master.send('Create an unsupported image')`);
    assert.equal(runtime.state.stage,'attention');assert.match(runtime.state.error??'',/does not support image or speech/);
    assert.equal(runtime.state.messages.flatMap(m=>m.artifacts??[]).length,before,'Unsupported media must not create a fake file');
    await ui(`void window.master.send('Cancel me')`);await sleep(100);await ui(`window.master.control('stop')`);await sleep(200);
    assert.equal(runtime.state.stage,'stopped');assert.equal(runtime.state.messages.flatMap(m=>m.artifacts??[]).length,before);
    assert.equal(webContents.fromId(sourceGuest)?.isDestroyed(),false,'Master must not replace the expanded live page');
    console.log('PASS real composer → selected live page → generated PDF/DOCX/CSV → previews → saved bytes; decoded image/audio, sandboxed HTML, honest unsupported media, cancellation');
  }catch(error){console.error(error);code=1;}
  finally{clearTimeout(watchdog);owner?.destroy();server.close();app.exit(code);}
});
