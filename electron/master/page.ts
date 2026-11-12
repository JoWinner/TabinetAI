import { dialog, nativeImage, type BrowserWindow, type WebContents, type WebFrameMain } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import type { ActionReceipt, BrowserAction, PageObservation } from '../../src/master/types';

const prefix = 'tabinet-target:';
interface Target { frame?: [number, number]; shadow: string[]; selector: string }
export interface LocatedControl { tag: string; name: string; href: string; download?: boolean; type: string; search: boolean; submits: boolean; identity: string; password: boolean; file: boolean; multiple: boolean; reading?:'dismiss'|'disclose'|'tab' }
const selected = new WeakMap<WebContents, { target: string; identity: string }>();
const previewScales = new WeakMap<WebContents, number>();
const previewSurfaces = new WeakMap<WebContents,{width:number;height:number}>();
export function setPreviewScale(wc:WebContents,scale:number,surface?:{width:number;height:number}):void {
  previewScales.set(wc,scale);
  if(surface)previewSurfaces.set(wc,surface);else previewSurfaces.delete(wc);
}

export class BrowserActionError extends Error {
  constructor(message: string, readonly mayHaveRun = false, readonly details?:unknown, readonly receipt?:ActionReceipt) { super(message); this.name = 'BrowserActionError'; }
}
function browserProblem(error:unknown):string {
  return error&&typeof error==='object'&&'message' in error?String(error.message):String(error);
}
function viewportSize(wc:WebContents):Promise<{width:number;height:number}>{
  return wc.mainFrame.executeJavaScript('({width:innerWidth,height:innerHeight})') as Promise<{width:number;height:number}>;
}

// This is an indicator of the real automation target, not the user's OS cursor.
const pointerScript = String.raw`
  if(Date.now()>expiresAt)return;
  let pointer=document.getElementById('__tabinet-action-pointer');
  if(!pointer){
    pointer=document.createElement('div');pointer.id='__tabinet-action-pointer';pointer.setAttribute('aria-hidden','true');
    pointer.style.cssText='position:fixed!important;left:0!important;top:0!important;width:26px!important;height:32px!important;z-index:2147483647!important;pointer-events:none!important;';
    const root=pointer.attachShadow({mode:'closed'});
    root.innerHTML='<svg width="26" height="32" viewBox="0 0 26 32" xmlns="http://www.w3.org/2000/svg"><path d="M2 2L23 17L14 19L10 28Z" fill="#0872dc" stroke="white" stroke-width="2"/></svg>';
    document.documentElement.append(pointer);
  }
  pointer.style.opacity='1';pointer.style.transformOrigin='0 0';pointer.style.transform='translate('+x+'px,'+y+'px) scale('+pointerScale+')';
  pointer.dataset.tabinetAction=pointerToken;
  clearTimeout(pointer.__tabinetExpiry);
  pointer.__tabinetExpiry=setTimeout(()=>{if(pointer.dataset.tabinetAction===pointerToken)pointer.remove();},Math.max(0,expiresAt-Date.now()));
`;
const pointerTokens=new WeakMap<WebContents,string>();
export async function clearActionPointer(wc:WebContents):Promise<void>{
  const token=pointerTokens.get(wc);pointerTokens.delete(wc);
  if(!token||wc.isDestroyed())return;
  try{await wc.mainFrame.executeJavaScript(`(()=>{const p=document.getElementById('__tabinet-action-pointer');if(p?.dataset.tabinetAction===${JSON.stringify(token)})p.remove();})()`);}catch{}
}
async function indicate(wc:WebContents,x:number,y:number,signal?:AbortSignal):Promise<void>{
  signal?.throwIfAborted();
  const token=randomUUID(),expiresAt=Date.now()+1500;pointerTokens.set(wc,token);
  await wc.mainFrame.executeJavaScript(`(()=>{const x=${x},y=${y},expiresAt=${expiresAt},pointerToken=${JSON.stringify(token)},pointerScale=${1/(previewScales.get(wc)??1)}/(visualViewport?.scale||1);${pointerScript}})()`);
  if(signal?.aborted){void clearActionPointer(wc);signal.throwIfAborted();}
}
function inputPoint(wc:WebContents,point:{x:number;y:number},frameSession?:string):{x:number;y:number}{
  // A child debugger session addresses its own widget; root coordinates include
  // the preview transform. Applying it again to child-local input misses targets.
  const scale=frameSession?1:previewScales.get(wc)??1;return {x:point.x*scale,y:point.y*scale};
}

interface PointerPosition { x:number; y:number; input?:{x:number;y:number;session:string} }
export async function showTarget(wc: WebContents, target: string, signal?: AbortSignal): Promise<PointerPosition> {
  signal?.throwIfAborted();
  const decoded=decode(target);
  if(!decoded.frame){
    const node=await executeTarget<string>(wc,target,'return nodeId(resolve(target));');signal?.throwIfAborted();
    ensureDebugger(wc);
    const remote=await wc.debugger.sendCommand('Runtime.evaluate',{expression:`(()=>{let root=document;for(const selector of ${JSON.stringify(decoded.shadow)}){root=root.querySelector(selector)?.shadowRoot;if(!root)return null;}return root.querySelector(${JSON.stringify('[data-tabinet-node="'+node+'"]')});})()`,returnByValue:false});
    if(remote.exceptionDetails||!remote.result?.objectId)throw new BrowserActionError('The control changed before it could be scrolled into view.');
    try{signal?.throwIfAborted();await wc.debugger.sendCommand('DOM.scrollIntoViewIfNeeded',{objectId:remote.result.objectId});}
    finally{await wc.debugger.sendCommand('Runtime.releaseObject',{objectId:remote.result.objectId}).catch(()=>{});}
    signal?.throwIfAborted();
  }
  const point=await executeTarget<{x:number;y:number;node:string;rect:{left:number;top:number;width:number;height:number}}>(wc,target,`
    const e=resolve(target);if(target.frame)e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    const r=e.getBoundingClientRect();
    const pieces=[...e.getClientRects()].map(box=>({left:Math.max(0,box.left),right:Math.min(innerWidth,box.right),top:Math.max(0,box.top),bottom:Math.min(innerHeight,box.bottom)})).filter(box=>box.right>box.left&&box.bottom>box.top);
    pieces.sort((a,b)=>(b.right-b.left)*(b.bottom-b.top)-(a.right-a.left)*(a.bottom-a.top));
    const visible=pieces[0];if(!visible)throw Error('The control has no visible area.');
    return {x:(visible.left+visible.right)/2,y:(visible.top+visible.bottom)/2,node:nodeId(e),rect:{left:r.left,top:r.top,width:r.width,height:r.height}};
  `);
  signal?.throwIfAborted();
  let input:PointerPosition['input'];
  if(decoded.frame){
    // Box-model coordinates use the top viewport even for cross-origin frames.
    // No frame-local pointer is inserted: it would be scaled/clipped by the frame.
    ensureDebugger(wc);
    const scopes:FrameScope[]=[{transforms:[]}];let found=false;
    for(let i=0;i<scopes.length&&i<16;i++){
      const scope=scopes[i];await command(wc,scope,'DOM.enable');
      const tree=await command(wc,scope,'DOM.getFlattenedDocument',{depth:-1,pierce:true});
      const node=tree.nodes.find((n:{attributes?:string[]})=>{const a=n.attributes||[];for(let i=0;i<a.length;i+=2)if(a[i]==='data-tabinet-node'&&a[i+1]===point.node)return true;return false;});
      if(node){
        const {model}=await command(wc,scope,'DOM.getBoxModel',{backendNodeId:node.backendNodeId});
        const q=model.border,u=(point.x-point.rect.left)/point.rect.width,v=(point.y-point.rect.top)/point.rect.height;
        const local={x:q[0]+u*(q[2]-q[0])+v*(q[6]-q[0]),y:q[1]+u*(q[3]-q[1])+v*(q[7]-q[1])};
        const top=outOfFrames(local,scope);point.x=top.x;point.y=top.y;
        if(scope.session)input={...local,session:scope.session};found=true;break;
      }
      for(const frame of tree.nodes.filter((n:{nodeName:string;frameId?:string;contentDocument?:unknown})=>/^(IFRAME|FRAME)$/.test(n.nodeName)&&n.frameId&&!n.contentDocument)){try{scopes.push(await childScope(wc,scope,frame));}catch{}}
    }
    if(!found)throw new BrowserActionError('The frame control moved; inspect it again.');
  }
  signal?.throwIfAborted();ensureDebugger(wc);
  // Chromium focus emulation belongs to this guest, so background Minions can
  // receive native input without stealing the owner's window or focused tab.
  await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
  signal?.throwIfAborted();await indicate(wc,point.x,point.y,signal);signal?.throwIfAborted();
  const native=inputPoint(wc,input??point,input?.session);
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:native.x,y:native.y,button:'none'},input?.session);
  return {x:point.x,y:point.y,input};
}

