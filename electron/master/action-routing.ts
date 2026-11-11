import type { BrowserAction, PageObservation } from '../../src/master/types';
import { createHash } from 'node:crypto';

/** Excludes field values: the guard follows the operation and semantic target. */
export function actionKey(action:BrowserAction,page?:PageObservation):string {
  if(action.type==='drag')return createHash('sha256').update(JSON.stringify([page?.url,'drag',action.source,action.target])).digest('hex');
  const control='target' in action?page?.controls.find(control=>control.selector===action.target||control.name.toLowerCase()===action.target?.toLowerCase()):undefined;
  const target=control?[control.tag,control.role,control.name,control.inputType]:('target' in action?action.target:action.type==='coordinate'?[action.x,action.y]:action.type==='workspace'?[action.operation,action.id,action.boardId]:action.type==='resize'?[action.width,action.height]:action.type==='task'?action.id:undefined);
  return createHash('sha256').update(JSON.stringify([page?.url,action.type,target,action.type==='type'?!!action.submit:undefined])).digest('hex');
}

/** Bind a shared decision to the recipient's own observed control. */
export function resolveSharedAction(action:BrowserAction,pages:PageObservation[],page:PageObservation):BrowserAction|undefined {
  if(action.type==='drag')return;
  if(!('target' in action)||!action.target)return action;
  if(page.completeness?.complete===false)return;
  const target=action.target;
  const matches=pages.flatMap(candidate=>candidate.controls.filter(control=>control.selector===target||control.name.trim().toLowerCase()===target.trim().toLowerCase()));
  if(!matches.length)return;
  const identity=(control:PageObservation['controls'][number])=>JSON.stringify([control.tag,control.role,control.name.trim().toLowerCase(),control.inputType]);
  const key=identity(matches[0]);
  if(matches.some(control=>identity(control)!==key))return;
  const candidates=page.controls.filter(control=>identity(control)===key);
  if(candidates.length!==1)return;
  return {...action,target:candidates[0].selector};
}
