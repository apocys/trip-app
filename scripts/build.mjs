import {verifyShell} from './shell-release-lib.mjs';
await verifyShell(process.cwd());
import { cp, mkdir, rm } from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
for(const directory of ['public','server','shared'])await cp(directory,`dist/${directory}`,{recursive:true});
await cp('package.json','dist/package.json');
console.log('Built dependency-free application in dist/. Run node dist/server/index.mjs.');
