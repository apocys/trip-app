import {icon} from './icons.mjs';
import {assessStayDining} from '../shared/stay-dining.mjs';
import {freshMemoryRoad} from './locations.mjs';
import {createMealAgenda} from './meal-agenda-ui.mjs';
import {normalizeMealPreferences} from './meal-agenda.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {emptyTripSchedule,normalizeTripSchedule,scheduleForStops,assessTripSchedule,normalizeAssessedTripSchedule,resolveScheduleLocal} from './trip-schedule.mjs';
import {emptyTripMeals,normalizeTripMeals,mealsForStops,normalizeMealIntent,addTripMeal,stayDiningTiming} from './trip-meals.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const zoneKeys={'Europe/Paris':'scheduleParis','Europe/Madrid':'scheduleMadrid','Europe/London':'scheduleLondon',UTC:'scheduleUtc'};
const issueKeys={'departure-missing':'scheduleDepartureMissing','local-time-invalid':'scheduleLocalInvalid','local-time-ambiguous':'scheduleLocalAmbiguous','activity-missing':'scheduleActivityMissing','break-missing':'scheduleBreakMissing','break-invalid':'scheduleBreakInvalid','next-departure-missing':'scheduleNextMissing','departure-before-arrival':'scheduleBefore','date-conflict':'scheduleDates','source-unknown':'scheduleSource'};

const assessedProofs=new WeakSet();
function assessedBinding(source,schedule,notes,date,list){
 return JSON.stringify([source?.origin,source?.destination,source?.selectedRouteId,source?.result,list,normalizeTripSchedule(schedule,list),normalizeTripMeals(notes,list),date]);
}
/** Validate a detached candidate before restoring any device-local assumptions.
 * The proof remains memory-only and installation accepts this exact object. */
