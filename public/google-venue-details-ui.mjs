import {icon} from './icons.mjs';
import {hydrateMilo,releaseMilo,setMiloState} from './motion.mjs';
import {googleReviewSearchLink} from './google-reviews.mjs';
import {googleVenueDetailsMessages} from './google-venue-details-i18n.mjs';

const CONTROL=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
const NAMESPACES=['hotel-directory','hotel-liteapi','restaurant-osm','charging-irve','motorway-osm'];
const KINDS={'hotel-directory':'hotel','hotel-liteapi':'hotel','restaurant-osm':'restaurant','charging-irve':'charging','motorway-osm':'motorway'};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const text=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&!CONTROL.test(value)&&value===value.normalize('NFC').trim().replace(/\s+/g,' ');
function descriptor(value){
 if(!exact(value,['namespace','id','name','address','coordinates'])||!NAMESPACES.includes(value.namespace)||!text(value.id,200)||!/^[A-Za-z0-9_.:-]{1,200}$/.test(value.id)||!text(value.name,200)||!text(value.address,500)||!Array.isArray(value.coordinates)||value.coordinates.length!==2||Reflect.ownKeys(value.coordinates).length!==3||![value.coordinates[0],value.coordinates[1]].every(Number.isFinite)||Math.abs(value.coordinates[0])>180||Math.abs(value.coordinates[1])>90)throw new TypeError('invalid');
 return structuredClone(value);
}
async function prepare(venue,{signal}){
 const response=await fetch('/api/google-venues/prepare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(venue),signal});
 if(!response.ok)throw new TypeError('unavailable');return response.json();
}
/** Explicit optional lookup only. A provider frame is never stored, read or
 * shared with the trip optimizer. Rendering language changes leaves it mounted.
 * @param {{dialog:HTMLDialogElement,getLanguage:()=>string,request?:(venue:any,options:{signal:AbortSignal})=>Promise<any>}} options
 */
export function createGoogleVenueDetails({dialog,getLanguage,request=prepare}){
 let currentValidator=null,venue=null,returnFocus=null,returnResolver=null,status='empty',generation=0,destroyed=false,created=0,controller=null,deadline=null,expiryTimer=null,frame=null;
 const doc=dialog.ownerDocument??document,language=()=>getLanguage()==='fr'?'fr':'en',t=key=>googleVenueDetailsMessages[language()][key];
 dialog.classList.add('google-venue-dialog');dialog.setAttribute('aria-labelledby','google-venue-title');
 const header=doc.createElement('header');header.className='google-venue-heading';
 const title=doc.createElement('h2');title.id='google-venue-title';
 const close=doc.createElement('button');close.type='button';close.className='round-button';close.setAttribute('data-google-venue-close','');close.innerHTML=icon('close');
 header.append(title,close);
 const body=doc.createElement('div');body.className='google-venue-body';
 const name=doc.createElement('h3'),address=doc.createElement('p');name.setAttribute('data-google-venue-name','');address.className='google-venue-address';address.setAttribute('data-google-venue-address','');
 const state=doc.createElement('div');state.className='google-venue-status';state.setAttribute('data-google-venue-status','');state.setAttribute('role','status');state.setAttribute('aria-live','polite');
 const source=doc.createElement('p');source.className='google-venue-source';source.setAttribute('data-google-venue-source','');
 const host=doc.createElement('div');host.className='google-venue-frame-host';host.setAttribute('data-google-venue-frame-host','');
 body.append(name,address,source,state,host);
 const footer=doc.createElement('footer');footer.className='google-venue-footer';
 const fallback=doc.createElement('a');fallback.className='secondary-button';fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.setAttribute('data-google-venue-fallback','');
 const searchNote=doc.createElement('p'),scope=doc.createElement('p');searchNote.className=scope.className='google-venue-note';footer.append(fallback,searchNote,scope);dialog.replaceChildren(header,body,footer);
 function release(){if(frame){frame.remove();frame=null;}releaseMilo(state);state.replaceChildren();}
 function cancelRequest(){generation++;controller?.abort();controller=null;clearTimeout(deadline);clearTimeout(expiryTimer);deadline=expiryTimer=null;}
 function render(){
  if(destroyed)return;
  title.textContent=t('title');close.setAttribute('aria-label',t('close'));name.textContent=venue?.name??'';address.textContent=venue?.address??'';
  name.hidden=address.hidden=!venue;fallback.href=googleReviewSearchLink(venue?{name:venue.name,address:venue.address,coords:venue.coordinates}:{})??'https://www.google.com/maps/';fallback.textContent=t('fallback');fallback.hidden=!venue;searchNote.hidden=!venue;searchNote.textContent=t('searchNote');scope.textContent=t('scope');
  source.textContent=t('source');source.hidden=status!=='ready';
  state.setAttribute('data-google-venue-state',status);
  state.setAttribute('data-google-rating-state',status==='ready'?'provider-view':status==='unmatched'?'unmatched':status==='disabled'?'not-connected':status==='loading'?'loading':'unavailable');
  if(status==='loading'){
   if(!state.querySelector('[data-milo]')){releaseMilo(state);state.innerHTML='<img data-milo src="/assets/mascot/think.png" alt="" width="52" height="52"><span></span>';hydrateMilo(state);setMiloState(state.querySelector('[data-milo]'),'think');}
   state.querySelector('span').textContent=t('loading');
  }else{releaseMilo(state);state.textContent=t(status)||t('unavailable');}
  if(frame)frame.title=t('title');
 }
 function closed(){currentValidator=null;cancelRequest();release();venue=null;status='empty';let target=returnFocus;const resolve=returnResolver;returnFocus=returnResolver=null;if(resolve){try{target=resolve();}catch{target=null;}}const restore=()=>{if(target?.isConnected!==false&&!target?.closest?.('dialog[data-surface-suspended]'))target?.focus?.({preventScroll:true});};if(target?.closest?.('dialog[data-surface-suspended]'))requestAnimationFrame(restore);else restore();}
 function sourceCurrent(){try{return currentValidator===null||currentValidator()===true;}catch{return false;}}
 function sync(){if(!destroyed&&currentValidator&&!sourceCurrent())dismiss();}
 function nativeClosed(){if(!dialog.open)closed();}
 function dismiss(){if(dialog.open)dialog.close();closed();}
 function cancelled(event){event.preventDefault();dismiss();}
 function offline(){if(!dialog.open)return;cancelRequest();release();status='offline';render();}
 close.addEventListener('click',dismiss);dialog.addEventListener('cancel',cancelled);dialog.addEventListener('close',nativeClosed);globalThis.addEventListener?.('offline',offline);
 async function open(value,focus=doc.activeElement,{restoreFocus=/** @type {(() => HTMLElement|null)|null} */(null),isCurrent=/** @type {(() => boolean)|null} */(null)}={}){
  if(destroyed||restoreFocus!==null&&typeof restoreFocus!=='function'||isCurrent!==null&&typeof isCurrent!=='function')return false;let next;try{next=descriptor(value);}catch{return false;}
  if(isCurrent){try{if(isCurrent()!==true)return false;}catch{return false;}}
  cancelRequest();release();currentValidator=isCurrent;venue=next;returnFocus=focus;returnResolver=restoreFocus;status=globalThis.navigator?.onLine===false?'offline':created>=4?'limit':'loading';if(!dialog.open)dialog.showModal();render();close.focus({preventScroll:true});if(status!=='loading')return false;
  const active=new AbortController();controller=active;const version=generation;
  deadline=setTimeout(()=>{if(destroyed||version!==generation)return;cancelRequest();release();status='unavailable';render();},15000);
  let result;try{result=await request(structuredClone(next),{signal:active.signal});}catch{result={status:'unavailable'};}
  if(destroyed||version!==generation||active.signal.aborted||!dialog.open)return false;
  if(!sourceCurrent()){dismiss();return false;}
  clearTimeout(deadline);deadline=null;controller=null;
  if(globalThis.navigator?.onLine===false){status='offline';render();return false;}
  const expiry=typeof result?.expiresAt==='string'?Date.parse(result.expiresAt):NaN;
  const acceptedAt=Date.now();
  if(result?.status==='ready'&&exact(result,['status','frameUrl','venue','expiresAt'])&&/^\/google-venue\.html\?token=[a-f0-9]{48}$/.test(result.frameUrl??'')&&exact(result.venue,['kind','name','address'])&&result.venue.kind===KINDS[next.namespace]&&result.venue.name===next.name&&result.venue.address===next.address&&Number.isSafeInteger(expiry)&&expiry>acceptedAt&&expiry<=acceptedAt+120000&&new Date(expiry).toISOString()===result.expiresAt){
   frame=doc.createElement('iframe');frame.setAttribute('data-google-venue-frame','');frame.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');frame.setAttribute('referrerpolicy','strict-origin-when-cross-origin');frame.src=result.frameUrl+'&language='+language();frame.title=t('title');host.append(frame);created++;status='ready';
   expiryTimer=setTimeout(()=>{if(destroyed||version!==generation)return;cancelRequest();release();status='expired';render();},expiry-Date.now());render();return true;
  }
  status=['disabled','unmatched'].includes(result?.status)?result.status:'unavailable';render();return false;
 }
 function destroy(){if(destroyed)return;dismiss();destroyed=true;close.removeEventListener('click',dismiss);dialog.removeEventListener('cancel',cancelled);dialog.removeEventListener('close',nativeClosed);globalThis.removeEventListener?.('offline',offline);dialog.replaceChildren();}
 render();return {open,render,sync,destroy};
}
