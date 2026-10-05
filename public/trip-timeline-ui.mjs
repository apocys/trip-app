import {buildDiningWalkingHandoffs} from './navigation.mjs';
import {icon} from './icons.mjs';
import {humanPlaceLabel} from './map.mjs';
import {projectTripTimeline,timelineLocalDate} from './trip-timeline.mjs';
import {timelineMessages} from './trip-timeline-i18n.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** A read-only surface; actions delegate by canonical stop ID to existing controls. */
export function createTripTimeline({container,getInput,getLanguage,onShowMap=_id=>{},onDetails=_id=>{},onEditTiming=()=>{},onFocusJourney=()=>{},onEditTrip=()=>{},onChangeStop=_id=>{},onRecheck=()=>{},canUndo=()=>false,onUndo=()=>{}}){
 let selected=null,identity='',timer=null,destroyed=false;
 const text=key=>timelineMessages[getLanguage()==='fr'?'fr':'en'][key];
 function selectStop(id){
  let input;try{input=getInput();}catch{return false;}
  if(id!==null&&!input?.stops?.some(stop=>stop.id===id))return false;
  selected=id;for(const row of container.querySelectorAll('[data-timeline-stop]')){const active=row.getAttribute('data-timeline-stop')===id;row.setAttribute('data-selected',String(active));row.querySelector('[data-timeline-map]')?.setAttribute('aria-pressed',String(active));}return true;
 }
 function render(){
  if(destroyed)return;clearTimeout(timer);timer=null;
  let input,model;try{input=getInput();model=input?projectTripTimeline(input):null;}catch{model=null;}
  if(!model||!model.days.length||!input.snapshot&&!input.stops.length){container.hidden=true;container.replaceChildren();identity='';selected=null;return;}
  if(!input.stops.some(stop=>stop.id===selected))selected=null;
  container.hidden=false;
  if(model.expiresAt>Date.now())timer=setTimeout(render,Math.min(2147483647,model.expiresAt-Date.now()+5));
  const next=JSON.stringify([getLanguage(),model,canUndo()]);if(next===identity){selectStop(selected);return;}identity=next;
  const locale=getLanguage()==='fr'?'fr-FR':'en-GB',date=value=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}).format(new Date(`${value}T12:00:00Z`));
  const clock=value=>value?new Intl.DateTimeFormat(locale,{timeZone:model.timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value)):text('unknown');
  const duration=seconds=>{const min=Math.ceil(seconds/60);return min>=60?`${Math.floor(min/60)}h ${String(min%60).padStart(2,'0')}`:`${min} ${text('minutes')}`;};
  const label=value=>escape(humanPlaceLabel(value,text('break')));
  const active=document.activeElement,action=active&&container.contains(active)?['data-timeline-map','data-timeline-details','data-timeline-change','data-timeline-undo','data-timeline-recheck','data-timeline-timing','data-timeline-expand','data-timeline-edit-trip','data-timeline-scope'].find(key=>active.hasAttribute(key)):null,focused=action?[action,active.getAttribute('data-timeline-id')]:null;
  const scopeOpen=container.querySelector?.('.timeline-scope')?.open??false;
  function rowMarkup(row){
   if(row.type==='drive')return `<li class="timeline-drive" data-timeline-leg>${icon('car')}<span>${escape(duration(row.durationSeconds))} · ${escape(new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(row.distanceMeters/1000))} km</span></li>`;
   if(row.type==='dining'){const links=buildDiningWalkingHandoffs(row.hostPoint,row.point),fr=getLanguage()==='fr';return `<li class="timeline-stop" data-timeline-dining><span class="timeline-node">${icon('food')}</span><div class="timeline-content"><span class="timeline-purpose">${escape(text(row.meal))} · ${escape(clock(row.instant))}–${escape(clock(row.endInstant))}</span><strong>${label(row.label)}</strong><span class="timeline-note">${fr?'Votre estimation de marche':'Your walking estimate'} · ${row.outboundMinutes} + ${row.returnMinutes} min · ${fr?'Accès et horaires à confirmer':'Access and hours unconfirmed'}</span><div class="timeline-actions"><a href="${escape(links.outbound.google)}" target="_blank" rel="noopener noreferrer">${fr?'Aller à pied':'Walk there'}</a><a href="${escape(links.return.google)}" target="_blank" rel="noopener noreferrer">${fr?'Retour à l’hôtel':'Walk back to hotel'}</a>${row.phone?`<a href="tel:${escape(row.phone)}">${fr?'Appeler':'Call'}</a>`:''}${row.sourceUrl?`<a href="${escape(row.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a>`:''}</div></div></li>`;}
   if(row.type!=='stop')return `<li class="timeline-point" data-timeline-point="${row.type}"><span class="timeline-node">${icon(row.type==='origin'?'route':row.type==='resume'?'car':'pin')}</span><div><span class="timeline-purpose">${escape(text(row.type==='origin'?'start':row.type))} · ${escape(clock(row.instant))}</span><strong>${label(row.label)}</strong></div></li>`;
   const kind=row.kind==='stay'?'stay':row.meal??row.energyKind??'break',glyph=row.kind==='stay'?'bed':row.meal?'food':row.energyKind==='charging'?'bolt':row.energyKind==='fuel'?'fuel':'coffee';
   const departure=row.departureInstant&&timelineLocalDate(row.departureInstant,model.timeZone)!==row.date?`${date(timelineLocalDate(row.departureInstant,model.timeZone))} · ${clock(row.departureInstant)}`:clock(row.departureInstant);
   return `<li class="timeline-stop" data-timeline-stop="${escape(row.stopId)}" data-selected="${row.stopId===selected}"><span class="timeline-node">${icon(glyph)}</span><div class="timeline-content"><span class="timeline-purpose">${escape(text(kind))}${row.energyKind&&kind!==row.energyKind?` · ${escape(text(row.energyKind))}`:''}</span><strong>${label(row.label)}</strong><div class="timeline-clocks"><span>${escape(text('arrive'))} <b>${escape(clock(row.instant))}</b></span><span>${escape(text('leave'))} <b>${escape(departure)}</b></span></div>${row.waitingSeconds>0?`<span class="timeline-note">${escape(text('wait'))} · ${escape(duration(row.waitingSeconds))}</span>`:''}${row.kind==='break'&&row.breakMinutes!==null?`<span class="timeline-note">${escape(text('pause'))} · ${row.breakMinutes} ${escape(text('minutes'))}</span>`:''}${row.activitySeconds!==null&&row.activitySeconds>0?`<span class="timeline-note">${escape(text('activity'))} · ${escape(duration(row.activitySeconds))}</span>`:''}${row.kind==='stay'?`<span class="timeline-note">${icon(row.reservation==='confirmed'?'check':'info')}${escape(text(row.reservation==='confirmed'?'confirmed':'planned'))}</span>`:''}${row.energyKind?`<span class="timeline-note">${escape(text('declaredEnergy'))}</span>`:''}<div class="timeline-actions"><button type="button" data-timeline-map data-timeline-id="${escape(row.stopId)}" aria-pressed="${row.stopId===selected}">${icon('pin')}${escape(text('map'))}</button><button type="button" data-timeline-details data-timeline-id="${escape(row.stopId)}">${icon('chevron')}${escape(text('details'))}</button><button type="button" data-timeline-change data-timeline-id="${escape(row.stopId)}">${icon('pin')}${escape(text('change'))}</button></div></div></li>`;
  }
  container.innerHTML=`<div class="trip-timeline"><header><h3>${icon('route')}${escape(text('title'))}</h3><button type="button" data-timeline-expand>${icon('route')}<span>${escape(text('expand'))}</span></button></header><p class="timeline-source" role="status">${escape(text(model.source==='estimated'?model.timingBasis==='departure-now'?'estimatedNow':model.timingBasis==='no-traffic'?'estimatedNoTraffic':'estimatedUnknown':model.source==='historical'?'historical':'needsRoad'))} · ${escape(model.timeZone)}</p><div class="timeline-toolbar"><button type="button" data-timeline-recheck ${input.snapshot?'':'disabled'}>${icon('route')}${escape(text('recheck'))}</button><button type="button" data-timeline-edit-trip>${icon('pin')}${escape(text('editTrip'))}</button><button type="button" data-timeline-timing ${input.snapshot?'':'disabled'}>${icon('clock')}${escape(text('timing'))}</button>${canUndo()?`<button type="button" data-timeline-undo>${icon('arrow')}${escape(text('undo'))}</button>`:''}</div>${model.days.map(day=>`<section class="timeline-day"><h4>${escape(day.date?date(day.date):text('undated'))}</h4><ol>${day.rows.map(rowMarkup).join('')}</ol></section>`).join('')}<details class="timeline-scope" ${scopeOpen?'open':''}><summary data-timeline-scope>${icon('info')}${escape(text('sources'))}</summary><p>${escape(text('scope'))}</p>${model.source==='estimated'?`<p data-timeline-basis>${escape(text(model.timingBasis==='departure-now'?'basisNow':model.timingBasis==='no-traffic'?'basisNoTraffic':'basisUnknown'))}</p><p data-timeline-observed>${escape(text('observed'))} · <time datetime="${escape(model.roadObservedAt)}">${escape(new Intl.DateTimeFormat(locale,{timeZone:model.timeZone,day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(model.roadObservedAt)))}</time></p>`:''}</details></div>`;
  if(focused)for(const button of container.querySelectorAll(`[${focused[0]}]`))if(button.getAttribute('data-timeline-id')===focused[1]){button.focus({preventScroll:true});break;}
 }
 function click(event){
  const button=event.target?.closest?.('button');if(!button||!container.contains(button))return;
  if(button.hasAttribute('data-timeline-expand')){onFocusJourney();return;}
  if(button.hasAttribute('data-timeline-edit-trip')){onEditTrip();return;}
  if(button.hasAttribute('data-timeline-recheck')){onRecheck();return;}
  if(button.hasAttribute('data-timeline-undo')){onUndo();return;}
  if(button.hasAttribute('data-timeline-timing')){onEditTiming();return;}
  const id=button.getAttribute('data-timeline-id');if(!selectStop(id))return;
  if(button.hasAttribute('data-timeline-map'))onShowMap(id);else if(button.hasAttribute('data-timeline-details'))onDetails(id);else if(button.hasAttribute('data-timeline-change'))onChangeStop(id);
 }
 container.addEventListener('click',click);globalThis.addEventListener?.('offline',render);globalThis.addEventListener?.('online',render);
 return {render,selectStop,getSelectedStop:()=>selected,destroy(){destroyed=true;clearTimeout(timer);container.removeEventListener('click',click);globalThis.removeEventListener?.('offline',render);globalThis.removeEventListener?.('online',render);container.replaceChildren();}};
}
