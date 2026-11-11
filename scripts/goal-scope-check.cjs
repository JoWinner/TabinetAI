const {buildSync}=require('esbuild');
const {spawn}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const root=path.resolve(tmpdir()),profile=mkdtempSync(path.join(root,'tabinet-goal-scope-check-'));
for(const [input,output] of [['scripts/goal-scope-check.ts','check.cjs'],['electron/preload.ts','preload.cjs']])buildSync({entryPoints:[input],bundle:true,platform:'node',target:'node18',external:['electron'],outfile:path.join(profile,output),logLevel:'warning'});
const env={...process.env,TABINET_PROFILE:profile};delete env.ELECTRON_RUN_AS_NODE;
function finish(code){const resolved=path.resolve(profile);if(path.dirname(resolved)===root&&path.basename(resolved).startsWith('tabinet-goal-scope-check-'))rmSync(resolved,{recursive:true,force:true,maxRetries:3,retryDelay:200});process.exit(code??1);}
function run(restart){const child=spawn(require('electron'),[path.join(profile,'check.cjs')],{env:restart?{...env,TABINET_GOAL_SCOPE_RESTART:'1'}:env,stdio:'inherit',windowsHide:true});child.on('exit',code=>{if(code!==0||restart)return finish(code);run(true);});}
run(false);
