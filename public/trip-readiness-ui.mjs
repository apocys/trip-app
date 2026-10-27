import {icon} from './icons.mjs';
import {normalizeTripStops} from './trip-stops.mjs';
import {projectTripTimeline} from './trip-timeline.mjs';
import {navigationJourneyIdentity,projectNavigationJourney} from './navigation-progress.mjs';
import {projectNavigationStopContext} from './navigation-stop-context.mjs';
import {tripReadinessMessages} from './trip-readiness-i18n.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Presentation only. A review witness describes a deliberate applied choice;
 * neither it nor a road/checkbox creates booking, price or departure authority. */
export function projectTripReadiness(input,{reviewed=false}={}){
 try{
  if(!input?.snapshot)return null;
  const stops=normalizeTripStops(input.stops??input.snapshot.stops??[]),timeline=projectTripTimeline({...input,stops});
  const rows=timeline.days.flatMap(day=>day.rows),stays=stops.filter(stop=>stop.kind==='stay');
  const fresh=timeline.source==='estimated';
  // Project each actual stop through the same exact navigation context. The
  // synthetic index is presentation only; it never changes reached progress.
  const snapshot={...input.snapshot,stops},departureDate=input.departureDate??'',stopChecks=[];
  try{
   const itineraryKey=navigationJourneyIdentity(snapshot,departureDate);
   for(const [index,stop]of stops.entries()){
    const next=projectNavigationJourney(snapshot,departureDate,{schemaVersion:1,itineraryKey,reachedCount:index});
    const context=projectNavigationStopContext({...next,snapshot,departureDate},{...input,snapshot,stops});
    if(context)stopChecks.push({...context,reservation:stop.reservation,identity:JSON.stringify(stop),unresolved:['access','hours','needs']});
   }
  }catch{/* Generic warnings remain when the detached navigation context is invalid. */}

  return {state:fresh?(reviewed&&input.expensesInvalid!==true?'reviewed-partial':'road-preview'):'needs-review',expensesInvalid:input.expensesInvalid===true,energyPlanned:rows.some(row=>row.energyKind),electric:input.vehicleKind==='ev',unconfirmedStays:stays.filter(stop=>stop.reservation!=='confirmed').length,reportedStays:stays.filter(stop=>stop.reservation==='confirmed').length,stayCount:stays.length,timingKnown:fresh&&timeline.status==='estimated',expiresAt:timeline.expiresAt,offline:input.online===false,fullCostConfirmed:false,hoursAccessConfirmed:false,offlinePrepared:false,stopChecks};
 }catch{return null;}
}
/** Memory-only UI witness. Exact input drift revokes it permanently, including
 * after a revert. Existing saved history, provider clocks and spending are untouched. */
