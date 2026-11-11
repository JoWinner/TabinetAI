const { build } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const temporaryRoot = path.resolve(tmpdir());
const folder = mkdtempSync(path.join(temporaryRoot, 'tabinet-provider-check-'));
const output = path.join(folder, 'provider-check.cjs');
function cleanup() {
  const resolved=path.resolve(folder);
  if(path.dirname(resolved)===temporaryRoot&&path.basename(resolved).startsWith('tabinet-provider-check-'))rmSync(resolved,{recursive:true,force:true,maxRetries:3,retryDelay:200});
}
build({entryPoints:['scripts/provider-check.ts'],bundle:true,platform:'node',target:'node18',outfile:output,logLevel:'warning',plugins:[{
  name:'fixture-credentials',setup(builder){
    builder.onResolve({filter:/^\.\/store$/},args=>args.importer.replace(/\\/g,'/').endsWith('/electron/mission/provider.ts')?{path:'fixture-store',namespace:'fixture'}:undefined);
    builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export function readApiKey(){return "fixture-key"}',loader:'js'}));
  },
}]}).then(()=>{
  const child=spawn(process.execPath,[output],{stdio:'inherit',windowsHide:true});
  child.on('exit',code=>{cleanup();process.exit(code??1);});
}).catch(error=>{console.error(error);cleanup();process.exit(1);});