function ensureDebugger(wc:WebContents):void { if(wc.isDestroyed())throw Error('This browser tab is closed.');if(!wc.debugger.isAttached()){frameSessions.delete(wc);wc.debugger.attach('1.3');} }
const frameSessions=new WeakMap<WebContents,Map<string,string>>();
interface FrameScope { session?:string; transforms:{quad:number[];width:number;height:number}[] }
function command(wc:WebContents,scope:FrameScope,method:string,params:Record<string,unknown>={}):ReturnType<WebContents['debugger']['sendCommand']>{return wc.debugger.sendCommand(method,params,scope.session);}
async function scrollOffset(wc:WebContents,scope:FrameScope):Promise<{x:number;y:number}>{
  const metrics=await command(wc,scope,'Page.getLayoutMetrics');
  const viewport=metrics.cssLayoutViewport??metrics.layoutViewport;
  return {x:viewport.pageX,y:viewport.pageY};
}
async function childScope(wc:WebContents,parent:FrameScope,node:{frameId:string;backendNodeId:number}):Promise<FrameScope>{
  let sessions=frameSessions.get(wc);if(!sessions){sessions=new Map();frameSessions.set(wc,sessions);}
  let session=sessions.get(node.frameId);
  if(!session){
    // Discovering related targets makes an OOPIF available to this debugger client.
    const {targetInfos}=await wc.debugger.sendCommand('Target.getTargets');
    if(!targetInfos.some((target:{targetId:string;type:string})=>target.targetId===node.frameId&&target.type==='iframe'))throw Error('The frame changed while its visual target was inspected.');
    session=(await wc.debugger.sendCommand('Target.attachToTarget',{targetId:node.frameId,flatten:true})).sessionId;sessions.set(node.frameId,session!);
  }
  const {model}=await command(wc,parent,'DOM.getBoxModel',{backendNodeId:node.backendNodeId});
  const {result}=await wc.debugger.sendCommand('Runtime.evaluate',{expression:'({width:innerWidth,height:innerHeight})',returnByValue:true},session);
  return {session,transforms:[...parent.transforms,{quad:model.content,width:result.value.width,height:result.value.height}]};
}
function intoFrame(x:number,y:number,transform:FrameScope['transforms'][number]):{x:number;y:number}{
  const q=transform.quad,ax=(q[2]-q[0])/transform.width,ay=(q[3]-q[1])/transform.width,bx=(q[6]-q[0])/transform.height,by=(q[7]-q[1])/transform.height,det=ax*by-ay*bx;
  if(Math.abs(det)<0.000001)throw Error('This frame has no actionable viewport.');
  return {x:((x-q[0])*by-(y-q[1])*bx)/det,y:((y-q[1])*ax-(x-q[0])*ay)/det};
}
function outOfFrames(point:{x:number;y:number},scope:FrameScope):{x:number;y:number}{
  for(const transform of [...scope.transforms].reverse()){const q=transform.quad,u=point.x/transform.width,v=point.y/transform.height;point={x:q[0]+u*(q[2]-q[0])+v*(q[6]-q[0]),y:q[1]+u*(q[3]-q[1])+v*(q[7]-q[1])};}return point;
}

