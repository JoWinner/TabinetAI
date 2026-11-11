const { build } = require('esbuild');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const root = path.resolve(tmpdir());
const profile = mkdtempSync(path.join(root, 'tabinet-composer-artifacts-'));
const output = path.join(profile, 'check.cjs');
build({entryPoints:['scripts/composer-artifact-check.ts'],bundle:true,platform:'node',target:'node18',external:['electron'],outfile:output,logLevel:'warning',plugins:[{name:'reason-fixture',setup(builder){builder.onResolve({filter:/mission\/provider$/},()=>({path:'reason-fixture',namespace:'fixture'}));builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const codexPath=()=>undefined; export async function reason(...args){return globalThis.__artifactReason(...args);}',loader:'js'}));}}]}).then(()=>{
const env={...process.env,TABINET_PROFILE:profile};delete env.ELECTRON_RUN_AS_NODE;
const child=spawn(require('electron'),[output],{env,stdio:'inherit',windowsHide:true});
child.on('exit',code=>{const target=path.resolve(profile);if(path.dirname(target)===root&&path.basename(target).startsWith('tabinet-composer-artifacts-'))rmSync(target,{recursive:true,force:true,maxRetries:3,retryDelay:200});process.exit(code??1);});

}).catch(error=>{console.error(error);process.exit(1);});
