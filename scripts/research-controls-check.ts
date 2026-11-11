import '../electron/profile';
import {app,BrowserWindow} from 'electron';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {locate,observation,performPage,showTarget,clearActionPointer,waitForReadyPage} from '../electron/master/page';
import {permitsResearchClick} from '../electron/master/research-policy';

const urls=['https://www.logitech.com/en-us/shop/p/m325s-wireless-mouse.910-007522','https://www.logitech.com/en-us/shop/p/m240-silent-bluetooth-mouse.910-007116','https://www.target.com/p/logitech-pebble-bluetooth-mouse-m350-blue-gray/-/A-78862718'];
app.disableHardwareAcceleration();
app.on('window-all-closed',()=>{});
console.log('Research control probe starting');
const watchdog=setTimeout(()=>{console.error('Research control probe timed out before usable public-page evidence');app.exit(1);},process.argv.includes('--live')?180000:25000);
app.whenReady().then(async()=>{
  console.log('Research control probe ready');
  let code=0;const results:unknown[]=[];
  try{
    if(!process.argv.includes('--live')){
      const window=new BrowserWindow({show:false,width:1600,height:1000,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
      try{
        await window.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(`<!doctype html><main>
        <h2><button id="logi" data-analytics-title="specs-open-close" onclick="document.querySelector('#logi-panel').hidden=false">Specs and Compatibility</button></h2><section id="logi-panel" hidden>Battery 18 months</section>
        <button id="target" type="button" href="#Specifications-accordion-scroll-id" aria-expanded="false" onclick="this.setAttribute('aria-expanded','true');document.querySelector('#Specifications-accordion-scroll-id').hidden=false;document.querySelector('#Specifications-accordion-scroll-id').setAttribute('aria-hidden','false')"><h3>Specifications</h3></button><section hidden aria-hidden="true" id="Specifications-accordion-scroll-id">Bluetooth and USB</section>
        <div data-test="productDetailTabs-itemDetailsTab"><button id="more" type="button" data-test="@web/ProductDetailsTabContentExpansionButton" onclick="document.querySelector('#more-panel').hidden=false">Show more</button><p hidden id="more-panel">Windows and macOS</p></div>
        <div role="dialog"><button id="close" type="button" onclick="this.parentElement.hidden=true">×</button></div>
        <h2><button id="disguised" data-analytics-title="specs-open-close" onclick="fetch('/checkout')">Specs and Compatibility</button></h2>
        <button id="buy" type="button">Buy now</button><button id="login" type="button">Sign in</button><form><button id="submit">Specifications</button></form><button id="unknown">Specifications</button>
        </main>`));
        await showTarget(window.webContents,'#close');
        assert.equal(await window.webContents.executeJavaScript(`!!document.getElementById('__tabinet-action-pointer')`),true);
        await new Promise(resolve=>setTimeout(resolve,1800));
        assert.equal(await window.webContents.executeJavaScript(`!!document.getElementById('__tabinet-action-pointer')`),false,'Idle action cursor must expire rather than suggest work continues');
        await showTarget(window.webContents,'#close');await clearActionPointer(window.webContents);
        assert.equal(await window.webContents.executeJavaScript(`!!document.getElementById('__tabinet-action-pointer')`),false,'Terminal cleanup removes the last action cursor immediately');
        const frame=window.webContents.mainFrame,execute=frame.executeJavaScript.bind(frame),abort=new AbortController();let queued=false;
        (frame as any).executeJavaScript=async(code:string,...args:any[])=>{if(code.includes('pointerToken=')&&code.includes('expiresAt=')){queued=true;await new Promise(resolve=>setTimeout(resolve,1800));}return (execute as any)(code,...args);};
        const delayed=assert.rejects(showTarget(window.webContents,'#close',abort.signal));
        while(!queued)await new Promise(resolve=>setTimeout(resolve,10));
        abort.abort();await delayed;(frame as any).executeJavaScript=execute;
        assert.equal(await execute(`!!document.getElementById('__tabinet-action-pointer')`),false,'A delayed canceled pointer request cannot appear after work stops');
        const before=await observation(window.webContents);assert.ok(!before.text.includes('Battery 18 months'));assert.ok(!before.text.includes('Bluetooth and USB'));
        await window.webContents.executeJavaScript(`document.querySelector('#logi').parentElement.style.marginTop='1600px';Element.prototype.scrollIntoView=function(){};true;`);
        for(const id of ['logi','target','more','close']){
          const control=await locate(window.webContents,'#'+id);assert.equal(permitsResearchClick(control),true,`${id} actual presentation metadata must permit reading`);
          const observed=await observation(window.webContents);assert.equal(observed.controls.find(item=>item.name===control.name&&item.reading===control.reading)?.reading,control.reading,'Leader receives host-computed reading metadata');
          await performPage(window.webContents,{type:'click',target:'#'+id});
        }
        for(const id of ['disguised','buy','login','submit','unknown'])assert.equal(permitsResearchClick(await locate(window.webContents,'#'+id)),false,`${id} must remain blocked`);
        assert.deepEqual(await window.webContents.executeJavaScript(`['#logi-panel','#Specifications-accordion-scroll-id','#more-panel'].map(selector=>!document.querySelector(selector).hidden)`),[true,true,true]);
        const after=await observation(window.webContents);assert.ok(after.text.includes('Battery 18 months'));assert.ok(after.text.includes('Bluetooth and USB'));
        console.log('PASS actual Logitech/Target control shapes, CDP clicks, host metadata, hidden-before/revealed-after, modal icon, mutation refusals');
      }finally{window.destroy();}
    }
    if(process.argv.includes('--live'))for(const url of (process.argv.includes('--one')?urls.slice(0,1):urls)){
      const window=new BrowserWindow({show:false,width:1600,height:1000,webPreferences:{contextIsolation:true,nodeIntegration:false}});
      window.showInactive();
      let requestedControl='',requestedName='',debugControls:unknown;
      console.log('Observing',url);
      try{
        void window.loadURL(url).catch(()=>{});
        await waitForReadyPage(window.webContents,new AbortController().signal,35000);
        await new Promise(resolve=>setTimeout(resolve,4000));
        const controls=await window.webContents.executeJavaScript(`(()=>{let i=0;return [...document.querySelectorAll('button,a,summary,[role="button"],[role="tab"]')].filter(e=>e.getClientRects().length&&/spec|compatib|details|decline|close|reject|description|show more/i.test((e.getAttribute('aria-label')||e.innerText||'').trim())).slice(0,45).map(e=>{e.setAttribute('data-research-probe',String(++i));return {selector:'[data-research-probe="'+i+'"]',html:e.outerHTML.slice(0,1800),parent:e.parentElement?.outerHTML.slice(0,2400)}})})()`);
        const observed=[];for(const control of controls)observed.push({...control,located:await locate(window.webContents,control.selector).catch(error=>({error:String(error)}))});debugControls=observed;
        let interaction:unknown;
        if(process.argv.includes('--interact')){
          for(let attempt=0;attempt<2;attempt++){
            const page=await observation(window.webContents),dismiss=page.controls.find(item=>item.reading==='dismiss');
            if(!dismiss)break;
            requestedControl=dismiss.selector;requestedName=dismiss.name;console.log('Trying live dismissal:',dismiss.name);
            await performPage(window.webContents,{type:'click',target:dismiss.selector});await new Promise(resolve=>setTimeout(resolve,300));
          }
          const specs=controls.find((item:{html:string})=>/Specs and Compatibility|>Specifications</i.test(item.html));
          assert.ok(specs,'Real product page must expose its specifications control');
          const target=await locate(window.webContents,specs.selector);assert.equal(permitsResearchClick(target),true,'Real product specifications must pass research policy');
          requestedControl=specs.selector;requestedName=target.name;console.log('Trying live disclosure:',target.name);
          await window.webContents.executeJavaScript(`window.__researchClickEvents=[];document.addEventListener('click',event=>window.__researchClickEvents.push({trusted:event.isTrusted,name:event.target.closest('button')?.innerText,x:event.clientX,y:event.clientY}),true);true;`);
          await performPage(window.webContents,{type:'click',target:specs.selector});
          const revealDeadline=Date.now()+5000;
          while(Date.now()<revealDeadline){
            const open=await window.webContents.executeJavaScript(`(()=>{const e=document.querySelector(${JSON.stringify(specs.selector)});return e?.getAttribute('aria-expanded')==='true'||[...document.querySelectorAll('[role="dialog"],dialog')].some(n=>n.getClientRects().length&&/technical specifications|system requirements|battery life/i.test(n.innerText||''))})()`);
            if(open)break;await new Promise(resolve=>setTimeout(resolve,150));
          }
          const revealed=await observation(window.webContents);
          const state=await window.webContents.executeJavaScript(`(()=>{const e=document.querySelector(${JSON.stringify(specs.selector)});return {expanded:e?.getAttribute('aria-expanded'),dialogs:[...document.querySelectorAll('[role="dialog"],dialog')].filter(n=>n.getClientRects().length).map(n=>(n.innerText||'').slice(0,3500)),text:document.body.innerText.slice(-16000)}})()`);
          assert.ok(state.expanded==='true'||state.dialogs.some((text:string)=>/spec|battery|compatib/i.test(text))||/battery life|system requirements|technical specifications/i.test(revealed.text),'Trusted click must reveal actual specification content');
          interaction={control:target.name,reading:target.reading,expanded:state.expanded,dialogs:state.dialogs,pageText:revealed.text,clickEvents:await window.webContents.executeJavaScript('window.__researchClickEvents')};
          mkdirSync('output/research-controls',{recursive:true});await clearActionPointer(window.webContents);
          writeFileSync(`output/research-controls/live-${urls.indexOf(url)+1}.png`,(await window.webContents.capturePage()).toPNG());
          console.log('PASS live trusted disclosure:',new URL(url).hostname,target.name);
        }
        results.push({url:window.webContents.getURL(),controls:observed,interaction});
      }catch(error){code=1;const geometry=requestedControl?await window.webContents.executeJavaScript(`(()=>{const e=document.querySelector(${JSON.stringify(requestedControl)});return {name:${JSON.stringify(requestedName)},rect:e?.getBoundingClientRect().toJSON(),viewport:[innerWidth,innerHeight],scroll:[scrollX,scrollY]}})()`).catch(()=>undefined):undefined;results.push({url,error:String(error),geometry,controls:debugControls});mkdirSync('output/research-controls',{recursive:true});if(requestedControl)writeFileSync(`output/research-controls/failure-${urls.indexOf(url)+1}.png`,(await window.webContents.capturePage()).toPNG());console.error('Live control failed',new URL(url).hostname,String(error),JSON.stringify(geometry));}finally{window.destroy();}
    }
    if(process.argv.includes('--live')){mkdirSync('output/research-controls',{recursive:true});const output=process.argv.includes('--interact')?'output/research-controls/live-after.json':'output/research-controls/live.json';writeFileSync(output,JSON.stringify(results,null,2));console.log('Live public DOM evidence saved:',output);}
  }catch(error){console.error(error);code=1;}finally{clearTimeout(watchdog);app.exit(code);}
});