// IDs are allocated once per DOM node and never recycled by later observations.
// Identity deliberately excludes HTML, values and editable content.
const CONTROL_QUERY='a,button,input,textarea,select,summary,[role="button"],[role="link"],[role="tab"],[role="searchbox"],[aria-expanded][aria-controls],[contenteditable="true"]';
const dom = String.raw`
  const state=window.__tabinetBrowserNodes||(window.__tabinetBrowserNodes={ids:new WeakMap(),next:0,document:typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)});
  const nodeId=e=>{let id=state.ids.get(e);if(!id){id=state.document+'-'+(++state.next);state.ids.set(e,id);}e.setAttribute('data-tabinet-node',id);return id;};
  const shown=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
  const safeText=e=>{if(e.matches('input,textarea,select,[contenteditable]'))return '';const c=e.cloneNode(true);const originals=[...e.querySelectorAll('*')],copies=[...c.querySelectorAll('*')];for(let i=originals.length-1;i>=0;i--){const style=getComputedStyle(originals[i]);if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse')copies[i].remove();}c.querySelectorAll('script,style,noscript,input,textarea,select,[contenteditable],[hidden],[aria-hidden="true"],dialog:not([open])').forEach(n=>n.remove());for(const details of [...(c.matches('details:not([open])')?[c]:[]),...c.querySelectorAll('details:not([open])')])for(const child of [...details.childNodes])if(child.nodeType!==1||child.tagName!=='SUMMARY')child.remove();return (c.innerText||c.textContent||'').replace(/\s+/g,' ').trim();};
  const nameOf=e=>(e.getAttribute('aria-label')||e.getAttribute('placeholder')||((e.labels&&e.labels[0])?safeText(e.labels[0]):'')||safeText(e)||e.getAttribute('title')||e.getAttribute('name')||'').replace(/\s+/g,' ').trim().slice(0,160);
  const controlQuery=${JSON.stringify(CONTROL_QUERY)};
  const roots=[];let shadowOmitted=false;
  const hostSelector=e=>{if(e.id)return '#'+CSS.escape(e.id);const parts=[];while(e&&e.nodeType===1){const tag=e.tagName.toLowerCase();const siblings=e.parentNode?[...e.parentNode.children].filter(n=>n.tagName===e.tagName):[];parts.unshift(tag+':nth-of-type('+(siblings.indexOf(e)+1)+')');e=e.parentElement;}return parts.join(' > ');};
  const visit=(root,path)=>{roots.push({root,path});for(const e of root.querySelectorAll('*'))if(e.shadowRoot){if(roots.length<100)visit(e.shadowRoot,[...path,hostSelector(e)]);else shadowOmitted=true;}};visit(document,[]);
  const rootFor=path=>{let root=document;for(const selector of path){const host=root.querySelector(selector);if(!host||!host.shadowRoot)throw Error('The shadow control changed or is closed.');root=host.shadowRoot;}return root;};
  const resolve=(target,allowName=true)=>{
    const root=rootFor(target.shadow);let candidates=[];
    try{candidates=[...root.querySelectorAll(target.selector)].filter(shown);}catch{}
    if(!candidates.length&&allowName)candidates=[...root.querySelectorAll(controlQuery)].filter(n=>shown(n)&&nameOf(n).toLowerCase()===target.selector.toLowerCase());
    if(candidates.length>1)throw Error('This target is ambiguous: more than one visible control matches. Inspect the page and choose its exact observed reference.');
    if(!candidates.length)throw Error('The control changed or is not visible.');
    return candidates[0];
  };
  const readingOf=(e,name,submits)=>{
    if(submits||e.matches('input,textarea,select,[contenteditable]')||/\b(buy|purchase|checkout|pay|add to (?:cart|basket)|place order|sign.?in|log.?in|register|subscribe|send|submit|delete|remove account|close account|accept|agree|authorize|grant)\b/i.test(name))return;
    const href=e.getAttribute('href');if(href&&href!=='#'&&!href.startsWith('#'))return;
    const handler=e.getAttribute('onclick')||'';if(/fetch\s*\(|XMLHttpRequest|requestSubmit|\.submit\s*\(|checkout|purchase|payment|addToCart|signIn|logIn|delete/i.test(handler))return;
    if(e.tagName==='SUMMARY'&&e.parentElement?.tagName==='DETAILS')return 'disclose';
    const ids=(e.getAttribute('aria-controls')||'').trim().split(/\s+/).filter(Boolean);
    if(href?.startsWith('#')&&href.length>1)ids.push(href.slice(1));
    const region=ids.map(id=>e.getRootNode().getElementById?.(id)||document.getElementById(id)).filter(Boolean);
    if(e.getAttribute('role')==='tab'&&region.some(n=>n.getAttribute('role')==='tabpanel'))return 'tab';
    if(['true','false'].includes(e.getAttribute('aria-expanded'))&&region.length&&/\b(specifications?|specs|details|description|features|dimensions|materials|read more|show more|learn more|technical|reviews|shipping information)\b/i.test(name))return 'disclose';
    if(!e.closest('form')&&e.matches('button,[role="button"]')){
      const informational=/^(?:specs(?: and compatibility)?|specifications|technical (?:specifications|details)|product details|description|features|dimensions|materials(?: and sustainability)?|in the box|software and support)$/i.test(name.trim());
      const disclosure=e.getAttribute('data-analytics-title')||'';
      if(informational&&e.parentElement?.matches('h2,h3,h4,h5,h6')&&/^(?:specs|specifications|details|description|features|materials|in-the-box|support)-open-close$/i.test(disclosure))return 'disclose';
      if(/^(?:show|read) (?:more|less)$/i.test(name.trim())&&e.getAttribute('data-test')==='@web/ProductDetailsTabContentExpansionButton'&&e.closest('[data-test="productDetailTabs-itemDetailsTab"]'))return 'disclose';
    }
    const dismiss=/^(?:close|dismiss|decline(?: (?:offer|discount))?|no[ ,]? thanks|no thank you|reject all|reject optional(?: cookies)?|only necessary|necessary only|continue without accepting|maybe later|not now)(?:\s*[.!×✕x])?$/i.test(name.trim())||/^(?:close|dismiss) (?:dialog|popup|pop-up|offer|modal|cookie banner)$/i.test(name.trim())||/^[×✕✖x]$/i.test(name.trim());
    if(!dismiss)return;
    const modal=e.closest('dialog,[role="dialog"],[aria-modal="true"],[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i],[id*="popup" i],[class*="popup" i],[id*="modal" i],[class*="modal" i]');
    if(modal)return 'dismiss';
  };
  const info=e=>{const form=e.form||e.closest('form');const type=(e.getAttribute('type')||'').toLowerCase();const name=nameOf(e),submits=!!form&&(e.type==='submit'||e.type==='image')&&!form.matches('[role=search]')&&!form.querySelector('input[type=search],[role=searchbox]'),reading=readingOf(e,name,submits);return {tag:e.tagName.toLowerCase(),name,href:e.tagName==='A'?e.href:'',download:e.tagName==='A'&&e.hasAttribute('download')&&!e.hasAttribute('onclick')&&!e.hasAttribute('ping'),type,submits,reading,password:type==='password',file:type==='file',multiple:!!e.multiple,identity:JSON.stringify([location.href,nodeId(e),e.tagName,type,name,e.getAttribute('href'),e.getAttribute('download'),e.getAttribute('onclick'),e.getAttribute('ping'),e.getAttribute('name'),e.getAttribute('disabled'),e.getAttribute('aria-disabled'),e.getAttribute('formaction'),form?form.action:'',form?form.method:'',reading,e.getAttribute('aria-controls')]),search:type==='search'||e.getAttribute('role')==='searchbox'||/search|query|^q$/i.test(name+' '+(e.getAttribute('name')||''))||!!e.closest('[role="search"]')};};
`;

function decode(target: string): Target {
  if (!target.startsWith(prefix)) return { shadow: [], selector: target };
  let value: Target;
  try { value = JSON.parse(decodeURIComponent(target.slice(prefix.length))); } catch { throw Error('The observed target is malformed.'); }
  if (!value || typeof value.selector !== 'string' || !Array.isArray(value.shadow) || value.shadow.length > 20 || value.shadow.some(s => typeof s !== 'string') || (value.frame && (!Array.isArray(value.frame) || value.frame.length !== 2 || value.frame.some(n => !Number.isInteger(n))))) throw Error('The observed target is malformed.');
  return value;
}
function encode(target: Target): string { return target.frame || target.shadow.length ? prefix + encodeURIComponent(JSON.stringify(target)) : target.selector; }
function frameFor(wc: WebContents, target: Target): WebFrameMain {
  if (wc.isDestroyed()) throw Error('This browser tab is closed.');
  if (!target.frame) return wc.mainFrame;
  const frame = wc.mainFrame.framesInSubtree.find(f => f.processId === target.frame![0] && f.routingId === target.frame![1]);
  if (!frame) throw Error('The frame navigated or disappeared; inspect the page again.');
  return frame;
}
export async function executeTarget<T>(wc: WebContents, selector: string, body: string): Promise<T> {
  const target = decode(selector);
  return frameFor(wc, target).executeJavaScript(`(() => {${dom}const target=${JSON.stringify(target)};${body}})()`) as Promise<T>;
}

