import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepareDownloadPath, resolveDownload } from '../electron/master/transfers';
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'tabinet-transfer-'));
try{
 const first=prepareDownloadPath(directory,'goal','worker','../manifest.csv'),second=prepareDownloadPath(directory,'goal','worker','manifest.csv');
 assert.notEqual(first,second);assert(first.startsWith(path.join(directory,'goal','worker')+path.sep));assert.equal(path.extname(first),'.csv');
 fs.writeFileSync(first,'name,email\nJo,jo@example.test');
 const record={id:'download-1',filename:'manifest.csv',path:first,source:'https://example.test/manifest',status:'completed',received:32,total:32};
 assert.equal(resolveDownload([record],'download-1'),first);
 assert.throws(()=>resolveDownload([record],'not-owned'),/completed download/);
 assert.throws(()=>resolveDownload([{...record,status:'downloading'}],'download-1'),/completed download/);
 fs.unlinkSync(first);assert.throws(()=>resolveDownload([record],'download-1'),/available/);
 console.log('PASS: unique scoped download paths; only available completed task downloads can be uploaded');
}finally{assert(path.resolve(directory).startsWith(path.resolve(os.tmpdir())+path.sep+'tabinet-transfer-'));fs.rmSync(directory,{recursive:true,force:true})}
