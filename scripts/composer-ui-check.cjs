const { build }=require('esbuild');
const {spawn}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const root=path.resolve(tmpdir()),profile=mkdtempSync(path.join(root,'tabinet-composer-ui-'));
async function main(){
  await build({entryPoints:['electron/preload.ts'],bundle:true,platform:'node',target:'node18',external:['electron'],outfile:path.join(profile,'preload.cjs'),logLevel:'warning'});
  await build({entryPoints:['scripts/composer-ui-check.ts'],bundle:true,platform:'node',target:'node18',external:['electron'],outfile:path.join(profile,'check.cjs'),logLevel:'warning',plugins:[{name:'reason-fixture',setup(builder){builder.onResolve({filter:/mission\/provider$/},()=>({path:'reason-fixture',namespace:'fixture'}));builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const codexPath=()=>undefined; export async function reason(...args){return globalThis.__composerReason(...args);}',loader:'js'}));}}]});
  const env={...process.env,TABINET_PROFILE:profile};delete env.ELECTRON_RUN_AS_NODE;
  const child=spawn(require('electron'),[path.join(profile,'check.cjs')],{env,stdio:'inherit',windowsHide:true});
  child.on('exit',code=>{const target=path.resolve(profile);if(path.dirname(target)===root&&path.basename(target).startsWith('tabinet-composer-ui-'))rmSync(target,{recursive:true,force:true,maxRetries:3,retryDelay:200});process.exit(code??1);});
}
main().catch(error=>{console.error(error);process.exit(1);});