export const observePage = `(() => {${dom}
  const controls=[],facts=[];let factTextOmitted=false;
  const inViewport=e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth;};
  const rank=e=>(inViewport(e)?0:2)+(e.closest('nav,header,footer,aside,[role="navigation"]')?1:0);
  const candidates=roots.flatMap(({root,path})=>[...root.querySelectorAll(controlQuery)].filter(shown).filter(e=>!e.matches('input[type="hidden"]')).map(e=>({e,path,rank:rank(e)})));
  candidates.sort((a,b)=>a.rank-b.rank);
  for(const {e,path} of candidates.slice(0,65))controls.push({tag:e.tagName.toLowerCase(),role:e.getAttribute('role')||'',name:nameOf(e),selector:JSON.stringify({shadow:path,selector:'[data-tabinet-node="'+nodeId(e)+'"]'}),href:e.tagName==='A'?e.href:'',inputType:e.getAttribute('type')||'',reading:info(e).reading,...(e.tagName==='SELECT'?{options:[...e.options].filter(o=>!o.hidden&&!o.closest('optgroup[hidden]')).slice(0,100).map(o=>({label:o.label,value:o.value,disabled:!!(e.disabled||o.disabled||o.closest('optgroup[disabled]'))})),optionsOmitted:e.options.length>100}:{})});
  const dragCandidates=roots.flatMap(({root,path})=>[...root.querySelectorAll('[draggable="true"],[aria-dropeffect],[data-drop],[data-droppable-id]')].filter(shown).map(e=>({e,path})));
  const dragTargets=dragCandidates.slice(0,60).map(({e,path})=>({selector:JSON.stringify({shadow:path,selector:'[data-tabinet-node="'+nodeId(e)+'"]'}),name:nameOf(e)||safeText(e).slice(0,160),kind:e.getAttribute('draggable')==='true'?'source':'destination'}));
  for(const {root,path} of roots){
    const selectors=new Set(['h1','main','article','main p','article p','meta[name="description"]']);
    [...root.querySelectorAll('h2,[itemprop],[data-price],[data-stock],[data-weight],[data-testid],.price')].filter(shown).slice(0,35).forEach(e=>{
      for(const name of ['itemprop','data-price','data-stock','data-weight','data-testid'])if(e.hasAttribute(name))selectors.add(e.tagName.toLowerCase()+'['+name+'='+JSON.stringify(e.getAttribute(name))+']');
      if(e.classList.contains('price'))selectors.add('.price');if(e.tagName==='H2')selectors.add('h2');
    });
    for(const selector of selectors){const nodes=[...root.querySelectorAll(selector)].filter(e=>shown(e)||e.matches('meta[name="description"]'));const fullText=nodes.map(e=>e.matches('meta')?e.content:safeText(e)).join(' | ');if(fullText.length>220)factTextOmitted=true;const text=fullText.slice(0,220);if(text)facts.push({selector:JSON.stringify({shadow:path,selector}),text});}
  }
  let text='';let textOmitted=!includeText;
  if(includeText){
    const overview=roots.map(({root})=>root===document?safeText(document.querySelector('main,article')||document.body):[...root.children].map(safeText).join(' ')).join(' ');
    textOmitted=overview.length>5000;
    const blocks=roots.flatMap(({root})=>[...root.querySelectorAll('h1,h2,h3,h4,p,li,dt,dd,caption,figcaption,[role="status"],[role="alert"]')].filter(shown).filter(inViewport));
    blocks.sort((a,b)=>rank(a)-rank(b));
    const visibleBlocks=blocks.filter(e=>!blocks.some(parent=>parent!==e&&parent.contains(e)));
    const visibleText=visibleBlocks.slice(0,40).map(safeText).filter(Boolean).join(' '),visible=visibleText.slice(0,3500);
    if((scrollX||scrollY)&&visible)textOmitted=overview.length>1200||visibleBlocks.length>40||visibleText.length>3500;
    text=(scrollX||scrollY)&&visible?'[Current viewport at '+Math.round(scrollX)+','+Math.round(scrollY)+'] '+visible+'\\n[Page overview] '+overview.slice(0,1200):overview.slice(0,5000);
  }
  if(includeText&&!text&&(document.contentType==='application/pdf'||document.querySelector('embed[type="application/pdf"],object[type="application/pdf"]')))text='[Rendered PDF document. Text has not been extracted; inspect its visible pages using a screenshot.]';
  const images=[];for(const {root,path} of roots)for(const e of [...root.querySelectorAll('img,canvas')].filter(shown).filter(e=>e.clientWidth>=100&&e.clientHeight>=80).slice(0,12-images.length))images.push({selector:JSON.stringify({shadow:path,selector:'[data-tabinet-node="'+nodeId(e)+'"]'}),alt:e.getAttribute('alt')||e.getAttribute('aria-label')||'Page image'});
  const reasons=[...(candidates.length>65?['control_limit']:[]),...(facts.length>80?['fact_limit']:[]),...(factTextOmitted?['fact_text_limit']:[]),...(shadowOmitted?['shadow_root_limit']:[]),...(textOmitted?['text_omitted']:[])];
  if(dragCandidates.length>60)reasons.push('drag_target_limit');
  return {url:location.href,title:document.title,text,facts:facts.slice(0,80),controls,dragTargets,images,completeness:{complete:reasons.length===0,scope:'page',reasons,controlsObserved:controls.length},viewport:{width:innerWidth,height:innerHeight,scrollX,scrollY,scrollWidth:document.scrollingElement.scrollWidth,scrollHeight:document.scrollingElement.scrollHeight}};
})()`;

export async function observation(wc: WebContents, includeText = true, allowFrame: (url: string) => boolean = () => true): Promise<PageObservation> {
  const frames = wc.mainFrame.framesInSubtree.slice(0,16);
  const results = await Promise.allSettled(frames.map(async frame => {
    if (frame !== wc.mainFrame && !allowFrame(frame.url)) throw Error('This frame is outside the goal’s site permissions.');
    const page = await frame.executeJavaScript(`(() => {const includeText=${includeText};return ${observePage}})()`) as PageObservation;
    const frameId: [number, number] | undefined = frame === wc.mainFrame ? undefined : [frame.processId, frame.routingId];
    for (const item of [...page.controls, ...page.facts, ...(page.images||[]), ...(page.dragTargets||[])]) item.selector = encode({ ...JSON.parse(item.selector), frame: frameId });
    return page;
  }));
  const main = results[0];
  if (!main || main.status !== 'fulfilled') throw Error('This page cannot be inspected yet.');
  const page = main.value;
  const reasons=new Set(page.completeness?.reasons??[]);let framesObserved=1;
  if(page.viewport)page.viewport.previewScale=previewScales.get(wc)??1;
  for (let i=1;i<results.length;i++) {
    const result=results[i];
    if(result.status==='fulfilled') {
      framesObserved++;for(const reason of result.value.completeness?.reasons??[])reasons.add(reason);
      page.controls.push(...result.value.controls);page.facts.push(...result.value.facts);
      page.images=[...(page.images||[]),...(result.value.images||[])];
      page.dragTargets=[...(page.dragTargets||[]),...(result.value.dragTargets||[])];
      if(includeText)page.text+=`\n[Frame ${result.value.url}] ${result.value.text}`;
    } else {reasons.add('frame_unavailable_or_not_permitted');if(includeText)page.text+='\n[A frame could not be inspected. Manual takeover may be needed.]';}
  }
  if(page.controls.length>160)reasons.add('combined_control_limit');if(page.facts.length>160)reasons.add('combined_fact_limit');if(page.text.length>12000)reasons.add('combined_text_limit');
  page.controls=page.controls.slice(0,160);page.facts=page.facts.slice(0,160);page.text=page.text.slice(0,12000);
  if(wc.mainFrame.framesInSubtree.length>16&&includeText)page.text+='\n[Additional frames were omitted; inspect them manually.]';
  if(wc.mainFrame.framesInSubtree.length>16)reasons.add('frame_limit');
  page.completeness={complete:reasons.size===0,scope:'page',reasons:[...reasons],framesObserved,framesTotal:wc.mainFrame.framesInSubtree.length,controlsObserved:page.controls.length};
  return page;
}

export async function locate(wc: WebContents, target: string): Promise<LocatedControl> {
  try {
    const control = await executeTarget<LocatedControl>(wc,target,'return info(resolve(target));');
    selected.set(wc,{target,identity:control.identity});
    return control;
  } catch(error) { throw new BrowserActionError(browserProblem(error)); }
}

/** Receipts contain target evidence, never the entered value or private field content. */
export async function performPage(wc: WebContents, action: BrowserAction, signal?: AbortSignal): Promise<ActionReceipt> {
  const startedAt=new Date().toISOString();
  const target:ActionReceipt['target']={kind:'browser',webContentsId:wc.id,url:wc.isDestroyed()?undefined:wc.getURL(),...('target' in action&&action.target?{selector:action.target}:{}),...(action.type==='drag'?{sourceSelector:action.source}:{})};
  let inputCompleted=false;
  const receipt=(delivery:ActionReceipt['delivery'],verification:ActionReceipt['verification'],error?:string):ActionReceipt=>({id:randomUUID(),action:action.type,startedAt,finishedAt:new Date().toISOString(),target,delivery,retry:delivery==='not_delivered'?'safe':'unsafe',verification,...(error?{error}: {})});
  try{
    signal?.throwIfAborted();
    target.documentId=await wc.mainFrame.executeJavaScript('window.__tabinetBrowserNodes?.document') as string|undefined;
    const before=action.type==='scroll'?await wc.mainFrame.executeJavaScript('({x:scrollX,y:scrollY})') as {x:number;y:number}:undefined;
    await performPageInput(wc,action,signal);
    inputCompleted=action.type!=='read'&&action.type!=='wait';
    if(action.type==='read'||action.type==='wait')return receipt('not_delivered',{scope:'none',satisfied:true,applicationCommit:'not_verified'});
    if(action.type==='scroll'){
      const after=await wc.mainFrame.executeJavaScript('({x:scrollX,y:scrollY})') as {x:number;y:number};
      const moved=!!before&&(action.direction==='up'?after.y<before.y:after.y>before.y);
      return receipt(moved?'delivered_verified':'delivered_unverified',{scope:'viewport',satisfied:moved,applicationCommit:'not_verified'});
    }
    const valueVerified=action.type==='select'||action.type==='type'&&!action.submit;
    return receipt(valueVerified?'delivered_verified':'delivered_unverified',{scope:valueVerified?'element_value':'input_dispatch',satisfied:true,applicationCommit:'not_verified'});
  }catch(error){
    const delivered=inputCompleted||error instanceof BrowserActionError&&error.mayHaveRun;
    const evidence=receipt(delivered?'delivery_uncertain':'not_delivered',{scope:'none',applicationCommit:'not_verified'},browserProblem(error).slice(0,500));
    throw new BrowserActionError(browserProblem(error),delivered,error instanceof BrowserActionError?error.details:undefined,evidence);
  }
}

