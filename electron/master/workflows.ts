import Store from 'electron-store';
import { createHash, randomUUID } from 'node:crypto';
import { executeTarget } from './page';
import type { WebContents } from 'electron';
import type { BrowserAction, Intent, Minion, PageObservation } from '../../src/master/types';

type Control = PageObservation['controls'][number];
type Reference = string;
interface Rule { id:string; scope:string; step:number; before:string; after:string; action:BrowserAction; reference?:Reference; at:number }
interface Pending { rule:Rule; reused:boolean }

function signature(page:PageObservation):string {
  return digest(page.controls.map(c=>[c.tag,c.role,c.name,c.inputType]));
}
function digest(value:unknown):string {return createHash('sha256').update(JSON.stringify(value)).digest('hex');}
function reference(control:Control):Reference {
  return digest([control.tag,control.role,control.name,control.inputType]);
}
function matches(control:Control,ref:Reference):boolean {
  return reference(control)===ref;
}
function portable(selector:string):boolean {
  return !selector.includes('data-tabinet-node')&&!selector.startsWith('tabinet-target:');
}

/** Templates store UI transitions and input names. They never store form values. */
export class LeaderWorkflows {
  private store=new Store({name:'master-workflows-v1'});
  private rules=(this.store.get('rules',[]) as Rule[]).filter(rule=>Date.now()-rule.at<30*86400000).slice(-512);
  private cursor=new Map<string,number>();
  private pending=new Map<string,Pending>();
  private timer?:ReturnType<typeof setTimeout>;

  scope(intent:Intent,page:PageObservation):string|undefined {
    if(!intent.workflow||intent.workspaceOnly||intent.desktopOnly||intent.readOnly)return;
    const url=new URL(page.url);
    return digest([intent.workflow.trim().toLowerCase(),intent.instruction,url.origin,url.pathname,Object.keys(intent.inputs??{}).sort()]);
  }
  teachingKey(minion:Minion,page:PageObservation):string|undefined {
    if(!this.eligible(minion,page))return;
    return JSON.stringify([this.scope(minion.intent,page),this.cursor.get(minion.id)??0,signature(page)]);
  }
  private save():void {
    if(!this.timer)this.timer=setTimeout(()=>{this.timer=undefined;this.store.set('rules',this.rules.slice(-512));},1000);
  }
  private remove(id:string):void {this.rules=this.rules.filter(rule=>rule.id!==id);this.save();}

  /** Confirm a dispatched step against the next real observation, before reuse. */
  confirm(minion:Minion,page:PageObservation):void {
    const pending=this.pending.get(minion.id);if(!pending)return;
    this.pending.delete(minion.id);
    this.selected.delete(minion.id);
    const shape=signature(page);
    if(pending.reused&&pending.rule.after!==shape){
      this.remove(pending.rule.id);
      this.cursor.delete(minion.id);
      // A changed page needs Leader. Never restart a possibly dispatched write.
      this.disabled.add(minion.id);return;
    }
    if(!pending.reused){
      pending.rule.after=shape;
      this.rules=[...this.rules.filter(rule=>!(rule.scope===pending.rule.scope&&rule.step===pending.rule.step&&rule.before===pending.rule.before)),pending.rule].slice(-512);
      this.save();
    }
    this.cursor.set(minion.id,pending.rule.step+1);
  }
  private disabled=new Set<string>();
  eligible(minion:Minion,page:PageObservation):boolean {
    return page.completeness?.complete!==false&&!minion.attempts&&!this.disabled.has(minion.id)&&!!this.scope(minion.intent,page);
  }
  find(minion:Minion,page:PageObservation):BrowserAction|undefined {
    if(!this.eligible(minion,page))return;
    const rule=this.rules.find(rule=>rule.scope===this.scope(minion.intent,page)&&rule.step===(this.cursor.get(minion.id)??0)&&rule.before===signature(page));
    if(!rule)return;
    let action={...rule.action};
    if(rule.reference){
      const candidates=page.controls.filter(control=>matches(control,rule.reference!));
      if(candidates.length!==1)return;
      action={...action,target:candidates[0].selector} as BrowserAction;
    }
    this.selected.set(minion.id,rule);return action;
  }
  private selected=new Map<string,Rule>();
  resolve(intent:Intent,action:BrowserAction):BrowserAction {
    if(action.type!=='type'||!action.input)return action;
    const value=intent.inputs?.[action.input];
    if(typeof value!=='string')throw Error(`This assignment needs its own ${action.input} input. Revise the approach before typing.`);
    return {...action,text:value};
  }
  async dispatched(minion:Minion,page:PageObservation,action:BrowserAction,wc:WebContents,reused=false):Promise<void> {
    if(!this.eligible(minion,page))return;
    const allowed=['click','hover','type','capture','read','wait'];
    if(!allowed.includes(action.type)){this.disabled.add(minion.id);return;}
    if(action.type==='capture'&&action.finish&&minion.status!=='done'){this.disabled.add(minion.id);return;}
    let ref:Reference|undefined;
    if('target' in action&&action.target){
      const control=page.controls.find(control=>control.selector===action.target);
      if(!control||page.controls.filter(candidate=>matches(candidate,reference(control))).length!==1){this.disabled.add(minion.id);return;}
      ref=reference(control);
    }
    if(action.type==='type'){
      // Explicit data binding is mandatory: no recipient/body inference from equal text.
      if(!action.input||action.submit){this.disabled.add(minion.id);return;}
      const resolved=this.resolve(minion.intent,action) as Extract<BrowserAction,{type:'type'}>;
      const accepted=await executeTarget<boolean>(wc,resolved.target,`const e=resolve(target);return ('value' in e?e.value:e.textContent)===${JSON.stringify(resolved.text)};`).catch(()=>false);
      if(!accepted){this.disabled.add(minion.id);return;}
    }
    if(action.type==='capture'&&action.fields.some(field=>!portable(field.selector))){this.disabled.add(minion.id);return;}
    const learned=reused?this.selected.get(minion.id):undefined;
    if(reused&&!learned)return;
    const template=action.type==='type'?{...action,text:''}:action;
    const rule:Rule=learned??{id:randomUUID(),scope:this.scope(minion.intent,page)!,step:this.cursor.get(minion.id)??0,before:signature(page),after:'',action:ref?{...template,target:''} as BrowserAction:template,reference:ref,at:Date.now()};
    this.pending.set(minion.id,{rule,reused});
    if(minion.status==='done')this.confirm(minion,page);
  }
  failed(minion:Minion):void {
    const rule=this.selected.get(minion.id);if(rule)this.remove(rule.id);
    this.selected.delete(minion.id);this.pending.delete(minion.id);this.disabled.add(minion.id);
  }
  dispose():void {if(this.timer)clearTimeout(this.timer);this.store.set('rules',this.rules.slice(-512));}
}
