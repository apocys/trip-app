import {icon} from './icons.mjs';
import {normalizeTripStops} from './trip-stops.mjs';
import {projectTripTimeline} from './trip-timeline.mjs';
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
  return {state:fresh?(reviewed&&input.expensesInvalid!==true?'reviewed-partial':'road-preview'):'needs-review',expensesInvalid:input.expensesInvalid===true,energyPlanned:rows.some(row=>row.energyKind),electric:input.vehicleKind==='ev',unconfirmedStays:stays.filter(stop=>stop.reservation!=='confirmed').length,reportedStays:stays.filter(stop=>stop.reservation==='confirmed').length,stayCount:stays.length,timingKnown:fresh&&timeline.status==='estimated',expiresAt:timeline.expiresAt,offline:input.online===false,fullCostConfirmed:false,hoursAccessConfirmed:false,offlinePrepared:false};
 }catch{return null;}
}
/** Memory-only UI witness. Exact input drift revokes it permanently, including
 * after a revert. Existing saved history, provider clocks and spending are untouched. */
export function createTripReadiness({container,getInput,getLanguage,onFixExpenses=()=>{},now=Date.now}){
 let witnessed=null,timer=null,destroyed=false,rendered='';
 const read=()=>{try{return getInput();}catch{return null;}};
 const binding=input=>{try{if(!input)return null;const {now:_now,online:_online,...bound}=input;return JSON.stringify(bound,(_key,value)=>{if(typeof value==='number'&&!Number.isFinite(value))throw new TypeError('readiness binding');return value;});}catch{return null;}};
 function model(){const input=read(),key=binding(input),base=projectTripReadiness(input?{...input,now:now()}:null);if(!base||base.state==='needs-review'||base.expensesInvalid||key!==witnessed)witnessed=null;return projectTripReadiness(input?{...input,now:now()}:null,{reviewed:witnessed!==null&&key===witnessed});}
 function render(){
  if(destroyed)return;clearTimeout(timer);timer=null;
  const value=model();container.hidden=!value;if(!value){container.replaceChildren();rendered='';return;}
  const messages=tripReadinessMessages[getLanguage()==='fr'?'fr':'en'],t=key=>escape(messages[key]),current=JSON.stringify([getLanguage(),value]),panel=container.querySelector('[data-readiness-details]'),open=panel?.open??false;
  if(current!==rendered){
   const focus=globalThis.document?.activeElement,restore=focus&&container.contains(focus)?['data-readiness-summary','data-readiness-fix-expenses'].find(attribute=>focus.hasAttribute(attribute)):null;
   const chip=(glyph,text)=>`<span>${icon(glyph)}${t(text)}</span>`;
   container.innerHTML=`<section class="trip-readiness" data-readiness-state="${value.state}" aria-label="${t('checks')}"><p class="trip-readiness-title" role="status">${icon('info')}<strong>${t(value.state==='reviewed-partial'?'reviewed':value.state==='needs-review'?'stale':'preview')}</strong></p><div class="trip-readiness-chips">${chip(value.electric?'bolt':'fuel',value.energyPlanned?'energyPlanned':value.electric?'charging':'fuel')}${chip('wallet','cost')}${chip('pin','access')}</div>${value.expensesInvalid?`<p class="field-note" role="alert">${t('expenseError')}</p><button type="button" class="secondary-button" data-readiness-fix-expenses>${icon('wallet')}${t('fixExpenses')}</button>`:''}<details data-readiness-details ${open?'open':''}><summary data-readiness-summary>${icon('map')}<span>${t('checks')}</span>${icon('chevron')}</summary><p>${t(value.state==='reviewed-partial'?'choice':'previewDetails')}</p><ul><li>${icon(value.electric?'bolt':'fuel')}<span>${t(value.energyPlanned?'energyDetails':'energyMissing')}</span></li><li>${icon('wallet')}<span>${t('costDetails')}</span></li><li>${icon('pin')}<span>${t('accessDetails')}</span></li><li>${icon('bed')}<span><b>${t('booking')}</b> · ${t(!value.stayCount?'noStay':value.unconfirmedStays?'notBooked':'reported')}</span></li><li>${icon('clock')}<span><b>${t('timing')}</b> · ${t(value.timingKnown?'timingKnown':'timingMissing')}</span></li><li>${icon('map')}<span><b>${t('offline')}</b> · ${t('offlineDetails')}</span></li></ul></details></section>`;
   rendered=current;if(restore)(container.querySelector(`[${restore}]`)??container.querySelector('[data-readiness-summary]'))?.focus({preventScroll:true});
  }
  if(value.expiresAt>now())timer=setTimeout(render,Math.min(2147483647,value.expiresAt-now()+5));timer?.unref?.();
 }
 function markReviewed(){const input=read(),base=projectTripReadiness(input?{...input,now:now()}:null);witnessed=base&&base.state!=='needs-review'&&!base.expensesInvalid?binding(input):null;render();}
 const fix=event=>{const button=event.target?.closest?.('[data-readiness-fix-expenses]');if(button&&container.contains(button)&&model()?.expensesInvalid)onFixExpenses();};
 container.addEventListener?.('click',fix);
 globalThis.addEventListener?.('offline',render);globalThis.addEventListener?.('online',render);
 render();return {render,markReviewed,getModel:model,destroy(){destroyed=true;clearTimeout(timer);container.removeEventListener?.('click',fix);globalThis.removeEventListener?.('offline',render);globalThis.removeEventListener?.('online',render);container.replaceChildren();}};
}