/** Real Chromium input for pointer-driven widgets and HTML5 data-transfer drags. */
async function performDrag(wc:WebContents,action:Extract<BrowserAction,{type:'drag'}>,signal?:AbortSignal):Promise<void> {
  if(decode(action.source).frame||decode(action.target).frame)throw new BrowserActionError('Dragging inside frames is not supported yet. Use an observed dropdown alternative or request takeover.');
  let pressed=false,mayHaveRun=false,completed=false,intercepting=false;
  let start:{x:number;y:number}|undefined;
  let dragData:Record<string,unknown>|undefined,entered=false;
  const intercepted=(_event:Electron.Event,method:string,params:Record<string,unknown>)=>{if(method==='Input.dragIntercepted')dragData=params.data as Record<string,unknown>;};
  const pause=()=>new Promise(resolve=>setTimeout(resolve,16));
  try{
    signal?.throwIfAborted();
    const source=await locate(wc,action.source),destination=await locate(wc,action.target);
    if(source.password||source.file||destination.password||destination.file)throw new BrowserActionError('Drag cannot operate password or file controls.');
    await showTarget(wc,action.source,signal);await showTarget(wc,action.target,signal);
    // Re-read both positions after scrolling. Never press on a covered or stale node.
    const point=async(target:string,identity:string)=>executeTarget<{x:number;y:number}>(wc,target,`
      const e=resolve(target);if(info(e).identity!==${JSON.stringify(identity)})throw Error('The drag target changed.');
      if(e.disabled||e.getAttribute('aria-disabled')==='true')throw Error('The drag target is disabled.');
      const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(x<0||y<0||x>=innerWidth||y>=innerHeight)throw Error('Both drag targets must be visible together. Resize the pane, change device view or scroll before trying again.');
      const hit=e.getRootNode().elementFromPoint(x,y);if(!hit||!(hit===e||e.contains(hit)))throw Error('Another element covers the drag target.');
      return {x,y};
    `);
    const from=await point(action.source,source.identity),to=await point(action.target,destination.identity);
    if(Math.hypot(to.x-from.x,to.y-from.y)<6)throw new BrowserActionError('Choose separate drag source and destination elements.');
    start=inputPoint(wc,from);const end=inputPoint(wc,to);
    signal?.throwIfAborted();ensureDebugger(wc);wc.debugger.on('message',intercepted);
    await wc.debugger.sendCommand('Input.setInterceptDrags',{enabled:true});intercepting=true;
    await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',...start,button:'none'});
    signal?.throwIfAborted();mayHaveRun=true;pressed=true;
    await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',...start,button:'left',buttons:1,clickCount:1});
    for(let step=1;step<=20;step++){
      await pause();signal?.throwIfAborted();
      const fraction=step/20,position={x:start.x+(end.x-start.x)*fraction,y:start.y+(end.y-start.y)*fraction};
      // Drag dispatch uses CSS viewport coordinates; mouse dispatch uses the
      // emulated preview surface. Applying the preview scale twice misses drops.
      const dragPosition={x:from.x+(to.x-from.x)*fraction,y:from.y+(to.y-from.y)*fraction};
      if(dragData){
        if(!entered){await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'dragEnter',...dragPosition,data:dragData});entered=true;}
        await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'dragOver',...dragPosition,data:dragData});
      }else await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',...position,button:'left',buttons:1});
      await indicate(wc,from.x+(to.x-from.x)*fraction,from.y+(to.y-from.y)*fraction,signal);
    }
    signal?.throwIfAborted();
    if(dragData){
      if(!entered)await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'dragEnter',...to,data:dragData});
      await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'dragOver',...to,data:dragData});
      signal?.throwIfAborted();await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'drop',...to,data:dragData});
    }
    await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',...end,button:'left',buttons:0,clickCount:1});pressed=false;completed=true;
  }catch(error){throw new BrowserActionError(browserProblem(error),mayHaveRun);}
  finally{
    if(!wc.isDestroyed()&&wc.debugger.isAttached()){
      if(!completed&&mayHaveRun){
        await wc.debugger.sendCommand('Input.cancelDragging').catch(()=>{});
        await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27}).catch(()=>{});
        await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27}).catch(()=>{});
      }
      if(pressed&&start)await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',...start,button:'left',buttons:0,clickCount:1}).catch(()=>{});
      if(intercepting)await wc.debugger.sendCommand('Input.setInterceptDrags',{enabled:false}).catch(()=>{});
      wc.debugger.removeListener('message',intercepted);
    }
    void clearActionPointer(wc);
  }
}

async function performPageInput(wc: WebContents, action: BrowserAction, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  if(action.type==='scroll'){
    try{await wc.mainFrame.executeJavaScript(`window.scrollBy({top:${action.direction==='up'?-650:650},behavior:'instant'})`);}catch(error){throw new BrowserActionError(browserProblem(error),true);}
    return;
  }
  if(action.type==='read')return;
  if(action.type==='drag'){await performDrag(wc,action,signal);return;}
  if(action.type==='wait'){await waitForPage(wc,signal??new AbortController().signal,action.target,action.milliseconds);return;}
  if(action.type!=='click'&&action.type!=='hover'&&action.type!=='type'&&action.type!=='select')throw Error('This action needs its dedicated browser handler.');
  let mayHaveRun=false;
  try {
  signal?.throwIfAborted();
  const previous=selected.get(wc);
  const expected=previous?.target===action.target?previous.identity:(await locate(wc,action.target)).identity;
  const validate=`
    const e=resolve(target),control=info(e),action=${JSON.stringify(action)};
    if(control.identity!==${JSON.stringify(expected)})throw Error('The control changed; inspect it before trying again.');
    if(control.password||control.file||control.type==='hidden')throw Error('This control needs the dedicated upload flow or manual takeover.');
    if(e.disabled||e.getAttribute('aria-disabled')==='true')throw Error('The control is disabled.');
  `;
  await executeTarget(wc,action.target,validate+'return true;');
  const point=await showTarget(wc,action.target,signal);signal?.throwIfAborted();
  const hit=await inspectVisualTarget(wc,point.x,point.y,undefined,undefined,false);
  if(hit.control?.identity!==expected)throw new BrowserActionError('Another element covers this control ('+(hit.control?hit.control.tag+' '+hit.control.name:'page background')+') or it moved. Inspect the page before trying again.',false,{expected,actual:hit.control?.identity,point:{x:point.x,y:point.y}});
  await executeTarget(wc,action.target,validate+'return true;');signal?.throwIfAborted();
  if(action.type==='hover')return;
  if(action.type==='click'){
    mayHaveRun=true;
    const native=inputPoint(wc,point.input??point,point.input?.session);
    await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',x:native.x,y:native.y,button:'left',clickCount:1},point.input?.session);
    try{signal?.throwIfAborted();}finally{await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x:native.x,y:native.y,button:'left',clickCount:1},point.input?.session);}
    signal?.throwIfAborted();return;
  }
  mayHaveRun=true;
  await executeTarget(wc,action.target,validate+`
    e.focus();
    if(action.type==='type'){
      if(!e.matches('input,textarea,[contenteditable="true"]')||e.readOnly)throw Error('This is not an editable text field.');
      if('value' in e){const p=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,action.text);}else e.textContent=action.text;
      e.dispatchEvent(new Event('input',{bubbles:true,composed:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
      if(('value' in e?e.value:e.textContent)!==action.text)throw Error('The page did not retain the entered text. Inspect the field before continuing.');
    }else{
      if(e.tagName!=='SELECT'||![...e.options].some(o=>o.value===action.value&&!o.disabled&&!o.hidden&&!o.closest('optgroup[disabled],optgroup[hidden]')))throw Error('That option is not available.');
      e.value=action.value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
      if(e.value!==action.value)throw Error('The page did not retain the selected option.');
    }
  `);
  if(action.type==='type'&&action.submit){
    signal?.throwIfAborted();
    await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'},point.input?.session);
    await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13},point.input?.session);
  }
  }catch(error){if(error instanceof BrowserActionError)throw error;throw new BrowserActionError(browserProblem(error),mayHaveRun);}
  finally{selected.delete(wc);}
}

