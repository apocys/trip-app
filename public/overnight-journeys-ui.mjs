import {parseEnergyDecimal} from './energy-plan-ui.mjs';
import {icon} from './icons.mjs';
import {hydrateMilo,releaseMilo,setMiloState} from './motion.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {retainItineraryHotelQuotes,itineraryPlanForApply} from './itinerary-comparison-ui.mjs';
import {overnightHotelChoices} from './overnight-alternatives.mjs';
import {prepareOvernightJourneys} from './overnight-journeys.mjs';
import {overnightJourneysMessages} from './overnight-journeys-i18n.mjs';

const clone=value=>structuredClone(value);
const serialized=value=>{try{return JSON.stringify(value);}catch{return '';}};
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const ticket=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const sameParty=(a,b)=>a&&b&&['adults','children','rooms'].every(field=>a[field]===b[field]);
const human=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[+-]?\d{1,3}[.,]\d{3,}\s*[,;]\s*[+-]?\d{1,3}[.,]\d{3,}/g,'').trim().slice(0,240):'';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

/** Source areas and existing nights are checked without creating placeholder stops. */
export function overnightJourneyContext(current,areas,{now=Date.now()}={}) {
  if(!areas)return {reason:'need',nights:[]};
  const basic=current?.mode==='roads-stays'&&current?.energyDraft?.joint===false,advanced=current?.mode===undefined&&current?.energyDraft?.joint===true&&current?.journey?.energy?.vehicle;
  if(!basic&&!advanced)return {reason:'need',nights:[]};
  const road=liveHotelRoadContext(current.snapshot,{now});
  if(!road||areas?.roadIdentity!==road.identity||!Number.isFinite(areas?.expiry)||areas.expiry<=now||areas.expiry>road.expiry||!date(current.settings?.departureDate)||current.settings.departureDate!==current.journey?.context?.departureDate||!sameParty(current.settings?.party,current.journey?.context?.party))return {reason:'need',nights:[]};
  const anchors=(Array.isArray(areas.anchors)?areas.anchors:[]).filter(row=>row.kind==='overnight-anchor').sort((a,b)=>a.checkin?.localeCompare(b.checkin??'')||a.day-b.day);
  if(!anchors.length)return {reason:'noOvernight',nights:[]};
  if(anchors.length>2)return {reason:'unsupported',nights:[]};
  if(anchors.some((row,index)=>!ticket(row.anchorToken)||!Number.isInteger(row.day)||row.day!==index+1||!date(row.checkin)||!date(row.checkout)||Date.parse(row.checkout)-Date.parse(row.checkin)!==86400000||(index===0&&row.checkin!==current.settings.departureDate)||!Number.isFinite(instant(row.anchorExpiresAt))||instant(row.anchorExpiresAt)<=now||instant(row.anchorExpiresAt)>areas.expiry||index>0&&anchors[index-1].checkout!==row.checkin)||new Set(anchors.map(row=>row.anchorToken)).size!==anchors.length)return {reason:'mismatch',nights:[]};
  const stays=(current.snapshot?.stops??[]).filter(row=>row.kind==='stay'),nights=[];
  for(const anchor of anchors){
    const overlap=stays.filter(row=>row.checkin<anchor.checkout&&row.checkout>anchor.checkin);
    if(overlap.length>1||overlap.length===1&&(overlap[0].checkin!==anchor.checkin||overlap[0].checkout!==anchor.checkout||!sameParty(overlap[0].party,current.settings.party)))return {reason:'mismatch',nights:[]};
    nights.push({anchor:clone(anchor),stay:overlap[0]?clone(overlap[0]):null});
  }
  if(stays.some(stay=>!nights.some(row=>row.stay?.id===stay.id)))return {reason:'mismatch',nights:[]};
  return {reason:nights.every(row=>row.stay)?'noNewNight':'',nights};
}
const contextBinding=(current,areas)=>serialized({current,roadIdentity:areas?.roadIdentity});
const strictQuery=query=>({anchorToken:query.anchorToken,checkin:query.checkin,checkout:query.checkout,adults:query.adults,rooms:query.rooms,children:clone(query.children??query.childAges),guestNationality:query.guestNationality});
const queryParty=query=>({adults:query?.adults,children:(query?.children??query?.childAges)?.length,rooms:query?.rooms});
const displayPrices=result=>Object.fromEntries((result.hotels??[]).flatMap(hotel=>(hotel.offers??[]).map(offer=>[serialized([hotel.id,offer.id]),offer.price?{totalCents:Number.isSafeInteger(offer.price.totalCents)&&offer.price.totalCents>=0?offer.price.totalCents:null,currency:/^[A-Z]{3}$/.test(offer.price.currency??'')?offer.price.currency:null,complete:offer.price.complete===true}:null])));
function recordChoices(record,{now=Date.now()}={}) {
  const result=clone(record.result);
  for(const hotel of result.hotels??[])for(const offer of hotel.offers??[])offer.price=clone(record.displayPrices?.[serialized([hotel.id,offer.id])]??null);
  return overnightHotelChoices(result,record.query,{now}).map(choice=>({...choice,anchorToken:record.query.anchorToken}));
}

/** Session-only collector: another night's search retains earlier tickets, while
 * same-ticket detail observations may never renew rates, dates, points or prices. */
