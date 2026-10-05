import {assessStayDining} from './stay-dining.mjs';
import { normalizeEnergyItinerary, normalizeEnergySearchItinerary, ENERGY_SEARCH_LIMITS } from './energy-itinerary.mjs';

/** Independent joint expansion; energy-v1 optima cannot be safely post-filtered. */
export const JOURNEY_SEARCH_LIMITS = ENERGY_SEARCH_LIMITS;
const ZONES = ['Europe/Paris','Europe/Madrid','Europe/London','UTC'];
const MAX_SECONDS = 31536000, HORIZON_MS = 366*86400*1000;
const lexical=(a,b)=>a<b?-1:a>b?1:0;
const dateFormatters=new Map();

function record(value,fields) {
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new TypeError('Use a plain journey record.');
  const keys=Reflect.ownKeys(value);
  if(keys.length!==fields.length||keys.some(key=>typeof key!=='string'||!fields.includes(key)))throw new TypeError('Unsupported journey fields.');
}
function integer(value,min,max) {
  if(!Number.isSafeInteger(value)||value<min||value>max)throw new TypeError('Use bounded integer journey seconds.');
  return value===0?0:value;
}
function dense(value,max) {
  if(!Array.isArray(value)||value.length>max||Reflect.ownKeys(value).length!==value.length+1)throw new TypeError('Use a bounded dense journey array.');
  for(let i=0;i<value.length;i++)if(!Object.hasOwn(value,i))throw new TypeError('Use a dense journey array.');
  return value;
}
function instant(value) {
  if(value===null)return null;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||Number(value.slice(0,4))<2020||Number(value.slice(0,4))>2100)throw new TypeError('Use a modern canonical UTC instant.');
  const parsed=Date.parse(value);
  if(!Number.isFinite(parsed)||new Date(parsed).toISOString()!==value)throw new TypeError('Use a real UTC date.');
  return value;
}
function date(value) {
  if(value===null)return null;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new TypeError('Use a real local date.');
  instant(`${value}T00:00:00.000Z`);
  return value;
}
function normalizeWindow(value) {
  record(value,['status','earliestInstant','latestInstant','allowWait']);
  if(!['not-required','unknown','known'].includes(value.status)||typeof value.allowWait!=='boolean')throw new TypeError('Declare the journey window scope.');
  const earliestInstant=instant(value.earliestInstant),latestInstant=instant(value.latestInstant);
  if(value.status==='known') {
    if(earliestInstant===null||latestInstant===null||earliestInstant>latestInstant)throw new TypeError('Use a complete ordered UTC window.');
  } else if(earliestInstant!==null||latestInstant!==null||value.allowWait)throw new TypeError('Unchecked or unknown windows cannot imply waiting.');
  return {status:value.status,earliestInstant,latestInstant,allowWait:value.allowWait};
}
function normalizeMealWindow(value) {
  record(value,['status','earliestInstant','latestInstant','minimumSeconds']);
  if(!['known','unknown'].includes(value.status))throw new TypeError('Declare the meal window state.');
  const earliestInstant=instant(value.earliestInstant),latestInstant=instant(value.latestInstant),minimumSeconds=integer(value.minimumSeconds,900,10800);
  if(value.status==='known') {
    if(earliestInstant===null||latestInstant===null||earliestInstant>latestInstant)throw new TypeError('Use a complete ordered meal window.');
  } else if(earliestInstant!==null||latestInstant!==null)throw new TypeError('An unknown meal window cannot carry inferred clocks.');
  return {status:value.status,earliestInstant,latestInstant,minimumSeconds};
}
function normalizeDining(raw){
 record(raw,['version','restStartInstant','events']);if(raw.version!==1)throw new TypeError('Unsupported dining timing.');
 const restStartInstant=instant(raw.restStartInstant);if(restStartInstant===null)throw new TypeError('Review uninterrupted rest.');
 const events=dense(raw.events,6).map(event=>{
  record(event,['id','startInstant','endInstant','windowStartInstant','windowEndInstant','minimumSeconds','outboundSeconds','returnSeconds']);
  if(typeof event.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(event.id))throw new TypeError('Use stable dining IDs.');
  const clocks=Object.fromEntries(['startInstant','endInstant','windowStartInstant','windowEndInstant'].map(key=>[key,instant(event[key])]));if(Object.values(clocks).some(value=>value===null))throw new TypeError('Review exact dining clocks.');
  return {id:event.id,...clocks,minimumSeconds:integer(event.minimumSeconds,900,10800),outboundSeconds:integer(event.outboundSeconds,0,10800),returnSeconds:integer(event.returnSeconds,0,10800)};
 });
 if(!events.length||new Set(events.map(row=>row.id)).size!==events.length)throw new TypeError('Use unique dining events.');
 return {version:1,restStartInstant,events};
}
function normalizeTiming(raw,candidates) {
  record(raw,['departureInstant','timeZone','initialContinuousDrivingSeconds','initialDailyDrivingSeconds','rules','stops','destinationWindow']);
  if(!ZONES.includes(raw.timeZone))throw new TypeError('Unsupported journey time zone.');
  record(raw.rules,['maxContinuousDrivingSeconds','maxDailyDrivingSeconds','minimumBreakSeconds','minimumOvernightRestSeconds']);
  const rules=Object.fromEntries(Object.entries(raw.rules).map(([key,value])=>[key,integer(value,1,86400)]));
  const initialContinuousDrivingSeconds=raw.initialContinuousDrivingSeconds===null?null:integer(raw.initialContinuousDrivingSeconds,0,MAX_SECONDS);
  const initialDailyDrivingSeconds=raw.initialDailyDrivingSeconds===null?null:integer(raw.initialDailyDrivingSeconds,0,MAX_SECONDS);
  if(initialContinuousDrivingSeconds!==null&&initialDailyDrivingSeconds!==null&&initialContinuousDrivingSeconds>initialDailyDrivingSeconds)throw new TypeError('Continuous driving cannot exceed the current driving day.');
  const rows=dense(raw.stops,8).map(row=>{
    const hasMeal=Object.hasOwn(row??{},'mealWindow'),hasDining=Object.hasOwn(row??{},'stayDining');
    record(row,['stopId','kind','restSeconds','nextDepartureInstant','arrivalWindow','checkin','checkout','bookingPartyMatches',...(hasMeal?['mealWindow']:[]),...(hasDining?['stayDining']:[])]);
    if(typeof row.stopId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(row.stopId)||!['break','stay'].includes(row.kind)||![true,false,null].includes(row.bookingPartyMatches))throw new TypeError('Use a supported stop timing and party state.');
    if(hasDining&&row.kind!=='stay')throw new TypeError('Dining belongs to a stay.');
    if(hasMeal&&row.kind!=='break')throw new TypeError('Only a break can carry a meal window.');
    const nextDepartureInstant=instant(row.nextDepartureInstant),checkin=date(row.checkin),checkout=date(row.checkout);
    if(row.kind==='break'&&(nextDepartureInstant!==null||checkin!==null||checkout!==null))throw new TypeError('A break cannot carry overnight departure or stay dates.');
    if(checkin!==null&&checkout!==null&&checkout<=checkin)throw new TypeError('Check-out must follow check-in.');
    return {stopId:row.stopId,kind:row.kind,restSeconds:row.restSeconds===null?null:integer(row.restSeconds,0,MAX_SECONDS),nextDepartureInstant,arrivalWindow:normalizeWindow(row.arrivalWindow),checkin,checkout,bookingPartyMatches:row.bookingPartyMatches,...(hasMeal?{mealWindow:normalizeMealWindow(row.mealWindow)}:{}),...(hasDining?{stayDining:normalizeDining(row.stayDining)}:{})};
  });
  const diningIds=rows.flatMap(row=>row.stayDining?.events.map(event=>event.id)??[]);
  if(rows.length+diningIds.length>8||new Set([...rows.map(row=>row.stopId),...diningIds]).size!==rows.length+diningIds.length)throw new TypeError('Keep at most eight distinct physical visits.');
  const byId=new Map(rows.map(row=>[row.stopId,row]));
  if(byId.size!==rows.length)throw new TypeError('Timing stop IDs must be unique.');
  const orderedIds=(candidates[0]?.stops??[]).map(stop=>stop.id);
  if(rows.length!==orderedIds.length||orderedIds.some(id=>!byId.has(id))||candidates.some(candidate=>JSON.stringify(candidate.stops.map(stop=>stop.id))!==JSON.stringify(orderedIds)))throw new TypeError('Joint timing must match all candidate stop sequences.');
  return {departureInstant:instant(raw.departureInstant),timeZone:raw.timeZone,initialContinuousDrivingSeconds,initialDailyDrivingSeconds,rules,stops:orderedIds.map(id=>byId.get(id)),destinationWindow:normalizeWindow(raw.destinationWindow)};
}
/** Version one shares timing; version two binds each candidate's own timing. */
export function normalizeJourneyItinerary(input) {
  return normalizeJourneyModel(input,3);
}
/** Internal complete-universe projection; ordinary JSON protocols stay capped. */
export function normalizeJourneySearchItinerary(input) {
  return normalizeJourneyModel(input,24);
}
function normalizeJourneyModel(input,candidateLimit) {
  const normalizeEnergy=candidateLimit===24?normalizeEnergySearchItinerary:normalizeEnergyItinerary;
  if(input?.version===1){
    record(input,['version','energy','timing']);
    const energy=normalizeEnergy(input.energy);
    return {version:/** @type {1} */(1),energy,timing:normalizeTiming(input.timing,energy.candidates)};
  }
  if(input?.version!==2)throw new TypeError('Unsupported joint journey version.');
  record(input,['version','energy','timings']);
  const energy=normalizeEnergy(input.energy),rows=dense(input.timings,candidateLimit),byId=new Map();
  if(!energy.candidates.length||rows.length!==energy.candidates.length)throw new TypeError('Candidate timing must exactly match a nonempty journey set.');
  for(const row of rows){
    record(row,['candidateId','timing']);
    const candidate=energy.candidates.find(candidate=>candidate.id===row.candidateId);
    if(!candidate||byId.has(row.candidateId))throw new TypeError('Candidate timing IDs must form an exact unique bijection.');
    byId.set(row.candidateId,normalizeTiming(row.timing,[candidate]));
  }
  const timings=energy.candidates.map(candidate=>({candidateId:candidate.id,timing:byId.get(candidate.id)})),first=timings[0].timing;
  if(timings.some(row=>row.timing.departureInstant!==first.departureInstant||row.timing.timeZone!==first.timeZone))throw new TypeError('Compare journeys with the same departure instant and time zone.');
  return {version:/** @type {2} */(2),energy,timings};
}
function limitsFor(options) {
  if(!options||typeof options!=='object'||Array.isArray(options)||![Object.prototype,null].includes(Object.getPrototypeOf(options))||Reflect.ownKeys(options).some(key=>typeof key!=='string'||!Object.hasOwn(JOURNEY_SEARCH_LIMITS,key)))throw new TypeError('Use supported lower-only journey search limits.');
  return Object.fromEntries(Object.entries(JOURNEY_SEARCH_LIMITS).map(([key,max])=>[key,Object.hasOwn(options,key)?integer(options[key],1,max):max]));
}
function localDate(epoch,timeZone) {
  let formatter=dateFormatters.get(timeZone);
  if(!formatter){formatter=new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});dateFormatters.set(timeZone,formatter);}
  const parts=Object.fromEntries(formatter.formatToParts(epoch).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
const iso=epoch=>new Date(epoch).toISOString();
const merge=(...lists)=>[...new Set(lists.flat())].sort(lexical);
function componentCosts(items,prefix) {
  let cash=0;const unknown=[];
  for(const item of items)if(item.cents===null)unknown.push(`${prefix}/cost:${item.id}`);else cash+=item.cents;
  return {cash,unknown};
}
function signature(label){return JSON.stringify([label.candidateId,label.actions.map(action=>[action.stopId,action.offerId])]);}
function exactKey(label){return JSON.stringify([label.instant,label.energy,label.continuous,label.daily,label.unknown,label.unknownConstraints]);}
function keepExact(groups,label) {
  const key=exactKey(label),previous=groups.get(key);
  if(!previous||label.cash<previous.cash||label.cash===previous.cash&&lexical(signature(label),signature(previous))<0)groups.set(key,label);
}
/** All terminal constraints have already been applied; remaining counters have no future use. */
function keepTerminal(groups,label) {
  const key=JSON.stringify([label.energy,label.unknown,label.unknownConstraints]),frontier=groups.get(key)??[];
  let low=0,high=frontier.length;
  while(low<high){const middle=(low+high)>>>1;if(frontier[middle].cash<label.cash)low=middle+1;else high=middle;}
  const previous=frontier[low-1],same=frontier[low];
  if(previous&&previous.instant<=label.instant)return;
  if(same&&same.cash===label.cash&&(same.instant<label.instant||same.instant===label.instant&&lexical(signature(same),signature(label))<=0))return;
  let end=low;while(end<frontier.length&&frontier[end].instant>=label.instant)end++;
  frontier.splice(low,end-low,label);groups.set(key,frontier);
}
function rounded(numerator,denominator){return Number((numerator+denominator/2n)/denominator);}
class SearchLimit extends Error {}
// Server-supplied pricing runs before cash/uncertainty dominance. It is never
// part of JSON normalization or the lower-only search-limit options.
function qualifiedPrice(qualifyOffer,input) {
  const original=input.offer,result=qualifyOffer(structuredClone(input));
  const clock=Object.hasOwn(result??{},'evSessionClock');
  record(result,['costCents','unknownComponents',...(clock?['evSessionClock']:[])]);
  if(result.costCents!==null)integer(result.costCents,0,1000000000);
  const unknown=dense(result.unknownComponents,64);
  if(unknown.some(value=>typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value))||new Set(unknown).size!==unknown.length||original.unknownComponents.some(value=>!unknown.includes(value)))throw new TypeError('Retain exact bounded offer uncertainty.');
  if(clock){
    const value=result.evSessionClock;
    record(value,['status','modeledStartTimeMinutes','plannedStartTimeMinutes','localDate','timeZone','precision']);
    if(!['matched','mismatched','unchecked'].includes(value.status)||value.timeZone!==input.timeZone||value.precision!=='minute')throw new TypeError('Use supported modeled session clock evidence.');
    if((value.status==='unchecked')!==(value.modeledStartTimeMinutes===null))throw new TypeError('Unchecked modeled clocks must remain unknown.');
    if(value.modeledStartTimeMinutes!==null)integer(value.modeledStartTimeMinutes,0,1439);
    integer(value.plannedStartTimeMinutes,0,1439);date(value.localDate);
    if(value.localDate===null)throw new TypeError('Use the actual purchase date.');
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:input.timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(input.purchaseStartInstant)).map(row=>[row.type,row.value]));
    if(value.localDate!==`${parts.year}-${parts.month}-${parts.day}`||value.plannedStartTimeMinutes!==Number(parts.hour)*60+Number(parts.minute)||value.status==='matched'&&value.modeledStartTimeMinutes!==value.plannedStartTimeMinutes||value.status==='mismatched'&&(value.modeledStartTimeMinutes===null||value.modeledStartTimeMinutes===value.plannedStartTimeMinutes))throw new TypeError('Clock evidence must match this exact purchase action.');
  }
  return structuredClone(result);
}
/**
 * Every energy, rest, clock and driving constraint is enforced during expansion.
 * Daily driving means since qualifying overnight rest, not a calendar-day reset.
 * Fixed stay departures absorb waiting, never silently count that waiting as rest.
 * @param {any} input
 * @param {{maxLabels?:number,maxTransitions?:number,maxPlans?:number}} options
 * @param {((input:any)=>any)|null} qualifyOffer
 */
