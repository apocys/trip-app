import {icon} from './icons.mjs';
import {humanPlaceLabel} from './map.mjs';
import {prepareStopChange,stopChangeIdentity,stopChangeReady,createStopUndo,restoreStopUndo} from './trip-stop-change.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const stopChangeMessages={
 en:{title:'Change this stop',address:'Find another address',search:'Find places',close:'Close',cancel:'Cancel',searching:'Finding places…',routing:'Checking the new road…',choose:'Choose a place',apply:'Apply change',review:'I have reviewed this change',reserved:'Reservation reported. Review it in Stop details first.',details:'Stop details',road:'Replan this road before changing a stop.',changed:'The trip changed. Open Change again.',expired:'This preview expired. Search again.',duplicate:'Choose a different place.',unavailable:'Could not finish. Review your trip.',none:'No matching places. Try a fuller address.',driving:'Driving difference',distance:'Distance difference',arrival:'Estimated arrival',unknown:'Timing needs review',prices:'Trip prices need recheck',energy:'Energy needs replanning',meals:'Meal window needs review',scope:'Address only · opening, access and suitability unconfirmed',undo:'Undo last change',restored:'Previous places restored · replan for estimates',done:'Stop changed',minutes:'min'},
 fr:{title:'Changer cette étape',address:'Chercher une autre adresse',search:'Trouver des lieux',close:'Fermer',cancel:'Annuler',searching:'Recherche de lieux…',routing:'Vérification du trajet…',choose:'Choisir un lieu',apply:'Appliquer',review:'J’ai vérifié ce changement',reserved:'Réservation déclarée. Vérifiez-la dans les détails de l’étape.',details:'Détails de l’étape',road:'Recalculez le trajet avant de changer une étape.',changed:'Le voyage a changé. Rouvrez le changement.',expired:'Cet aperçu a expiré. Relancez la recherche.',duplicate:'Choisissez un autre lieu.',unavailable:'Vérification indisponible. Vérifiez votre voyage.',none:'Aucun lieu trouvé. Précisez l’adresse.',driving:'Différence de conduite',distance:'Différence de distance',arrival:'Arrivée estimée',unknown:'Horaires à vérifier',prices:'Coûts du voyage à revérifier',energy:'Énergie à replanifier',meals:'Créneau repas à vérifier',scope:'Adresse seulement · ouverture, accès et adéquation non confirmés',undo:'Annuler le dernier changement',restored:'Lieux précédents restaurés · recalculer les estimations',done:'Étape modifiée',minutes:'min'},
};
/** Explicit lookup/preview/Apply. A single Undo is bound to the observed post-Apply trip. */
export function createTripStopChange({dialog,getState,getLanguage,onApply,onDetails,onFeedback=_message=>{},onUndoChange=()=>{},onReturnFocus=_id=>{}}){
 let target=null,binding=null,captured=null,prepared=null,controller=null,generation=0,expiryTimer=null,undo=null,returnFocus=null,mutating=false;
 const q=selector=>dialog.querySelector(selector),text=key=>stopChangeMessages[getLanguage()==='fr'?'fr':'en'][key],online=()=>globalThis.navigator?.onLine!==false;
 const status=key=>{const node=q('[data-change-status]');if(node)node.textContent=text(key);};
 function cancel(){generation++;controller?.abort();controller=null;clearTimeout(expiryTimer);prepared=null;}
 function close(){cancel();if(dialog.open)dialog.close();if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});onReturnFocus(target);}
 function current(){try{return binding!==null&&binding===stopChangeIdentity(getState());}catch{return false;}}
 function open(id){
  let state;try{state=getState();}catch{return false;}
  const stop=state?.snapshot?.stops?.find(row=>row.id===id);if(!stop)return false;
  cancel();target=id;captured=structuredClone(state);binding=stopChangeIdentity(state);returnFocus=document.activeElement;
  dialog.innerHTML=`<header><h2 id="stop-change-title">${icon('pin')}${escape(text('title'))}</h2><button type="button" data-change-close aria-label="${escape(text('close'))}">${icon('close')}</button></header><p class="stop-change-original">${escape(humanPlaceLabel(stop.point.label,text('title')))}</p>${stop.reservation==='confirmed'?`<p role="status">${escape(text('reserved'))}</p><button type="button" data-change-details>${icon('bed')}${escape(text('details'))}</button>`:`<form data-change-search-form><label for="stop-change-address">${escape(text('address'))}</label><div class="stop-change-search"><input id="stop-change-address" data-change-query type="search" maxlength="200" autocomplete="off" autocorrect="off" spellcheck="false"><button type="submit" data-change-search aria-label="${escape(text('search'))}">${icon('search')}</button></div></form><p data-change-status role="status" aria-live="polite"></p><div data-change-places></div><div data-change-preview></div>`}<footer><button type="button" data-change-close>${escape(text('cancel'))}</button></footer>`;
  dialog.showModal();return true;
 }
 async function search(){
  cancel();const query=q('[data-change-query]')?.value?.trim();q('[data-change-preview]').replaceChildren();q('[data-change-places]').replaceChildren();
  if(!current()||!online()){status('changed');return;}if(!query||query.length<3){status('none');return;}
  const active=new AbortController(),version=generation;controller=active;status('searching');
  try{
   const response=await fetch(`/api/geocode?q=${encodeURIComponent(query)}`,{signal:active.signal}),data=await response.json();
   if(active.signal.aborted||version!==generation)return;if(!current()){status('changed');return;}
   if(!response.ok||!Array.isArray(data.candidates)){status('unavailable');return;}
   const places=data.candidates.slice(0,8);status(places.length?'choose':'none');
   const container=q('[data-change-places]');
   for(const point of places){const button=document.createElement('button');button.type='button';button.setAttribute('data-change-place','');button.innerHTML=`${icon('pin')}<span>${escape(humanPlaceLabel(point.label,text('choose')))}</span>${icon('chevron')}`;button.addEventListener('click',()=>void preview(point));container.append(button);}
   const source=data.source??places[0]?.source;
   if(source?.name){const credit=document.createElement('p');credit.className='stop-change-scope';credit.textContent=source.name;try{const url=new URL(source.url);if(url.protocol==='https:'&&!url.username&&!url.password){const link=document.createElement('a');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=source.name;credit.replaceChildren(link);}}catch{/* Visible attribution still remains. */}container.append(credit);}
  }catch{if(!active.signal.aborted&&version===generation)status('unavailable');}finally{if(controller===active)controller=null;}
 }
 async function preview(point){
  cancel();if(!current()||!online()){status('changed');return;}
  const active=new AbortController(),version=generation;controller=active;status('routing');q('[data-change-preview]').replaceChildren();
  try{
   const candidate=await prepareStopChange(captured,{stopId:target,point},{signal:active.signal,isCurrent:current,online,route:async(request,options)=>{const response=await fetch('/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:options.signal});if(!response.ok)throw new TypeError('unavailable');return response.json();}});
   if(active.signal.aborted||version!==generation)return;prepared=candidate;
   const locale=getLanguage()==='fr'?'fr-FR':'en-GB',effect=candidate.effects,delta=(value,scale,suffix)=>`${value>0?'+':value<0?'−':''}${new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(Math.abs(value)/scale)} ${suffix}`;
   const arrival=effect.destinationInstant?new Intl.DateTimeFormat(locale,{timeZone:candidate.after.schedule.timeZone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(effect.destinationInstant)):text('unknown');
   q('[data-change-preview]').innerHTML=`<section class="stop-change-preview"><h3>${icon('pin')}${escape(humanPlaceLabel(candidate.after.snapshot.stops.find(stop=>stop.id===target).point.label,text('choose')))}</h3><div class="stop-change-facts"><span>${icon('car')}${escape(text('driving'))}<b>${escape(delta(effect.drivingSeconds,60,text('minutes')))}</b></span><span>${icon('route')}${escape(text('distance'))}<b>${escape(delta(effect.distanceMeters,1000,'km'))}</b></span><span>${icon('clock')}${escape(text('arrival'))}<b>${escape(arrival)}</b></span></div><div class="stop-change-flags"><span>${icon('info')}${escape(text('prices'))}</span>${effect.energyNeedsReview?`<span>${icon('bolt')}${escape(text('energy'))}</span>`:''}${effect.mealIssues.length?`<span>${icon('food')}${escape(text('meals'))}</span>`:''}</div><p class="stop-change-scope">${escape(text('scope'))}</p><label class="stop-change-review"><input type="checkbox" data-change-reviewed>${escape(text('review'))}</label><button type="button" data-change-apply disabled>${icon('check')}${escape(text('apply'))}</button></section>`;
   q('[data-change-status]').textContent='';
   expiryTimer=setTimeout(()=>{prepared=null;q('[data-change-apply]')?.setAttribute('disabled','');status('expired');},Math.min(2147483647,candidate.expiry-Date.now()+5));
  }catch(error){if(!active.signal.aborted&&version===generation)status(Object.hasOwn(stopChangeMessages.en,error.message)?error.message:'unavailable');}finally{if(controller===active)controller=null;}
 }
 function apply(){
  if(mutating)return;
  let state;try{state=getState();}catch{status('changed');return;}
  if(!q('[data-change-reviewed]')?.checked||!stopChangeReady(prepared,state,{online:online()})){status('changed');return;}
  const candidate=prepared;mutating=true;
  try{if(onApply(structuredClone(candidate.after),{historical:false})===false)return;prepared=null;undo=createStopUndo(candidate.before,getState());onUndoChange();close();onFeedback(text('done'));}catch{undo=null;prepared=null;q('[data-change-apply]')?.setAttribute('disabled','');status('unavailable');}finally{mutating=false;}
 }
 function canUndo(){try{return Boolean(undo&&undo.binding===stopChangeIdentity(getState()));}catch{return false;}}
 function undoLast(){
  if(mutating)return false;
  let restored;try{restored=restoreStopUndo(undo,getState());}catch{undo=null;onUndoChange();onFeedback(text('changed'));return false;}
  mutating=true;
  try{if(onApply(restored,{historical:true})===false)return false;undo=null;onUndoChange();onFeedback(text('restored'));return true;}catch{undo=null;onUndoChange();onFeedback(text('unavailable'));return false;}finally{mutating=false;}
 }
 dialog.addEventListener('submit',event=>{event.preventDefault();void search();});
 dialog.addEventListener('input',event=>{if(event.target?.hasAttribute('data-change-query')){cancel();q('[data-change-places]')?.replaceChildren();q('[data-change-preview]')?.replaceChildren();q('[data-change-status]').textContent='';}});
 dialog.addEventListener('change',event=>{if(event.target?.hasAttribute('data-change-reviewed')){let ready=false;try{ready=stopChangeReady(prepared,getState(),{online:online()});}catch{status('changed');}q('[data-change-apply]').disabled=!event.target.checked||!ready;}});
 dialog.addEventListener('click',event=>{const button=event.target?.closest?.('button');if(!button||button.disabled)return;if(button.hasAttribute('data-change-close'))close();else if(button.hasAttribute('data-change-apply'))apply();else if(button.hasAttribute('data-change-details')){const id=target;close();onDetails(id);}});
 dialog.addEventListener('cancel',cancel);dialog.addEventListener('close',cancel);
 globalThis.addEventListener?.('offline',()=>{cancel();if(dialog.open){q('[data-change-apply]')?.setAttribute('disabled','');status('road');}onUndoChange();});
 return {revokeContext(){binding=null;cancel();q('[data-change-apply]')?.setAttribute('disabled','');status('changed');},open,canUndo,undoLast,cancel};
}
