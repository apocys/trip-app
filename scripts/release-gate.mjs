/** Automated repository evidence only. Never activates providers or certifies a production release. */
import assert from 'node:assert/strict';
import {cp, mkdir, mkdtemp, readFile, writeFile, access} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {sha256,isReleaseSource,releaseSuiteSettings,verifyCommand,verifyNodeSummary,verifySuite,verifyStableSources,verifyBuildParity,runCommand} from './release-gate-lib.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mode=process.argv[2]??'full';
assert.ok(['full','core'].includes(mode) && process.argv.length<=3,'Usage: node scripts/release-gate.mjs [full|core]');
const manifest=JSON.parse(await readFile(path.join(root,'scripts/release-gate.json'),'utf8'));
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const outputParent=path.join(root,'work/release-gates');await mkdir(outputParent,{recursive:true});
const output=await mkdtemp(path.join(outputParent,`${mode}-`));
const interruption=new AbortController();for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>interruption.abort());
// No operator/provider secrets are passed to tests. The supplied tools are external prerequisites.
const env=Object.fromEntries(['PATH','HOME','TMPDIR','TEMP','TMP','SystemRoot','LANG','LC_ALL','TZ','TYPECHECK_TSC','TYPECHECK_TYPE_ROOTS','PLAYWRIGHT_MODULE','QA_CHROMIUM_EXECUTABLE_PATH'].filter(key=>process.env[key]!==undefined).map(key=>[key,process.env[key]]));
const receipt={schemaVersion:1,status:'running',mode,automatedGatePassed:false,fullProductReady:false,productionReady:false,productionDeployed:false,testOnlySuppliers:true,checkedAt:new Date().toISOString(),sourceRevision:git('rev-parse','HEAD'),dirty:git('status','--porcelain').length>0,toolchain:{node:process.versions.node,platform:process.platform,architecture:process.arch},commands:[],browserReports:[],manualGates:manifest.manualGates.map(gate=>({...gate,status:'not-accepted'}))};
async function sources(){
  const files=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(isReleaseSource);
  return Object.fromEntries(await Promise.all([...new Set(files)].sort().map(async file=>[file,sha256(await readFile(path.join(root,file)))])));
}
async function command(name,args,cwd=root,extra={},timeoutMs=300000){
  assert.ok(!interruption.signal.aborted,'Release run interrupted');
  console.log(`CHECK ${name}`);
  const log=path.join(output,`${name}.log`),result=await runCommand(process.execPath,args,{cwd,env:{...env,...extra},timeoutMs,log,abortSignal:interruption.signal});
  receipt.commands.push({name,...result,log:path.relative(output,log),logSha256:sha256(await readFile(log))});verifyCommand(result);return result;
}
async function preflight(){
  assert.equal(process.versions.node,manifest.toolchain.node,'Use the recorded release Node version');
  if(mode==='core')return;
  assert.ok(env.TYPECHECK_TSC && env.TYPECHECK_TYPE_ROOTS && env.PLAYWRIGHT_MODULE && env.QA_CHROMIUM_EXECUTABLE_PATH,'Full gate requires existing TYPECHECK_TSC, TYPECHECK_TYPE_ROOTS, PLAYWRIGHT_MODULE and QA_CHROMIUM_EXECUTABLE_PATH; no packages are installed or checks skipped');
  await Promise.all([env.TYPECHECK_TSC,env.QA_CHROMIUM_EXECUTABLE_PATH].map(file=>access(file)));
  const compiler=JSON.parse(await readFile(path.resolve(env.TYPECHECK_TSC,'../../package.json'),'utf8'));
  const types=JSON.parse(await readFile(path.join(env.TYPECHECK_TYPE_ROOTS,'node/package.json'),'utf8'));
  assert.equal(compiler.version,manifest.toolchain.typescript,'TypeScript version differs from reviewed toolchain');assert.equal(types.version,manifest.toolchain.nodeTypes,'Node types differ from reviewed toolchain');
  const playwrightEntry=path.resolve(env.PLAYWRIGHT_MODULE),playwright=await import(pathToFileURL(playwrightEntry).href);
  const playwrightPackage=JSON.parse(await readFile(path.join(path.dirname(playwrightEntry),'package.json'),'utf8'));assert.equal(playwrightPackage.version,manifest.toolchain.playwright,'Playwright version differs from reviewed toolchain');
  const bundled=await playwright.chromium.launch({headless:true});try{receipt.toolchain.bundledChromium=await bundled.version();}finally{await bundled.close();}
  const full=await playwright.chromium.launch({headless:true,executablePath:env.QA_CHROMIUM_EXECUTABLE_PATH});try{receipt.toolchain.fullChrome=await full.version();assert.equal(receipt.toolchain.fullChrome,manifest.toolchain.fullChrome,'Full Chrome differs from reviewed lifecycle toolchain');}finally{await full.close();}
  git('cat-file','-e','fc1d0d2:public/app.js'); // Installed-worker regression requires real legacy client bytes.
  Object.assign(receipt.toolchain,{typescript:compiler.version,nodeTypes:types.version,playwright:playwrightPackage.version,compilerSha256:sha256(await readFile(env.TYPECHECK_TSC))});
}
async function buildAndServe(snapshot){
  const workspace=path.join(output,'build-workspace');await mkdir(path.join(workspace,'scripts'),{recursive:true});
  for(const folder of ['public','server','shared'])await cp(path.join(root,folder),path.join(workspace,folder),{recursive:true});
  await cp(path.join(root,'package.json'),path.join(workspace,'package.json'));for(const name of ['build.mjs','shell-release-lib.mjs'])await cp(path.join(root,'scripts',name),path.join(workspace,'scripts',name));
  await command('build',['scripts/build.mjs'],workspace);
  const runtime=Object.fromEntries(Object.entries(snapshot).filter(([file])=>/^(public|server|shared)\//.test(file)||file==='package.json'));
  const built=path.join(workspace,'dist');await verifyBuildParity(built,runtime);
  const {createApp}=await import(pathToFileURL(path.join(built,'server/app.mjs')).href);
  const server=createApp({env:{NODE_ENV:'production',TRIP_GEOGRAPHY_ENABLED:'false'}});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Built server listen timed out')),10000);server.once('error',error=>{clearTimeout(timer);reject(error);});server.listen(0,'127.0.0.1',()=>{clearTimeout(timer);resolve(undefined);});});
  const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
  try{
    const worker=await readFile(path.join(built,'public/sw.js'),'utf8');
    const shell=JSON.parse(worker.match(/const SHELL = (\[.*?\]);/)?.[1].replaceAll("'",'"')??'null');
    assert.ok(Array.isArray(shell) && shell.length>0 && shell.length===new Set(shell).size,'Invalid/empty/duplicate shell manifest');
    const served={};
    for(const url of shell){
      assert.ok(typeof url==='string' && /^\/(?!\/)[a-zA-Z0-9/_.-]*$/.test(url) && !url.includes('..'),'Shell URL must be a local runtime file');
      const file=url.startsWith('/shared/')?url.slice(1):`public${url==='/'?'/index.html':url}`;
      const response=await fetch(base+url,{signal:AbortSignal.any([interruption.signal,AbortSignal.timeout(10000)]),redirect:'error'});assert.equal(response.status,200,`Built shell ${url}`);
      served[url]=sha256(Buffer.from(await response.arrayBuffer()));assert.equal(served[url],runtime[file],`Built/served shell bytes ${url}`);
    }
    const healthResponse=await fetch(base+'/api/health',{signal:AbortSignal.any([interruption.signal,AbortSignal.timeout(10000)])}),health=await healthResponse.json();assert.equal(healthResponse.status,200);assert.equal(health.productionReady,false);
    const readinessResponse=await fetch(base+'/api/readiness',{signal:AbortSignal.any([interruption.signal,AbortSignal.timeout(10000)])}),readiness=await readinessResponse.json();assert.equal(readinessResponse.status,503);assert.equal(readiness.fullProductReady,false);assert.equal(readiness.upstreamHealth,'not-probed');
    receipt.build={runtimeFiles:Object.keys(runtime).length,sourceHashes:runtime,servedShellHashes:served,shellAssets:shell.length,cache:worker.match(/const CACHE = '([^']+)'/)?.[1],health:{httpStatus:200,body:health},readiness:{httpStatus:503,body:readiness},sourceBuildServedMatch:true};
  }finally{server.closeAllConnections();await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Built server close timed out')),10000);server.close(()=>{clearTimeout(timer);resolve(undefined);});});}
}
try{
  await preflight();const before=await sources();receipt.sourceHashes=before;
  receipt.deployment={sourceHashes:Object.fromEntries(Object.entries(before).filter(([file])=>file.startsWith('deployment/'))),containerVerified:false,hostedVerified:false};
  const testFiles=Object.keys(before).filter(file=>/^tests\/[^/]+\.test\.mjs$/.test(file));assert.ok(testFiles.length>0);
  await command('node-tests',['--test','--test-concurrency=1',...testFiles]);receipt.nodeTests=verifyNodeSummary(await readFile(path.join(output,'node-tests.log'),'utf8'));
  await command('lint',['scripts/check.mjs']);
  if(mode==='full')await command('typecheck',['scripts/typecheck.mjs']);
  await buildAndServe(before);
  if(mode==='full')for(const suite of manifest.browserSuites){
    const suiteOutput=path.join(output,`browser-${suite.name}`);await mkdir(suiteOutput);
    const settings=releaseSuiteSettings(suite);
    const result=await command(`browser-${suite.name}`,[`scripts/${suite.script}-browser-check.mjs`],root,{...settings.environment,QA_OUTPUT_DIR:suiteOutput},settings.timeoutMs);
    const reportFile=path.join(suiteOutput,suite.report),bytes=await readFile(reportFile),report=JSON.parse(bytes.toString());
    receipt.browserReports.push({name:suite.name,groups:verifySuite(result,report,before,suite.minimumChecks),report:path.relative(output,reportFile),sha256:sha256(bytes),scope:report.scope??'Controlled served browser regression'});
  }
  verifyStableSources(before,await sources(),interruption.signal);
  receipt.status='pass';receipt.automatedGatePassed=mode==='full';receipt.coreContractsPassed=true;receipt.typecheck=mode==='full'?'pass':'not-run';receipt.browserGroups=receipt.browserReports.reduce((sum,report)=>sum+report.groups,0);
  receipt.scope=mode==='full'?'Automated source contracts, typed code, selected TEST ONLY browser journeys and isolated build/served parity. Manual release gates remain open.':'Core contracts, lint and isolated build/served parity only. Typecheck, browsers and manual release gates remain mandatory and unaccepted.';
}catch(error){receipt.status='fail';receipt.error=String(error);process.exitCode=1;console.error(receipt.error);}
finally{receipt.finishedAt=new Date().toISOString();await writeFile(path.join(output,'release-verification.json'),JSON.stringify(receipt,null,2)+'\n');console.log(`Release evidence: ${path.relative(root,output)}/release-verification.json`);}
