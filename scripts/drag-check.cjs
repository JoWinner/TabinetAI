const path=require('node:path'),{spawn}=require('node:child_process');
require('esbuild').buildSync({entryPoints:['scripts/drag-check.ts'],bundle:true,platform:'node',external:['electron'],outfile:'dist-electron/drag-check.cjs',logLevel:'silent'});
const env={...process.env,TABINET_PROFILE:path.resolve('output/drag-check-profile')};delete env.ELECTRON_RUN_AS_NODE;
const child=spawn(require('electron'),['dist-electron/drag-check.cjs'],{env,stdio:'inherit',windowsHide:true});child.on('exit',code=>process.exit(code??1));