export function optimizeJourneyItinerary(input,options={},qualifyOffer=null) {
  return optimizeJourneyModel(normalizeJourneyItinerary(input),options,qualifyOffer);
}
/** Global timing, uncertainty and inventory across a bounded closed universe.
 * @param {any} input
 * @param {{maxLabels?:number,maxTransitions?:number,maxPlans?:number}} options
 * @param {((input:any)=>any)|null} qualifyOffer
 */
export function optimizeJourneySearchItinerary(input,options={},qualifyOffer=null) {
  return optimizeJourneyModel(normalizeJourneySearchItinerary(input),options,qualifyOffer);
}
function optimizeJourneyModel(model,options,qualifyOffer) {
  if(qualifyOffer!==null&&typeof qualifyOffer!=='function')throw new TypeError('Use a synchronous trusted offer qualifier.');
  const limits=limitsFor(options),energy=model.energy;
  const timing=model.version===1?model.timing:model.timings[0].timing;
  const contexts=energy.candidates.map(candidate=>({candidate,timing:model.version===1?model.timing:model.timings.find(row=>row.candidateId===candidate.id).timing}));
  const search={labels:0,transitions:0,plans:0,exhaustive:true,limits};
  const constraintIssues=new Set(),rejections=new Map();
  const reject=(code,candidateId=null,stopId=null,legIndex=null)=>{
    const value={code,candidateId,stopId,legIndex};rejections.set(JSON.stringify(value),value);return null;
  };
  const base={status:'no-feasible',scope:'finite-declared-journey-constraints',timeZone:timing.timeZone,departureInstant:timing.departureInstant,destinationInstant:null,plans:[],frontiers:[],recommendedPlanId:null,cheapestPlanId:null,completeComparable:false,constraintsComplete:false,unknownCandidateIds:[],recommendationBasis:'no-feasible',constraintIssues:[],constraintRejections:[],search};
  const finishEarly=(status,basis)=>({...base,status,recommendationBasis:basis,constraintIssues:merge([...constraintIssues],status==='no-feasible'?[...rejections.values()].map(value=>value.code):[]),constraintRejections:[...rejections.values()]});
  const timingContexts=model.version===1?[{candidateId:null,timing}]:contexts.map(({candidate,timing})=>({candidateId:candidate.id,timing}));
  for(const {candidateId,timing} of timingContexts){
    if(timing.departureInstant===null)constraintIssues.add('departure-missing');
    if(timing.initialContinuousDrivingSeconds===null||timing.initialDailyDrivingSeconds===null)constraintIssues.add('initial-driving-missing');
    for(const [index,row] of timing.stops.entries()){
      if(row.restSeconds===null)constraintIssues.add('rest-missing');
      if(row.kind==='stay'&&row.nextDepartureInstant===null)constraintIssues.add('next-departure-missing');
      if(row.arrivalWindow.status==='unknown'){constraintIssues.add('window-unknown');reject('window-unknown',candidateId,row.stopId,index);}
      if(row.mealWindow?.status==='unknown'){constraintIssues.add('meal-window-unknown');reject('meal-window-unknown',candidateId,row.stopId,index);}
    }
    if(timing.destinationWindow.status==='unknown'){constraintIssues.add('window-unknown');reject('window-unknown',candidateId);}
  }
  // An unresolved window has no declared wait duration; zero waiting cannot
  // establish any downstream clock or a conclusive timing rejection.
  if(constraintIssues.size)return finishEarly('incomplete','essential-timing-missing');
  const initialOverLimit=(timing,candidateId=null)=>{
    let invalid=false;
    if(timing.initialContinuousDrivingSeconds>timing.rules.maxContinuousDrivingSeconds){reject('continuous-driving-limit',candidateId);invalid=true;}
    if(timing.initialDailyDrivingSeconds>timing.rules.maxDailyDrivingSeconds){reject('daily-driving-limit',candidateId);invalid=true;}
    return invalid;
  };
  if(model.version===1&&initialOverLimit(timing))return finishEarly('no-feasible','initial-driving-limit');
  const start=Date.parse(timing.departureInstant),terminals=new Map();
  const count=kind=>{if(search[kind]>=limits[kind==='labels'?'maxLabels':'maxTransitions'])throw new SearchLimit();search[kind]++;};
  const generated=label=>{count('labels');return label;};
  const withinHorizon=(epoch,candidateId,stopId=null,legIndex=null)=>Number.isSafeInteger(epoch)&&epoch>=start&&epoch-start<=HORIZON_MS?true:(reject('trip-horizon-limit',candidateId,stopId,legIndex),false);
  const enterWindow=(epoch,window,candidateId,stopId,legIndex,scope)=>{
    if(window.status==='not-required')return {instant:epoch,waitSeconds:0,unknown:[],issues:[]};
    const earliest=Date.parse(window.earliestInstant),latest=Date.parse(window.latestInstant);
    if(epoch>latest)return reject('arrival-after-window',candidateId,stopId,legIndex);
    if(epoch<earliest&&!window.allowWait)return reject('arrival-before-window',candidateId,stopId,legIndex);
    const next=Math.max(epoch,earliest);
    if(!withinHorizon(next,candidateId,stopId,legIndex))return null;
    return {instant:next,waitSeconds:(next-epoch)/1000,unknown:[],issues:[]};
  };
  let exhausted=false;
  try {
    for(const {candidate,timing} of contexts) {
      if(model.version===2&&initialOverLimit(timing,candidate.id))continue;
      const prepared=timing.stops.map(row=>({...row,next:row.nextDepartureInstant===null?null:Date.parse(row.nextDepartureInstant)}));
      const initial=componentCosts(candidate.routeCosts,`candidate:${candidate.id}`);
      let active=[generated({candidateId:candidate.id,energy:energy.vehicle.initialMilliUnits,cash:initial.cash,instant:start,continuous:timing.initialContinuousDrivingSeconds,daily:timing.initialDailyDrivingSeconds,unknown:initial.unknown,unknownConstraints:[],issues:[],actions:[],legs:[],rows:[]})];
      for(let index=0;index<candidate.legs.length;index++) {
        const leg=candidate.legs[index],used=Number((BigInt(leg.distanceMeters)*BigInt(energy.vehicle.consumptionMilliUnitsPer100Km)+99999n)/100000n),driven=new Map();
        for(const label of active) {
          count('transitions');const remaining=label.energy-used,continuous=label.continuous+leg.durationSeconds,daily=label.daily+leg.durationSeconds,next=label.instant+leg.durationSeconds*1000;
          if(remaining<energy.vehicle.reserveMilliUnits){reject('energy-reserve',candidate.id,null,index);continue;}
          if(continuous>timing.rules.maxContinuousDrivingSeconds){reject('continuous-driving-limit',candidate.id,null,index);continue;}
          if(daily>timing.rules.maxDailyDrivingSeconds){reject('daily-driving-limit',candidate.id,null,index);continue;}
          if(!withinHorizon(next,candidate.id,null,index))continue;
          keepExact(driven,generated({...label,energy:remaining,instant:next,continuous,daily,legs:[...label.legs,{index,distanceMeters:leg.distanceMeters,durationSeconds:leg.durationSeconds,consumedMilliUnits:used,remainingMilliUnits:remaining}]}));
        }
        active=[...driven.values()];
        const stop=candidate.stops[index],row=prepared[index];
        if(stop) {
          const advanced=new Map(),scope=`candidate:${candidate.id}/stop:${stop.id}`,stopCosts=componentCosts(stop.costs,scope);
          const offers=[...(stop.energyRequired?[]:[null]),...stop.energyOffers].map(offer=>({offer,unknown:offer?merge(offer.costCents===null?[`${scope}/offer:${offer.id}/cost`]:[],offer.unknownComponents.map(key=>`${scope}/offer:${offer.id}/${key}`)):[]}));
          for(const label of active) {
            const entered=enterWindow(label.instant,row.arrivalWindow,candidate.id,stop.id,index,scope);
            if(!entered)continue;
            const localIssues=[...entered.issues],unknownConstraints=[...entered.unknown];
            if(row.kind==='stay') {
              if(row.restSeconds<timing.rules.minimumOvernightRestSeconds){reject('overnight-rest-limit',candidate.id,stop.id,index);continue;}
              if(row.bookingPartyMatches===false){reject('booking-party-conflict',candidate.id,stop.id,index);continue;}
              if(row.bookingPartyMatches===null){localIssues.push('booking-party-unknown');unknownConstraints.push(`${scope}/booking-party-unknown`);constraintIssues.add('booking-party-unknown');}
              if(row.checkin===null||row.checkout===null){localIssues.push('stay-dates-unknown');unknownConstraints.push(`${scope}/stay-dates-unknown`);constraintIssues.add('stay-dates-unknown');}
              if(row.checkin!==null&&localDate(entered.instant,timing.timeZone)!==row.checkin||row.checkout!==null&&localDate(row.next,timing.timeZone)!==row.checkout){reject('stay-date-conflict',candidate.id,stop.id,index);continue;}
            }
            for(const {offer,unknown:originalUnknown} of offers) {
              count('transitions');
              if(offer&&offer.fromMilliUnits!==null&&offer.fromMilliUnits!==label.energy){reject('offer-start-energy',candidate.id,stop.id,index);continue;}
              const remaining=label.energy+(offer?.purchaseMilliUnits??0);
              if(remaining>energy.vehicle.capacityMilliUnits){reject('energy-capacity',candidate.id,stop.id,index);continue;}
              const purchaseStart=entered.instant+stop.elapsedSeconds*1000,purchaseSeconds=offer?.durationSeconds??0,completion=purchaseStart+(purchaseSeconds+row.restSeconds)*1000;
              if(!withinHorizon(completion,candidate.id,stop.id,index))continue;
              // Meal clocks follow the chosen purchase, never a baseline offer.
              // Reject before state merging or terminal dominance can lose an option.
              const mealStart=purchaseStart+purchaseSeconds*1000;
              if(row.mealWindow) {
                if(row.restSeconds<row.mealWindow.minimumSeconds){reject('meal-too-short',candidate.id,stop.id,index);continue;}
                if(mealStart<Date.parse(row.mealWindow.earliestInstant)){reject('meal-before-window',candidate.id,stop.id,index);continue;}
                if(completion>Date.parse(row.mealWindow.latestInstant)){reject('meal-after-window',candidate.id,stop.id,index);continue;}
              }
              const dining=row.stayDining?assessStayDining({...row.stayDining,readyInstant:iso(mealStart),nextDepartureInstant:iso(row.next),restSeconds:row.restSeconds}):null;
              if(dining&&dining.status!=='fits'){reject(dining.issues[0]??'stay-dining-unknown',candidate.id,stop.id,index);continue;}
              if(row.kind==='stay'&&completion>row.next){reject('stay-departure-before-completion',candidate.id,stop.id,index);continue;}
              const departure=row.kind==='stay'?row.next:completion;
              if(!withinHorizon(departure,candidate.id,stop.id,index))continue;
              const continuous=row.kind==='stay'||row.restSeconds>=timing.rules.minimumBreakSeconds?0:label.continuous,daily=row.kind==='stay'?0:label.daily;
              const price=offer&&qualifyOffer?qualifiedPrice(qualifyOffer,{candidateId:candidate.id,stopId:stop.id,offer,timeZone:timing.timeZone,purchaseStartInstant:iso(purchaseStart)}):offer;
              const offerUnknown=price&&qualifyOffer?merge(price.costCents===null?[`${scope}/offer:${offer.id}/cost`]:[],price.unknownComponents.map(key=>`${scope}/offer:${offer.id}/${key}`)):originalUnknown;
              const action=offer?{stopId:stop.id,offerId:offer.id,purchaseMilliUnits:offer.purchaseMilliUnits,fromMilliUnits:label.energy,toMilliUnits:remaining,durationSeconds:purchaseSeconds,costCents:price.costCents,unknownComponents:offerUnknown,startInstant:iso(purchaseStart),endInstant:iso(purchaseStart+purchaseSeconds*1000),...(price.evSessionClock?{evSessionClock:price.evSessionClock}:{})}:null;
              const timeline={stopId:stop.id,arrivalInstant:iso(label.instant),activityStartInstant:iso(entered.instant),departureInstant:iso(departure),restSeconds:row.restSeconds,purchaseSeconds,waitingSeconds:entered.waitSeconds+(departure-completion)/1000-(dining?row.stayDining.events.reduce((sum,event)=>sum+(Date.parse(event.endInstant)-Date.parse(event.startInstant))/1000+event.outboundSeconds+event.returnSeconds,0):0),arrivalContinuousDrivingSeconds:label.continuous,arrivalDailyDrivingSeconds:label.daily,continuousDrivingSeconds:continuous,dailyDrivingSeconds:daily,issues:merge(localIssues),...(dining?{stayDining:dining}:{}),...(row.mealWindow?{mealTiming:{status:'fits',startInstant:iso(mealStart),endInstant:iso(completion),timingOnly:true}}:{})};
              keepExact(advanced,generated({...label,energy:remaining,cash:label.cash+stopCosts.cash+(price?.costCents??0),instant:departure,continuous,daily,unknown:merge(label.unknown,stopCosts.unknown,offerUnknown),unknownConstraints:merge(label.unknownConstraints,unknownConstraints),issues:merge(label.issues,localIssues),actions:action?[...label.actions,action]:label.actions,rows:[...label.rows,timeline]}));
            }
          }
          active=[...advanced.values()];
        }
        if(!active.length)break;
      }
      for(const label of active) {
        count('transitions');
        if(label.energy<energy.terminal.minimumMilliUnits){reject('terminal-reserve',candidate.id,null,candidate.legs.length-1);continue;}
        const entered=enterWindow(label.instant,timing.destinationWindow,candidate.id,null,candidate.legs.length-1,`candidate:${candidate.id}/destination`);
        if(!entered)continue;
        const timeline={stopId:null,arrivalInstant:iso(label.instant),activityStartInstant:iso(entered.instant),departureInstant:null,restSeconds:0,purchaseSeconds:0,waitingSeconds:entered.waitSeconds,arrivalContinuousDrivingSeconds:label.continuous,arrivalDailyDrivingSeconds:label.daily,continuousDrivingSeconds:label.continuous,dailyDrivingSeconds:label.daily,issues:entered.issues};
        keepTerminal(terminals,generated({...label,instant:entered.instant,unknownConstraints:merge(label.unknownConstraints,entered.unknown),issues:merge(label.issues,entered.issues),rows:[...label.rows,timeline]}));
        const size=[...terminals.values()].reduce((sum,group)=>sum+group.length,0);
        if(size>limits.maxPlans)throw new SearchLimit();search.plans=size;
      }
    }
  } catch(error){if(!(error instanceof SearchLimit))throw error;exhausted=true;search.exhaustive=false;}
  const bounded=[...terminals.values()].flat().sort((a,b)=>lexical(signature(a),signature(b))).slice(0,limits.maxPlans);
  search.plans=bounded.length;
  const cashCap=energy.ranking.maxCashCostCents??null;
  // Cash eligibility precedes the extra-time baseline. Exceeded lower bounds
  // remain witnesses, but cannot exclude a slower affordable journey.
  const cashFeasible=bounded.filter(label=>cashCap===null||label.cash<=cashCap);
  const fastest=cashFeasible.length?Math.min(...cashFeasible.map(label=>label.instant)):start;
  const valued=energy.terminal.comparisonMode==='explicit-inventory-value'&&energy.terminal.inventoryPriceMilliEurosPerUnit!==null;
  const plans=bounded.map((label,index)=>{
    const cashCostCents=label.unknown.length?null:label.cash,inventory=valued?rounded(BigInt(label.energy)*BigInt(energy.terminal.inventoryPriceMilliEurosPerUnit),10000n):null,adjusted=cashCostCents!==null&&inventory!==null?cashCostCents-inventory:null;
    return {planId:`journey-plan-${index+1}`,candidateId:label.candidateId,legs:label.legs,actions:label.actions,terminalMilliUnits:label.energy,elapsedSeconds:(label.instant-start)/1000,knownSubtotalCents:label.cash,cashCostCents,unknownComponents:[...label.unknown],terminalInventoryValueCents:inventory,adjustedCostCents:adjusted,comparisonCostCents:valued?adjusted:cashCostCents,timePenaltyCents:rounded(BigInt(label.instant-start)*BigInt(energy.ranking.valueOfTimeCentsPerHour),3600000n),extraSeconds:(label.instant-fastest)/1000,eligible:(cashCap===null||label.cash<=cashCap)&&(energy.ranking.maxExtraSeconds===null||label.instant-fastest<=energy.ranking.maxExtraSeconds*1000),...(cashCap===null?{}:{budgetStatus:label.cash>cashCap?'exceeded':label.unknown.length?'unverified':'within-declared-costs'}),departureInstant:timing.departureInstant,destinationInstant:iso(label.instant),timingRows:label.rows,finalContinuousDrivingSeconds:label.continuous,finalDailyDrivingSeconds:label.daily,constraintsComplete:label.unknownConstraints.length===0,unknownConstraints:[...label.unknownConstraints],constraintIssues:[...label.issues]};
  });
  const eligible=plans.filter(plan=>plan.eligible),groups=new Map();
  for(const plan of eligible){const key=valued?'valued':String(plan.terminalMilliUnits),group=groups.get(key)??[];group.push(plan);groups.set(key,group);}
  const frontiers=[...groups.entries()].sort(([a],[b])=>valued?0:Number(a)-Number(b)).map(([,group])=>({terminalMilliUnits:valued?null:group[0].terminalMilliUnits,planIds:group.filter(plan=>!group.some(other=>other!==plan&&other.comparisonCostCents!==null&&plan.comparisonCostCents!==null&&JSON.stringify(other.unknownComponents)===JSON.stringify(plan.unknownComponents)&&JSON.stringify(other.unknownConstraints)===JSON.stringify(plan.unknownConstraints)&&other.comparisonCostCents<=plan.comparisonCostCents&&other.elapsedSeconds<=plan.elapsedSeconds&&(other.comparisonCostCents<plan.comparisonCostCents||other.elapsedSeconds<plan.elapsedSeconds||lexical(other.planId,plan.planId)<0))).map(plan=>plan.planId)}));
  const budgetRelevant=plans.filter(plan=>plan.budgetStatus!=='exceeded');
  const unknownCandidateIds=[...new Set(budgetRelevant.filter(plan=>plan.unknownComponents.length||!plan.constraintsComplete).map(plan=>plan.candidateId))].sort(lexical),constraintsComplete=plans.length>0&&budgetRelevant.every(plan=>plan.constraintsComplete);
  const completeComparable=!exhausted&&eligible.length>0&&unknownCandidateIds.length===0&&(valued||energy.terminal.comparisonMode==='equal-inventory'&&groups.size===1);
  let cheapestPlanId=null,recommendedPlanId=null;
  const tie=(a,b)=>a.elapsedSeconds-b.elapsedSeconds||lexical(a.planId,b.planId);
  if(completeComparable){
    cheapestPlanId=[...eligible].sort((a,b)=>a.comparisonCostCents-b.comparisonCostCents||tie(a,b))[0].planId;
    const score=plan=>BigInt(plan.comparisonCostCents)*3600000n+BigInt(Date.parse(plan.destinationInstant)-start)*BigInt(energy.ranking.valueOfTimeCentsPerHour);
    recommendedPlanId=[...eligible].sort((a,b)=>{const delta=score(a)-score(b);return delta<0n?-1:delta>0n?1:tie(a,b);})[0].planId;
  }
  const status=exhausted?'search-limit':!plans.length?'no-feasible':!constraintsComplete?'incomplete':'ready';
  const recommendationBasis=exhausted?'search-limit':!plans.length?'no-feasible':cashCap!==null&&!cashFeasible.length?'cash-budget-exceeded':!constraintsComplete?'unknown-constraints':unknownCandidateIds.length?'unknown-costs':energy.terminal.comparisonMode==='explicit-inventory-value'&&!valued?'inventory-value-missing':!completeComparable?'unequal-terminal-inventory':'complete-cost-time';
  return {...base,status,plans,frontiers,recommendedPlanId,cheapestPlanId,completeComparable,constraintsComplete,unknownCandidateIds,recommendationBasis,destinationInstant:plans.find(plan=>plan.planId===recommendedPlanId)?.destinationInstant??null,constraintIssues:merge(plans.flatMap(plan=>plan.constraintIssues),!plans.length?[...constraintIssues,...[...rejections.values()].map(value=>value.code)]:[]),constraintRejections:[...rejections.values()]};
}
