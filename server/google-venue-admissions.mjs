import {constants} from 'node:fs';
import {lstat,open,mkdir,rename,unlink,rmdir,realpath} from 'node:fs/promises';
import {createHmac,randomBytes} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkRequest} from './request-lifetime.mjs';
const PUBLIC=fileURLToPath(new URL('../public',import.meta.url)),SCOPE='google-venue-view-admissions',MAX_BYTES=32768,MAX_PRINCIPALS=256,MAX_PENDING_ADMISSIONS=128;
const inside=(file,root)=>file===root||file.startsWith(root+path.sep);
const count=value=>Number.isSafeInteger(value)&&value>=0;
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&Object.keys(value).every(key=>keys.includes(key));
const limit=value=>typeof value==='string'&&/^[1-9]\d{0,5}$/.test(value)?Number(value):null;
const principal=value=>typeof value==='string'&&value.trim()===value&&value.length>0&&Buffer.byteLength(value)<=512;
function period(now){const at=now();if(!Number.isSafeInteger(at)||at<0||at>8640000000000000)throw Error('clock');const day=new Date(at).toISOString().slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('clock');return {day,month:day.slice(0,7)};}
function validate(value){
 if(!exact(value,['version','scope','salt','day','month','dailyUsed','monthlyUsed','principals'])||value.version!==1||value.scope!==SCOPE||typeof value.salt!=='string'||!/^[a-f0-9]{64}$/.test(value.salt)||typeof value.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.day)||!Number.isFinite(Date.parse(value.day))||new Date(value.day).toISOString().slice(0,10)!==value.day||value.month!==value.day.slice(0,7)||!count(value.dailyUsed)||!count(value.monthlyUsed)||value.dailyUsed>value.monthlyUsed||!value.principals||typeof value.principals!=='object'||Array.isArray(value.principals)||Object.keys(value.principals).length>MAX_PRINCIPALS)throw Error('state');
 if(Object.entries(value.principals).some(([key,used])=>!/^[a-f0-9]{64}$/.test(key)||!count(used))||Object.values(value.principals).reduce((sum,used)=>sum+used,0)!==value.dailyUsed)throw Error('state');return value;
}
function privateFile(stat){return typeof process.getuid==='function'&&stat.uid===process.getuid()&&stat.isFile()&&stat.nlink===1&&(stat.mode&0o777)===0o600&&stat.size<=MAX_BYTES;}
async function directory(filename,publicDir){
 const dir=path.dirname(filename),stat=await lstat(dir);if(typeof process.getuid!=='function'||!stat.isDirectory()||stat.uid!==process.getuid()||(stat.mode&0o777)!==0o700)throw Error('directory');
 const resolved=await realpath(dir);for(const root of new Set([PUBLIC,publicDir]))if(inside(resolved,await realpath(root)))throw Error('public');
}
async function read(filename){
 const handle=await open(filename,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
 try{const stat=await handle.stat();if(!privateFile(stat))throw Error('file');const buffer=Buffer.alloc(MAX_BYTES+1);let bytes=0;while(bytes<buffer.length){const chunk=await handle.read(buffer,bytes,buffer.length-bytes,bytes);if(!chunk.bytesRead)break;bytes+=chunk.bytesRead;}if(bytes>MAX_BYTES)throw Error('size');return validate(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,bytes))));}finally{await handle.close();}
}
async function persist(filename,value){
 const temporary=filename+'.tmp-'+randomBytes(24).toString('hex');let handle;
 try{const bytes=JSON.stringify(value);if(Buffer.byteLength(bytes)>MAX_BYTES)throw Error('size');handle=await open(temporary,'wx',0o600);await handle.writeFile(bytes);await handle.sync();await handle.close();handle=null;await rename(temporary,filename);const dir=await open(path.dirname(filename),constants.O_RDONLY);try{await dir.sync();}finally{await dir.close();}}
 finally{await handle?.close().catch(()=>{});await unlink(temporary).catch(()=>{});}
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function lock(filename,publicDir,operation,options,onFailure){
 checkRequest(options);await directory(filename,publicDir);checkRequest(options);const folder=filename+'.lock',owner=path.join(folder,'owner'),token=randomBytes(24).toString('hex'),started=performance.now();let identity;
 while(true){checkRequest(options);try{await mkdir(folder,{mode:0o700});identity=await lstat(folder);break;}catch(error){if(error.code!=='EEXIST'||performance.now()-started>=1500)throw error;await wait(10);}}
 try{const handle=await open(owner,'wx',0o600);try{await handle.writeFile(token);}finally{await handle.close();}checkRequest(options);return await operation();}
 finally{try{const current=await lstat(folder);if(current.dev!==identity.dev||current.ino!==identity.ino)throw Error('lock changed');const handle=await open(owner,constants.O_RDONLY|(constants.O_NOFOLLOW??0));let saved;try{saved=await handle.readFile('utf8');}finally{await handle.close();}if(saved!==token)throw Error('owner changed');await unlink(owner);await rmdir(folder);}catch{onFailure();throw Error('lock release');}}
}
/** Separate counter file. No provider billing rows are read, changed or reset. */
export async function initializeGoogleVenueAdmissions(filename,{now=Date.now,publicDir=PUBLIC}={}){
 if(typeof filename!=='string'||!path.isAbsolute(filename)||filename.includes('\0')||inside(path.resolve(filename),path.resolve(publicDir)))return false;let handle;
 try{await directory(filename,publicDir);const at=period(now);handle=await open(filename,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|(constants.O_NOFOLLOW??0),0o600);await handle.writeFile(JSON.stringify({version:1,scope:SCOPE,salt:randomBytes(32).toString('hex'),...at,dailyUsed:0,monthlyUsed:0,principals:{}}));await handle.sync();await handle.close();handle=null;const dir=await open(path.dirname(filename),constants.O_RDONLY);try{await dir.sync();}finally{await dir.close();}return true;}catch{return false;}finally{await handle?.close().catch(()=>{});}
}
/** Durable single-host frame admissions, not Google API calls or account spend.
 * An existing owned private file and positive caps are required; no auto-init.
 * @param {{env?:Record<string,string|undefined>,now?:()=>number,publicDir?:string}} options */
export function createGoogleVenueAdmissions({env=process.env,now=Date.now,publicDir=PUBLIC}={}){
 const raw=env.TRIP_GOOGLE_VENUE_ADMISSION_FILE,filename=typeof raw==='string'&&path.isAbsolute(raw)&&!raw.includes('\0')&&!inside(path.resolve(raw),path.resolve(publicDir))&&![env.TRIP_PROVIDER_BUDGET_FILE,env.TRIP_GOOGLE_VENUE_MAPPINGS_FILE].some(other=>typeof other==='string'&&path.resolve(other)===path.resolve(raw))?path.resolve(raw):null;
 const daily=limit(env.TRIP_GOOGLE_VENUE_DAILY_LIMIT),monthly=limit(env.TRIP_GOOGLE_VENUE_MONTHLY_LIMIT),perPrincipal=limit(env.TRIP_GOOGLE_VENUE_PRINCIPAL_DAILY_LIMIT??'4'),configured=Boolean(filename&&daily&&monthly&&perPrincipal);
 let closing=false,failed=false,pendingAdmissions=0,queue=Promise.resolve(),closePromise;const outstanding=new Set();
 function reserve(options={}){
  try{checkRequest(options);}catch(error){return Promise.reject(error);}
  if(pendingAdmissions>=MAX_PENDING_ADMISSIONS||closing||failed||!configured||!principal(options.principal))return Promise.resolve(false);
  pendingAdmissions++;const actual=queue.then(async()=>{
   checkRequest(options);if(failed)return false;
   try{return await lock(filename,publicDir,async()=>{checkRequest(options);const value=await read(filename),at=period(now);checkRequest(options);if(value.day>at.day||value.month>at.month)return false;
    const dailyUsed=value.day===at.day?value.dailyUsed:0,monthlyUsed=value.month===at.month?value.monthlyUsed:0,principals=value.day===at.day?value.principals:{},key=createHmac('sha256',Buffer.from(value.salt,'hex')).update(SCOPE+'\0'+at.day+'\0'+options.principal).digest('hex');
    if(dailyUsed>=daily||monthlyUsed>=monthly||(principals[key]??0)>=perPrincipal||!Object.hasOwn(principals,key)&&Object.keys(principals).length>=MAX_PRINCIPALS)return false;
    const next={...value,...at,dailyUsed:dailyUsed+1,monthlyUsed:monthlyUsed+1,principals:{...principals,[key]:(principals[key]??0)+1}};if(Buffer.byteLength(JSON.stringify(next))>MAX_BYTES)return false;checkRequest(options);
    // Once persistence starts, cancellation cannot refund a spent reservation.
    try{await persist(filename,next);}catch(error){failed=true;throw error;}return true;
   },options,()=>{failed=true;});}catch{checkRequest(options);return false;}
  });queue=actual.catch(()=>{});outstanding.add(actual);void actual.then(()=>{pendingAdmissions--;outstanding.delete(actual);},()=>{pendingAdmissions--;outstanding.delete(actual);});options.trackDrain?.(actual.then(()=>{},()=>{}));return actual;
 }
 /** Read-only aggregate snapshot; concurrent admissions may exhaust it immediately. */
 function preflight(options={}){
  const state={scope:SCOPE,accountSpendControlled:false};
  if(closing||failed||!configured)return Promise.resolve({...state,ready:false,reason:configured?'unavailable':'disabled'});
  const actual=(async()=>{try{checkRequest(options);await directory(filename,publicDir);const value=await read(filename),at=period(now);checkRequest(options);if(value.day>at.day||value.month>at.month)throw Error('clock');const dailyUsed=value.day===at.day?value.dailyUsed:0,monthlyUsed=value.month===at.month?value.monthlyUsed:0;return {...state,ready:dailyUsed<daily&&monthlyUsed<monthly,reason:dailyUsed>=daily||monthlyUsed>=monthly?'exhausted':'ready',dailyUsed,monthlyUsed,limits:{daily,monthly,principalDaily:perPrincipal}};}catch{checkRequest(options);return {...state,ready:false,reason:'unavailable'};}})();
  outstanding.add(actual);void actual.then(()=>outstanding.delete(actual),()=>outstanding.delete(actual));options.trackDrain?.(actual.then(()=>{},()=>{}));return actual;
 }
 function close(){if(closePromise)return closePromise;closing=true;closePromise=(async()=>{while(outstanding.size)await Promise.allSettled([...outstanding]);if(failed)throw Error('Google view admission drain failed.');})();return closePromise;}
 return {reserve,preflight,close,capabilities:()=>({configured,scope:SCOPE,accountSpendControlled:false})};
}