export function createTripReadiness({container,getInput,getLanguage,onFixExpenses=()=>{},onDetails=_id=>{},now=Date.now}){
 let witnessed=null,timer=null,destroyed=false,rendered='',stopBindings=new Map();
 const read=()=>{try{return getInput();}catch{return null;}};
 const binding=input=>{try{if(!input)return null;const {now:_now,online:_online,...bound}=input;return JSON.stringify(bound,(_key,value)=>{if(typeof value==='number'&&!Number.isFinite(value))throw new TypeError('readiness binding');return value;});}catch{return null;}};
 function model(){const input=read(),key=witnessed===null?null:binding(input),base=projectTripReadiness(input?{...input,now:now()}:null);if(!base||base.state==='needs-review'||base.expensesInvalid||key!==witnessed)witnessed=null;return projectTripReadiness(input?{...input,now:now()}:null,{reviewed:witnessed!==null&&key===witnessed});}
 function render(){
  if(destroyed)return;clearTimeout(timer);timer=null;
  const value=model();container.hidden=!value;if(!value){container.replaceChildren();rendered='';return;}
  const messages=tripReadinessMessages[getLanguage()==='fr'?'fr':'en'],t=key=>escape(messages[key]),current=JSON.stringify([getLanguage(),value]),panel=container.querySelector('[data-readiness-details]'),open=panel?.open??false;
  if(current!==rendered){
   const focus=globalThis.document?.activeElement,restore=focus&&container.contains(focus)?['data-readiness-summary','data-readiness-fix-expenses','data-readiness-stop-details','data-readiness-stop-call','data-readiness-stop-source'].find(attribute=>focus.hasAttribute(attribute)):null;
   const restoreId=restore?.startsWith('data-readiness-stop-')?focus.getAttribute(restore):null;
   const chip=(glyph,text)=>`<span>${icon(glyph)}${t(text)}</span>`;
   const stopMarkup=value.stopChecks.map(stop=>{
    const arrival=stop.arrivalInstant?new Intl.DateTimeFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{timeZone:stop.timeZone,day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(stop.arrivalInstant)):null;
    return `<article class="readiness-stop" data-readiness-stop="${escape(stop.stopId)}"><p class="readiness-stop-title">${icon(stop.kind==='stay'?'bed':'pin')}<strong>${escape(stop.label)}</strong></p><p class="readiness-stop-arrival">${icon('clock')}<span>${arrival?`${t('atArrival')} · ${escape(arrival)}<small>${t('plannedTime')} · ${escape(stop.timeZone)}</small>`:t('arrivalUnknown')}</span></p><div class="readiness-stop-checks">${chip('pin','stopAccess')}${chip('clock','stopHours')}${chip('info','stopNeeds')}</div>${stop.kind==='stay'?`<p class="readiness-stop-booking">${t(stop.reservation==='confirmed'?'reported':'notBooked')}</p>`:''}<div class="readiness-stop-actions">${stop.phone?`<a class="secondary-button" data-readiness-stop-call="${escape(stop.stopId)}" href="${escape('tel:'+stop.phone)}">${icon('phone')}${t('call')}</a>`:''}${stop.sourceUrl?`<a class="secondary-button" data-readiness-stop-source="${escape(stop.stopId)}" href="${escape(stop.sourceUrl)}" target="_blank" rel="noopener noreferrer">${icon('globe')}${t('source')}</a>`:''}<button type="button" class="secondary-button" data-readiness-stop-details="${escape(stop.stopId)}">${icon('info')}${t('details')}</button></div></article>`;
   }).join('');
   stopBindings=new Map(value.stopChecks.map(stop=>[stop.stopId,stop.identity]));
   container.innerHTML=`<section class="trip-readiness" data-readiness-state="${value.state}" aria-label="${t('checks')}"><p class="trip-readiness-title" role="status">${icon('info')}<strong>${t(value.state==='reviewed-partial'?'reviewed':value.state==='needs-review'?'stale':'preview')}</strong></p><div class="trip-readiness-chips">${chip(value.electric?'bolt':'fuel',value.energyPlanned?'energyPlanned':value.electric?'charging':'fuel')}${chip('wallet','cost')}${chip('pin','access')}</div>${value.expensesInvalid?`<p class="field-note" role="alert">${t('expenseError')}</p><button type="button" class="secondary-button" data-readiness-fix-expenses>${icon('wallet')}${t('fixExpenses')}</button>`:''}<details data-readiness-details ${open?'open':''}><summary data-readiness-summary>${icon('map')}<span>${t('checks')}</span>${icon('chevron')}</summary><p>${t(value.state==='reviewed-partial'?'choice':'previewDetails')}</p><ul><li>${icon(value.electric?'bolt':'fuel')}<span>${t(value.energyPlanned?'energyDetails':'energyMissing')}</span></li><li>${icon('wallet')}<span>${t('costDetails')}</span></li><li>${icon('pin')}<span>${t('accessDetails')}</span></li><li>${icon('bed')}<span><b>${t('booking')}</b> · ${t(!value.stayCount?'noStay':value.unconfirmedStays?'notBooked':'reported')}</span></li><li>${icon('clock')}<span><b>${t('timing')}</b> · ${t(value.timingKnown?'timingKnown':'timingMissing')}</span></li><li>${icon('map')}<span><b>${t('offline')}</b> · ${t('offlineDetails')}</span></li></ul>${stopMarkup?`<section class="readiness-stops" aria-label="${t('stopChecks')}"><h4>${t('stopChecks')}</h4>${stopMarkup}</section>`:''}</details></section>`;
   rendered=current;if(restore)(container.querySelector(restoreId===null?`[${restore}]`:`[${restore}="${CSS.escape(restoreId)}"]`)??container.querySelector('[data-readiness-summary]'))?.focus({preventScroll:true});
  }
  if(value.expiresAt>now())timer=setTimeout(render,Math.min(2147483647,value.expiresAt-now()+5));timer?.unref?.();
 }
 function markReviewed(){const input=read(),base=projectTripReadiness(input?{...input,now:now()}:null);witnessed=base&&base.state!=='needs-review'&&!base.expensesInvalid?binding(input):null;render();}
 const fix=event=>{
  const expense=event.target?.closest?.('[data-readiness-fix-expenses]');
  if(expense&&container.contains(expense)){if(model()?.expensesInvalid)onFixExpenses();return;}
  const button=event.target?.closest?.('[data-readiness-stop-details],[data-readiness-stop-call],[data-readiness-stop-source]');
  if(!button||!container.contains(button))return;
  const attribute=['data-readiness-stop-details','data-readiness-stop-call','data-readiness-stop-source'].find(name=>button.hasAttribute(name)),id=button.getAttribute(attribute),stop=model()?.stopChecks.find(row=>row.stopId===id);
  const href=attribute==='data-readiness-stop-call'&&stop?.phone?'tel:'+stop.phone:attribute==='data-readiness-stop-source'?stop?.sourceUrl:null;
  if(!stop||stopBindings.get(id)!==stop.identity||attribute!=='data-readiness-stop-details'&&(!href||button.getAttribute('href')!==href)){event.preventDefault();render();return;}
  if(attribute==='data-readiness-stop-details')onDetails(id);
 };
 container.addEventListener?.('click',fix);
 globalThis.addEventListener?.('offline',render);globalThis.addEventListener?.('online',render);
 render();return {render,markReviewed,revokeContext(){if(destroyed)return;witnessed=null;clearTimeout(timer);timer=null;rendered='';container.hidden=true;},getModel:model,destroy(){destroyed=true;clearTimeout(timer);container.removeEventListener?.('click',fix);globalThis.removeEventListener?.('offline',render);globalThis.removeEventListener?.('online',render);container.replaceChildren();}};
}
