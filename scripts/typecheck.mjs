import { spawnSync } from 'node:child_process';
const compiler=process.env.TYPECHECK_TSC;
for (const project of ['jsconfig.json', 'jsconfig.sw.json']) {
  const args=['--project',project];
  if(process.env.TYPECHECK_TYPE_ROOTS && project === 'jsconfig.json')args.push('--typeRoots',process.env.TYPECHECK_TYPE_ROOTS);
  const result=compiler?spawnSync(process.execPath,[compiler,...args],{stdio:'inherit'}):spawnSync('tsc',args,{stdio:'inherit'});
  if(result.error){console.error('Use an existing TypeScript compiler: set TYPECHECK_TSC to its lib/tsc.js and TYPECHECK_TYPE_ROOTS to existing @types. No package dependencies are installed by this command.');process.exitCode=1;break;}
  if (result.status !== 0) { process.exitCode=result.status??1; break; }
}
