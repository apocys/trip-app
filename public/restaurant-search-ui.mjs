import {miloScene} from './milo-scenes.mjs';
import {icon} from './icons.mjs';
import {humanPlaceLabel} from './map.mjs';
import {restaurantCards} from './restaurant-cards.mjs';
import {restaurantSearchContext,restaurantSearchReplyValid,restaurantBreakCandidate} from './restaurant-search.mjs';
import {restaurantSearchMessages} from './restaurant-search-i18n.mjs';
import {hydrateMilo,setMiloState,releaseMilo} from './motion.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
/** Deliberate source discovery; a listing never becomes a trip stop without review. */
export function createRestaurantSearch({container,getLanguage,getSnapshot,getFoodPreferences=()=>[],onChoose=_candidate=>{},onShowMap=_id=>{},onDiscoveries=_items=>{}}){
 let at='destination',index=0,radiusMeters=1000,result=null,captured=null,controller=null,generation=0,status='',signature='',expiryTimer=null,open=false,selectedId='';
 const language=()=>getLanguage()==='fr'?'fr':'en',t=key=>restaurantSearchMessages[language()][key]??key,q=selector=>container.querySelector(selector);
 const current=()=>restaurantSearchContext(getSnapshot(),{at,index,radiusMeters,foodPreferences:getFoodPreferences(),online:globalThis.navigator?.onLine!==false});
 let discoveryClearPending=false;
 function clear(message='',notify=true){generation++;controller?.abort();controller=null;result=null;captured=null;status=message;selectedId='';clearTimeout(expiryTimer);if(notify)onDiscoveries([]);}
 function valid(){if(!captured||!result)return false;const next=current();return next&&next.identity===captured.identity&&restaurantSearchReplyValid(result,next);}
 function publish(){onDiscoveries(valid()?result.candidates.map(item=>({id:`food:${item.id}`,kind:'food',label:item.name,coordinates:item.coordinates,badge:''})):[]);}
 const targetKey=()=>at==='waypoint'?`waypoint:${index}`:at;
 function targets(){const snapshot=getSnapshot();return [{key:'origin',label:t('origin')+' · '+humanPlaceLabel(snapshot?.origin?.label,t('origin'))},...(snapshot?.stops??[]).map((stop,i)=>({key:`waypoint:${i}`,label:`${i+1} · ${humanPlaceLabel(stop.point.label,t('point'))}`})),{key:'destination',label:t('destination')+' · '+humanPlaceLabel(snapshot?.destination?.label,t('destination'))}];}
 function cards(){return valid()?restaurantCards(result,{language:language(),selectedId,stopCount:getSnapshot()?.stops?.length??0}):'';}
 function render(){
  const focused=document.activeElement instanceof HTMLElement&&container.contains(document.activeElement)?document.activeElement:null;const focusKey=focused?.dataset.restaurantChoose?['data-restaurant-choose',focused.dataset.restaurantChoose]:focused?.dataset.restaurantMap?['data-restaurant-map',focused.dataset.restaurantMap]:focused?.hasAttribute('data-restaurant-at')?['data-restaurant-at',null]:focused?.hasAttribute('data-restaurant-radius')?['data-restaurant-radius',null]:focused?.hasAttribute('data-restaurant-find')?['data-restaurant-find',null]:null;
  const snapshot=getSnapshot();container.hidden=!snapshot;if(!snapshot){clear();releaseMilo(container);container.replaceChildren();signature='';return;}
  if(captured&&current()?.identity!==captured.identity)clear('expired');else if(result&&!valid())clear('expired');
  const nextSignature=JSON.stringify([language(),targets(),at,index,radiusMeters,open]);
  if(signature!==nextSignature||!q('[data-restaurant-panel]')){signature=nextSignature;releaseMilo(container);container.innerHTML=`<details class="restaurant-search" data-restaurant-panel ${open?'open':''}><summary>${icon('food')}<span>${escape(t('title'))}</span>${icon('chevron')}</summary><div class="restaurant-body"><div class="restaurant-controls"><label>${escape(t('point'))}<select data-restaurant-at>${targets().map(target=>`<option value="${escape(target.key)}" ${target.key===targetKey()?'selected':''}>${escape(target.label)}</option>`).join('')}</select></label><label>${escape(t('radius'))}<select data-restaurant-radius>${[500,1000,2000].map(value=>`<option value="${value}" ${radiusMeters===value?'selected':''}>${value/1000} km</option>`).join('')}</select></label></div><button class="restaurant-find" type="button" data-restaurant-find>${icon('food')}${escape(t('find'))}</button><div data-restaurant-status role="status" aria-live="polite"></div><div data-restaurant-results></div><p class="restaurant-note">${escape(t('scope'))}</p></div></details>`;}
  const button=q('[data-restaurant-find]');if(button){button.disabled=Boolean(controller)||!current();button.setAttribute('aria-busy',String(Boolean(controller)));}
  const box=q('[data-restaurant-status]');if(box){releaseMilo(box);box.innerHTML=controller?`<div class="restaurant-loading">${miloScene('food',44)}<span>${escape(t('searching'))}</span><button type="button" data-restaurant-cancel>${icon('close')}${escape(t('cancel'))}</button></div>`:`<p class="restaurant-note">${escape(t(status||(!current()?'recheck':'none')))}</p>`;if(controller){hydrateMilo(box);setMiloState(box.querySelector('img'),'think');}}
  const output=q('[data-restaurant-results]');if(output){const html=cards();if(output.innerHTML!==html)output.innerHTML=html;}
  if(focusKey&&focused&&!focused.isConnected){const selector=focusKey[1]===null?`[${focusKey[0]}]`:`[${focusKey[0]}="${CSS.escape(focusKey[1])}"]`;q(selector)?.focus({preventScroll:true});}
 }
 async function search(){
  const context=current();if(!context){clear('recheck');render();return false;}
  clear();open=true;captured=context;const id=++generation,active=new AbortController();controller=active;render();
  try{
   const response=await fetch('/api/restaurants/search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(context.request),signal:active.signal}),reply=await response.json();
   if(active.signal.aborted||id!==generation||current()?.identity!==context.identity)return false;
   if(!response.ok)throw new Error('source');
   if(['ready','no-data'].includes(reply.status)){
    if(!restaurantSearchReplyValid(reply,current()))throw new Error('source');result=reply;status=reply.status==='ready'?'options':'empty';
    expiryTimer=setTimeout(()=>{if(id!==generation)return;clear('expired');render();},Math.max(1,Date.parse(reply.expiresAt)-Date.now()+1));
   }else status=reply.status==='disabled'?'disabled':reply.status==='busy'?'busy':reply.status==='budget-exhausted'?'budget':reply.status==='expired'?'expired':'unavailable';
   return Boolean(result);
  }catch{if(id===generation&&!active.signal.aborted)status='unavailable';return false;}
  finally{if(id===generation){controller=null;render();publish();}}
 }
 container.addEventListener('toggle',event=>{if(event.target instanceof HTMLDetailsElement&&event.target.hasAttribute('data-restaurant-panel'))open=event.target.open;},true);
 container.addEventListener('change',event=>{
  const target=event.target;if(!(target instanceof HTMLSelectElement))return;
  if(target.hasAttribute('data-restaurant-at')){const [kind,value]=target.value.split(':');if(!['origin','destination','waypoint'].includes(kind))return;at=kind;index=kind==='waypoint'?Number(value):0;}
  else if(target.hasAttribute('data-restaurant-radius'))radiusMeters=Number(target.value);else return;
  clear();signature='';render();const replacement=q(target.hasAttribute('data-restaurant-at')?'[data-restaurant-at]':'[data-restaurant-radius]');replacement?.focus();
 });
 container.addEventListener('click',event=>{
  const target=event.target instanceof Element?event.target.closest('button,a'):null;if(!(target instanceof HTMLElement))return;
  if(target.hasAttribute('data-restaurant-find')){void search();return;}
  if(target.hasAttribute('data-restaurant-cancel')){clear('cancelled');render();q('[data-restaurant-find]')?.focus();return;}
  if(target.closest('.restaurant-card')&&!valid()){event.preventDefault();clear('expired');render();return;}
  const item=result?.candidates.find(row=>row.id===(target.dataset.restaurantChoose??target.dataset.restaurantMap));if(!item)return;
  if(target.dataset.restaurantChoose){const point=restaurantBreakCandidate(item);if(point&&(getSnapshot()?.stops?.length??0)<8){selectedId=item.id;onChoose(point);}}
  else if(target.dataset.restaurantMap){selectedId=item.id;onShowMap(`food:${item.id}`);}
 });
 return {revokeContext(){clear('changed',false);discoveryClearPending=true;container.hidden=true;},sync(){if(discoveryClearPending){discoveryClearPending=false;onDiscoveries([]);}render();},searchAt(stopId){const snapshot=getSnapshot(),position=snapshot?.stops?.findIndex(stop=>stop.id===stopId);if(!Number.isInteger(position)||position<0)return false;at='waypoint';index=position;open=true;signature='';return search();},cancel(){clear('cancelled');render();},destroy(){clear();releaseMilo(container);},getSelection(){return valid()?selectedId:null;}};
}
