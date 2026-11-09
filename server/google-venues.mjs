import {checkRequest} from './request-lifetime.mjs';
import {createGoogleVenueAdmissions} from './google-venue-admissions.mjs';
import {randomBytes} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,open,realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const PUBLIC=path.resolve(fileURLToPath(new URL('../public',import.meta.url))),MAX_BYTES=256*1024,MAX_PENDING=1000,TTL=120000,MAX_REVIEW_AGE=365*86400000;
const kinds={'hotel-directory':'hotel','hotel-liteapi':'hotel','restaurant-osm':'restaurant','charging-irve':'charging','motorway-osm':'motorway'};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const inside=(filename,directory)=>filename===directory||filename.startsWith(directory+path.sep);
const insidePublic=filename=>inside(filename,PUBLIC);
const clock=value=>Number.isSafeInteger(value)&&value>=0&&value<=8640000000000000-TTL;
const identity=value=>JSON.stringify([value.namespace,value.id]);
const fail=()=>{throw new TypeError('unavailable');};
function text(value,limit){
 if(typeof value!=='string'||value.length>limit||/[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value))fail();
 const normalized=value.normalize('NFC').trim().replace(/\s+/gu,' ');if(!normalized||normalized.length>limit)fail();return normalized;
}
function source(input){
 if(!exact(input,['namespace','id','name','address','coordinates'])||typeof input.namespace!=='string'||!Object.hasOwn(kinds,input.namespace)||typeof input.id!=='string'||!/^[A-Za-z0-9_.:-]{1,200}$/.test(input.id)||!Array.isArray(input.coordinates)||input.coordinates.length!==2||Reflect.ownKeys(input.coordinates).length!==3||!Array.from(input.coordinates).every(value=>typeof value==='number'&&Number.isFinite(value))||Math.abs(input.coordinates[0])>180||Math.abs(input.coordinates[1])>90)fail();
 return {namespace:input.namespace,id:input.id,name:text(input.name,200),address:text(input.address,500),coordinates:[...input.coordinates]};
}
function record(input,now){
 if(!exact(input,['namespace','id','name','address','coordinates','placeId','verifiedAt']))fail();
 const value=source({namespace:input.namespace,id:input.id,name:input.name,address:input.address,coordinates:input.coordinates});
 if(typeof input.placeId!=='string'||!/^[A-Za-z0-9_-]{1,255}$/.test(input.placeId)||typeof input.verifiedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(input.verifiedAt))fail();
 const at=Date.parse(input.verifiedAt);if(!Number.isFinite(at)||new Date(at).toISOString()!==input.verifiedAt||at>now||now-at>MAX_REVIEW_AGE)fail();
 return {...value,placeId:input.placeId,verifiedAt:input.verifiedAt};
}
function privateFile(stat){return typeof process.getuid==='function'&&stat.uid===process.getuid()&&stat.isFile()&&stat.nlink===1&&(stat.mode&0o777)===0o600&&stat.size<=MAX_BYTES;}
async function mappings(filename,now,publicDirectory){
 const directory=path.dirname(filename),parent=await lstat(directory);
 if(typeof process.getuid!=='function'||!parent.isDirectory()||parent.uid!==process.getuid()||(parent.mode&0o777)!==0o700)fail();
 const resolved=await realpath(filename);for(const directory of new Set([PUBLIC,publicDirectory])){if(inside(resolved,await realpath(directory)))fail();}
 const before=await lstat(filename);if(!privateFile(before))fail();
 const handle=await open(filename,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
 try{
  const stat=await handle.stat();if(!privateFile(stat)||stat.dev!==before.dev||stat.ino!==before.ino)fail();
  const buffer=Buffer.alloc(MAX_BYTES+1);let bytes=0;
  while(bytes<buffer.length){const chunk=await handle.read(buffer,bytes,buffer.length-bytes,bytes);if(!chunk.bytesRead)break;bytes+=chunk.bytesRead;}
  if(bytes>MAX_BYTES)fail();const after=await handle.stat();if(!privateFile(after)||after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)fail();
  const payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,bytes)));
  if(!exact(payload,['version','venues'])||payload.version!==1||!Array.isArray(payload.venues))fail();
  const records=new Map();for(const row of payload.venues){const normalized=record(row,now),id=identity(normalized);if(records.has(id))fail();records.set(id,normalized);}return records;
 }finally{await handle.close();}
}

/** Operator-reviewed identity bridge only; no Google requests, content cache or
 * supplier billing reservation; a separate durable view admission is required. Invalid inputs/configuration return unavailable.
 * Name/address are NFC whitespace-normalized; source IDs/coordinates are exact.
 * @param {{env?:Record<string,string|undefined>,now?:()=>number,publicDir?:string}} options
 */
