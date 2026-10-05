import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,chmod,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {initializeGoogleVenueAdmissions} from '../server/google-venue-admissions.mjs';
import {createGoogleVenues as rawGoogleVenues} from '../server/google-venues.mjs';

function createGoogleVenues(options){const p=rawGoogleVenues(options);return {...p,prepare:(input,request={})=>p.prepare(input,{principal:'TEST ONLY direct',...request}),consume:(token,request={})=>p.consume(token,{principal:'TEST ONLY direct',...request})};}
const AT=Date.parse('2026-10-04T12:00:00.000Z');
const venue={namespace:'restaurant-osm',id:'TEST_ONLY_lifetime',name:'TEST ONLY Cafe',address:'TEST ONLY Street',coordinates:[2.35,48.85]};
async function fixture(t){
 const folder=await mkdtemp(path.join(tmpdir(),'google-lifetime-'));await chmod(folder,0o700);t.after(()=>rm(folder,{recursive:true,force:true}));
 const filename=path.join(folder,'venues.json');await writeFile(filename,JSON.stringify({version:1,venues:[{...venue,placeId:'TEST_ONLY_place',verifiedAt:new Date(AT).toISOString()}]}),{mode:0o600});
 const admission=path.join(folder,'views.json');assert.equal(await initializeGoogleVenueAdmissions(admission,{now:()=>AT}),true);
 return {TRIP_GOOGLE_VENUE_ADMISSION_FILE:admission,TRIP_GOOGLE_VENUE_DAILY_LIMIT:'100',TRIP_GOOGLE_VENUE_MONTHLY_LIMIT:'200',TRIP_GOOGLE_VENUE_PRINCIPAL_DAILY_LIMIT:'100',TRIP_GOOGLE_VENUES_ENABLED:'true',TRIP_GOOGLE_VENUES_APPROVED:'true',TRIP_GOOGLE_BROWSER_KEY:'AIza'+'A'.repeat(35),TRIP_GOOGLE_VENUE_MAPPINGS_FILE:filename};
}
for(const operation of ['prepare','consume'])test('Pre-aborted Google '+operation+' preserves one-use authority',async t=>{
 const env=await fixture(t),provider=createGoogleVenues({env,now:()=>AT}),controller=new AbortController();
 const prepared=operation==='consume'?await provider.prepare(venue):null;controller.abort();
 await assert.rejects(operation==='prepare'?provider.prepare(venue,{signal:controller.signal}):provider.consume(prepared.frameToken,{signal:controller.signal}),{name:'AbortError'});
 if(prepared){assert.ok(await provider.consume(prepared.frameToken));assert.equal(await provider.consume(prepared.frameToken),null);}
});
for(const operation of ['prepare','consume'])test('Google '+operation+' abort during mapping read cannot publish token or binding',async t=>{
 const env=await fixture(t),controller=new AbortController();let armed=false,calls=0;
 const provider=createGoogleVenues({env,now:()=>{if(armed&&++calls===2)controller.abort();return AT;}});
 const prepared=operation==='consume'?await provider.prepare(venue):null;armed=true;
 await assert.rejects(operation==='prepare'?provider.prepare(venue,{signal:controller.signal}):provider.consume(prepared.frameToken,{signal:controller.signal}),{name:'AbortError'});
 armed=false;if(prepared)assert.equal(await provider.consume(prepared.frameToken),null,'a started consume remains one-use after abandonment');
 assert.equal((await provider.prepare(venue)).status,'ready','fresh request still succeeds');
});
test('Google mapping read preserves original per-caller expiry errors',async t=>{
 const env=await fixture(t);let stale=false;const expired=new Error('TEST ONLY source expired');
 const provider=createGoogleVenues({env,now:()=>{stale=true;return AT;}});
 await assert.rejects(provider.prepare(venue,{check:()=>{if(stale)throw expired;}}),error=>error===expired);
});

import http from 'node:http';
import {setImmediate as tick} from 'node:timers/promises';
import {createApp} from '../server/app.mjs';
for(const operation of ['prepare','consume'])test('Observed Google '+operation+' HTTP close prevents late frame publication',{timeout:5000},async t=>{
 const env=await fixture(t);let active=null,armed=false,clockCalls=0,writes=0,observed=false,done;
 const completed=new Promise(resolve=>{done=resolve;});
 const server=createApp({env,now:()=>{
  if(armed){clockCalls++;const beforeRead=operation==='prepare'?2:1;
   if(clockCalls===beforeRead)active.destroy();
   if(clockCalls===beforeRead+1)done();
  }return AT;
 }});
 server.prependListener('request',(_req,res)=>{active=res;if(!armed)return;res.once('close',()=>{if(!res.writableEnded)observed=true;});const end=res.end;res.end=function(...args){writes++;return end.apply(this,args);};});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;
 let request; t.after(async()=>{request?.destroy();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 let frameUrl;
 if(operation==='consume'){
  const prepared=await fetch(`http://127.0.0.1:${port}/api/google-venues/prepare`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(venue)});
  frameUrl=(await prepared.json()).frameUrl;
 }
 armed=true;
 request=http.request({hostname:'127.0.0.1',port,path:frameUrl??'/api/google-venues/prepare',method:operation==='prepare'?'POST':'GET',headers:{'content-type':'application/json'}});request.on('error',()=>{});request.end(operation==='prepare'?JSON.stringify(venue):undefined);
 await completed;await tick();await tick();assert.equal(observed,true);assert.equal(writes,0);
 armed=false;
 if(frameUrl)assert.equal((await fetch(`http://127.0.0.1:${port}${frameUrl}`)).status,410,'started frame remains one-use');
});
