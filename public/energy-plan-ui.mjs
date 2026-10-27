import {icon} from './icons.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {normalizeTripSchedule} from './trip-schedule.mjs';
import {evEnergyMessages} from './ev-energy-i18n.mjs';
import {retainEvEnergyResults,evEnergyOptions,evEnergySourceKey,selectEvEnergySource,evEnergySourceMatches,evEnergyDraftExpiry,evEnergySessionInventory,projectEvEnergySelection} from './ev-energy.mjs';
import {fuelEnergyMessages} from './fuel-energy-i18n.mjs';
import {retainFuelEnergyResults,fuelEnergyOptions,fuelEnergySourceKey,selectFuelEnergySource,fuelEnergySourceMatches,fuelEnergyDraftExpiry,projectFuelEnergySelection} from './fuel-energy.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const profileFields=['capacity','initial','reserve','consumption','minimum','timeValue','maxExtra','inventoryPrice','priorContinuous','priorDaily','minimumBreak','minimumOvernight'];
const blankWindow=()=>({required:false,earliest:'',latest:'',allowWait:false,open:false});
const emptyDraft=()=>({capacity:'',initial:'',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',joint:false,priorContinuous:'',priorDaily:'',minimumBreak:'15',minimumOvernight:'480',destinationWindow:blankWindow(),stops:[]});
const blankStop=id=>({id,pause:'',rest:'',cost:'',required:false,offers:[],window:blankWindow()});
const issueKeys={'unknown-costs':'energyUnknownCosts','unequal-terminal-inventory':'energyUnequal','inventory-value-missing':'energyValueMissing','search-limit':'energySearchLimit','no-feasible':'energyNoFeasible','cash-budget-exceeded':'energyBudgetExceeded','cash-budget-unverified':'energyBudgetUnverified'};

/** Exact decimal projection; exponent notation and excess precision never become an assumption. */
export function parseEnergyDecimal(raw,places=3,max=1000000000){
 if(typeof raw!=='string'||![0,2,3].includes(places)||!Number.isSafeInteger(max)||max<0)return null;
 const value=raw.trim(),pattern=places?new RegExp(`^\\d{1,10}(?:[.,]\\d{1,${places}})?$`):/^\d{1,10}$/;
 if(!pattern.test(value))return null;
 const [whole,fraction='']=value.replace(',','.').split('.'),scaled=BigInt(whole)*10n**BigInt(places)+BigInt(fraction.padEnd(places,'0')||'0');
 return scaled<=BigInt(max)?Number(scaled):null;
}
function sourceContext(snapshot,kind,stops,{now=Date.now()}={}){
 if(!snapshot||snapshot.historical||snapshot.result?.dataMode!=='provider-reference'||!['petrol','diesel','ev'].includes(kind))return null;
 let normalized;try{normalized=normalizeTripStops(stops);}catch{return null;}
 const result=snapshot.result,routes=result.routes;
 if(typeof result.quoteToken!=='string'||!result.quoteToken||result.quoteToken.length>1000||!Array.isArray(routes)||!routes.length||routes.length>3||routes.some(route=>typeof route.id!=='string'||!route.id||route.id.length>100)||new Set(routes.map(route=>route.id)).size!==routes.length||JSON.stringify(result.waypoints??[])!==JSON.stringify(tripWaypointPoints(normalized)))return null;
 const expiry=Date.parse(result.quoteExpiresAt??'');if(Number.isFinite(expiry)&&expiry<=now)return null;
 return {quoteToken:result.quoteToken,routeIds:routes.map(route=>route.id),stops:normalized};
}

/** Pure request projection for the source-bound endpoint; all transactions are user declarations. */
export function energyRequestFromDraft(snapshot,kind,stops,draft,{now=Date.now(),maxCashCostCents=undefined}={}){
 const context=sourceContext(snapshot,kind,stops,{now});if(!context)throw Object.assign(new TypeError('source'),{fields:[]});
 const errors=[],fuelPrices=[],evSessions=[],evVehicles=new Set();let invalidFuel=false,invalidEv=false;
 const cashCapActive=maxCashCostCents!==null&&maxCashCostCents!==undefined;
 if(cashCapActive&&(!Number.isSafeInteger(maxCashCostCents)||maxCashCostCents<0||maxCashCostCents>1000000000))errors.push('tripBudget');
 const number=(raw,places,max,path,optional=false)=>{
  if(optional&&typeof raw==='string'&&!raw.trim())return null;
  const value=parseEnergyDecimal(raw,places,max);if(value===null)errors.push(path);return value;
 };
 const capacity=number(draft.capacity,3,1000000000,'capacity'),initial=number(draft.initial,3,1000000000,'initial'),reserve=number(draft.reserve,3,1000000000,'reserve'),consumption=number(draft.consumption,3,2000000,'consumption'),minimum=number(draft.minimum,3,1000000000,'minimum');
 if(capacity===0)errors.push('capacity');if(consumption===0)errors.push('consumption');
 for(const [key,value]of Object.entries({initial,reserve,minimum}))if(value!==null&&capacity!==null&&value>capacity)errors.push(key);
 const valueOfTimeCentsPerHour=number(draft.timeValue,2,10000000,'timeValue'),maxExtraMinutes=number(draft.maxExtra,0,525600,'maxExtra',true);
 if(!['equal-inventory','explicit-inventory-value'].includes(draft.mode))errors.push('mode');
 const inventoryPrice=draft.mode==='explicit-inventory-value'?number(draft.inventoryPrice,3,100000,'inventoryPrice'):null;
 const projected=context.stops.map((stop,index)=>{
  const row=draft.stops.find(item=>item.id===stop.id),prefix=`stop.${index}`;
  if(!row){errors.push(`${prefix}.pause`);return null;}
  const basePause=number(row.pause,0,525600,`${prefix}.pause`),service=stop.kind==='break'&&Object.hasOwn(row,'service')?number(row.service,0,525600,`${prefix}.service`):0,pause=basePause===null||service===null?null:basePause+service,cost=number(row.cost,2,1000000000,`${prefix}.cost`,true);if(pause!==null&&pause>525600)errors.push(`${prefix}.service`);
  if(typeof row.required!=='boolean')errors.push(`${prefix}.required`);
  if(!Array.isArray(row.offers)||row.offers.length>32){errors.push(`${prefix}.offers`);return null;}
  const energyOffers=row.offers.map((offer,offerIndex)=>{
   const key=`${prefix}.offer.${offerIndex}`,quantity=number(offer.quantity,3,capacity??1000000000,`${key}.quantity`),from=kind==='ev'?number(offer.from,3,capacity??1000000000,`${key}.from`):null,duration=number(offer.duration,0,525600,`${key}.duration`),price=['reported','ev-session'].includes(offer.sourceMode)?null:number(offer.price,2,1000000000,`${key}.price`,true);
   if(offer.sourceMode==='reported'){const extra=number(offer.extraCost,2,1000000000,`${key}.extraCost`,true);if(offer.compatible!==true)errors.push(`${key}.compatible`);if(!fuelEnergySourceMatches(offer.fuelSource,stop,kind,{now})){invalidFuel=true;errors.push(`${key}.sourceChoice`);}else if(offer.compatible===true)fuelPrices.push(projectFuelEnergySelection(stop,offer,kind,extra,{now}));}
   if(offer.sourceMode==='ev-session'){
    const extra=number(offer.extraCost,2,1000000000,`${key}.extraCost`,true);
    if(offer.compatible!==true)errors.push(`${key}.compatible`);if(offer.eligible!==true)errors.push(`${key}.eligible`);
    if(!evEnergySourceMatches(offer.evSource,stop,kind,{now})){invalidEv=true;errors.push(`${key}.sourceChoice`);}else{
     const inventory=evEnergySessionInventory(offer.evSource,capacity);
     if(!inventory){errors.push('capacity');errors.push(`${key}.quantity`);}else{if(from!==inventory.fromMilliUnits)errors.push(`${key}.from`);if(quantity!==inventory.purchaseMilliUnits)errors.push(`${key}.quantity`);}
     if(duration===null||duration*60!==offer.evSource.durationSeconds)errors.push(`${key}.duration`);
     evVehicles.add(offer.evSource.vehicleId);if(evVehicles.size>1){invalidEv=true;errors.push(`${key}.sourceChoice`);}
     if(offer.compatible===true&&offer.eligible===true)evSessions.push(projectEvEnergySelection(stop,offer,kind,extra,{now}));
    }
   }
   if(quantity===0)errors.push(`${key}.quantity`);
   if(from!==null&&quantity!==null&&capacity!==null&&from+quantity>capacity)errors.push(`${key}.quantity`);
   return {id:offer.id,purchaseMilliUnits:quantity,fromMilliUnits:from,durationSeconds:duration===null?null:duration*60,costCents:price,unknownComponents:[]};
  });
  return {id:stop.id,point:{label:stop.point.label,coordinates:[...stop.point.coordinates]},elapsedSeconds:pause===null?null:pause*60,costs:[{id:'other-stop',cents:cost}],energyRequired:row.required,energyOffers};
 });
 if(errors.length)throw Object.assign(new TypeError(invalidFuel?'fuel-source':invalidEv?'ev-source':'assumptions'),{fields:[...new Set(errors)]});
 return {...(fuelPrices.length?{fuelPrices}:{}),...(evSessions.length?{evSessions}:{}),quoteToken:context.quoteToken,routeIds:context.routeIds,vehicle:{kind,capacityMilliUnits:capacity,initialMilliUnits:initial,reserveMilliUnits:reserve,consumptionMilliUnitsPer100Km:consumption},stops:projected,terminal:{minimumMilliUnits:minimum,comparisonMode:draft.mode,inventoryPriceMilliEurosPerUnit:inventoryPrice},ranking:{valueOfTimeCentsPerHour,maxExtraSeconds:maxExtraMinutes===null?null:maxExtraMinutes*60,...(cashCapActive?{maxCashCostCents}:{})}};
}

/** Incomplete whole-trip costs can disprove a cap, never establish that it is met. */
export function energyBudgetResponseCurrent(response,maxCashCostCents){
 if(maxCashCostCents===null||maxCashCostCents===undefined)return true;
 if(!Number.isSafeInteger(maxCashCostCents)||maxCashCostCents<0||maxCashCostCents>1000000000)return false;
 const budget=response?.budget,plans=response?.plans;
 if(!budget||budget.maxCashCostCents!==maxCashCostCents||budget.scope!=='whole-trip-cash'||!Array.isArray(plans)||response.recommendedPlanId!==null||response.cheapestPlanId!==null||response.completeComparable!==false)return false;
 if(Object.hasOwn(response,'totalTripCostCents')&&response.totalTripCostCents!==null)return false;
 if(plans.some(plan=>!plan||!Number.isSafeInteger(plan.knownSubtotalCents)||plan.knownSubtotalCents<0||plan.totalTripCostCents!==null||plan.eligible!==false||plan.budgetStatus!==(plan.knownSubtotalCents>maxCashCostCents?'exceeded':'unverified')))return false;
 const status=plans.length>0&&response.search?.exhaustive!==false&&plans.every(plan=>plan.budgetStatus==='exceeded')?'exceeded':'unverified';
 return budget.status===status&&response.recommendationBasis==='cash-budget-'+status;
}

/** Local minute inputs remain in the selected trip zone; only the server resolves instants. */
export function arrivalWindowsFromDraft(stops,draft){
 const errors=[];
 const project=(value,path)=>{
  const window=value??blankWindow();
  if(typeof window.required!=='boolean')errors.push(`${path}.required`);
  if(typeof window.allowWait!=='boolean')errors.push(`${path}.allowWait`);
  const local=(raw,key)=>{if(raw===null||raw==='')return null;if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)||raw.slice(0,4)<'2020'||raw.slice(0,4)>'2100'){errors.push(`${path}.${key}`);return null;}const time=Date.parse(`${raw}:00Z`);if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,16)!==raw){errors.push(`${path}.${key}`);return null;}return raw;};
  if(window.required!==true)return {required:false,earliestLocal:null,latestLocal:null,allowWait:false};
  return {required:true,earliestLocal:local(window.earliest,'earliest'),latestLocal:local(window.latest,'latest'),allowWait:window.allowWait};
 };
 const rows=normalizeTripStops(stops).map((stop,index)=>({stopId:stop.id,...project(draft.stops.find(row=>row.id===stop.id)?.window,`stop.${index}.window`)})),destination=project(draft.destinationWindow,'destinationWindow');
 if(errors.length)throw Object.assign(new TypeError('assumptions'),{fields:[...new Set(errors)]});
 return {version:1,stops:rows,destination};
}