export function createGoogleVenues({env=process.env,now=Date.now,publicDir=PUBLIC}={}){
 const publicDirectory=typeof publicDir==='string'&&publicDir.length>0&&publicDir.length<=4096&&!publicDir.includes('\0')?path.resolve(publicDir):null;
 const pending=new Map(),admissions=createGoogleVenueAdmissions({env,now,publicDir:publicDirectory??PUBLIC});
 function configuration(){
  const enabled=env.TRIP_GOOGLE_VENUES_ENABLED==='true',approved=env.TRIP_GOOGLE_VENUES_APPROVED==='true';
  const rawKey=env.TRIP_GOOGLE_BROWSER_KEY,browserKey=typeof rawKey==='string'&&/^AIza[A-Za-z0-9_-]{35}$/.test(rawKey)?rawKey:null;
  const rawPath=env.TRIP_GOOGLE_VENUE_MAPPINGS_FILE,filename=typeof rawPath==='string'&&rawPath.length<=4096&&!rawPath.includes('\0')&&path.isAbsolute(rawPath)&&publicDirectory&&!insidePublic(path.resolve(rawPath))&&!inside(path.resolve(rawPath),publicDirectory)?path.resolve(rawPath):null;
  return {enabled,approved,browserKey,filename};
 }
 function capabilities(){const config=configuration();return {provider:'google-places-ui-kit',enabled:config.enabled,approved:config.approved,credentialConfigured:Boolean(config.browserKey),mappingConfigured:Boolean(config.filename),configured:Boolean(config.enabled&&config.approved&&config.browserKey&&config.filename&&admissions.capabilities().configured)};}
 function prune(at){for(const [token,value]of pending)if(!clock(at)||at<value.issuedAt||at>=value.expiresAt)pending.delete(token);}
 async function prepare(input, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options={}){
  checkRequest(options);
  const config=configuration();if(!config.enabled||!config.approved)return {status:'disabled'};
  if(!config.browserKey||!config.filename)return {status:'unavailable'};
  try{
   const request=source(input),at=now();if(!clock(at))fail();prune(at);
   const records=await mappings(config.filename,at,publicDirectory),fresh=now();checkRequest(options);if(!clock(fresh)||fresh<at||JSON.stringify(configuration())!==JSON.stringify(config))fail();
   // Recheck all review ages after the asynchronous file read.
   for(const row of records.values())if(fresh-Date.parse(row.verifiedAt)>MAX_REVIEW_AGE)fail();
   const mapped=records.get(identity(request));if(!mapped||JSON.stringify(request)!==JSON.stringify(source({namespace:mapped.namespace,id:mapped.id,name:mapped.name,address:mapped.address,coordinates:mapped.coordinates})))return {status:'unmatched'};
   prune(fresh);if(pending.size>=MAX_PENDING)return {status:'unavailable'};
   if(await admissions.reserve(options)!==true)return {status:'unavailable'};
   checkRequest(options);const admittedAt=now();if(!clock(admittedAt)||admittedAt<fresh||JSON.stringify(configuration())!==JSON.stringify(config)||admittedAt-fresh>=TTL)fail();
   prune(admittedAt);if(pending.size>=MAX_PENDING)fail();
   let frameToken;do{frameToken=randomBytes(24).toString('hex');}while(pending.has(frameToken));
   const venue={kind:kinds[mapped.namespace],name:mapped.name,address:mapped.address},expiresAt=fresh+TTL;
   pending.set(frameToken,{browserKey:config.browserKey,filename:config.filename,mapped,venue,issuedAt:fresh,expiresAt,principal:options.principal});
   return {status:'ready',frameToken,venue:structuredClone(venue),expiresAt};
  }catch{checkRequest(options);return {status:'unavailable'};}
 }
 async function consume(token, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options={}){
  checkRequest(options);
  if(typeof token!=='string'||!/^[0-9a-f]{48}$/.test(token))return null;
  const saved=pending.get(token);if(!saved||saved.principal!==options.principal)return null;pending.delete(token);
  try{
   const at=now(),config=configuration();prune(at);if(!clock(at)||at<saved.issuedAt||at>=saved.expiresAt||!config.enabled||!config.approved||config.browserKey!==saved.browserKey||config.filename!==saved.filename)return null;
   const records=await mappings(saved.filename,at,publicDirectory),mapped=records.get(identity(saved.mapped)),fresh=now();checkRequest(options);
   if(!clock(fresh)||fresh<at||fresh>=saved.expiresAt||JSON.stringify(configuration())!==JSON.stringify(config)||JSON.stringify(mapped)!==JSON.stringify(saved.mapped)||[...records.values()].some(row=>fresh-Date.parse(row.verifiedAt)>MAX_REVIEW_AGE))return null;
   return {browserKey:saved.browserKey,placeId:saved.mapped.placeId,venue:structuredClone(saved.venue),expiresAt:saved.expiresAt};
  }catch{checkRequest(options);return null;}
 }
 return {capabilities,prepare,consume,adminStatus:options=>admissions.preflight(options),close:()=>admissions.close()};
}