export function collectOvernightJourneyQuotes(records,result,query,areas,current,{now=Date.now()}={}) {
  const context=overnightJourneyContext(current,areas,{now}),binding=contextBinding(current,areas);
  let retained=(Array.isArray(records)?records:[]).filter(row=>row.binding===binding&&row.expiry>now).map(clone).slice(-24);
  if(context.reason||!result||!query)return freeze(retained);
  const anchor=context.nights.find(row=>row.anchor.anchorToken===query.anchorToken)?.anchor;
  if(!anchor||anchor.checkin!==query.checkin||anchor.checkout!==query.checkout||!sameParty(queryParty(query),current.settings.party))return freeze(retained);
  const ages=query.children??query.childAges;
  if(!Array.isArray(ages)||ages.length>4||ages.some(age=>!Number.isInteger(age)||age<0||age>17)||!/^[A-Z]{2}$/.test(query.guestNationality??''))return freeze(retained);
  const originalQuery=strictQuery(query),guests=serialized([originalQuery.adults,originalQuery.rooms,originalQuery.children,originalQuery.guestNationality]);
  const guestChanged=retained.some(row=>serialized([row.query.adults,row.query.rooms,row.query.children,row.query.guestNationality])!==guests);
  const previous=retained.find(row=>row.result.quoteToken===result.quoteToken);
  if(previous&&serialized(previous.query)!==serialized(originalQuery))return freeze(retained);
  const deadlines=[areas.expiry,instant(anchor.anchorExpiresAt),instant(current.sourceExpiry),instant(result.quoteExpiresAt),instant(result.fetchedAt)+600000];
  for(const field of ['roadExpiresAt','detailExpiresAt'])if(result[field]!==undefined)deadlines.push(instant(result[field]));
  const expiry=Math.min(...deadlines,previous?.expiry??Infinity);
  if(!Number.isFinite(expiry)||expiry<=now)return freeze(retained);
  const normalized=retainItineraryHotelQuotes(previous?[{expiry:previous.expiry,query:Object.fromEntries(Object.entries(previous.query).filter(([key])=>key!=='anchorToken')),result:previous.result}]:[],result,originalQuery,{now}).find(row=>row.result.quoteToken===result.quoteToken);
  if(!normalized)return freeze(retained);
  // Normalized rate DTOs omit supplier coverage. Preserve an observed limitation
  // monotonically: a later detail reply cannot erase known truncation, and an
  // omitted/false flag still supplies no exhaustive-coverage promise.
  if(previous?.result.truncated===true||result.truncated===true)normalized.result.truncated=true;
  if(guestChanged)retained=[];
  normalized.expiry=Math.min(normalized.expiry,expiry);normalized.result.quoteExpiresAt=new Date(normalized.expiry).toISOString();
  for(const field of ['roadExpiresAt','detailExpiresAt']){
    const values=[previous?.result[field],result[field]].filter(value=>value!==undefined).map(instant);
    if(values.length)normalized.result[field]=new Date(Math.min(normalized.expiry,...values)).toISOString();
  }
  const record={...normalized,query:originalQuery,binding,displayPrices:previous?clone(previous.displayPrices):displayPrices(result)};
  const index=retained.findIndex(row=>row.result.quoteToken===record.result.quoteToken);
  if(index>=0)retained[index]=record;else retained.push(record);
  return freeze(retained.slice(-24));
}