/** Primary timetable activity is known only when the joint draft declares one
 * required transaction. Rest remains owned by the schedule and joint rules. */
export function declaredJourneyActivity(draft,stops){
 if(draft?.joint!==true)return [];
 let list;try{list=normalizeTripStops(stops);}catch{return [];}
 return list.map(stop=>{
  const rows=Array.isArray(draft.stops)?draft.stops.filter(row=>row?.id===stop.id):[],row=rows.length===1?rows[0]:null;
  const unknown=()=>({stopId:stop.id,seconds:null});
  if(!row||row.pointIdentity!==JSON.stringify(stop.point)||row.stopKind!==stop.kind||typeof row.required!=='boolean'||!Array.isArray(row.offers))return unknown();
  const activityMinutes=stop.kind==='break'?(Object.hasOwn(row,'service')?parseEnergyDecimal(row.service,0,525600):0):parseEnergyDecimal(row.pause,0,525600);
  if(activityMinutes===null)return unknown();
  let purchaseMinutes=0;
  if(row.offers.length){
   if(row.required!==true||row.offers.length!==1)return unknown();
   purchaseMinutes=parseEnergyDecimal(row.offers[0]?.duration,0,525600);
   if(purchaseMinutes===null)return unknown();
  }else if(row.required)return unknown();
  const seconds=(activityMinutes+purchaseMinutes)*60;
  return seconds<=31536000?{stopId:stop.id,seconds}:unknown();
 });
}

/** Joint break rest belongs to the schedule, so energy activity uses zero base
 * pause for those breaks. This projection never changes the user's draft. */
export function energyDraftForJourney(stops,draft){
 return {...draft,stops:draft.stops.map(row=>({...row,pause:stops.find(stop=>stop.id===row.id)?.kind==='break'?'0':row.pause}))};
}

/** Joint projection shares the existing schedule; no pause, departure or quote is copied into a draft. */
export function journeyRequestFromDraft(snapshot,kind,stops,draft,planningContext,{now=Date.now()}={}){
 const list=normalizeTripStops(stops),errors=[];
 let contextStops,schedule;
 try{contextStops=normalizeTripStops(planningContext?.stops);schedule=normalizeTripSchedule(planningContext?.schedule,contextStops);}catch{throw Object.assign(new TypeError('timing'),{fields:[]});}
 if(JSON.stringify(contextStops)!==JSON.stringify(list))throw Object.assign(new TypeError('timing'),{fields:[]});
 const minutes=(raw,path,max=525600)=>{const value=parseEnergyDecimal(raw,0,max);if(value===null)errors.push(path);return value===null?null:value*60;};
 const initialContinuousDrivingSeconds=minutes(draft.priorContinuous,'priorContinuous'),initialDailyDrivingSeconds=minutes(draft.priorDaily,'priorDaily');
 if(initialContinuousDrivingSeconds!==null&&initialDailyDrivingSeconds!==null&&initialContinuousDrivingSeconds>initialDailyDrivingSeconds)errors.push('priorContinuous');
 const minimumBreakSeconds=minutes(draft.minimumBreak,'minimumBreak',1440),minimumOvernightRestSeconds=minutes(draft.minimumOvernight,'minimumOvernight',1440);
 if(minimumBreakSeconds===0)errors.push('minimumBreak');if(minimumOvernightRestSeconds===0)errors.push('minimumOvernight');
 const preferences=planningContext.preferences??{},continuous=preferences.maxContinuousDrivingMinutes,daily=preferences.maxDailyDrivingHours;
 if(![90,120,150].includes(continuous)||!Number.isFinite(daily)||daily<4||daily>9||daily*2!==Math.round(daily*2))throw Object.assign(new TypeError('timing'),{fields:[]});
 const restSeconds=list.map((stop,index)=>({stopId:stop.id,seconds:stop.kind==='break'?(schedule.stops[index].breakMinutes===null?null:schedule.stops[index].breakMinutes*60):minutes(draft.stops.find(row=>row.id===stop.id)?.rest,`stop.${index}.rest`)}));
 if(errors.length)throw Object.assign(new TypeError('assumptions'),{fields:[...new Set(errors)]});
 const energyDraft=energyDraftForJourney(list,draft);
 const energy=energyRequestFromDraft(snapshot,kind,list,energyDraft,{now,maxCashCostCents:preferences.totalBudgetCents});
 return {energy,context:{departureDate:planningContext.departureDate||null,schedule,party:planningContext.party??null,stops:contextStops,rules:{maxContinuousDrivingSeconds:continuous*60,maxDailyDrivingSeconds:daily*3600,minimumBreakSeconds,minimumOvernightRestSeconds},initialContinuousDrivingSeconds,initialDailyDrivingSeconds,restSeconds,arrivalWindows:arrivalWindowsFromDraft(list,draft)}};
}