export function prepareAssessedJourney(plan,{now=Date.now(),online=true}={}) {
 try{
   const value=plan?.appliedJourney,fields=['planId','expiresAt','departureInstant','destinationInstant','elapsedSeconds','drivingSeconds','timingRows'];
   if(!value||![Object.prototype,null].includes(Object.getPrototypeOf(value))||Reflect.ownKeys(value).length!==fields.length||Reflect.ownKeys(value).some(key=>typeof key!=='string'||!fields.includes(key))||typeof value.planId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value.planId))return null;
   const source=plan.snapshot,list=normalizeTripStops(source?.stops),schedule=normalizeTripSchedule(plan.schedule,list),context=plan.journey?.context,expiry=value.expiresAt,date=context?.departureDate,notes=normalizeTripMeals(source?.meals??emptyTripMeals(),list);
   if(online!==true||!Number.isSafeInteger(now)||!Number.isSafeInteger(expiry)||expiry<=now||!freshMemoryRoad(source,list,{now})||JSON.stringify(normalizeTripSchedule(context?.schedule,list))!==JSON.stringify(schedule)||JSON.stringify(normalizeTripStops(context?.stops))!==JSON.stringify(list)||Object.hasOwn(context,'meals')&&JSON.stringify(normalizeTripMeals(context.meals,list))!==JSON.stringify(notes)||Object.hasOwn(source,'schedule')&&JSON.stringify(normalizeTripSchedule(source.schedule,list))!==JSON.stringify(schedule)||plan.settings&&plan.settings.departureDate!==date)return null;
   if(!Array.isArray(value.timingRows)||value.timingRows.length!==list.length+1||Reflect.ownKeys(value.timingRows).length!==value.timingRows.length+1)return null;
   const rows=value.timingRows.map((row,index)=>{
    const names=['stopId','arrivalInstant','activityStartInstant','departureInstant','restSeconds','purchaseSeconds','waitingSeconds','arrivalContinuousDrivingSeconds','arrivalDailyDrivingSeconds','continuousDrivingSeconds','dailyDrivingSeconds','issues',...(Object.hasOwn(row??{},'stopLabel')?['stopLabel']:[]),...(Object.hasOwn(row??{},'mealTiming')?['mealTiming']:[]),...(Object.hasOwn(row??{},'stayDining')?['stayDining']:[])];
    if(!row||![Object.prototype,null].includes(Object.getPrototypeOf(row))||Reflect.ownKeys(row).length!==names.length||Reflect.ownKeys(row).some(key=>typeof key!=='string'||!names.includes(key)))throw new TypeError('Invalid assessed row.');
    for(const key of ['restSeconds','purchaseSeconds','waitingSeconds','arrivalContinuousDrivingSeconds','arrivalDailyDrivingSeconds','continuousDrivingSeconds','dailyDrivingSeconds'])if(!Number.isSafeInteger(row[key])||row[key]<0||row[key]>366*86400)throw new TypeError('Invalid assessed row duration.');
    const timing=schedule.stops[index],stop=list[index],activity=timing?.activitySeconds??0;
    if(stop&&(timing?.activitySeconds===null||row.purchaseSeconds>activity||stop.kind==='break'&&row.restSeconds!==timing.breakMinutes*60)||!stop&&(row.restSeconds!==0||row.purchaseSeconds!==0))throw new TypeError('Assessed activity differs.');
    const arrivalWait=(Date.parse(row.activityStartInstant)-Date.parse(row.arrivalInstant))/1000;
    const windows=plan.journey.context.arrivalWindows,window=stop?windows?.stops?.[index]:windows?.destination;
    if(windows&&(!Array.isArray(windows.stops)||windows.stops.length!==list.length||stop&&window?.stopId!==stop.id))throw new TypeError('Assessed arrival window differs.');
    if(window?.required){
     const from=resolveScheduleLocal(window.earliestLocal,schedule.timeZone),to=resolveScheduleLocal(window.latestLocal,schedule.timeZone),arrival=Date.parse(row.arrivalInstant);
     if(from.status!=='ready'||to.status!=='ready'||from.instant>to.instant||arrival>Date.parse(to.instant)||arrival<Date.parse(from.instant)&&window.allowWait!==true||row.activityStartInstant!==new Date(Math.max(arrival,Date.parse(from.instant))).toISOString())throw new TypeError('Assessed arrival window admission differs.');
    }else if(arrivalWait!==0)throw new TypeError('An undeclared window cannot imply waiting.');
    const host=notes.stayDining?.find(host=>host.hostStopId===stop?.id);if(Boolean(host)!==Object.hasOwn(row,'stayDining'))throw new TypeError('Assessed stay dining purpose differs.');
    const projection=host?stayDiningTiming(host):null,dining=host?assessStayDining({...projection,readyInstant:new Date(Date.parse(row.activityStartInstant)+activity*1000).toISOString(),nextDepartureInstant:row.departureInstant,restSeconds:row.restSeconds}):null;
    if(dining&&(stop?.kind!=='stay'||dining.status!=='fits'||JSON.stringify(row.stayDining)!==JSON.stringify(dining)))throw new TypeError('Invalid assessed stay dining interval.');
    const busy=projection?projection.events.reduce((sum,event)=>sum+(Date.parse(event.endInstant)-Date.parse(event.startInstant))/1000+event.outboundSeconds+event.returnSeconds,0):0;
    const completion=Date.parse(row.activityStartInstant)+(activity+row.restSeconds)*1000,extra=stop?.kind==='stay'?(Date.parse(row.departureInstant)-completion)/1000-busy:0;
    if(extra<0||row.waitingSeconds!==arrivalWait+extra)throw new TypeError('Assessed waiting differs.');
    if(Object.hasOwn(row,'stopLabel')&&row.stopLabel!==(stop?.point.label??source.destination.label))throw new TypeError('Invalid assessed label.');
    const intent=notes.meals.find(meal=>meal.stopId===stop?.id)?.intent;
    if(Boolean(intent)!==Object.hasOwn(row,'mealTiming'))throw new TypeError('Assessed meal purpose differs.');
    if(Object.hasOwn(row,'mealTiming')){
     const meal=row.mealTiming,mealFields=['status','startInstant','endInstant','timingOnly'],from=resolveScheduleLocal(`${intent.localDate}T${intent.start}`,intent.timeZone),to=resolveScheduleLocal(`${intent.localDate}T${intent.end}`,intent.timeZone);
     if(stop?.kind!=='break'||Reflect.ownKeys(meal).length!==mealFields.length||Reflect.ownKeys(meal).some(key=>typeof key!=='string'||!mealFields.includes(key))||meal.status!=='fits'||meal.timingOnly!==true||meal.startInstant!==new Date(Date.parse(row.activityStartInstant)+activity*1000).toISOString()||meal.endInstant!==row.departureInstant||from.status!=='ready'||to.status!=='ready'||Date.parse(meal.startInstant)<Date.parse(from.instant)||Date.parse(meal.endInstant)>Date.parse(to.instant)||row.restSeconds<intent.minimumMinutes*60)throw new TypeError('Invalid assessed meal interval.');
    }
    return {stopId:row.stopId,arrivalInstant:row.arrivalInstant,activityStartInstant:row.activityStartInstant,departureInstant:row.departureInstant,issues:row.issues,waitingSeconds:arrivalWait};
   });
   const route=source.result.routes.find(row=>row.id===source.selectedRouteId),timetable=normalizeAssessedTripSchedule({status:'estimated',timeZone:schedule.timeZone,departureInstant:value.departureInstant,destinationInstant:value.destinationInstant,drivingSeconds:value.drivingSeconds,elapsedSeconds:value.elapsedSeconds,rows,issues:[]},route,list,schedule,{departureDate:date});
   const proof={binding:assessedBinding(source,schedule,notes,date,list),expiry:Math.min(expiry,Date.parse(source.result.quoteExpiresAt),Date.parse(source.result.fetchedAt)+900000),timetable};
   for(const row of timetable.rows){Object.freeze(row.issues);Object.freeze(row);}Object.freeze(timetable.rows);Object.freeze(timetable.issues);Object.freeze(timetable);Object.freeze(proof);assessedProofs.add(proof);return proof;
 }catch{return null;}
}