function aborted(signal: AbortSignal) { if(signal.aborted)throw Error('Stopped.'); }
function delay(ms:number,signal:AbortSignal):Promise<void>{
  aborted(signal);
  return new Promise((resolve,reject)=>{const onAbort=()=>{clearTimeout(timer);signal.removeEventListener('abort',onAbort);reject(Error('Stopped.'));};const timer=setTimeout(()=>{signal.removeEventListener('abort',onAbort);resolve();},ms);signal.addEventListener('abort',onAbort,{once:true});});
}
function bounded<T>(operation:Promise<T>,milliseconds:number,signal:AbortSignal):Promise<T>{
  aborted(signal);
  return new Promise((resolve,reject)=>{
    const finish=(error?:Error,value?:T)=>{clearTimeout(timer);signal.removeEventListener('abort',onAbort);if(error)reject(error);else resolve(value as T);};
    const onAbort=()=>finish(Error('Stopped.'));
    const timer=setTimeout(()=>finish(Error('The page did not respond before the wait ended.')),milliseconds);
    signal.addEventListener('abort',onAbort,{once:true});
    operation.then(value=>finish(undefined,value),error=>finish(error));
  });
}

/** A web app can be usable while images, analytics or long requests still load. */
export async function waitForReadyPage(wc:WebContents,signal:AbortSignal,milliseconds=120000,onProgress?:(elapsed:number)=>void,loadFailure?:()=>Error|undefined):Promise<void>{
  const started=Date.now(),deadline=started+milliseconds;let nextProgress=0;
  do{
    aborted(signal);if(wc.isDestroyed())throw Error('This browser tab is closed.');
    const failure=loadFailure?.();if(failure)throw failure;
    if(wc.isCrashed())throw Error('This browser tab crashed while loading.');
    if(!wc.isWaitingForResponse()){
      try{
        const ready=await bounded(wc.mainFrame.executeJavaScript(`(()=>{${dom}
          if(location.protocol==='chrome-error:')return 'failed';
          if(location.href==='about:blank'||document.readyState==='loading'||!document.body)return false;
          const pdf=document.contentType==='application/pdf'||[...document.querySelectorAll('embed,object')].some(e=>e.getAttribute('type')==='application/pdf');
          if(pdf&&document.readyState==='complete')return true;
          const text=safeText(document.body).slice(0,3000);
          const controls=roots.some(({root})=>[...root.querySelectorAll(controlQuery)].some(e=>shown(e)&&!e.disabled&&!e.matches('input[type="hidden"]')));
          const loading=/^(loading|please wait|just a moment|connecting|starting|opening)(\\b|[.…])/i.test(text)&&text.length<180;
          return controls||!!text&&!loading&&!document.querySelector('body[aria-busy="true"],main[aria-busy="true"]');
        })()`),Math.min(2000,Math.max(1,deadline-Date.now())),signal);
        if(ready==='failed')throw Error('The browser could not load this page. Check its address or connection.');
        if(ready===true)return;
      }catch(error){aborted(signal);if(error instanceof Error&&error.message.includes('could not load this page'))throw error;}
    }
    const elapsed=Date.now()-started;
    if(elapsed>=nextProgress){onProgress?.(elapsed);nextProgress=elapsed+2000;}
    await delay(Math.min(150,Math.max(1,deadline-Date.now())),signal);
  }while(Date.now()<deadline);
  throw Error(`This page still has no usable content after ${Math.round(milliseconds/1000)} seconds. Its tab is kept open for review.`);
}

