import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {initializeGoogleVenueAdmissions,createGoogleVenueAdmissions} from '../server/google-venue-admissions.mjs';
function preflight(env){return new Promise((resolve,reject)=>execFile(process.execPath,['scripts/provider-preflight.mjs'],{cwd:process.cwd(),env:{PATH:process.env.PATH,NODE_ENV:'production',...env},timeout:10000},(error,stdout,stderr)=>{if(error&&!Number.isInteger(error.code)){reject(error);return;}resolve({code:error?.code??0,body:JSON.parse(stdout),stderr});}));}
test('operator Google preflight fails for missing and exhausted private admission sidecars without spending',async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'miloroute-google-preflight-'));await chmod(directory,0o700);
 const filename=path.join(directory,'google-views.json'),env={TRIP_GOOGLE_VENUES_ENABLED:'true',TRIP_GOOGLE_VENUES_APPROVED:'true',TRIP_GOOGLE_BROWSER_KEY:'AIza'+'A'.repeat(35),TRIP_GOOGLE_VENUE_MAPPINGS_FILE:path.join(directory,'identities.json'),TRIP_GOOGLE_VENUE_ADMISSION_FILE:filename,TRIP_GOOGLE_VENUE_DAILY_LIMIT:'1',TRIP_GOOGLE_VENUE_MONTHLY_LIMIT:'1'};
 try{
  const absent=await preflight(env);assert.equal(absent.code,1);assert.equal(absent.body.googleVenues.admissions.ready,false);assert.equal(absent.body.googleVenues.admissions.reason,'unavailable');
  assert.equal(await initializeGoogleVenueAdmissions(filename),true);
  const ready=await preflight(env);assert.equal(ready.code,0);assert.equal(ready.body.googleVenues.admissions.dailyUsed,0);assert.equal(ready.body.googleVenues.admissions.scope,'google-venue-view-admissions');assert.equal(ready.body.googleVenues.admissions.accountSpendControlled,false);assert.equal(ready.body.productionReady,false);assert.equal(JSON.stringify(ready.body).includes(env.TRIP_GOOGLE_BROWSER_KEY),false);assert.equal(JSON.stringify(ready.body).includes(directory),false);
  const admissions=createGoogleVenueAdmissions({env});assert.equal(await admissions.reserve({principal:'test-only-operator'}),true);await admissions.close();
  const exhausted=await preflight(env);assert.equal(exhausted.code,1);assert.equal(exhausted.body.googleVenues.admissions.dailyUsed,1);assert.equal(exhausted.body.googleVenues.admissions.reason,'exhausted');
  const disabled=await preflight({...env,TRIP_GOOGLE_VENUES_ENABLED:'false'});assert.equal(disabled.code,0);assert.equal(disabled.body.googleVenues.admissions.dailyUsed,1);
 }finally{await rm(directory,{recursive:true,force:true});}
});
