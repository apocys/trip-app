import test from 'node:test';
import assert from 'node:assert/strict';
import {chmod,link,mkdir,mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {initializeGoogleVenueAdmissions} from '../server/google-venue-admissions.mjs';
import {createGoogleVenues as rawGoogleVenues} from '../server/google-venues.mjs';

function createGoogleVenues(options){const p=rawGoogleVenues(options);return {...p,prepare:(input,request={})=>p.prepare(input,{principal:'TEST ONLY direct',...request}),consume:(token,request={})=>p.consume(token,{principal:'TEST ONLY direct',...request})};}
const CLOCK=Date.parse('2026-10-03T12:00:00.000Z'),KEY='AIza'+'A'.repeat(35),YEAR=365*86400000;
const venue=(namespace='restaurant-osm')=>({namespace,id:'TEST_ONLY_osm-node-123',name:'TEST ONLY Café',address:'12 TEST ONLY Road',coordinates:[2.35,48.85]});
const mapping=(namespace='restaurant-osm')=>({...venue(namespace),placeId:'TEST_ONLY_NOT_A_GOOGLE_PLACE_ID',verifiedAt:new Date(CLOCK-86400000).toISOString()});
async function setup(t,{namespace='restaurant-osm'}={}){
 const directory=await mkdtemp(path.join(tmpdir(),'miloroute-google-venues-'));await chmod(directory,0o700);const filename=path.join(directory,'venues.json'),env={TRIP_GOOGLE_VENUES_ENABLED:'true',TRIP_GOOGLE_VENUES_APPROVED:'true',TRIP_GOOGLE_BROWSER_KEY:KEY,TRIP_GOOGLE_VENUE_MAPPINGS_FILE:filename};let clock=CLOCK;env.TRIP_GOOGLE_VENUE_ADMISSION_FILE=path.join(directory,'views.json');env.TRIP_GOOGLE_VENUE_DAILY_LIMIT='2000';env.TRIP_GOOGLE_VENUE_MONTHLY_LIMIT='3000';env.TRIP_GOOGLE_VENUE_PRINCIPAL_DAILY_LIMIT='2000';assert.equal(await initializeGoogleVenueAdmissions(env.TRIP_GOOGLE_VENUE_ADMISSION_FILE,{now:()=>clock}),true);
 const write=async payload=>writeFile(filename,typeof payload==='string'?payload:JSON.stringify(payload),{mode:0o600});await write({version:1,venues:[mapping(namespace)]});t.after(()=>rm(directory,{recursive:true,force:true}));return {directory,filename,env,write,provider:createGoogleVenues({env,now:()=>clock}),setClock:value=>{clock=value;}};
}
test('feature defaults disabled and sanitized capabilities expose no secret or file path',async t=>{
 const f=await setup(t);assert.deepEqual(await createGoogleVenues({env:{}}).prepare(venue()),{status:'disabled'});for(const overrides of [{TRIP_GOOGLE_VENUES_ENABLED:'TRUE'},{TRIP_GOOGLE_VENUES_APPROVED:undefined},{TRIP_GOOGLE_VENUES_APPROVED:'false'}])assert.deepEqual(await createGoogleVenues({env:{...f.env,...overrides},now:()=>CLOCK}).prepare(venue()),{status:'disabled'});
 const capabilities=f.provider.capabilities();assert.equal(capabilities.configured,true);assert.equal(capabilities.provider,'google-places-ui-kit');assert.equal(JSON.stringify(capabilities).includes(KEY),false);assert.equal(JSON.stringify(capabilities).includes(f.filename),false);assert.deepEqual(Object.keys(capabilities).sort(),['provider','enabled','approved','credentialConfigured','mappingConfigured','configured'].sort());
});
for(const [namespace,kind]of [['hotel-directory','hotel'],['hotel-liteapi','hotel'],['restaurant-osm','restaurant'],['charging-irve','charging']])test('exact reviewed '+namespace+' identity issues detached one-use '+kind+' frame token',async t=>{
 const f=await setup(t,{namespace}),input=venue(namespace),before=structuredClone(input),prepared=await f.provider.prepare(input);assert.equal(prepared.status,'ready');assert.match(prepared.frameToken,/^[0-9a-f]{48}$/);assert.equal(prepared.expiresAt,CLOCK+120000);assert.deepEqual(prepared.venue,{kind,name:input.name,address:input.address});assert.deepEqual(input,before);assert.equal(JSON.stringify(prepared).includes(KEY),false);assert.equal(JSON.stringify(prepared).includes(mapping(namespace).placeId),false);prepared.venue.name='forged';const consumed=await f.provider.consume(prepared.frameToken);assert.deepEqual(consumed,{browserKey:KEY,placeId:mapping(namespace).placeId,venue:{kind,name:input.name,address:input.address},expiresAt:CLOCK+120000});assert.equal(await f.provider.consume(prepared.frameToken),null);
});
test('NFC and whitespace normalization match reviewed identity while punctuation, category, id or coordinates never guessed',async t=>{
 const f=await setup(t);const matching={...venue(),name:'  TEST\tONLY Cafe\u0301\n',address:'12  TEST ONLY\tRoad'};assert.equal((await f.provider.prepare(matching)).status,'ready');for(const patch of [{namespace:'hotel-directory'},{id:'another-source'},{name:'TEST ONLY Café Hotel'},{address:'12 TEST ONLY Road.'},{coordinates:[2.35000001,48.85]},{coordinates:[48.85,2.35]}])assert.deepEqual(await f.provider.prepare({...venue(),...patch}),{status:'unmatched'});
});
test('strict request rejects extra keys, unsupported IDs/text, sparse or out-of-range coordinates without a token',async t=>{
 const f=await setup(t);for(const input of [null,[],{...venue(),rating:4.9},{...venue(),namespace:'fuel'},{...venue(),id:'https://example.com'},{...venue(),id:'x'.repeat(201)},{...venue(),name:''},{...venue(),name:'x'.repeat(201)},{...venue(),name:'bad\u0000name'},{...venue(),name:'bad\u202ename'},{...venue(),address:'x'.repeat(501)},{...venue(),coordinates:[NaN,0]},{...venue(),coordinates:[181,0]},{...venue(),coordinates:[0,-91]},{...venue(),coordinates:[2.35]},{...venue(),coordinates:[2.35,,48.85]}])assert.deepEqual(await f.provider.prepare(input),{status:'unavailable'});
});
test('invalid key or path is unconfigured and never discloses offending configuration',async t=>{
 const f=await setup(t);for(const overrides of [{TRIP_GOOGLE_BROWSER_KEY:'secret-invalid-key'},{TRIP_GOOGLE_BROWSER_KEY:'AIza'+'A'.repeat(34)},{TRIP_GOOGLE_VENUE_MAPPINGS_FILE:'relative.json'},{TRIP_GOOGLE_VENUE_MAPPINGS_FILE:path.resolve('public','private-google.json')},{TRIP_GOOGLE_VENUE_MAPPINGS_FILE:f.filename+'\u0000'}]){const provider=createGoogleVenues({env:{...f.env,...overrides},now:()=>CLOCK});assert.equal(provider.capabilities().configured,false);assert.deepEqual(await provider.prepare(venue()),{status:'unavailable'});}
});
test('private file safety rejects missing, symlinked, hardlinked, non0600 files and non0700 parent directories',async t=>{
 const f=await setup(t);for(const mode of [0o644,0o400,0o700]){await chmod(f.filename,mode);assert.deepEqual(await f.provider.prepare(venue()),{status:'unavailable'});}await chmod(f.filename,0o600);for(const mode of [0o755,0o770,0o500]){await chmod(f.directory,mode);assert.deepEqual(await f.provider.prepare(venue()),{status:'unavailable'});}await chmod(f.directory,0o700);
 const original=path.join(f.directory,'original.json');await link(f.filename,original);assert.deepEqual(await f.provider.prepare(venue()),{status:'unavailable'});await rm(original);await rm(f.filename);assert.deepEqual(await f.provider.prepare(venue()),{status:'unavailable'});await writeFile(original,JSON.stringify({version:1,venues:[mapping()]}),{mode:0o600});await symlink(original,f.filename);assert.deepEqual(await f.provider.prepare(venue()),{status:'unavailable'});
 const linkedDir=path.join(f.directory,'linked-private');await symlink(f.directory,linkedDir);const provider=createGoogleVenues({env:{...f.env,TRIP_GOOGLE_VENUE_MAPPINGS_FILE:path.join(linkedDir,'original.json')},now:()=>CLOCK});assert.deepEqual(await provider.prepare(venue()),{status:'unavailable'});
});
test('oversized malformed and invalid UTF8 files fail closed without partial mappings',async t=>{
 const f=await setup(t);for(const contents of [' '.repeat(256*1024+1),'{broken',Buffer.from([0xff,0xfe])]){await writeFile(f.filename,contents);assert.deepEqual(await f.provider.prepare(venue()),{status:'unavailable'});}
});
test('registry enforces exact schema, unique source identities, safe ASCII Place IDs and fresh canonical review timestamps',async t=>{
 const f=await setup(t),row=mapping();for(const payload of [{version:2,venues:[row]},{version:1,venues:[row],extra:'secret'},{version:1,venues:[row,row]},{version:1,venues:[{...row,extra:true}]},{version:1,venues:[{...row,placeId:'https://google.com/place?id=x'}]},{version:1,venues:[{...row,placeId:'bad\nplace'}]},{version:1,venues:[{...row,placeId:'x'.repeat(256)}]},{version:1,venues:[{...row,verifiedAt:'2026-10-03'}]},{version:1,venues:[{...row,verifiedAt:'2026-02-30T00:00:00.000Z'}]},{version:1,venues:[{...row,verifiedAt:new Date(CLOCK+1).toISOString()}]},{version:1,venues:[{...row,verifiedAt:new Date(CLOCK-YEAR-1).toISOString()}]}]){await f.write(payload);assert.deepEqual(await f.provider.prepare(venue()),{status:'unavailable'});}
 await f.write({version:1,venues:[{...row,verifiedAt:new Date(CLOCK-YEAR).toISOString()}]});assert.equal((await f.provider.prepare(venue())).status,'ready');await f.write({version:1,venues:[]});assert.deepEqual(await f.provider.prepare(venue()),{status:'unmatched'});
});
test('tokens expire at exact2minute boundary and clock rollback cannot extend their lifetime',async t=>{
 const f=await setup(t),first=await f.provider.prepare(venue());f.setClock(CLOCK+119999);assert.ok(await f.provider.consume(first.frameToken));f.setClock(CLOCK);const second=await f.provider.prepare(venue());f.setClock(CLOCK+120000);assert.equal(await f.provider.consume(second.frameToken),null);f.setClock(CLOCK);const third=await f.provider.prepare(venue());f.setClock(CLOCK-1);assert.equal(await f.provider.consume(third.frameToken),null);for(const token of ['',null,'forged','A'.repeat(48),'a'.repeat(49)])assert.equal(await f.provider.consume(token),null);
});
test('concurrent consume releases browser configuration once and tokens are not shared between factories',async t=>{
 const f=await setup(t),prepared=await f.provider.prepare(venue()),results=await Promise.all([f.provider.consume(prepared.frameToken),f.provider.consume(prepared.frameToken)]);assert.equal(results.filter(Boolean).length,1);assert.equal(await createGoogleVenues({env:f.env,now:()=>CLOCK}).consume(prepared.frameToken),null);
});
test('pending token cap1000 rejects overflow and frees slots after consumption or original expiry',async t=>{
 const f=await setup(t),results=[];for(let offset=0;offset<1001;offset+=100)results.push(...await Promise.all(Array.from({length:Math.min(100,1001-offset)},()=>f.provider.prepare(venue()))));const ready=results.filter(row=>row.status==='ready');assert.equal(ready.length,1000);assert.equal(new Set(ready.map(row=>row.frameToken)).size,1000);assert.equal(results.filter(row=>row.status==='unavailable').length,1);assert.ok(await f.provider.consume(ready[0].frameToken));assert.equal((await f.provider.prepare(venue())).status,'ready');f.setClock(CLOCK+120000);assert.equal((await f.provider.prepare(venue())).status,'ready');assert.equal(await f.provider.consume(ready[1].frameToken),null);
});
test('approval, key or reviewed mapping changes before consume revoke old frame authority',async t=>{
 const f=await setup(t);for(const mutate of [async()=>{f.env.TRIP_GOOGLE_VENUES_APPROVED='false';},async()=>{f.env.TRIP_GOOGLE_BROWSER_KEY='AIza'+'B'.repeat(35);},async()=>{await f.write({version:1,venues:[{...mapping(),placeId:'OTHER_TEST_ONLY_PLACE'}]});},async()=>{await chmod(f.filename,0o644);}]){f.env.TRIP_GOOGLE_VENUES_APPROVED='true';f.env.TRIP_GOOGLE_BROWSER_KEY=KEY;await chmod(f.filename,0o600);await f.write({version:1,venues:[mapping()]});const prepared=await f.provider.prepare(venue());assert.equal(prepared.status,'ready');await mutate();assert.equal(await f.provider.consume(prepared.frameToken),null);assert.equal(await f.provider.consume(prepared.frameToken),null);}
});
test('mapping reads are fresh, no outward calls or source content persistence occurs, and example cannot authorize genuine venues',async t=>{
 const f=await setup(t),originalFetch=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw new Error('No network permitted');};t.after(()=>{globalThis.fetch=originalFetch;});const before=await readFile(f.filename,'utf8'),prepared=await f.provider.prepare(venue());assert.ok(await f.provider.consume(prepared.frameToken));assert.equal(await readFile(f.filename,'utf8'),before);await f.write({version:1,venues:[{...mapping(),coordinates:[2.36,48.85]}]});assert.deepEqual(await f.provider.prepare(venue()),{status:'unmatched'});assert.equal(calls,0);
 const example=JSON.parse(await readFile(new URL('../fixtures/private-google-venues.example.json',import.meta.url),'utf8'));assert.match(example.venues[0].name,/TEST ONLY/);await f.write(example);assert.deepEqual(await f.provider.prepare(venue()),{status:'unavailable'});
});

test('non-string namespace and coordinates with hidden extra properties are invalid exact inputs',async t=>{
 const f=await setup(t),coordinates=[2.35,48.85];Object.defineProperty(coordinates,'other',{value:'ignored payload'});assert.deepEqual(await f.provider.prepare({...venue(),coordinates}),{status:'unavailable'});assert.deepEqual(await f.provider.prepare({...venue(),namespace:{toString:()=> 'restaurant-osm'}}),{status:'unavailable'});
});
test('custom served public directory rejects a private mapping within its lexical or resolved root',async t=>{
 const f=await setup(t),direct=createGoogleVenues({env:f.env,now:()=>CLOCK,publicDir:f.directory});assert.deepEqual(await direct.prepare(venue()),{status:'unavailable'});assert.equal(direct.capabilities().configured,false);
 const alias=path.join(f.directory,'served-alias');await symlink(f.directory,alias);const resolved=createGoogleVenues({env:f.env,now:()=>CLOCK,publicDir:alias});assert.deepEqual(await resolved.prepare(venue()),{status:'unavailable'});assert.equal(await resolved.consume('a'.repeat(48)),null);
});