/** Explicit device-local assumptions; this controller never requests a provider or device.
 * Activity sidecars update the read-only elapsed-time view. Absent entries preserve
 * saved assumptions; explicit unknown entries block later clock projections. */
export function createTripSchedule({container,t,getLanguage,getStops,getDepartureDate,onDepartureDate,onChange=()=>{},onDraftInput=null,getActivitySeconds=()=>[],mealContainer=null,getFoodPreferences=()=>[],onShowMealStop=()=>{},onFindRestaurants=_id=>{},onFindMealRoad=_id=>{},onFindMealCorridor=_id=>{},onMealPreferencesChange=()=>{},onBrowseFood=()=>{},onEditTiming=()=>{},onAssessmentChange=()=>{}}) {
 let snapshot=null,settings=emptyTripSchedule(),mealNotes=emptyTripMeals(),signature='',inputIssues=new Map(),changeIdentity='',assessedJourney=null,assessedTimer=null;
 const meals=mealContainer?createMealAgenda({container:mealContainer,getLanguage,getFoodPreferences,onShowMap:onShowMealStop,onFindRestaurants,onFindAlongRoad:onFindMealRoad,onExploreWindow:onFindMealCorridor,onPreferencesChange:()=>{clearAssessedJourney();renderResult();notify();onMealPreferencesChange();},onBrowseFood,onEditTiming,onEditMealStop:id=>{const index=stops().findIndex(stop=>stop.id===id);const panel=q('[data-schedule-panel]');if(panel)panel.open=true;const field=q(`[data-schedule-break="${index}"]`);field?.scrollIntoView({block:'center',behavior:'auto'});field?.focus({preventScroll:true});}}):null;
 function notify(draftInput=false){const next=JSON.stringify([getDepartureDate(),current(),[...inputIssues],meals?.getPreferences()??null,meals?.requiresReview()??false]);if(next!==changeIdentity){changeIdentity=next;(draftInput&&onDraftInput?onDraftInput:onChange)();}}
 const q=selector=>container.querySelector(selector);
 const stops=()=>normalizeTripStops(getStops());
 function current(){
  settings=scheduleForStops(settings,stops());
  mealNotes=mealsForStops(mealNotes,stops());
  const sidecars=getActivitySeconds();
  if(Array.isArray(sidecars)&&sidecars.length<=8){
   for(const row of settings.stops){
    const matches=sidecars.filter(value=>value?.stopId===row.stopId);
    if(!matches.length)continue;
    const source=matches[0],seconds=source.seconds;
    row.activitySeconds=matches.length===1&&Object.keys(source).length===2&&Object.hasOwn(source,'seconds')&&(seconds===null||Number.isSafeInteger(seconds)&&seconds>=0&&seconds<=31536000)?seconds:null;
   }
  }
  return settings;
 }
 function timeLabel(instant){
  if(!instant)return t('scheduleUnknown');
  return new Intl.DateTimeFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:settings.timeZone}).format(new Date(instant));
 }
 function duration(seconds){const minutes=Math.ceil(seconds/60);return `${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,'0')}`;}
 const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
 function clearAssessedJourney(){assessedJourney=null;clearTimeout(assessedTimer);assessedTimer=null;}
 function binding(source=snapshot,schedule=current(),notes=mealNotes,date=getDepartureDate()){
  return assessedBinding(source,schedule,notes,date,stops());
 }
 function assessedTimetable(){
  if(!assessedJourney)return null;
  try{
   if(!online()||!freshMemoryRoad(snapshot,stops())||Date.now()>=assessedJourney.expiry||binding()!==assessedJourney.binding){clearAssessedJourney();return null;}
   return structuredClone(assessedJourney.timetable);
  }catch{clearAssessedJourney();return null;}
 }
 function prepareJourney(plan){return prepareAssessedJourney(plan,{now:Date.now(),online:online()});}
 function installPreparedJourney(proof){
  if(!assessedProofs.has(proof))throw new TypeError('An assessed journey must be preflighted before installation.');
  clearAssessedJourney();assessedJourney=proof;
  assessedTimer=setTimeout(()=>{clearAssessedJourney();renderResult();},Math.min(2147483647,Math.max(1,proof.expiry-Date.now()+1)));assessedTimer?.unref?.();
 }
 function setAssessedJourney(plan){
  const proof=prepareJourney(plan);clearAssessedJourney();
  try{if(!proof||!online()||!freshMemoryRoad(snapshot,stops())||proof.binding!==binding())return false;installPreparedJourney(proof);renderResult();return true;}
  catch{clearAssessedJourney();return false;}
 }
 function assessment(){
  const retained=assessedTimetable();if(retained)return retained;
  const list=stops();
  if(!snapshot||snapshot.result?.dataMode!=='provider-reference'||JSON.stringify(snapshot.result.waypoints??[])!==JSON.stringify(tripWaypointPoints(list)))return null;
  return assessTripSchedule(snapshot.result.routes?.find(route=>route.id===snapshot.selectedRouteId),list,current(),{departureDate:getDepartureDate()});
 }
 function warning(code){return `<span class="schedule-warning" data-schedule-issue="${escape(code)}">${icon('info')}${escape(t(issueKeys[code]??'scheduleUnknown'))}</span>`;}
 function renderResult(){
  const result=assessment(),output=q('[data-schedule-results]');if(output)output.hidden=false;
  meals?.setContext(snapshot?{snapshot,stops:stops(),settings:current(),meals:mealNotes,departureDate:getDepartureDate(),assessment:assessedTimetable()}:null);onAssessmentChange();if(!output)return;
  const date=q('[data-schedule-date]');if(date&&date!==document.activeElement)date.value=getDepartureDate();
  const summary=q('[data-schedule-summary]');if(summary)summary.textContent=result?.status==='estimated'?`${t('scheduleArrival')} · ${timeLabel(result.destinationInstant)}`:t(result?.status==='conflict'?'scheduleConflict':result?.departureInstant?'scheduleMissing':'scheduleSet');
  output.innerHTML=`${snapshot?.historical?`<p class="schedule-history" data-schedule-history>${icon('info')}${escape(t('scheduleHistory'))}</p>`:''}<p class="schedule-clock">${escape(t('scheduleZoneScope'))} <b>${escape(t(zoneKeys[settings.timeZone]))}</b> · ${escape(settings.timeZone)}</p><div class="schedule-totals">${result?.status==='estimated'?`<span>${icon('pin')}<span>${escape(t('scheduleArrival'))}<strong data-schedule-arrival>${escape(timeLabel(result.destinationInstant))}</strong></span></span><span>${icon('clock')}<span>${escape(t('scheduleElapsed'))}<strong data-schedule-elapsed>${escape(duration(result.elapsedSeconds))}</strong></span></span>`:''}${result?.drivingSeconds!==null&&result?.drivingSeconds!==undefined?`<span>${icon('car')}<span>${escape(t('scheduleDriving'))}<strong>${escape(duration(result.drivingSeconds))}</strong></span></span>`:''}</div>${(result?.issues??['source-unknown']).filter(code=>!result?.rows.some(row=>row.issues.includes(code))).map(warning).join('')}<p class="schedule-scope">${escape(t('scheduleScope'))}</p>`;
  for(const [index,stop]of stops().entries()){
   const row=result?.rows.find(item=>item.stopId===stop.id),target=q(`[data-schedule-stop-time="${index}"]`);
   const timing=settings.stops.find(value=>value.stopId===stop.id),activity=Object.hasOwn(timing??{},'activitySeconds')?`<span class="schedule-clock" data-schedule-activity>${icon('fuel')}${escape(t('scheduleActivity'))} · <b>${escape(timing.activitySeconds===null?t('scheduleUnknown'):String(Math.ceil(timing.activitySeconds/60))+' '+t('scheduleMinutes'))}</b></span>`:'';
   const waiting=row?.waitingSeconds>0?`<span class="schedule-clock" data-schedule-wait>${icon('clock')}${escape(t('scheduleArrivalWait'))} · <b>${Math.ceil(row.waitingSeconds/60)} ${escape(t('scheduleMinutes'))}</b></span>`:'';
   if(target)target.innerHTML=`${activity}<span>${escape(t('scheduleArrive'))} <b>${escape(timeLabel(row?.arrivalInstant))}</b></span>${waiting}<span>${escape(t('scheduleLeave'))} <b>${escape(timeLabel(row?.departureInstant))}</b></span>${[...(row?.issues??[]).filter(code=>!inputIssues.has(stop.id)||!['break-missing','next-departure-missing'].includes(code)),...(inputIssues.has(stop.id)?[inputIssues.get(stop.id)]:[])].map(warning).join('')}`;
  }
 }
 function render(){
  current();container.hidden=!snapshot;if(!snapshot){meals?.setContext(null);onAssessmentChange();return;}
  const list=stops();for(const id of inputIssues.keys())if(!list.some(stop=>stop.id===id))inputIssues.delete(id);const nextSignature=JSON.stringify([getLanguage(),list.map(stop=>[stop.id,stop.kind,stop.point.label])]);
  if(signature!==nextSignature||!q('[data-schedule-panel]')){
   const open=q('[data-schedule-panel]')?.open??false;signature=nextSignature;
   container.innerHTML=`<details class="trip-schedule" data-schedule-panel ${open?'open':''}><summary>${icon('clock')}<span>${escape(t('scheduleTitle'))}<small data-schedule-summary></small></span>${icon('chevron')}</summary><div class="schedule-body"><div class="schedule-start"><label for="schedule-date">${escape(t('scheduleDeparture'))}<input id="schedule-date" data-schedule-date type="date" value="${escape(getDepartureDate())}"></label><label for="schedule-time">${escape(t('scheduleTime'))}<input id="schedule-time" data-schedule-time type="time" step="60" value="${escape(settings.departureTime)}"></label></div><label class="schedule-zone" for="schedule-zone">${escape(t('scheduleZone'))}<select id="schedule-zone" data-schedule-zone>${Object.entries(zoneKeys).map(([zone,key])=>`<option value="${zone}" ${settings.timeZone===zone?'selected':''}>${escape(t(key))} · ${escape(zone)}</option>`).join('')}</select></label><div data-schedule-results aria-live="polite"></div><ol class="schedule-stops">${list.map((stop,index)=>{const row=settings.stops.find(item=>item.stopId===stop.id);return `<li data-schedule-stop="${index}"><div class="schedule-place">${icon(stop.kind==='stay'?'bed':'coffee')}<strong>${escape(stop.point.label)}</strong></div><div class="schedule-stop-times" data-schedule-stop-time="${index}"></div>${stop.kind==='stay'?`<label for="schedule-stop-${index}">${escape(t('scheduleNext'))}<input id="schedule-stop-${index}" data-schedule-next="${index}" type="datetime-local" step="60" min="2020-01-01T00:00" max="2100-12-31T23:59" value="${escape(row.nextDepartureLocal)}"></label>`:`<label for="schedule-stop-${index}">${escape(t('scheduleBreak'))}<input id="schedule-stop-${index}" data-schedule-break="${index}" type="text" inputmode="numeric" pattern="[0-9]{1,4}" maxlength="4" autocomplete="off" value="${row.breakMinutes??''}"></label>`}</li>`;}).join('')}</ol><button type="button" class="schedule-clear" data-schedule-clear>${icon('close')}${escape(t('scheduleClear'))}</button></div></details>`;
  }
  renderResult();
 }
 function input(event){
  const target=event.target;if(!(target instanceof HTMLInputElement||target instanceof HTMLSelectElement))return;
  current();
  const before=JSON.stringify([getDepartureDate(),settings,[...inputIssues]]);
  if(target.hasAttribute('data-schedule-date')){if(target.value!==getDepartureDate())onDepartureDate(target.value);}
  else if(target.hasAttribute('data-schedule-time'))settings.departureTime=target.value||null;
  else if(target.hasAttribute('data-schedule-zone'))settings.timeZone=target.value;
  else if(target.hasAttribute('data-schedule-break')||target.hasAttribute('data-schedule-next')){
   const index=Number(target.dataset.scheduleBreak??target.dataset.scheduleNext),stop=stops()[index],row=settings.stops.find(item=>item.stopId===stop?.id);if(!row)return;
   inputIssues.delete(stop.id);
   if(target.hasAttribute('data-schedule-break')){const raw=target.value.trim(),value=/^[0-9]{1,4}$/.test(raw)?Number(raw):null;row.breakMinutes=value!==null&&value<=1440?value:null;if(raw&&row.breakMinutes===null)inputIssues.set(stop.id,'break-invalid');}
   else {row.nextDepartureLocal=target.value||null;try{normalizeTripSchedule(settings,stops());}catch{row.nextDepartureLocal=null;inputIssues.set(stop.id,'local-time-invalid');}}
  }
  // The blur change event often repeats the preceding input event. Replacing
  // meal actions here would detach the button between pointerdown and click.
  if(before===JSON.stringify([getDepartureDate(),settings,[...inputIssues]]))return;
  if(onDraftInput){clearAssessedJourney();const output=q('[data-schedule-results]');if(output)output.hidden=true;notify(true);}else{renderResult();notify();}
 }
 container.addEventListener('input',input);container.addEventListener('change',input);
 const offline=()=>{clearAssessedJourney();renderResult();};globalThis.addEventListener?.('offline',offline);
 container.addEventListener('click',event=>{const button=event.target instanceof Element?event.target.closest('[data-schedule-clear]'):null;if(!button)return;settings=emptyTripSchedule(stops());inputIssues.clear();signature='';render();notify();q('[data-schedule-time]')?.focus();});
 return {
  revokeContext(){clearAssessedJourney();const output=q('[data-schedule-results]');if(output)output.hidden=true;},
  setDraftSettings(value){inputIssues.clear();try{settings=normalizeTripSchedule(value,stops());}catch{settings=emptyTripSchedule(stops());}signature='';clearAssessedJourney();notify(true);},
  prepareAssessedJourney:prepareJourney,installPreparedJourney,setAssessedJourney,clearAssessedJourney,
  /** Detached presentation only; historical/offline roads never regain current clocks. */
  getTimelineAssessment(){
   if(!online()||!freshMemoryRoad(snapshot,stops()))return null;
   const retained=assessedTimetable();
   return {timetable:structuredClone(retained??assessment()),provenance:retained?'assessed':'declared',expiresAt:retained?assessedJourney.expiry:Math.min(Date.parse(snapshot.result.quoteExpiresAt),Date.parse(snapshot.result.fetchedAt)+900000)};
  },
  getMeals(){current();return structuredClone(mealNotes);},
  setMeals(value){try{mealNotes=value===undefined?emptyTripMeals():normalizeTripMeals(value,stops());}catch{mealNotes=emptyTripMeals();}render();},
  /** Called before the stop controller publishes this exact new break. Validate
   * both sidecars before changing either; publication performs the rendering. */
  prepareMealBreak(stop,nextStops,declaration){
   const intent=normalizeMealIntent(declaration?.intent),minutes=declaration?.durationMinutes;
   if(!Number.isInteger(minutes)||minutes<15||minutes>180||!nextStops.some(row=>row.id===stop?.id&&row.kind==='break'&&JSON.stringify(row.point)===JSON.stringify(stop.point)))throw new TypeError('Invalid meal pause.');
   const nextSettings=scheduleForStops(current(),nextStops),nextMeals=addTripMeal(mealsForStops(mealNotes,nextStops),nextStops,stop.id,intent);
   nextSettings.stops.find(row=>row.stopId===stop.id).breakMinutes=minutes;
   settings=normalizeTripSchedule(nextSettings,nextStops);mealNotes=nextMeals;inputIssues.delete(stop.id);signature='';
  },
  getMealPreferences(){return meals?.getPreferences()??null;},
  setMealPreferences(value){const normalized=normalizeMealPreferences(value);meals?.setPreferences(normalized);},
  restoreMealPreferences(value){return meals?.restorePreferences(value)??{status:'review',preferences:null};},
  requiresMealPreferencesReview(){return meals?.requiresReview()??false;},
  getSettings(){return structuredClone(current());},
  setSettings(value){inputIssues.clear();try{settings=normalizeTripSchedule(value,stops());}catch{settings=emptyTripSchedule(stops());}signature='';render();notify();},
  setSnapshot(value){snapshot=value;render();},render,
  reset(){settings=emptyTripSchedule(stops());mealNotes=emptyTripMeals();inputIssues.clear();signature='';meals?.reset();render();notify();},
  destroy(){clearAssessedJourney();globalThis.removeEventListener?.('offline',offline);meals?.destroy();},
 };
}
