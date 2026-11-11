import { createHash } from 'node:crypto';
import type { BrowserAction, PageObservation, SourceEvidence } from '../../src/master/types';

const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const plain=(value:string)=>value.replace(/\s+/g,' ').trim();

/** Reading the same source again is not new evidence, even under a new label. */
export function completionEvidenceKey(evidence:SourceEvidence[]=[]):string {
  return hash([...new Set(evidence.map(item=>JSON.stringify([item.url,plain(item.value)])))].sort());
}

export function verificationStepKey(page:PageObservation,action:BrowserAction):string {
  const target=(selector:string)=>{
    const control=page.controls.find(item=>item.selector===selector||item.name===selector);
    const region=page.dragTargets?.find(item=>item.selector===selector||item.name===selector);
    return control?[control.tag,control.name,control.href]:region?[region.name,region.kind]:selector;
  };
  const operation=action.type==='drag'?['drag',target(action.source),target(action.target)]:
    'target' in action?{...action,target:action.target?target(action.target):undefined}:action;
  return hash([page.url,plain(page.text),page.facts.map(item=>plain(item.text)),operation]);
}

export function advanceVerification(state:{evidenceKey:string;steps:string[]},evidenceKey:string,step:string):{repeated:boolean;state:{evidenceKey:string;steps:string[]}} {
  const steps=state.evidenceKey===evidenceKey?state.steps:[];
  return {repeated:steps.includes(step),state:{evidenceKey,steps:steps.includes(step)?steps:[...steps,step]}};
}
