const path=require('node:path'),{spawn}=require('node:child_process');
require('esbuild').buildSync({entryPoints:['scripts/full-access-files-check.ts'],bundle:true,platform:'node',external:['electron'],outfile:'dist-electron/full-access-files-check.cjs',logLevel:'silent'});
const env={...process.env,TABINET_PROFILE:path.resolve('output/full-access-files-profile')};delete env.ELECTRON_RUN_AS_NODE;
const child=spawn(require('electron'),['dist-electron/full-access-files-check.cjs'],{env,stdio:'inherit',windowsHide:true});child.on('exit',code=>process.exit(code??1));