export async function waitForPage(wc:WebContents,signal:AbortSignal,target?:string,milliseconds=5000):Promise<void>{
  const duration=Math.min(30000,Math.max(100,Number.isFinite(milliseconds)?milliseconds:5000)),deadline=Date.now()+duration;
  if(!target){await delay(duration,signal);return;}
  do{aborted(signal);if(wc.isDestroyed())throw Error('This browser tab is closed.');try{await bounded(executeTarget(wc,target,'resolve(target);return true;'),Math.max(1,deadline-Date.now()),signal);aborted(signal);return;}catch{aborted(signal);if(Date.now()>=deadline)throw Error('The requested control did not appear before the wait ended.');}await delay(Math.min(150,Math.max(1,deadline-Date.now())),signal);}while(Date.now()<=deadline);
  throw Error('The requested control did not appear before the wait ended.');
}
export async function captureScreenshot(wc:WebContents):Promise<string>{
  if(wc.isDestroyed())throw Error('This browser tab is closed.');
  const viewport=await viewportSize(wc);
  const frames=wc.mainFrame.framesInSubtree;
  // Automation feedback is presentation chrome, never part of the observed page.
  // An injected style avoids changing page layout or losing the current marker.
  const hidden=await Promise.allSettled(frames.map(frame=>frame.executeJavaScript(`(()=>{let s=document.getElementById('__tabinet-capture-style');if(!s){s=document.createElement('style');s.id='__tabinet-capture-style';s.textContent='#__tabinet-action-pointer{visibility:hidden!important}';document.documentElement.append(s)}return true})()`)));
  try{
    if(hidden[0]?.status==='rejected')throw Error('This page cannot be captured yet.');
    await wc.mainFrame.executeJavaScript('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    const image=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true});
    if(image.isEmpty())throw Error('This tab has no visible image yet.');
    const size=image.getSize(),surface=previewSurfaces.get(wc),scale=previewScales.get(wc)??1,current=await viewportSize(wc);
    if(current.width!==viewport.width||current.height!==viewport.height)throw new BrowserActionError('The viewport changed while its screenshot was captured. Inspect a fresh image.');
    let width=size.width,height=size.height;
    if(surface){
      width=Math.round(viewport.width*scale*size.width/surface.width);
      height=Math.round(viewport.height*scale*size.height/surface.height);
      if(width>size.width+1||height>size.height+1)throw new BrowserActionError('The pane changed while its screenshot was captured. Inspect a fresh image.');
    }else if(Math.abs(size.height-size.width*viewport.height/viewport.width)>2){
      throw new BrowserActionError('The screenshot needs this pane’s current preview dimensions. Inspect a fresh image.');
    }else{width=Math.round(size.width*scale);height=Math.round(size.height*scale);}
    return image.crop({x:0,y:0,width:Math.min(size.width,Math.max(1,width)),height:Math.min(size.height,Math.max(1,height))}).resize({width:viewport.width,height:viewport.height,quality:'best'}).toDataURL({scaleFactor:1});
  }finally{
    await Promise.allSettled(frames.map(frame=>frame.executeJavaScript("document.getElementById('__tabinet-capture-style')?.remove();void 0")));
  }
}
export async function captureImage(wc:WebContents,target:string):Promise<string>{
  return executeTarget(wc,target,`const e=resolve(target);if(!e.matches('img,canvas'))throw Error('Choose an observed image.');const width=e.naturalWidth||e.width,height=e.naturalHeight||e.height;if(!width||!height)throw Error('This image has not loaded.');const scale=Math.min(1,1600/Math.max(width,height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));canvas.getContext('2d').drawImage(e,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/png');`);
}

export interface VisualTarget {
  url:string;
  viewport:{width:number;height:number};
  x:number;
  y:number;
  target?:string;
  control?:LocatedControl;
  fingerprint:string;
  regionHash?:string;
  quad?:number[];
}

export interface VisualSnapshot {
  dataUrl:string;
  url:string;
  viewport:{width:number;height:number};
  controls:{target:string;identity:string;quad:number[]}[];
  documents:string[];
}

async function targetQuads(wc:WebContents,ids:Set<string>):Promise<Map<string,number[]>>{
  ensureDebugger(wc);const result=new Map<string,number[]>(),scopes:FrameScope[]=[{transforms:[]}];
  for(let index=0;index<scopes.length&&index<16;index++){
    const scope=scopes[index];await command(wc,scope,'DOM.enable');
    const {nodes}=await command(wc,scope,'DOM.getFlattenedDocument',{depth:-1,pierce:true});
    await Promise.all(nodes.map(async(node:{attributes?:string[];backendNodeId:number})=>{
      const attributes=node.attributes??[];let id:string|undefined;
      for(let i=0;i<attributes.length;i+=2)if(attributes[i]==='data-tabinet-node'&&ids.has(attributes[i+1])){id=attributes[i+1];break;}
      if(!id)return;
      try{const {model}=await command(wc,scope,'DOM.getBoxModel',{backendNodeId:node.backendNodeId});const quad:number[]=[];for(let i=0;i<8;i+=2){const point=outOfFrames({x:model.border[i],y:model.border[i+1]},scope);quad.push(point.x,point.y);}result.set(id,quad);}catch{/* Detached/hidden controls are omitted from the snapshot. */}
    }));
    for(const node of nodes.filter((node:{nodeName:string;frameId?:string;contentDocument?:unknown})=>/^(IFRAME|FRAME)$/.test(node.nodeName)&&node.frameId&&!node.contentDocument)){try{scopes.push(await childScope(wc,scope,node));}catch{}}
  }
  return result;
}

/** Capture the controls and their actual screen positions alongside the one visual image. */
export async function captureVisualSnapshot(wc:WebContents,allowFrame:(url:string)=>boolean=()=>true):Promise<VisualSnapshot>{
  const url=wc.getURL(),viewport=await viewportSize(wc);
  const frames=wc.mainFrame.framesInSubtree.slice(0,16);
  const observed=await Promise.allSettled(frames.map(async frame=>{
    if(!allowFrame(frame.url))return [];
    const controls=await frame.executeJavaScript(`(()=>{${dom}const result=[];for(const {root,path} of roots)for(const e of [...root.querySelectorAll(controlQuery)].filter(shown).filter(e=>!e.matches('input[type="hidden"]')).slice(0,160-result.length)){const id=nodeId(e);result.push({id,shadow:path,selector:'[data-tabinet-node="'+id+'"]',identity:info(e).identity})}return result})()`) as {id:string;shadow:string[];selector:string;identity:string}[];
    const frameId:[number,number]|undefined=frame===wc.mainFrame?undefined:[frame.processId,frame.routingId];
    return controls.map(control=>({...control,target:encode({frame:frameId,shadow:control.shadow,selector:control.selector})}));
  }));
  const controls=observed.flatMap(result=>result.status==='fulfilled'?result.value:[]),quads=await targetQuads(wc,new Set(controls.map(control=>control.id)));
  const documents=await Promise.allSettled(frames.filter(frame=>allowFrame(frame.url)).map(frame=>frame.executeJavaScript('window.__tabinetBrowserNodes?.document')));
  const dataUrl=await captureScreenshot(wc);
  const current=await viewportSize(wc);
  if(wc.getURL()!==url||viewport.width!==current.width||viewport.height!==current.height)throw Error('The viewport changed while its screenshot was captured.');
  return {dataUrl,url,viewport,controls:controls.filter(control=>quads.has(control.id)).map(control=>({target:control.target,identity:control.identity,quad:quads.get(control.id)!})),documents:documents.flatMap(result=>result.status==='fulfilled'&&typeof result.value==='string'?[result.value]:[])};
}

function pointInQuad(x:number,y:number,quad:number[]):boolean {
  const signs=[];for(let i=0;i<8;i+=2){const j=(i+2)%8;signs.push((quad[j]-quad[i])*(y-quad[i+1])-(quad[j+1]-quad[i+1])*(x-quad[i]));}
  return signs.every(sign=>sign>=-0.5)||signs.every(sign=>sign<=0.5);
}

/** Bind a screenshot CSS coordinate to the actual hit node, not the whole image. */
export async function inspectVisualTarget(wc:WebContents,x:number,y:number,allowFrame:(url:string)=>boolean=()=>true,snapshot?:VisualSnapshot,captureRegion=true):Promise<VisualTarget>{
  ensureDebugger(wc);
  const viewport=await viewportSize(wc);
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=viewport.width||y>=viewport.height)throw Error('The click is outside the browser viewport.');
  let scope:FrameScope={transforms:[]},local={x,y},hit:{backendNodeId:number}|undefined;
  for(let depth=0;depth<16;depth++){
    const scroll=await scrollOffset(wc,scope);
    hit=await command(wc,scope,'DOM.getNodeForLocation',{x:Math.floor(local.x+scroll.x),y:Math.floor(local.y+scroll.y),includeUserAgentShadowDOM:false});
    const {node}=await command(wc,scope,'DOM.describeNode',{backendNodeId:hit!.backendNodeId});
    if(!/^(IFRAME|FRAME)$/.test(node.nodeName))break;
    const next=await childScope(wc,scope,node);local=intoFrame(local.x,local.y,next.transforms[next.transforms.length-1]);scope=next;
    hit=undefined;
  }
  if(!hit)throw Error('This visual target has too many nested frames.');
  const {object}=await command(wc,scope,'DOM.resolveNode',{backendNodeId:hit.backendNodeId});
  if(!object?.objectId)throw Error('This visual target cannot be inspected.');
  let binding:{document:string;url:string;shadow:string[];selector:string;identity:string;control?:LocatedControl};
  let quad:number[]|undefined;
  try{
    const source=await command(wc,scope,'Runtime.callFunctionOn',{objectId:object.objectId,functionDeclaration:'function(){return this.ownerDocument.location.href}',returnByValue:true});
    if(source.exceptionDetails||!allowFrame(source.result.value))throw Error('This frame is outside the goal’s site permissions.');
    const result=await command(wc,scope,'Runtime.callFunctionOn',{
      objectId:object.objectId,returnByValue:true,functionDeclaration:`function(){${dom}
        const hit=this.nodeType===1?this:this.parentElement;if(!hit)throw Error('The visual target disappeared.');
        let e=hit,control;while(e){control=e.closest(controlQuery);if(control)break;e=e.getRootNode().host;}e=control||hit;
        const root=roots.find(r=>r.root===e.getRootNode());if(!root)throw Error('This target is inside a closed shadow root.');
        const details=info(e);return {document:state.document,url:location.href,shadow:root.path,selector:'[data-tabinet-node="'+nodeId(e)+'"]',identity:details.identity,control:control?details:undefined};
      }`,
    });
    if(result.exceptionDetails||!result.result.value)throw Error('This visual target cannot be inspected safely.');
    binding=result.result.value;
    if(binding.control){
      const remote=await command(wc,scope,'Runtime.callFunctionOn',{objectId:object.objectId,functionDeclaration:`function(){let e=this.nodeType===1?this:this.parentElement;while(e){const control=e.closest(${JSON.stringify(CONTROL_QUERY)});if(control)return control;e=e.getRootNode().host;}return null;}`});
      if(!remote.result?.objectId)throw Error('The visual control moved or disappeared; inspect it again.');
      try{const {model}=await command(wc,scope,'DOM.getBoxModel',{objectId:remote.result.objectId});quad=[];for(let i=0;i<8;i+=2){const point=outOfFrames({x:model.border[i],y:model.border[i+1]},scope);quad.push(point.x,point.y);}}finally{await command(wc,scope,'Runtime.releaseObject',{objectId:remote.result.objectId}).catch(()=>{});}
    }
  }finally{
    await command(wc,scope,'Runtime.releaseObject',{objectId:object.objectId}).catch(()=>{});
  }
  const frames=wc.mainFrame.framesInSubtree;
  const documents=await Promise.allSettled(frames.map(frame=>frame.executeJavaScript('window.__tabinetBrowserNodes?.document')));
  const index=documents.findIndex(result=>result.status==='fulfilled'&&result.value===binding.document);
  if(index<0)throw Error('The frame navigated while the visual target was inspected.');
  const frame=frames[index],frameId:[number,number]|undefined=frame===wc.mainFrame?undefined:[frame.processId,frame.routingId];
  const encoded=encode({frame:frameId,shadow:binding.shadow,selector:binding.selector});
  const target:VisualTarget={url:wc.getURL(),viewport,x,y,target:binding.control?encoded:undefined,control:binding.control,fingerprint:JSON.stringify([binding.url,binding.document,encoded,binding.identity]),quad};
  if(snapshot){
    if(snapshot.url!==target.url||snapshot.viewport.width!==viewport.width||snapshot.viewport.height!==viewport.height||!snapshot.documents.includes(binding.document))throw Error('The browser page or viewport changed; inspect a fresh screenshot.');
    if(binding.control){
      const original=snapshot.controls.find(control=>control.target===encoded);
      if(!original||original.identity!==binding.identity||!pointInQuad(x,y,original.quad)||!target.quad?.every((value,index)=>Math.abs(value-original.quad[index])<=0.5))throw Error('That visual control changed or moved since the screenshot; inspect it again.');
    }
  }
  // At the first coordinate action, also bind what was actually visible there.
  // An overlay can cover an otherwise unchanged control in the original image.
  // Later DOM approval rechecks have no snapshot and do not take screenshots.
  if((!binding.control&&captureRegion)||snapshot){
    const screenshot=nativeImage.createFromDataURL(await captureScreenshot(wc));
    const left=Math.max(0,Math.floor(x)-24),top=Math.max(0,Math.floor(y)-24),size=screenshot.getSize();
    const region=screenshot.crop({x:left,y:top,width:Math.min(48,size.width-left),height:Math.min(48,size.height-top)});
    const regionHash=createHash('sha256').update(region.toBitmap()).digest('hex');
    if(!binding.control)target.regionHash=regionHash;
    if(snapshot){const original=nativeImage.createFromDataURL(snapshot.dataUrl),originalSize=original.getSize();const originalRegion=original.crop({x:left,y:top,width:Math.min(48,originalSize.width-left),height:Math.min(48,originalSize.height-top)});if(createHash('sha256').update(originalRegion.toBitmap()).digest('hex')!==regionHash)throw Error('That visual target changed since the screenshot; inspect it again.');}
  }
  return target;
}