/** Explicit complete combinations. The comparison panel still owns Apply. */
export function createOvernightJourneys({container,getLanguage,getCurrentPlan,getExistingPlans,onPreparedPlans,onFeedback=message=>{},route=null,getFuelSelection=()=>null,prepareCombined=null,getFuelPool=()=>({status:'ready',selection:null}),getChargingPool=()=>({status:'ready',selection:null}),prepareAutomatic=null,onAutomaticResult=result=>{},onApplyPlan=null,onEditProfile=null}) {
  let automaticResult=null,automaticProgress=null,activeKind='',automaticPoolKey='',areas=null,records=[],nightDrafts={},combined=false,fuelPositions={},fuelKey='',fuelOpen=true,positions={},proposals=[{}],status='',open=true,contextKey='',generation=0,controller=null,expiryTimer=null,destroyed=false;
  const language=()=>getLanguage()==='fr'?'fr':'en',t=key=>overnightJourneysMessages[language()][key]??'',online=()=>globalThis.navigator?.onLine!==false;
  const current=()=>{try{return getCurrentPlan();}catch{return null;}};
  const existing=()=>{try{const plans=getExistingPlans();return Array.isArray(plans)?plans:[];}catch{return [];}};
  const capacity=()=>Math.max(0,3-existing().length);
  const invalidate=()=>{controller?.abort();controller=null;generation++;automaticResult=null;automaticProgress=null;activeKind='';};
  const choices=anchor=>records.filter(record=>record.query.anchorToken===anchor.anchorToken&&record.expiry>Date.now()).flatMap(record=>recordChoices(record)).filter((choice,index,all)=>all.findIndex(row=>row.key===choice.key)===index);
  const notify=code=>{status=Object.hasOwn(overnightJourneysMessages.en,code)?code:'unavailable';onFeedback(t(status));};
  function clearSelection(){positions={};proposals=[{}];nightDrafts={};combined=false;fuelPositions={};}
  const advanced=value=>value?.mode===undefined&&value?.energyDraft?.joint===true;
  const fuelSelection=()=>{try{return getFuelSelection();}catch{return null;}};
  const electric=value=>value?.journey?.energy?.vehicle?.kind==='ev';
  const energyPool=()=>{try{const value=(electric(current())?getChargingPool:getFuelPool)();return value?.status==='ready'&&Object.hasOwn(value,'selection')?value:{status:'unavailable',reason:value?.reason??'pool-invalid'};}catch{return {status:'unavailable',reason:'pool-invalid'};}};
  const poolReason=pool=>pool?.reason==='expired'?'expired':electric(current())?pool?.reason==='charging-pool-limit'?'autoChargingLimit':'autoChargingInvalid':pool?.reason==='fuel-pool-limit'?'autoFuelLimit':'autoFuelInvalid';
  function selectedFuel(value=fuelSelection()){
    if(!value||!['multi-stop-split','two-stop-split'].includes(value.purchaseMode)||!Array.isArray(value.stationIds)||value.stationIds.length<2||value.stationIds.length>8||new Set(value.stationIds).size!==value.stationIds.length||!Array.isArray(value.fuelRecord?.sources)||value.stationIds.some(id=>!value.fuelRecord.sources.some(row=>row.stationId===id)))return null;
    return value;
  }
  function nightAssumptions(context){
    const rows=[];for(const {anchor,stay} of context.nights){if(stay)continue;const raw=nightDrafts[anchor.anchorToken]??{},activityMinutes=parseEnergyDecimal(raw.activityMinutes,0,1440),restMinutes=parseEnergyDecimal(raw.restMinutes,0,1440),nextDepartureTime=raw.nextDepartureTime,extraCostCents=(raw.extraCost??'').trim()===''?null:parseEnergyDecimal(raw.extraCost,2,1000000000);
      if(activityMinutes===null||restMinutes===null||!/^([01]\d|2[0-3]):[0-5]\d$/.test(nextDepartureTime??'')||(raw.extraCost??'').trim()!==''&&extraCostCents===null)return null;
      rows.push({anchorToken:anchor.anchorToken,activityMinutes,restMinutes,nextDepartureTime,extraCostCents});
    }return rows;
  }
  function combinedPlacements(context,fuel){
    if(!fuel)return null;const order=['origin',...context.nights.map(row=>'night:'+row.anchor.anchorToken),'end'];let last=-1;const rows=[];
    for(const stationId of fuel.stationIds){const position=fuelPositions[stationId],index=order.indexOf(position);if(index<0||index<last)return null;last=index;rows.push({stationId,position});}return rows;
  }
  function scheduleExpiry(){
    clearTimeout(expiryTimer);
    const deadlines=[areas?.expiry,...(areas?.anchors??[]).map(row=>instant(row.anchorExpiresAt)),...records.map(row=>row.expiry),...records.flatMap(row=>(row.result.hotels??[]).map(hotel=>instant(hotel.pointExpiresAt))),...existing().map(row=>row.expiry),...(automaticResult?.plans??[]).map(row=>row.expiry),instant(automaticResult?.assessment?.quoteExpiresAt),automaticResult?.search?.expiry].filter(value=>Number.isFinite(value)&&value>Date.now());
    if(deadlines.length)expiryTimer=setTimeout(()=>{if(!destroyed)render();},Math.min(2147483647,Math.max(1,Math.min(...deadlines)-Date.now()+1)));
  }
  function checkCurrent(){
    const value=current(),next=serialized(value),nextFuel=serialized(fuelSelection()),nextPool=serialized(energyPool());
    if(automaticPoolKey&&nextPool!==automaticPoolKey&&(automaticResult||activeKind==='automatic')){invalidate();status=electric(value)?'chargingChanged':'fuelChanged';}automaticPoolKey=nextPool;
    if(automaticResult&&(automaticResult.search.expiry<=Date.now()||automaticResult.plans.some(row=>row.expiry<=Date.now())||instant(automaticResult.assessment.quoteExpiresAt)<=Date.now())){invalidate();status='expired';}
    if(fuelKey&&nextFuel!==fuelKey){if(combined)invalidate();fuelPositions={};if(combined)status='fuelChanged';}fuelKey=nextFuel;
    if(contextKey&&next!==contextKey){invalidate();records=[];clearSelection();status='changed';}
    contextKey=next;
    if(!online()){invalidate();records=[];clearSelection();status='offline';}
    if(areas&&areas.expiry<=Date.now()){invalidate();records=[];clearSelection();status='expired';}
    else if(records.some(row=>row.expiry<=Date.now())){invalidate();records=records.filter(row=>row.expiry>Date.now());}
    if(proposals.length>capacity()&&!automaticResult){invalidate();clearSelection();status='limit';}
    const context=overnightJourneyContext(value,areas),options=Object.fromEntries(context.nights.map(row=>[row.anchor.anchorToken,choices(row.anchor)]));
    for(const proposal of proposals)for(const [anchorToken,key] of Object.entries(proposal))if(!options[anchorToken]?.some(row=>row.key===key)){invalidate();delete proposal[anchorToken];status='expired';}
    const stops=value?.snapshot?.stops??[];
    for(const token of Object.keys(positions))if(positions[token]!==null&&!stops.some(row=>row.id===positions[token])){invalidate();delete positions[token];status='changed';}
    scheduleExpiry();return {value,context,options,stops,dayTrip:context.reason==='noOvernight'&&!stops.some(stop=>stop.kind==='stay')};
  }
  function dateLabel(value){try{return new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(`${value}T12:00:00Z`));}catch{return '';}}
  function price(choice){const value=choice.price;if(value?.complete!==true||!Number.isSafeInteger(value.totalCents)||value.totalCents<0||!/^[A-Z]{3}$/.test(value.currency??''))return t('unknownPrice');try{return new Intl.NumberFormat(language()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:value.currency}).format(value.totalCents/100);}catch{return t('unknownPrice');}}
  const ready=({value,context,options,stops})=>(!advanced(value)||nightAssumptions(context)!==null)&&(!combined||advanced(value)&&typeof prepareCombined==='function'&&combinedPlacements(context,selectedFuel())!==null)&&!context.reason&&capacity()>=proposals.length&&proposals.length>0&&context.nights.every(({anchor,stay})=>stay||(!stops.length||Object.hasOwn(positions,anchor.anchorToken))&&proposals.every(row=>options[anchor.anchorToken]?.some(choice=>choice.key===row[anchor.anchorToken])));
  const nightsReady=({context,options,stops})=>(!context.reason||context.reason==='noNewNight')&&proposals.length>0&&context.nights.every(({anchor,stay})=>stay||(!stops.length||Object.hasOwn(positions,anchor.anchorToken))&&proposals.every(row=>options[anchor.anchorToken]?.some(choice=>choice.key===row[anchor.anchorToken])));
  const automaticReady=view=>online()&&advanced(view.value)&&typeof prepareAutomatic==='function'&&(view.dayTrip?(capacity()>0||typeof onApplyPlan==='function'):capacity()>0&&nightsReady(view)&&nightAssumptions(view.context)!==null)&&energyPool().status==='ready';
  function getAutomaticState(){
    if(destroyed)return {ready:false,busy:false,reason:'road'};
    if(!areas&&!controller&&!records.length&&!automaticResult)return {ready:false,busy:false,reason:online()?'road':'offline'};
    const view=checkCurrent(),pool=energyPool(),ready=automaticReady(view);
    const reason=controller?'busy':!online()?'offline':!areas?'road':!advanced(view.value)?'inputs':view.context.reason&&!view.dayTrip&&view.context.reason!=='noNewNight'?'road':pool.status!=='ready'?(electric(view.value)?'charging':'fuel'):!capacity()&&!(view.dayTrip&&typeof onApplyPlan==='function')?'limit':!ready?'nights':'ready';
    return {ready:ready&&!controller,busy:Boolean(controller),reason};
  }
  function overnightBatch(view,kept){return {areas:clone(areas),hotelRecords:records.map(({expiry,query,result})=>clone({expiry,query,result})),proposals:proposals.map(proposal=>({nights:view.context.nights.map(({anchor,stay})=>({anchorToken:anchor.anchorToken,choiceKey:stay?null:proposal[anchor.anchorToken],beforeStopId:stay?null:view.stops.length?positions[anchor.anchorToken]:null}))})),existingPlans:kept,...(advanced(view.value)?{nightAssumptions:nightAssumptions(view.context)}:{})};}
  function automaticChoices(){
    if(!automaticResult)return [];const assessment=automaticResult.assessment,byId=new Map(automaticResult.plans.map(plan=>[plan.id,plan])),maximum=current()?.journey?.energy?.ranking?.maxExtraSeconds;
    const feasible=(assessment.plans??[]).filter(row=>row.constraintsComplete===true&&row.budgetStatus!=='exceeded'&&(maximum===null||maximum===undefined||row.extraSeconds<=maximum)&&byId.has(row.candidateId)).sort((a,b)=>automaticResult.plans.findIndex(plan=>plan.id===a.candidateId)-automaticResult.plans.findIndex(plan=>plan.id===b.candidateId)),frontier=new Set((assessment.frontiers??[]).flatMap(row=>row.planIds??[]));
    const winner=assessment.completeComparable===true&&assessment.status==='ready'?feasible.find(row=>row.planId===assessment.recommendedPlanId&&Number.isSafeInteger(row.cashCostCents)&&row.cashCostCents>=0&&!(row.unknownComponents??[]).length):null,ordered=[...(winner?[winner]:[]),...feasible.filter(row=>row!==winner&&frontier.has(row.planId)),...feasible.filter(row=>row!==winner&&!frontier.has(row.planId))];
    return ordered.filter((row,index,list)=>list.findIndex(other=>other.candidateId===row.candidateId)===index).slice(0,3).map(row=>({row,plan:byId.get(row.candidateId),recommended:row===winner}));
  }
  function money(cents){if(!Number.isSafeInteger(cents)||cents<0)return t('unknownPrice');return new Intl.NumberFormat(language()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:'EUR'}).format(cents/100);}
  function elapsed(seconds){if(!Number.isFinite(seconds)||seconds<0)return t('unknownPrice');const minutes=Math.round(seconds/60),days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60),rest=minutes%60;return [days?`${days}${t('autoDays')}`:'',hours?`${hours}h`:'',rest||!days&&!hours?`${rest}min`:''].filter(Boolean).join(' ');}
  function automaticPlaces(plan){
    const stops=plan.snapshot?.stops??[],rows=stops.map(stop=>({point:stop.point,icon:stop.kind==='stay'?'bed':(plan.journey?.energy?.evSessions??[]).some(row=>row.stopId===stop.id)?'bolt':electric(current())?'clock':'fuel'}));
    if(!stops.some(stop=>stop.kind==='stay')){if(plan.snapshot?.origin)rows.unshift({point:plan.snapshot.origin,icon:'car'});if(plan.snapshot?.destination)rows.push({point:plan.snapshot.destination,icon:'pin'});}
    return rows.map(row=>`<li>${icon(row.icon)}<span>${escape(human(row.point?.label))}</span></li>`).join('');
  }
  function automaticCards(){
    if(!automaticResult)return '';const assessment=automaticResult.assessment,options=automaticChoices();
    const reason=assessment.status==='no-feasible'||!options.length?'autoNoFeasible':assessment.completeComparable!==true?'autoUnknown':'autoComplete';
    return `<section class="overnight-journeys-auto" data-overnight-journeys-auto-results aria-label="${escape(t('autoResults'))}"><p class="overnight-note">${escape(t(reason))}</p>${options.map(({row,plan,recommended},index)=>`<article class="overnight-journeys-version"><div class="overnight-journeys-auto-head"><b>${escape(t('option'))} ${index+1}</b>${recommended?`<span class="overnight-journeys-auto-badge">${icon('check')}${escape(t('autoRecommended'))}</span>`:`<span class="overnight-journeys-auto-badge">${escape(t('autoUnknownBadge'))}</span>`}</div><ol class="overnight-journeys-auto-stops">${automaticPlaces(plan)}</ol><div class="overnight-journeys-auto-cost"><span>${icon('wallet')}<b>${escape(money(row.knownSubtotalCents))}</b><small>${escape(t('autoSubtotal'))}</small></span><span>${icon('clock')}${escape(elapsed(row.elapsedSeconds))}<small>${escape(t('autoMinutes'))}</small></span></div><button type="button" class="overnight-button" data-overnight-journeys-auto-keep="${escape(plan.id)}" data-overnight-journeys-focus="auto-keep-${escape(plan.id)}" ${controller||!capacity()||existing().some(value=>value.id===plan.id)?'disabled':''}>${icon('plus')}${escape(t('autoKeep'))}</button>${typeof onApplyPlan==='function'?`<button type="button" class="overnight-button" data-overnight-journeys-auto-apply="${escape(plan.id)}" ${controller?'disabled':''}>${icon('arrow')}${escape(t('autoApply'))}</button>`:''}</article>`).join('')}<p class="overnight-note">${escape(t('autoScope'))}</p></section>`;
  }
  function render(){
    if(destroyed)return;
    if(!areas&&!controller&&!records.length&&!automaticResult){container.hidden=true;releaseMilo(container);container.replaceChildren();return;}
    const panel=container.querySelector('[data-overnight-journeys-panel]'),fuelPanel=container.querySelector('[data-overnight-journeys-fuel-panel]');if(panel)open=panel.open;if(fuelPanel)fuelOpen=fuelPanel.open;
    const view=checkCurrent(),busy=Boolean(controller),focused=typeof document==='undefined'?null:document.activeElement,focusKey=typeof HTMLElement!=='undefined'&&focused instanceof HTMLElement&&container.contains(focused)?focused.getAttribute('data-overnight-journeys-focus'):null,selection=typeof HTMLInputElement!=='undefined'&&focused instanceof HTMLInputElement&&typeof focused.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;
    container.hidden=!areas;container.classList.add('overnight-journeys');releaseMilo(container);
    if(container.hidden){container.replaceChildren();return;}
    const {context,options,stops,dayTrip}=view;
    const nightTitle=anchor=>`${t('night')} ${anchor.day} · ${dateLabel(anchor.checkin)} – ${dateLabel(anchor.checkout)}`;
    const inputField=(anchor,name,label,type='text')=>`<label class="overnight-stay"><span>${icon(name==='nextDepartureTime'?'clock':name==='extraCost'?'wallet':'bed')}${escape(t(label))}</span><input type="${type}" inputmode="${name==='extraCost'?'decimal':'numeric'}" data-overnight-journeys-assumption="${name}" data-anchor="${escape(anchor.anchorToken)}" data-overnight-journeys-focus="${name}-${escape(anchor.anchorToken)}" value="${escape(nightDrafts[anchor.anchorToken]?.[name]??'')}" ${name!=='extraCost'?'required':''} ${busy?'disabled':''}></label>`;
    const declarations=advanced(view.value)?`<div class="overnight-journeys-declarations">${context.nights.filter(row=>!row.stay).map(({anchor})=>`<fieldset class="overnight-journeys-version"><legend>${escape(nightTitle(anchor))}</legend><div class="overnight-journeys-grid">${inputField(anchor,'activityMinutes','activity')}${inputField(anchor,'restMinutes','rest')}${inputField(anchor,'nextDepartureTime','departure','time')}${inputField(anchor,'extraCost','extraCost')}</div><p class="overnight-note">${escape(t('unknownFees'))}</p></fieldset>`).join('')}</div>`:'';
    const fuel=selectedFuel(),fuelFields=advanced(view.value)&&!electric(view.value)?`<label class="overnight-journeys-combined"><input type="checkbox" data-overnight-journeys-combined data-overnight-journeys-focus="combined" ${combined?'checked':''} ${busy?'disabled':''}><span>${icon('fuel')}${escape(t('combined'))}</span></label>${combined?fuel?`<details class="overnight-journeys-fuel" data-overnight-journeys-fuel-panel ${fuelOpen?'open':''}><summary>${icon('pin')}${escape(t('fuelPlaces'))}</summary><div class="overnight-journeys-fuel-scroll">${fuel.stationIds.map((id,index)=>`<label class="overnight-stay"><span>${icon('fuel')}${index+1} · ${escape(human(fuel.fuelRecord.sources.find(row=>row.stationId===id).point?.label))}</span><select data-overnight-journeys-fuel-position="${escape(id)}" data-overnight-journeys-focus="fuel-${escape(id)}" ${busy?'disabled':''}><option value="">${escape(t('choosePosition'))}</option>${[['origin',t('origin')],...context.nights.map(({anchor})=>['night:'+anchor.anchorToken,t('before')+' '+nightTitle(anchor)]),['end',t('end')]].map(([position,label])=>`<option value="${escape(position)}" ${fuelPositions[id]===position?'selected':''}>${escape(label)}</option>`).join('')}</select></label>`).join('')}</div><p class="overnight-note">${escape(t('fuelOrder'))}</p></details>`:`<p class="overnight-note" data-overnight-journeys-fuel-reason>${escape(t('chooseFuel'))}</p>`:''}`:'';
    container.innerHTML=`<details class="overnight-panel" data-overnight-journeys-panel ${open?'open':''}><summary>${icon(dayTrip?'route':'bed')}<span>${escape(t(dayTrip?'dayTitle':'title'))}<small>${escape(t(dayTrip?'dayIntro':'intro'))}</small></span>${icon('chevron')}</summary><div class="overnight-body">${dayTrip&&!advanced(view.value)?`<p class="overnight-note">${escape(t('dayNeed'))}</p>${typeof onEditProfile==='function'?`<button type="button" class="overnight-button" data-day-trip-profile>${icon('car')}${escape(t('dayProfile'))}</button>`:''}`:''}${!dayTrip&&context.reason?`<p class="overnight-note" data-overnight-journeys-reason>${escape(t(context.reason))}</p>`:''}${!context.reason?`${declarations}${fuelFields}${context.nights.map(({anchor,stay})=>stay?`<p class="overnight-journeys-locked" data-overnight-journeys-locked>${icon('bed')}<span><b>${escape(nightTitle(anchor))}</b><small>${escape(t('locked'))} · ${escape(human(stay.point.label))}</small></span></p>`:stops.length?`<label class="overnight-stay"><span>${icon('bed')}${escape(nightTitle(anchor))} · ${escape(t('position'))}</span><select data-overnight-journeys-position="${escape(anchor.anchorToken)}" data-overnight-journeys-focus="position-${escape(anchor.anchorToken)}" ${busy?'disabled':''}><option value="" ${!Object.hasOwn(positions,anchor.anchorToken)?'selected':''}>${escape(t('choosePosition'))}</option>${stops.map(stop=>`<option value="${escape(stop.id)}" ${positions[anchor.anchorToken]===stop.id?'selected':''}>${escape(t('before'))} ${escape(human(stop.point.label))}</option>`).join('')}<option value="__end" ${Object.hasOwn(positions,anchor.anchorToken)&&positions[anchor.anchorToken]===null?'selected':''}>${escape(t('end'))}</option></select></label>`:'').join('')}<label class="overnight-stay"><span>${icon('layers')}${escape(t('versions'))}</span><select data-overnight-journeys-versions data-overnight-journeys-focus="versions" ${busy||!capacity()?'disabled':''}>${Array.from({length:Math.max(1,capacity())},(_,index)=>`<option value="${index+1}" ${proposals.length===index+1?'selected':''}>${index+1}</option>`).join('')}</select></label>${proposals.map((proposal,index)=>`<fieldset class="overnight-journeys-version"><legend>${escape(t('option'))} ${index+1}</legend>${context.nights.filter(row=>!row.stay).map(({anchor})=>{const available=options[anchor.anchorToken]??[],selected=available.find(choice=>choice.key===proposal[anchor.anchorToken]);return `<label class="overnight-stay"><span>${icon('bed')}${escape(nightTitle(anchor))}</span><select aria-label="${escape(t('option')+' '+(index+1)+' · '+nightTitle(anchor)+' · '+t('hotel'))}" data-overnight-journeys-choice data-version="${index}" data-anchor="${escape(anchor.anchorToken)}" data-overnight-journeys-focus="choice-${index}-${escape(anchor.anchorToken)}" ${busy||!available.length?'disabled':''}><option value="">${escape(t('choose'))}</option>${available.map(choice=>`<option value="${escape(choice.key)}" ${selected?.key===choice.key?'selected':''}>${escape(human(choice.name))} · ${escape(human(choice.room))} · ${escape(price(choice))}</option>`).join('')}</select></label>${selected?`<div class="overnight-journeys-selection"><span class="overnight-place">${icon('pin')}<span>${escape(human(selected.address)||human(selected.point.label))}</span></span><span class="overnight-price"><b>${escape(price(selected))}</b><small>${escape(t('wholeStay'))}</small></span>${selected.phone?`<a class="overnight-journeys-phone" href="tel:${escape(selected.phone)}">${icon('phone')}${escape(t('phone'))}</a>`:''}</div>`:!available.length?`<p class="overnight-note" data-overnight-journeys-search>${escape(t('search'))}</p>`:''}`;}).join('')}</fieldset>`).join('')}`:''}<div class="overnight-actions">${(dayTrip||advanced(view.value))&&typeof prepareAutomatic==='function'?`<button type="button" class="overnight-button overnight-primary" data-overnight-journeys-automatic data-overnight-journeys-focus="automatic" ${busy||!automaticReady(view)?'disabled':''}>${icon('route')}${escape(t('automatic'))}</button>`:''}${!dayTrip?`<button type="button" class="overnight-button ${advanced(view.value)&&typeof prepareAutomatic==='function'?'':'overnight-primary'}" data-overnight-journeys-build data-overnight-journeys-focus="build" ${busy||!online()||!ready(view)?'disabled':''}>${icon('route')}${escape(t('build'))}</button>`:''}${busy?`<button type="button" class="overnight-button" data-overnight-journeys-cancel data-overnight-journeys-focus="cancel">${escape(t('cancel'))}</button>`:''}</div>${busy?`<div class="overnight-loading" role="status"><img data-milo src="/assets/mascot/think.png" alt="" width="44" height="44"><span>${escape(t('loading'))}${automaticProgress?` <small data-overnight-journeys-progress>${automaticProgress.completed}/${automaticProgress.total}</small>`:''}<progress aria-label="${escape(t('loading'))}"></progress></span></div>`:`<p class="overnight-status" role="status" aria-live="polite" data-overnight-journeys-status>${escape(t(status||(!capacity()?'limit':'')))}</p>`}${advanced(view.value)&&typeof prepareAutomatic==='function'&&energyPool().status!=='ready'?`<p class="overnight-note" data-overnight-journeys-auto-reason>${escape(t(poolReason(energyPool())))}</p>`:''}${automaticCards()}${electric(view.value)?`<p class="overnight-note">${escape(t('autoChargingScope'))}</p>`:''}<p class="overnight-note">${escape(t(dayTrip?'dayScope':'scope'))}</p></div></details>`;
    if(busy){hydrateMilo(container);setMiloState(container.querySelector('img[data-milo]'),'think');}
    if(focusKey){const node=[...container.querySelectorAll('[data-overnight-journeys-focus]')].find(node=>node.getAttribute('data-overnight-journeys-focus')===focusKey);if(typeof HTMLElement!=='undefined'&&node instanceof HTMLElement&&!node.hasAttribute('disabled')){node.focus({preventScroll:true});if(selection&&node instanceof HTMLInputElement&&typeof node.setSelectionRange==='function')node.setSelectionRange(selection[0],selection[1]);}}
  }
  const requestRoad=route??(async(request,{signal})=>{const response=await fetch('/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal});if(!response.ok)throw new TypeError(response.status===429?'retry':'unavailable');return response.json();});
  async function build(){
    const view=checkCurrent();if(!online()){notify('offline');render();return;}if(!ready(view)){notify(view.context.reason||'invalid');render();return;}
    invalidate();const active=new AbortController(),version=generation,fuelIdentity=serialized(fuelSelection()),identity=contextKey,areasIdentity=serialized(areas),kept=clone(existing()),keptIdentity=serialized(kept),recordIdentity=serialized(records);controller=active;status='';
    const isCurrent=()=>!destroyed&&!active.signal.aborted&&version===generation&&identity===serialized(current())&&areasIdentity===serialized(areas)&&keptIdentity===serialized(existing())&&recordIdentity===serialized(records)&&(!combined||fuelIdentity===serialized(fuelSelection()))&&online();
    render();
    try{
      const overnight=overnightBatch(view,kept),options={route:requestRoad,signal:active.signal,isCurrent};
      const plans=combined?await prepareCombined(clone(view.value),{overnight,fuel:clone(selectedFuel()),placements:combinedPlacements(view.context,selectedFuel()),existingPlans:kept},options):await prepareOvernightJourneys(clone(view.value),overnight,options);
      if(!isCurrent())return;if(onPreparedPlans(plans)!==true){notify('changed');return;}clearSelection();notify('prepared');
    }catch(error){if(!active.signal.aborted&&version===generation)notify(error?.message);}
    finally{if(controller===active){controller=null;render();}}
  }
  async function findAutomatic(){
    if(destroyed||controller)return;
    const view=checkCurrent(),pool=energyPool();if(!automaticReady(view)){notify(!online()?'offline':pool.status!=='ready'?poolReason(pool):view.dayTrip?advanced(view.value)?'dayInvalid':'dayNeed':'invalid');render();return;}
    invalidate();const active=new AbortController(),version=generation,identity=contextKey,areasIdentity=serialized(areas),recordIdentity=serialized(records),poolIdentity=serialized(pool),keptIdentity=serialized(existing());controller=active;activeKind='automatic';status='';
    const isCurrent=()=>!destroyed&&!active.signal.aborted&&version===generation&&identity===serialized(current())&&areasIdentity===serialized(areas)&&recordIdentity===serialized(records)&&poolIdentity===serialized(energyPool())&&keptIdentity===serialized(existing())&&online();
    const input={overnight:view.dayTrip?null:overnightBatch(view,[]),...(electric(view.value)?{charging:clone(pool.selection)}:{fuel:clone(pool.selection)}),existingPlans:[]};render();
    try{
      const result=await prepareAutomatic(clone(view.value),input,{route:requestRoad,signal:active.signal,isCurrent,onProgress:value=>{if(isCurrent()&&Number.isInteger(value?.completed)&&Number.isInteger(value?.total)&&value.completed>=0&&value.total>0&&value.completed<=value.total){automaticProgress={completed:value.completed,total:value.total};render();}}});
      if(!isCurrent())return;if(!result||result.search?.complete!==true||!Number.isFinite(result.search.expiry)||result.search.expiry<=Date.now()||result.assessment?.search?.exhaustive===false||result.assessment?.status==='search-limit')throw new TypeError('autoLimit');
      if(!Array.isArray(result.plans)||result.plans.some(plan=>!plan||typeof plan.id!=='string'||!Number.isFinite(plan.expiry)||plan.expiry<=Date.now())||!Array.isArray(result.assessment?.plans))throw new TypeError('unavailable');
      const captured=freeze(clone(result));onAutomaticResult(captured);if(!isCurrent())return;automaticResult=captured;status=automaticChoices().length?'autoPrepared':'autoNoFeasible';
    }catch(error){if(!active.signal.aborted&&version===generation)notify(['search-limit','searchLimit'].includes(error?.message)?'autoLimit':error?.message==='noFeasible'?'autoNoFeasible':view.dayTrip&&error?.message==='invalid'?'dayInvalid':error?.message);}
    finally{if(controller===active){controller=null;activeKind='';automaticProgress=null;render();}}
  }
  function materializedChoice(id){
    const view=checkCurrent();if(controller||!online()||!automaticResult||!view.dayTrip&&view.context.reason&&view.context.reason!=='noNewNight')throw new TypeError(!online()?'offline':'changed');
    const choice=automaticChoices().find(value=>value.plan.id===id);if(!choice||choice.plan.expiry<=Date.now())throw new TypeError('expired');
    return itineraryPlanForApply(choice.plan,automaticResult.assessment,automaticResult.plans,{planId:choice.row.planId});
  }
  function keepAutomatic(id){try{if(!capacity()||existing().some(value=>value.id===id))throw new TypeError('changed');const selected=materializedChoice(id);if(onPreparedPlans([selected])!==true)throw new TypeError('changed');notify('autoKept');}catch(error){notify(error.message);}render();}
  function applyAutomatic(id){if(typeof onApplyPlan!=='function')return;try{const selected=materializedChoice(id);if(onApplyPlan(selected)!==false){invalidate();notify('autoApplied');}}catch(error){notify(error.message);}render();}

  function change(event){const input=event.target;if(input instanceof HTMLInputElement&&input.hasAttribute('data-overnight-journeys-combined')){invalidate();combined=input.checked;status='';render();return;}if(!(input instanceof HTMLSelectElement))return;invalidate();status='';if(input.hasAttribute('data-overnight-journeys-fuel-position')){const id=input.getAttribute('data-overnight-journeys-fuel-position');if(input.value)fuelPositions[id]=input.value;else delete fuelPositions[id];}else if(input.hasAttribute('data-overnight-journeys-position')){const token=input.getAttribute('data-overnight-journeys-position');if(input.value==='')delete positions[token];else positions[token]=input.value==='__end'?null:input.value;}else if(input.hasAttribute('data-overnight-journeys-versions')){const count=Number(input.value);if(Number.isInteger(count)&&count>=1&&count<=capacity())proposals=Array.from({length:count},(_,index)=>proposals[index]??{});}else if(input.hasAttribute('data-overnight-journeys-choice')){const index=Number(input.getAttribute('data-version')),token=input.getAttribute('data-anchor');if(proposals[index]){if(input.value)proposals[index][token]=input.value;else delete proposals[index][token];}}render();}
  function input(event){const node=event.target;if(!(node instanceof HTMLInputElement)||!node.hasAttribute('data-overnight-journeys-assumption'))return;const token=node.getAttribute('data-anchor'),field=node.getAttribute('data-overnight-journeys-assumption');if(!['activityMinutes','restMinutes','nextDepartureTime','extraCost'].includes(field))return;invalidate();(nightDrafts[token]??={})[field]=node.value;status='';render();}
  function click(event){const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLButtonElement)||button.disabled)return;if(button.hasAttribute('data-day-trip-profile'))onEditProfile?.();else if(button.hasAttribute('data-overnight-journeys-auto-apply'))applyAutomatic(button.getAttribute('data-overnight-journeys-auto-apply'));else if(button.hasAttribute('data-overnight-journeys-automatic'))void findAutomatic();else if(button.hasAttribute('data-overnight-journeys-auto-keep'))keepAutomatic(button.getAttribute('data-overnight-journeys-auto-keep')??automaticChoices()[0]?.plan.id);else if(button.hasAttribute('data-overnight-journeys-build'))void build();else if(button.hasAttribute('data-overnight-journeys-cancel')){invalidate();status='cancelled';render();}}
  function toggle(event){if(event.target instanceof HTMLDetailsElement&&event.target.hasAttribute('data-overnight-journeys-panel')&&container.contains(event.target)&&event.target===container.querySelector('[data-overnight-journeys-panel]'))open=event.target.open;}
  function clearWork(){invalidate();records=[];clearSelection();status=online()?'cancelled':'offline';render();}
  function clearGuestQuotes(){if(destroyed)return;invalidate();records=[];clearSelection();status='changed';render();}
  function reset(){invalidate();areas=null;records=[];clearSelection();status='';contextKey='';render();}
  function setStayAreas(value){if(destroyed)return;const next=serialized(value);if(next!==serialized(areas)){invalidate();areas=value?clone(value):null;records=[];clearSelection();status='';contextKey=serialized(current());}render();}
  function setHotelQuotes(value,query){if(destroyed)return;checkCurrent();const next=collectOvernightJourneyQuotes(records,value,query,areas,current());if(serialized(next)!==serialized(records)){invalidate();records=clone(next);status='';}render();}
  container.addEventListener('click',click);container.addEventListener('change',change);container.addEventListener('input',input);container.addEventListener('toggle',toggle,true);globalThis.addEventListener?.('offline',clearWork);globalThis.addEventListener?.('pagehide',clearWork);render();
  return {revokeContext(){if(destroyed)return;invalidate();clearTimeout(expiryTimer);records=[];clearSelection();status='changed';container.hidden=true;},getAutomaticState,getSourceRecords(){if(!records.length&&!controller)return [];checkCurrent();return clone(records);},getAutomaticRevision(){if(areas||controller||records.length||automaticResult)checkCurrent();return generation;},findAutomatic,setStayAreas,setHotelQuotes,clearGuestQuotes,syncFuelSelection:render,sync:render,render,reset,destroy(){destroyed=true;invalidate();clearTimeout(expiryTimer);releaseMilo(container);container.removeEventListener('click',click);container.removeEventListener('change',change);container.removeEventListener('input',input);container.removeEventListener('toggle',toggle,true);globalThis.removeEventListener?.('offline',clearWork);globalThis.removeEventListener?.('pagehide',clearWork);container.replaceChildren();}};
}

// Display-only collector prices are separate from private quote selectors.
export {recordChoices as overnightRecordChoices};
