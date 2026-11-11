import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { BrowserDownload } from '../../src/master/types';

export function prepareDownloadPath(root:string,goalId:string,minionId:string,filename:string):string {
  const component=(value:string)=>value.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,120)||'task';
  const directory=path.resolve(root,component(goalId),component(minionId));
  fs.mkdirSync(directory,{recursive:true});
  const name=path.basename(filename).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/g,'').slice(-160)||'download';
  return path.join(directory,`${randomUUID()}-${name}`);
}

/** Model-provided IDs resolve only to this worker's recorded downloads. */
export function resolveDownload(downloads:BrowserDownload[],id:string):string {
  const download=downloads.find(item=>item.id===id&&item.status==='completed'&&item.path);
  if(!download?.path)throw Error('Choose a completed download from this Minion’s task files.');
  try{if(!fs.statSync(download.path).isFile())throw Error();}
  catch{throw Error('That downloaded file is no longer available. Download it again.');}
  return download.path;
}