/** Unrelated clocks, spinners and videos must not invalidate an approved DOM control. */
export async function verifyVisualTarget(wc:WebContents,expected:VisualTarget,allowFrame:(url:string)=>boolean=()=>true):Promise<VisualTarget>{
  const current=await inspectVisualTarget(wc,expected.x,expected.y,allowFrame);
  if(current.url!==expected.url||current.viewport.width!==expected.viewport.width||current.viewport.height!==expected.viewport.height||current.fingerprint!==expected.fingerprint||current.regionHash!==expected.regionHash||JSON.stringify(current.quad)!==JSON.stringify(expected.quad))throw Error('The visual target changed while awaiting approval; inspect that target again.');
  return current;
}

export async function performCoordinate(wc:WebContents,x:number,y:number,button:'left'|'right'='left',signal?:AbortSignal):Promise<void>{
  const size=await viewportSize(wc);
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=size.width||y>=size.height)throw Error('The click is outside the browser viewport.');
  signal?.throwIfAborted();ensureDebugger(wc);
  await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
  signal?.throwIfAborted();await indicate(wc,x,y,signal);signal?.throwIfAborted();
  const native=inputPoint(wc,{x,y});
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',...native,button:'none'});
  signal?.throwIfAborted();
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',...native,button,clickCount:1});
  try{signal?.throwIfAborted();}finally{await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',...native,button,clickCount:1});}
  signal?.throwIfAborted();
}

export async function chooseUpload(owner:BrowserWindow,wc:WebContents,target:string,signal:AbortSignal,beforeCommit?:()=>Promise<void>,onSelected?:(paths:string[])=>void):Promise<boolean>{
  aborted(signal);
  const before=await locate(wc,target);
  if(!before.file)throw Error('Select an observed file upload control.');
  const choice=await dialog.showOpenDialog(owner,{title:'Choose files for this browser upload',buttonLabel:'Choose for upload',properties:before.multiple?['openFile','multiSelections']:['openFile']});
  aborted(signal);
  if(choice.canceled||!choice.filePaths.length)return false;
  const after=await locate(wc,target);
  if(after.identity!==before.identity)throw Error('The upload control changed while the picker was open.');
  await uploadFiles(wc,target,choice.filePaths,signal,beforeCommit);
  onSelected?.(choice.filePaths);return true;
}

/** Paths come from the native picker or the host's completed-download registry. */
export async function uploadFiles(wc:WebContents,target:string,filePaths:string[],signal:AbortSignal,beforeCommit?:()=>Promise<void>):Promise<void>{
  aborted(signal);
  const before=await locate(wc,target);
  if(!before.file||!filePaths.length||!before.multiple&&filePaths.length>1)throw Error('Choose files for an observed upload control.');
  const marker=randomUUID();let attached=false;
  try{
    await executeTarget(wc,target,`const e=resolve(target);if(info(e).identity!==${JSON.stringify(before.identity)}||e.disabled)throw Error('The upload control changed.');e.setAttribute('data-tabinet-upload',${JSON.stringify(marker)});`);
    if(!wc.debugger.isAttached()){wc.debugger.attach('1.3');attached=true;}
    await wc.debugger.sendCommand('DOM.enable');
    const tree=await wc.debugger.sendCommand('DOM.getFlattenedDocument',{depth:-1,pierce:true});
    const node=tree.nodes.find((n:{attributes?:string[]})=>{const a=n.attributes||[];for(let i=0;i<a.length;i+=2)if(a[i]==='data-tabinet-upload'&&a[i+1]===marker)return true;return false;});
    if(!node)throw Error('This frame does not support automatic upload. Use manual takeover.');
    aborted(signal);
    await beforeCommit?.();aborted(signal);
    await wc.debugger.sendCommand('DOM.setFileInputFiles',{files:filePaths,backendNodeId:node.backendNodeId});
  }finally{
    if(attached&&!wc.isDestroyed()&&wc.debugger.isAttached())wc.debugger.detach();
    await executeTarget(wc,target,`const e=resolve(target);if(e.getAttribute('data-tabinet-upload')===${JSON.stringify(marker)})e.removeAttribute('data-tabinet-upload');`).catch(()=>{});
  }
}