/** In-memory finite transaction assumptions. Only the explicit assess button sends a request. */
export function createEnergyPlanner({container,t,getLanguage,getKind,getStops,getPlanningContext=()=>null,onEditTiming=()=>{},onFeedback=message=>{},onContextChange=()=>{},onDraftInput=onContextChange}){
 let snapshot=null,draft=emptyDraft(),kind=getKind(),identity='',renderIdentity='',result=null,status='',controller=null,generation=0,destroyed=false,fuelRecords=[],fuelExpiryTimer=null,evRecords=[],evExpiryTimer=null,visible=3,offerSequence=0,preserveOpen=false,expiryTimer=null,pointSequence=0,destinationIdentity='',destinationVersion=0;
 let projectionDepth=0,sourceAvailable=false;
 const deferredDraftFeedback=onDraftInput!==onContextChange;
 const ft=key=>fuelEnergyMessages[getLanguage()==='fr'?'fr':'en'][key];
 const et=key=>evEnergyMessages[getLanguage()==='fr'?'fr':'en'][key];
 const q=selector=>container.querySelector(selector),unit=()=>t(kind==='ev'?'energyKwh':'energyLitres');
 const stops=()=>{try{return normalizeTripStops(getStops());}catch{return [];}};
 const money=cents=>new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:'EUR'}).format(cents/100);
 const energy=value=>`${new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:3}).format(value/1000)} ${unit()}`;
 const duration=seconds=>{const minutes=Math.ceil(seconds/60);return `${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,'0')}`;};
 function syncStops(){const list=stops();draft.stops=list.map(stop=>{const row=draft.stops.find(item=>item.id===stop.id),pointIdentity=JSON.stringify(stop.point);if(!row||row.pointIdentity!==pointIdentity)return {...blankStop(stop.id),pointIdentity,pointVersion:++pointSequence,stopKind:stop.kind};return row.stopKind===stop.kind?row:{...row,stopKind:stop.kind,pause:'',rest:'',window:blankWindow()};});return list;}
 // Planning callbacks can read this draft while its replacement DOM is being built.
 // The old controls must not overwrite an explicit source switch or draft restore.
 function captureField(input){
  const path=input.dataset.energyPath;
  const assign=(owner,key,value)=>{const changed=owner[key]!==value;owner[key]=value;return changed;};
  if(path==='joint')return assign(draft,'joint',/** @type {HTMLInputElement} */(input).checked);
  if(path.startsWith('destinationWindow.')){
   if(input.closest('[data-energy-window]')?.getAttribute('data-energy-window-version')!==String(destinationVersion))return false;
   const key=path.split('.')[1];return assign(draft.destinationWindow,key,['required','allowWait'].includes(key)?/** @type {HTMLInputElement} */(input).checked:input.value);
  }
  if(profileFields.includes(path)||path==='mode')return assign(draft,path,input.value);
  const parts=path.split('.'),node=input.closest('[data-energy-stop-id]'),row=draft.stops.find(item=>item.id===node?.getAttribute('data-energy-stop-id'));
  if(!row||String(row.pointVersion)!==node?.getAttribute('data-energy-stop-version'))return false;
  if(['pause','rest','window'].includes(parts[2])&&row.stopKind!==node?.getAttribute('data-energy-stop-kind'))return false;
  if(parts[2]==='window')return assign(row.window,parts[3],['required','allowWait'].includes(parts[3])?/** @type {HTMLInputElement} */(input).checked:input.value);
  if(parts[2]==='offer'){
   const offer=row.offers.find(item=>item.id===input.closest('[data-energy-offer]')?.getAttribute('data-energy-offer'));
   return offer?assign(offer,parts[4],['compatible','eligible'].includes(parts[4])?/** @type {HTMLInputElement} */(input).checked:input.value):false;
  }
  return assign(row,parts[2],parts[2]==='required'?/** @type {HTMLInputElement} */(input).checked:input.value);
 }
 function capture(){
  if(projectionDepth)return;
  for(const panel of container.querySelectorAll('[data-energy-window]')){
   const key=panel.getAttribute('data-energy-window'),row=draft.stops.find(item=>`stop:${item.id}`===key);
   if(key==='destination'&&panel.getAttribute('data-energy-window-version')===String(destinationVersion))draft.destinationWindow.open=/** @type {HTMLDetailsElement} */(panel).open;
   else if(row&&panel.getAttribute('data-energy-window-version')===String(row.pointVersion)&&panel.getAttribute('data-energy-window-kind')===row.stopKind)row.window.open=/** @type {HTMLDetailsElement} */(panel).open;
  }
  for(const field of container.querySelectorAll('[data-energy-path]'))captureField(/** @type {HTMLInputElement|HTMLSelectElement} */(field));
 }
 // Revocation must not project source geometry or replace the edited controls.
 function clearOutput(){
  const output=q('[data-energy-results]'),statusNode=q('[data-energy-status]'),summary=q('[data-energy-summary]'),cancel=q('[data-energy-cancel]'),compare=q('[data-energy-compare]');
  output?.replaceChildren();if(statusNode)statusNode.textContent=status?t(status):'';if(summary)summary.textContent=t('energySet');if(cancel)cancel.hidden=true;
  // The explicit handler still validates the current source before sending.
  if(compare)compare.disabled=!sourceAvailable||kind!==getKind();
 }

 function rejectStaleKind(){if(kind===getKind())return false;invalidate('energyResetUnits');clearOutput();return true;}
 function invalidate(nextStatus=''){generation++;controller?.abort();controller=null;result=null;visible=3;status=nextStatus;}
 function field(path,label,value,{optional=false,places=3}={}){const id=`${container.id||'energy'}-${path.replace(/\./g,'-')}`;return `<label for="${escape(id)}">${escape(label)}<input id="${escape(id)}" data-energy-path="${escape(path)}" type="text" inputmode="${places?'decimal':'numeric'}" autocomplete="off" maxlength="16" ${optional?`placeholder="${escape(t('energyOptional'))}"`:''} value="${escape(value)}"></label>`;}
 function stopMarkup(stop,index){const row=draft.stops[index],prefix=`stop.${index}`;return `<li class="energy-stop" data-energy-stop="${index}" data-energy-stop-id="${escape(stop.id)}" data-energy-stop-kind="${escape(stop.kind)}" data-energy-stop-version="${row.pointVersion}"><div class="energy-place">${icon(stop.kind==='stay'?'bed':'pin')}<strong>${escape(stop.point.label)}</strong></div><div class="energy-grid">${draft.joint&&stop.kind==='break'?`<p class="energy-note energy-wide">${escape(t('energyInheritedPause'))} · ${escape(getPlanningContext()?.schedule?.stops?.find(item=>item.stopId===stop.id)?.breakMinutes??t('energyTimeUnknown'))} ${escape(t('energyMinutes'))}</p>`:field(`${prefix}.pause`,t(draft.joint?'energyActivity':'energyPause'),row.pause,{places:0})}${stop.kind==='break'&&Object.hasOwn(row,'service')?field(`${prefix}.service`,et('preparation'),row.service,{places:0}):''}${draft.joint&&stop.kind==='stay'?field(`${prefix}.rest`,t('energyStayRest'),row.rest,{places:0}):''}${field(`${prefix}.cost`,t('energyStopCost'),row.cost,{optional:true,places:2})}</div><p class="energy-note">${escape(t(draft.joint?'energySeparateRest':'energyPauseNote'))} ${escape(t('energyUnknownHint'))}</p>${draft.joint?windowMarkup(`${prefix}.window`,row.window,`stop:${stop.id}`,row.pointVersion,stop.kind):''}<label class="energy-required"><input type="checkbox" data-energy-path="${prefix}.required" ${row.required?'checked':''}><span>${escape(t('energyRequired'))}</span></label><div class="energy-options">${row.offers.map((offer,offerIndex)=>{const key=`${prefix}.offer.${offerIndex}`;return `<section class="energy-offer" data-energy-offer="${escape(offer.id)}"><div class="energy-offer-head"><strong>${escape(t('energyOption'))} ${offerIndex+1}</strong><button type="button" class="energy-button" data-energy-remove="${index}:${offerIndex}" aria-label="${escape(t('energyRemove'))} ${offerIndex+1}">${icon('close')}</button></div><div class="energy-grid">${field(`${key}.quantity`,`${t('energyQuantity')} · ${unit()}`,offer.quantity)}${kind==='ev'?field(`${key}.from`,`${t('energyFrom')} · ${unit()}`,offer.from):''}${['reported','ev-session'].includes(offer.sourceMode)?field(`${key}.extraCost`,offer.sourceMode==='ev-session'?et('extra'):ft('extra'),offer.extraCost??'',{optional:true,places:2}):field(`${key}.price`,t('energyTransaction'),offer.price,{optional:true,places:2})}${field(`${key}.duration`,t('energyDuration'),offer.duration,{places:0})}</div>${kind==='ev'?evMarkup(stop,offer,key):fuelMarkup(stop,offer,key)}</section>`;}).join('')}</div><button type="button" class="energy-button" data-energy-add="${index}" ${row.offers.length>=32?'disabled':''}>${icon(kind==='ev'?'bolt':'fuel')}${escape(t('energyAdd'))}</button></li>`;}
 function fuelMarkup(stop,offer,key){
  if(kind==='ev')return '';
  const available=fuelEnergyOptions(fuelRecords,stop,kind),reported=offer.sourceMode==='reported',valid=reported&&fuelEnergySourceMatches(offer.fuelSource,stop,kind),selected=reported?fuelEnergySourceKey(offer.fuelSource??{fuelToken:'',stationId:'',fuel:''}):'manual';
  const options=reported&&valid&&!available.some(row=>fuelEnergySourceKey(row)===selected)?[offer.fuelSource,...available]:available;
  const rate=source=>`${source.fuel} · ${new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{minimumFractionDigits:3,maximumFractionDigits:3}).format(source.priceMilliEurosPerLitre/1000)} ${ft('perLitre')}`;
  const labelId=`${container.id}-${key.replace(/\./g,'-')}-source`;
  return `<label for="${escape(labelId)}">${escape(ft('source'))}<select id="${escape(labelId)}" data-energy-path="${escape(key)}.sourceChoice" data-energy-fuel-select><option value="manual" ${!reported?'selected':''}>${escape(ft('manual'))}</option>${reported&&!valid?`<option value="unavailable:${escape(selected)}" selected disabled>${escape(ft('unavailable'))}</option>`:''}${options.map(source=>`<option value="${escape(fuelEnergySourceKey(source))}" ${reported&&valid&&fuelEnergySourceKey(source)===selected?'selected':''}>${escape(ft('reported'))} · ${escape(rate(source))}</option>`).join('')}</select></label>${reported?`${valid?`<p class="energy-note" data-energy-fuel-provenance>${escape(rate(offer.fuelSource))} · ${escape(ft('observed'))} ${escape(clockLabel(offer.fuelSource.observedAt))} · <a href="${escape(offer.fuelSource.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escape(ft('sourceName'))}</a></p>`:`<p class="energy-status" data-energy-fuel-unavailable>${escape(ft('unavailable'))}</p>`}<label class="energy-required"><input type="checkbox" data-energy-path="${escape(key)}.compatible" data-energy-fuel-compatible ${offer.compatible===true?'checked':''}><span>${escape(ft('compatibility'))}${offer.fuelSource?.fuel?' · '+escape(offer.fuelSource.fuel):''}</span></label><p class="energy-note">${escape(ft('extraHint'))}</p><p class="energy-note">${escape(ft('scope'))}</p>`:!available.length?`<p class="energy-note">${escape(ft('noSource'))}</p>`:''}`;
 }
 function evMarkup(stop,offer,key){
  const available=evEnergyOptions(evRecords,stop,kind),selectedMode=offer.sourceMode==='ev-session',valid=selectedMode&&evEnergySourceMatches(offer.evSource,stop,kind),selected=selectedMode?evEnergySourceKey(offer.evSource??{}):'manual';
  const options=selectedMode&&valid&&!available.some(row=>evEnergySourceKey(row)===selected)?[offer.evSource,...available]:available;
  const label=source=>`${source.tariffLabel||source.plug} · ${source.powerKw} kW · ${money(source.sessionCents)}`,labelId=`${container.id}-${key.replace(/\./g,'-')}-ev-source`,clock=source=>`${String(Math.floor(source.startTimeMinutes/60)).padStart(2,'0')}:${String(source.startTimeMinutes%60).padStart(2,'0')}`;
  return `<label for="${escape(labelId)}">${escape(et('source'))}<select id="${escape(labelId)}" data-energy-path="${escape(key)}.sourceChoice" data-energy-ev-select><option value="manual" ${!selectedMode?'selected':''}>${escape(et('manual'))}</option>${selectedMode&&!valid?`<option value="unavailable:${escape(selected)}" selected disabled>${escape(et('unavailable'))}</option>`:''}${options.map(source=>`<option value="${escape(evEnergySourceKey(source))}" ${selectedMode&&valid&&evEnergySourceKey(source)===selected?'selected':''}>${escape(et('session'))} · ${escape(label(source))}</option>`).join('')}</select></label>${selectedMode?`${valid?`<p class="energy-note" data-energy-ev-provenance>${escape(label(offer.evSource))} · ${escape(energy(offer.evSource.purchaseMilliUnits))} · ${escape(duration(offer.evSource.durationSeconds))} · ${escape(et('model'))}: ${escape(offer.evSource.vehicleLabel)} · ${escape(et('battery'))} ${offer.evSource.socStart}–${offer.evSource.socEnd}% · ${escape(et('localTime'))} ${clock(offer.evSource)} · <a href="${escape(offer.evSource.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escape(et('sourceName'))}</a></p>`:`<p class="energy-status" data-energy-ev-unavailable>${escape(et('unavailable'))}</p>`}<label class="energy-required"><input type="checkbox" data-energy-path="${escape(key)}.compatible" data-energy-ev-compatible ${offer.compatible===true?'checked':''}><span>${escape(et('compatibility'))}</span></label><label class="energy-required"><input type="checkbox" data-energy-path="${escape(key)}.eligible" data-energy-ev-eligible ${offer.eligible===true?'checked':''}><span>${escape(et('eligibility'))}</span></label><p class="energy-note">${escape(et('extraHint'))}</p><p class="energy-note">${escape(et('quantityHint'))}</p><p class="energy-note">${escape(et('scope'))}</p>`:!available.length?`<p class="energy-note">${escape(et('noSource'))}</p>`:''}`;
 }
 function updateEvValidity(list=stops()){
  clearTimeout(evExpiryTimer);let selectedExpiry=null,invalid=false;
  for(const row of draft.stops){const stop=list.find(item=>item.id===row.id);for(const offer of row.offers){if(offer.sourceMode!=='ev-session')continue;if(!evEnergySourceMatches(offer.evSource,stop,kind))invalid=true;else selectedExpiry=Math.min(selectedExpiry??Infinity,offer.evSource.expiresAt);}}
  if(invalid&&(result||controller||status!=='evUnavailable'))invalidate('evUnavailable');
  const responseExpiry=Date.parse(result?.evSessionExpiresAt??'');if(Number.isFinite(responseExpiry))selectedExpiry=Math.min(selectedExpiry??Infinity,responseExpiry);
  if(selectedExpiry!==null&&selectedExpiry<=Date.now())invalidate('evUnavailable');
  else if(selectedExpiry!==null)evExpiryTimer=setTimeout(()=>{if(destroyed)return;invalidate('evUnavailable');renderIdentity='';render();onContextChange();},Math.min(2147483647,selectedExpiry-Date.now()+1));
  return !invalid;
 }
 function updateFuelValidity(list=stops()){
  clearTimeout(fuelExpiryTimer);let selectedExpiry=null,invalid=false;
  for(const row of draft.stops){const stop=list.find(item=>item.id===row.id);for(const offer of row.offers){if(offer.sourceMode!=='reported')continue;if(!fuelEnergySourceMatches(offer.fuelSource,stop,kind))invalid=true;else selectedExpiry=Math.min(selectedExpiry??Infinity,offer.fuelSource.expiresAt);}}
  if(invalid&&(result||controller||status!=='fuelUnavailable'))invalidate('fuelUnavailable');
  const responseExpiry=Date.parse(result?.fuelPriceExpiresAt??'');if(Number.isFinite(responseExpiry))selectedExpiry=Math.min(selectedExpiry??Infinity,responseExpiry);
  if(selectedExpiry!==null&&selectedExpiry<=Date.now())invalidate('fuelUnavailable');
  else if(selectedExpiry!==null)fuelExpiryTimer=setTimeout(()=>{if(destroyed)return;invalidate('fuelUnavailable');renderIdentity='';render();onContextChange();},Math.min(2147483647,selectedExpiry-Date.now()+1));
  return !invalid;
 }
 function windowMarkup(prefix,window,key,version,stopKind=''){const id=`${container.id}-${prefix.replace(/\./g,'-')}`;return `<details class="energy-window" data-energy-window="${escape(key)}" data-energy-window-version="${version}" data-energy-window-kind="${escape(stopKind)}" ${window.open?'open':''}><summary>${icon('clock')}<span>${escape(t(key==='destination'?'energyDestinationWindow':'energyArrivalWindow'))}<small>${escape(t(window.required?'energyWindowEnforced':'energyOptional'))}</small></span>${icon('chevron')}</summary><div class="energy-window-body"><label class="energy-required"><input type="checkbox" data-energy-path="${prefix}.required" ${window.required?'checked':''}><span>${escape(t('energyWindowRequired'))}</span></label><div data-energy-window-fields ${window.required?'':'hidden'}><p class="energy-note">${escape(t('energyWindowZone'))} · <strong>${escape(getPlanningContext()?.schedule?.timeZone??t('energyTimeUnknown'))}</strong></p><div class="energy-grid">${[['earliest','energyWindowEarliest'],['latest','energyWindowLatest']].map(([field,label])=>`<label for="${escape(id+'-'+field)}">${escape(t(label))}<input id="${escape(id+'-'+field)}" data-energy-path="${prefix}.${field}" type="datetime-local" step="60" min="2020-01-01T00:00" max="2100-12-31T23:59" value="${escape(window[field])}"></label>`).join('')}</div><label class="energy-required"><input type="checkbox" data-energy-path="${prefix}.allowWait" ${window.allowWait?'checked':''}><span>${escape(t('energyWindowWait'))}</span></label></div><p class="energy-note">${escape(t('energyWindowNote'))}</p></div></details>`;}
 function clockLabel(instant){try{return new Intl.DateTimeFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:getPlanningContext()?.schedule?.timeZone??'UTC'}).format(new Date(instant));}catch{return t('energyTimeUnknown');}}
 function constraintMarkup(issues,excluded=new Set()){if(!Array.isArray(issues))return '';const seen=new Set();return issues.map(issue=>typeof issue==='string'?{code:issue}:issue).filter(issue=>{const key=JSON.stringify([issue?.code,issue?.stopId]);if(!issue?.code||excluded.has(issue.code)||seen.has(key))return false;seen.add(key);return true;}).map(issue=>{const label=stops().find(stop=>stop.id===issue.stopId)?.point.label??(/window/.test(issue.code)&&issue.stopId===null?snapshot?.destination?.label??t('energyDestination'):null);return `<p class="energy-status" data-energy-constraint="${escape(issue.code)}">${label?`<strong>${escape(label)}</strong> · `:''}${escape(t(constraintKey(issue.code)))}</p>`;}).join('');}
 function constraintKey(code){if(/window/.test(code))return /before/.test(code)?'energyWindowBefore':/after/.test(code)?'energyWindowAfter':/ambiguous/.test(code)?'energyWindowAmbiguous':/invalid|reversed/.test(code)?'energyWindowInvalid':'energyWindowUnknown';if(/terminal-reserve/.test(code))return 'energyTerminalConflict';if(/energy-reserve/.test(code))return 'energyReserveConflict';if(/energy-capacity/.test(code))return 'energyCapacityConflict';if(/offer-start-energy/.test(code))return 'energyStartConflict';if(/stay-departure-before-completion/.test(code))return 'energyStayCompletion';if(/initial-driving-missing/.test(code))return 'energyPriorRequired';if(/party/.test(code))return /unknown/.test(code)?'energyPartyUnknown':'energyPartyConflict';if(/date/.test(code))return /unknown/.test(code)?'energyDatesUnknown':'energyDateConflict';if(/continuous|daily|driving/.test(code))return 'energyDrivingConflict';if(/rest|break/.test(code))return 'energyRestConflict';if(/departure|time|schedule/.test(code))return 'energyTimingRequired';return 'energyJointReview';}
 function rejectionMarkup(rejections){if(!Array.isArray(rejections))return '';const seen=new Set(),list=stops(),rows=rejections.filter(row=>{const key=JSON.stringify([row.code,row.stopId,row.legIndex]);if(seen.has(key))return false;seen.add(key);return true;});return rows.slice(0,3).map(row=>{const label=list.find(stop=>stop.id===row.stopId)?.point.label??(/window/.test(row.code)&&row.stopId===null?snapshot?.destination?.label??t('energyDestination'):null)??(Number.isInteger(row.legIndex)?[row.legIndex?list[row.legIndex-1]?.point.label:snapshot?.origin?.label,list[row.legIndex]?.point.label??snapshot?.destination?.label].filter(Boolean).join(' → '):'');return `<p class="energy-status" data-energy-rejection="${escape(row.code)}">${label?`<strong>${escape(label)}</strong> · `:''}${escape(t(constraintKey(row.code)))}</p>`;}).join('')+(rows.length>3?`<p class="energy-note">+ ${rows.length-3} ${escape(t('energyMoreReasons'))}</p>`:'');}
 function jointMarkup(){const context=getPlanningContext(),schedule=context?.schedule,prefs=context?.preferences;return `<section class="energy-joint"><label class="energy-required"><input type="checkbox" data-energy-path="joint" ${draft.joint?'checked':''}><span>${escape(t('energyJoint'))}</span></label>${draft.joint?`<p class="energy-note">${escape(context?.departureDate??t('energyTimeUnknown'))} · ${escape(schedule?.departureTime??t('energyTimeUnknown'))} · ${escape(schedule?.timeZone??t('energyTimeUnknown'))}</p><p class="energy-note">${escape(t('energyInheritedLimits'))}: ${escape(prefs?.maxContinuousDrivingMinutes??'?')} ${escape(t('energyMinutes'))} / ${escape(prefs?.maxDailyDrivingHours??'?')} h</p><button type="button" class="energy-button" data-energy-edit-timing>${icon('clock')}${escape(t('energyEditTiming'))}</button><div class="energy-grid">${field('priorContinuous',t('energyPriorContinuous'),draft.priorContinuous,{places:0})}${field('priorDaily',t('energyPriorDaily'),draft.priorDaily,{places:0})}${field('minimumBreak',t('energyMinimumBreak'),draft.minimumBreak,{places:0})}${field('minimumOvernight',t('energyMinimumOvernight'),draft.minimumOvernight,{places:0})}</div><p class="energy-note">${escape(t('energyRulesAssumptions'))}</p>`:''}</section>`;}
 function fuelResultMarkup(actions){
  const rows=(Array.isArray(result?.fuelPrices)?result.fuelPrices:[]).filter(row=>actions.some(action=>action.stopId===row.stopId&&action.offerId===row.offerId));
  if(!rows.length)return '';
  return `<div data-energy-fuel-estimates>${rows.map(row=>`<p class="energy-note" data-energy-fuel-estimate="${escape(row.offerId)}"><strong>${escape(ft('estimate'))} · ${escape(row.fuel)}</strong>${row.status==='estimated'&&Number.isSafeInteger(row.pumpCostCents)?` · ${escape(ft('estimatedSubtotal'))} ${escape(money(row.pumpCostCents))}`:` · ${escape(ft('unavailable'))}`}${row.extraCostCents===null?' · '+escape(ft('unknownCharges')):''}${row.observedAt?' · '+escape(ft('observed'))+' '+escape(clockLabel(row.observedAt)):''}</p>`).join('')}<p class="energy-note">${escape(ft('scope'))}</p></div>`;
 }
 function evClockMarkup(action){const clock=action?.evSessionClock,status=clock?.status??'unchecked';return `<p class="energy-note" data-energy-ev-clock="${escape(status)}">${icon('clock')}${escape(et(status==='matched'?'clockMatched':status==='mismatched'?'clockMismatch':'clockUnchecked'))}${clock?.localDate&&action.startInstant?' · '+escape(clockLabel(action.startInstant)):''}</p>`;}
 function evResultMarkup(actions){
  const rows=(Array.isArray(result?.evSessions)?result.evSessions:[]).filter(row=>actions.some(action=>action.stopId===row.stopId&&action.offerId===row.offerId));if(!rows.length)return '';
  return `<div data-energy-ev-estimates>${rows.map(row=>`<p class="energy-note" data-energy-ev-estimate="${escape(row.offerId)}"><strong>${escape(et('estimate'))}</strong> · ${escape(row.plug??'')} · ${row.status==='estimated'&&(!draft.joint||actions.find(action=>action.stopId===row.stopId&&action.offerId===row.offerId)?.evSessionClock?.status==='matched')&&Number.isSafeInteger(row.sessionCents)?escape(money(row.sessionCents)):escape(et('unavailable'))} · ${escape(et('unknownCharges'))}</p>${draft.joint?evClockMarkup(actions.find(action=>action.stopId===row.stopId&&action.offerId===row.offerId)):''}`).join('')}<p class="energy-note">${escape(et('scope'))}</p></div>`;
 }
 function renderOutput(){
  if(destroyed)return;const output=q('[data-energy-results]'),statusNode=q('[data-energy-status]'),summary=q('[data-energy-summary]'),compare=q('[data-energy-compare]'),cancel=q('[data-energy-cancel]');if(!output)return;
  updateFuelValidity();updateEvValidity();statusNode.textContent=status==='fuelUnavailable'?ft('unavailable'):status==='evUnavailable'?et('unavailable'):status?t(status):'';sourceAvailable=kind===getKind()&&Boolean(sourceContext(snapshot,kind,stops()));compare.disabled=Boolean(controller)||!sourceAvailable;cancel.hidden=!controller;
  summary.textContent=result?`${result.plans?.length??0} ${t('energyCount')}`:t('energySet');
  if(!result){output.replaceChildren();return;}
  const plans=Array.isArray(result.plans)?result.plans:[],message=result.budget?issueKeys[result.recommendationBasis]:result.status==='incomplete'?'energyJointIncomplete':result.status==='no-feasible'?(draft.joint?'energyJointNoFeasible':'energyNoFeasible'):result.status==='search-limit'?'energySearchLimit':issueKeys[result.recommendationBasis];
  const roadIds=snapshot?.result?.routes?.map(route=>route.id)??[],rejections=(draft.joint&&['no-feasible','incomplete'].includes(result.status)?result.constraintRejections??[]:[]).filter(row=>!(row.code==='window-unknown'&&(result.contextIssues??[]).some(issue=>/^arrival-window-(missing|invalid|ambiguous)$/.test(issue.code)&&issue.stopId===row.stopId))),labelledCodes=new Set(rejections.map(row=>row.code));
  output.innerHTML=`${message?`<p class="energy-status" data-energy-issue="${escape(result.recommendationBasis||result.status)}">${escape(t(message))}</p>`:''}${draft.joint?constraintMarkup([...(result.constraintIssues??[]).filter(code=>!(code==='window-unknown'&&(result.contextIssues??[]).some(issue=>/arrival-window/.test(issue.code)))),...(result.contextIssues??[])],labelledCodes)+rejectionMarkup(rejections):''}${draft.joint&&result.arrivalWindows==='user-entered-only'?`<p class="energy-note" data-energy-windows-unverified>${escape(t('energyWindowsUnverified'))}</p>`:''}<div class="energy-cards">${plans.slice(0,visible).map((plan,index)=>{
   const recommended=result.status==='ready'&&result.recommendedPlanId===plan.planId&&(!draft.joint||plan.constraintsComplete!==false),cheapest=result.status==='ready'&&result.cheapestPlanId===plan.planId&&(!draft.joint||plan.constraintsComplete!==false),cash=plan.cashCostCents;
   const actions=Array.isArray(plan.actions)?plan.actions:[],waiting=Array.isArray(plan.timingRows)?plan.timingRows.reduce((sum,row)=>sum+(Number.isSafeInteger(row.waitingSeconds)&&row.waitingSeconds>0?row.waitingSeconds:0),0):0;
   return `<article class="energy-card ${recommended?'is-recommended':''}" data-energy-plan="${escape(plan.planId)}"><div class="energy-card-head"><strong>${escape(t('energyOption'))} ${index+1} · ${escape(t('energyRoad'))} ${Math.max(1,roadIds.indexOf(plan.candidateId)+1)}</strong>${recommended||cheapest?`<span class="energy-pick">${escape(t(recommended?'energyRecommended':'energyCheapest'))}</span>`:''}</div><div class="energy-facts"><span>${escape(cash===null?t('energySubtotal'):result.fuelPrices?.length?ft('cashEstimate'):t('energyCash'))}<strong>${escape(money(plan.knownSubtotalCents))}${cash===null?' + ?':''}</strong></span><span>${escape(t('energyElapsed'))}<strong>${escape(duration(plan.elapsedSeconds))}</strong></span><span>${escape(t('energyArrival'))}<strong>${escape(energy(plan.terminalMilliUnits))}</strong></span></div>${draft.joint&&plan.destinationInstant?`<p class="energy-note energy-arrival-clock">${escape(t('energyClockArrival'))} · <strong>${escape(clockLabel(plan.destinationInstant))}</strong></p>`:''}${draft.joint&&waiting>0?`<p class="energy-note" data-energy-waiting>${escape(t('energyWaiting'))} · ${Math.ceil(waiting/60)} ${escape(t('energyMinutes'))}</p>`:''}${plan.budgetStatus?`<p class="energy-status" data-energy-budget="${escape(plan.budgetStatus)}">${icon('info')}${escape(t(plan.budgetStatus==='exceeded'?'energyBudgetExceeded':'energyBudgetUnverified'))} · ${escape(money(result.budget.maxCashCostCents))}</p>`:''}${plan.eligible===false&&!plan.budgetStatus?`<p class="energy-status" data-energy-outside-time>${escape(t('energyOutsideTime'))}</p>`:''}<ul class="energy-purchases">${actions.length?actions.map(action=>{const stop=stops().find(item=>item.id===action.stopId);return `<li>${icon(kind==='ev'?'bolt':'fuel')}<span>${escape(stop?.point.label??t('energyStops'))} · <b>${escape(energy(action.purchaseMilliUnits))}</b>${action.costCents===null?' · ?':` · ${escape(money(action.costCents))}`}</span></li>`;}).join(''):`<li>${icon('check')}<span>${escape(t('energyNoPurchase'))}</span></li>`}</ul>${fuelResultMarkup(actions)}${evResultMarkup(actions)}${plan.terminalInventoryValueCents!==null&&plan.terminalInventoryValueCents!==undefined?`<p class="energy-note energy-inventory">${escape(t('energyInventoryCredit'))}: ${escape(money(plan.terminalInventoryValueCents))}${plan.adjustedCostCents!==null?` · ${escape(t('energyAdjusted'))}: <strong>${escape(money(plan.adjustedCostCents))}</strong>`:''}</p>`:''}</article>`;
  }).join('')}</div>${plans.length>visible?`<button type="button" class="energy-button" data-energy-more>${escape(t('energyShowMore'))} · ${plans.length-visible} ${escape(t('energyRemaining'))}</button>`:''}`;
 }
 function render(preserveInputs=true){
  if(destroyed)return;if(preserveInputs)capture();projectionDepth++;
  try{const nextKind=getKind();
  if(nextKind!==kind){preserveOpen=q('[data-energy-panel]')?.open??false;kind=nextKind;draft=emptyDraft();renderIdentity='';container.replaceChildren();invalidate('energyResetUnits');}
  const list=syncStops(),destinationPoint=snapshot?.destination??snapshot?.result?.destination,nextDestination=JSON.stringify(destinationPoint?{label:destinationPoint.label,coordinates:destinationPoint.coordinates}:null);if(snapshot&&nextDestination!==destinationIdentity){destinationIdentity=nextDestination;destinationVersion++;draft.destinationWindow=blankWindow();renderIdentity='';}const nextContext=JSON.stringify([kind,snapshot?.selectedRouteId,snapshot?.result?.quoteToken,snapshot?.result?.quoteExpiresAt,snapshot?.result?.fetchedAt,snapshot?.result?.routes,snapshot?.result?.waypoints,snapshot?.destination,snapshot?.result?.destination,list,getPlanningContext()]);
  if(nextContext!==identity){if(identity&&status!=='energyResetUnits')invalidate();identity=nextContext;}
  if(result&&!sourceContext(snapshot,kind,list))invalidate('energySource');
  container.hidden=!snapshot;if(!snapshot)return;
  updateFuelValidity(list);updateEvValidity(list);
  const next=JSON.stringify([getLanguage(),kind,draft.joint,getPlanningContext(),list.map(stop=>[stop.id,stop.point.label,stop.kind]),draft.stops.map(row=>row.offers.map(offer=>[offer.id,offer.sourceMode,offer.fuelSource?.fuelToken,offer.fuelSource?.expiresAt,offer.evSource?.sessionToken,offer.evSource?.expiresAt]))]);
  if(next!==renderIdentity||!q('[data-energy-panel]')){
   const open=q('[data-energy-panel]')?.open??preserveOpen,focused=container.contains(document.activeElement)?/** @type {HTMLElement} */(document.activeElement).dataset.energyPath:null;renderIdentity=next;preserveOpen=false;
   container.innerHTML=`<details class="energy-panel" data-energy-panel ${open?'open':''}><summary>${icon(kind==='ev'?'bolt':'fuel')}<span>${escape(t('energyTitle'))}<small data-energy-summary></small></span>${icon('chevron')}</summary><div class="energy-body"><p class="energy-note">${escape(t('energyManual'))}</p>${jointMarkup()}<div class="energy-grid">${[['capacity','energyCapacity'],['initial','energyInitial'],['reserve','energyReserve'],['consumption','energyConsumption'],['minimum','energyTerminal']].map(([key,label])=>field(key,`${t(label)} · ${unit()}`,draft[key])).join('')}${field('timeValue',t('energyTimeValue'),draft.timeValue,{places:2})}${field('maxExtra',t('energyExtra'),draft.maxExtra,{places:0,optional:true})}</div><label for="energy-inventory-mode">${escape(t('energyInventory'))}<select id="energy-inventory-mode" data-energy-path="mode"><option value="equal-inventory" ${draft.mode==='equal-inventory'?'selected':''}>${escape(t('energyEqual'))}</option><option value="explicit-inventory-value" ${draft.mode==='explicit-inventory-value'?'selected':''}>${escape(t('energyValued'))}</option></select></label><div data-energy-valuation ${draft.mode==='equal-inventory'?'hidden':''}>${field('inventoryPrice',t('energyInventoryPrice'),draft.inventoryPrice)}</div><p class="energy-note">${escape(t('energyInventoryNote'))}</p>${draft.joint?windowMarkup('destinationWindow',draft.destinationWindow,'destination',destinationVersion):''}${list.length?`<ol class="energy-stops" data-energy-stops>${list.map(stopMarkup).join('')}</ol><p class="energy-note">${escape(t('energyTransactionNote'))}</p>`:''}<div class="energy-actions"><button type="button" class="energy-button energy-primary" data-energy-compare>${icon('route')}${escape(t('energyCompare'))}</button><button type="button" class="energy-button" data-energy-cancel hidden>${escape(t('energyCancel'))}</button><button type="button" class="energy-button" data-energy-clear>${icon('close')}${escape(t('energyClear'))}</button></div><p class="energy-status" data-energy-status role="status" aria-live="polite"></p><div data-energy-results aria-live="polite"></div><p class="energy-note">${escape(t(draft.joint?'energyJointScope':'energyScope'))}</p></div></details>`;
   if(focused)q(`[data-energy-path="${focused}"]`)?.focus({preventScroll:true});
  }
  renderOutput();
  }finally{projectionDepth--;}
 }
 async function assess(){
  if(rejectStaleKind()){onFeedback(t('energyResetUnits'));return;}
  capture();let request;
  container.querySelectorAll('[aria-invalid]').forEach(node=>node.removeAttribute('aria-invalid'));
  try{request=draft.joint?journeyRequestFromDraft(snapshot,kind,stops(),draft,getPlanningContext()):energyRequestFromDraft(snapshot,kind,stops(),draft,{maxCashCostCents:getPlanningContext()?.preferences?.totalBudgetCents});}catch(error){status=error.message==='ev-source'?'evUnavailable':error.message==='fuel-source'?'fuelUnavailable':error.message==='source'?'energySource':error.message==='timing'?'energyTimingRequired':'energyInvalid';for(const path of error.fields??[])q(`[data-energy-path="${path}"]`)?.setAttribute('aria-invalid','true');renderOutput();const budgetField=(error.fields??[]).includes('tripBudget')?document.querySelector('#trip-budget'):null;if(budgetField){budgetField.setAttribute('aria-invalid','true');const preferences=document.querySelector('#trip-preferences');if(preferences)/** @type {HTMLDetailsElement} */(preferences).open=true;}const first=budgetField??q('[aria-invalid=true]'),window=first?.closest('[data-energy-window]');if(window)/** @type {HTMLDetailsElement} */(window).open=true;first?.focus();onFeedback(status==='fuelUnavailable'?ft('unavailable'):status==='evUnavailable'?et('unavailable'):t(status));return;}
  invalidate('energySearching');const version=generation,active=new AbortController();controller=active;renderOutput();
  try{
   const response=await fetch(draft.joint?'/api/journey-trip':'/api/energy-trip',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:active.signal});
   if(!response.ok)throw Object.assign(new Error('assessment'),{feedbackKey:response.status===400?'energyCheckSource':response.status===413?'energyTooLarge':response.status===429?'energyRetry':'energyFailure'});
   const data=await response.json();
   if(destroyed||version!==generation||active.signal.aborted||kind!==getKind())return;
   if(!['ready','no-feasible','search-limit','incomplete'].includes(data.status)||!Array.isArray(data.plans)||data.plans.length>2000||!energyBudgetResponseCurrent(data,'energy' in request?request.energy.ranking.maxCashCostCents:request.ranking.maxCashCostCents))throw new Error('failed');
   result=data;status='';
  }catch(error){if(!destroyed&&version===generation&&!active.signal.aborted)status=error.feedbackKey??'energyFailure';}
  finally{if(controller===active){controller=null;renderOutput();}}
 }
 function input(event){
  if(destroyed)return;
  const target=event.target;
  if(!(target instanceof HTMLInputElement||target instanceof HTMLSelectElement)||!target.hasAttribute('data-energy-path'))return;
  const changed=captureField(target);if(event.type==='change'&&!changed)return;
  target.removeAttribute('aria-invalid');
  if(target.dataset.energyPath.endsWith('.sourceChoice')){
   const parts=target.dataset.energyPath.split('.'),row=draft.stops[Number(parts[1])],offer=row?.offers[Number(parts[3])],stop=stops()[Number(parts[1])];if(!offer||!stop)return;
   if(target.value==='manual'){offer.sourceMode='manual';offer.fuelSource=null;offer.evSource=null;offer.compatible=false;offer.eligible=false;offer.extraCost='';}
   else if(kind==='ev'){const source=evEnergyOptions(evRecords,stop,kind).find(row=>evEnergySourceKey(row)===target.value);if(!source)return;offer.sourceMode='ev-session';offer.evSource=selectEvEnergySource(source,stop,kind);offer.compatible=false;offer.eligible=false;offer.extraCost='';}
   else{const source=fuelEnergyOptions(fuelRecords,stop,kind).find(row=>fuelEnergySourceKey(row)===target.value);if(!source)return;offer.sourceMode='reported';offer.fuelSource=selectFuelEnergySource(source,stop,kind);offer.compatible=false;offer.extraCost='';}
   renderIdentity='';invalidate('energyEdited');render(false);onDraftInput();return;
  }
  invalidate('energyEdited');clearOutput();onDraftInput();
  if(target.dataset.energyPath.endsWith('.required')&&target.closest('[data-energy-window]')){
   const fields=target.closest('[data-energy-window]').querySelector('[data-energy-window-fields]');if(fields)/** @type {HTMLElement} */(fields).hidden=!/** @type {HTMLInputElement} */(target).checked;
   const summary=target.closest('[data-energy-window]').querySelector('summary small');if(summary)summary.textContent=t(/** @type {HTMLInputElement} */(target).checked?'energyWindowEnforced':'energyOptional');
  }
  if(target.dataset.energyPath==='joint'){renderIdentity='';render();return;}
  const valuation=q('[data-energy-valuation]');if(valuation)valuation.hidden=draft.mode==='equal-inventory';
  if(!deferredDraftFeedback)renderOutput();
 }

 function click(event){const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLButtonElement)||!container.contains(button))return;
  if(button.hasAttribute('data-energy-edit-timing')){onEditTiming();return;}
  if(button.hasAttribute('data-energy-compare')){void assess();return;}
  if(button.hasAttribute('data-energy-cancel')){invalidate();renderOutput();return;}
  if(button.hasAttribute('data-energy-clear')){reset();q('[data-energy-path="capacity"]')?.focus();return;}
  if(button.hasAttribute('data-energy-more')){const previous=visible;visible+=3;renderOutput();const more=q('[data-energy-more]');if(more)more.focus();else{const card=container.querySelectorAll('[data-energy-plan]')[previous];if(card){card.setAttribute('tabindex','-1');card.focus();}}return;}
  capture();let index,focus;
  if(button.dataset.energyAdd!==undefined){index=Number(button.dataset.energyAdd);const row=draft.stops[index];if(!row||row.offers.length>=32)return;row.offers.push({id:`manual-${++offerSequence}`,quantity:'',from:'',price:'',duration:''});focus=`stop.${index}.offer.${row.offers.length-1}.quantity`;}
  else if(button.dataset.energyRemove){const parts=button.dataset.energyRemove.split(':').map(Number);index=parts[0];const row=draft.stops[index];if(!row||!row.offers[parts[1]])return;row.offers.splice(parts[1],1);focus=draft.joint&&stops()[index]?.kind==='break'?`stop.${index}.cost`:`stop.${index}.pause`;}else return;
  invalidate('energyEdited');onContextChange();const row=q(`[data-energy-stop="${index}"]`);if(row)row.outerHTML=stopMarkup(stops()[index],index);renderOutput();q(`[data-energy-path="${focus}"]`)?.focus();
 }
 function reset(){fuelRecords=[];evRecords=[];clearTimeout(fuelExpiryTimer);clearTimeout(evExpiryTimer);preserveOpen=q('[data-energy-panel]')?.open??false;invalidate();draft=emptyDraft();renderIdentity='';container.replaceChildren();render();onContextChange();}
 container.addEventListener('input',input);container.addEventListener('change',input);container.addEventListener('click',click);
 function applyProfile(energy,driverRest=undefined){
  // Normalized reusable declarations only; departure energy needs a fresh check.
  let rest;
  if(driverRest!==undefined){
   if(driverRest===null||typeof driverRest!=='object'||Array.isArray(driverRest))throw new TypeError('driver-rest');
   rest={};
   for(const [key,field] of [['minimumBreakMinutes','minimumBreak'],['minimumOvernightRestMinutes','minimumOvernight']]){
    const value=driverRest[key];if(value!==null&&(!Number.isSafeInteger(value)||value<1||value>1440))throw new TypeError('driver-rest');
    rest[field]=value===null?'':String(value);
   }
  }
  capture();preserveOpen=q('[data-energy-panel]')?.open??false;
  if(kind!==getKind()){kind=getKind();draft=emptyDraft();fuelRecords=[];evRecords=[];clearTimeout(fuelExpiryTimer);clearTimeout(evExpiryTimer);}
  for(const key of ['capacity','reserve','consumption','minimum','timeValue','maxExtra'])draft[key]=energy[key]??'';
  if(rest)Object.assign(draft,rest);
  // Keep this trip's chosen purchases, but a reused vehicle declaration does
  // not carry forward compatibility or tariff eligibility for those sources.
  for(const row of draft.stops)for(const offer of row.offers){
   if(['reported','ev-session'].includes(offer.sourceMode))offer.compatible=false;
   if(offer.sourceMode==='ev-session')offer.eligible=false;
  }
  draft.initial='';invalidate('energyEdited');renderIdentity='';container.replaceChildren();render();onContextChange();
 }

 return {clearAssessment(){if(destroyed)return;invalidate();clearOutput();},clearStartingEnergy(){if(destroyed)return;capture();draft.initial='';const initial=/** @type {HTMLInputElement} */(q('[data-energy-path="initial"]'));if(initial)initial.value='';invalidate('energyEdited');clearOutput();},applyProfile,setEvResult(value){if(destroyed)return;capture();evRecords=retainEvEnergyResults(evRecords,value);renderIdentity='';render();},getEvExpiry(){capture();return evEnergyDraftExpiry(draft);},setFuelResult(value){if(destroyed)return;capture();fuelRecords=retainFuelEnergyResults(fuelRecords,value);renderIdentity='';render();},getFuelExpiry(){capture();return fuelEnergyDraftExpiry(draft);},getJourneyRequest(){if(rejectStaleKind())throw new TypeError('source');capture();if(!draft.joint)throw new TypeError('timing');const request=journeyRequestFromDraft(snapshot,kind,stops(),draft,getPlanningContext());request.energy.routeIds=[snapshot.selectedRouteId];return structuredClone(request);},snapshotDraft(){if(rejectStaleKind())return emptyDraft();capture();return structuredClone(draft);},restoreDraft(value){invalidate();container.replaceChildren();kind=getKind();draft=structuredClone(value);renderIdentity='';render();},setSnapshot(value){if(destroyed)return;clearTimeout(expiryTimer);snapshot=value;render();const expires=Date.parse(value?.result?.quoteExpiresAt??'');if(Number.isFinite(expires)&&expires>Date.now())expiryTimer=setTimeout(()=>{invalidate('energySource');renderOutput();},Math.min(expires-Date.now()+5,2147483647));},render,reset,destroy(){destroyed=true;clearTimeout(expiryTimer);clearTimeout(fuelExpiryTimer);clearTimeout(evExpiryTimer);invalidate();container.removeEventListener('input',input);container.removeEventListener('change',input);container.removeEventListener('click',click);container.replaceChildren();}};
}
