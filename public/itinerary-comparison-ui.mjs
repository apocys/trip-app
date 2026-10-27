import {buildDiningWalkingHandoffs} from './navigation.mjs';
import {assessStayDining} from '../shared/stay-dining.mjs';
import {icon} from './icons.mjs';
import {evSessionActionPrice,evSessionClockCurrent} from './ev-session-clock.mjs';
import {journeyRequestFromDraft,declaredJourneyActivity} from './energy-plan-ui.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {mealsForStops,normalizeTripMeals,emptyTripMeals,tripMealPolicy,assessTripMeals,tripMealCount,stayDiningTiming} from './trip-meals.mjs';
import {normalizeTripSchedule,resolveScheduleLocal,assessTripSchedule} from './trip-schedule.mjs';
import {normalizeTripExpenses,tripExpenseCosts,tripExpensesKnownSubtotal} from './trip-expenses.mjs';
import {tripExpensesMessages} from './trip-expenses-i18n.mjs';
import {itineraryComparisonMessages} from './itinerary-comparison-i18n.mjs';

const clone=value=>structuredClone(value);
const pick=(value,keys)=>Object.fromEntries(keys.map(key=>{if(!value||value[key]===undefined)throw new TypeError('invalid');return [key,clone(value[key])];}));
const safeId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value);
const ticket=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const pointEqual=(a,b)=>Array.isArray(a?.coordinates)&&Array.isArray(b?.coordinates)&&a.coordinates.length===2&&b.coordinates.length===2&&a.coordinates.every((v,i)=>v===b.coordinates[i]);
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const contactUrl=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}};
const pointDeadline=(hotel,expiry)=>hotel.pointExpiresAt===undefined?expiry:Math.min(expiry,instant(hotel.pointExpiresAt));
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const human=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').replace(/[+-]?\d{1,3}[.,]\d{3,}\s*[,;]\s*[+-]?\d{1,3}[.,]\d{3,}/g,'').trim().slice(0,240):'';
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const basic=plan=>plan?.mode==='roads-stays';
const planMode=plan=>basic(plan)?'roads-stays':'energy';
const normalizeBudget=value=>{if(value===undefined||value===null)return null;if(!Number.isSafeInteger(value)||value<0||value>1000000000)throw new TypeError('invalid');return value;};
const planBudget=plan=>normalizeBudget(basic(plan)?plan?.journey?.context?.totalBudgetCents:plan?.journey?.energy?.ranking?.maxCashCostCents);
const validateBudgetBinding=plan=>{const cap=planBudget(plan);if(cap!==normalizeBudget(plan?.settings?.preferences?.totalBudgetCents))throw new TypeError('invalid');return cap;};
const expensesOf=plan=>plan?.expenses===undefined?undefined:normalizeTripExpenses(plan.expenses);
const expensePolicy=plan=>{const expenses=expensesOf(plan);return expenses?{expenses:{version:expenses.version,currency:expenses.currency,scope:expenses.scope}}:{};};
const budgetStatus=(subtotal,cap)=>subtotal>cap?'exceeded':'unverified';
function budgetResponseCurrent(result,plans,isBasic=false){
 try{
  if(plans.some(plan=>expensesOf(plan)))return expenseBudgetResponseCurrent(result,plans,isBasic);
  const caps=plans.map(validateBudgetBinding);if(new Set(caps).size!==1)return false;
  const cap=caps[0];if(cap===null)return true;
  if(result.completeComparable!==false||result.recommendedPlanId!==null||result.cheapestPlanId!==null||result.budget?.maxCashCostCents!==cap||result.budget.scope!=='whole-trip-cash')return false;
  const rows=isBasic?result.candidateContexts:result.plans;if(!Array.isArray(rows))return false;
  for(const row of rows){const subtotal=isBasic?row.quotedStaysCents:row.knownSubtotalCents;if(!Number.isSafeInteger(subtotal)||subtotal<0||row.budgetStatus!==budgetStatus(subtotal,cap)||!isBasic&&row.eligible!==false)return false;}
  if(!Array.isArray(result.plans)||result.plans.some(row=>row.totalTripCostCents!==null||row.eligible!==false||row.budgetStatus!==budgetStatus(row.knownSubtotalCents,cap)))return false;
  const exceeded=rows.length>0&&(isBasic||result.search?.exhaustive!==false)&&rows.every(row=>row.budgetStatus==='exceeded');
  const status=exceeded?'exceeded':'unverified';
  return result.budget.status===status&&result.recommendationBasis===`cash-budget-${status}`;
 }catch{return false;}
}

const cents=value=>Number.isSafeInteger(value)&&value>=0&&value<=1000000000;
const sameJson=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=value=>[...value].sort();
function sourceCurrent(evidence,expiry,now,ttl,field='fetchedAt'){
 const fetched=instant(evidence?.[field]),deadline=instant(evidence?.quoteExpiresAt);
 return Number.isFinite(fetched)&&fetched<=now&&fetched+ttl>now&&Number.isFinite(deadline)&&deadline>now&&deadline<=fetched+ttl&&expiry<=deadline;
}
function departureMatches(value,plan){
 try{const date=new Date(value);if(!Number.isFinite(date.getTime()))return false;const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:plan.journey.context.schedule.timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(row=>[row.type,row.value]));return `${parts.year}-${parts.month}-${parts.day}`===plan.journey.context.departureDate&&`${parts.hour}:${parts.minute}`===plan.journey.context.schedule.departureTime;}catch{return false;}
}
function expenseBreakdownExpected(plan,row,context,expiry,now){
 const expected=[],prefix=`candidate:${plan.id}`,cost=(id,kind,value,stopId=null)=>{if(value!==null&&!cents(value))throw new TypeError('invalid');expected.push({id,kind,stopId,offerId:null,cents:value,unknownComponents:value===null?[id]:[]});};
 for(const item of expensesOf(plan)?tripExpenseCosts(plan.expenses):[])cost(`${prefix}/cost:${item.id}`,item.id.slice('trip-expense-'.length),item.cents);
 const stayQuotes=context.stayQuotes;
 if(!Array.isArray(stayQuotes)||stayQuotes.length!==plan.stays.length)throw new TypeError('invalid');
 function lodging(stay){
  const evidence=stayQuotes.find(value=>value.stopId===stay.stopId),stop=plan.journey.context.stops.find(value=>value.id===stay.stopId);
  if(!evidence)throw new TypeError('invalid');
  if(evidence.status==='ready'){
   if(!stay.quote||expensesOf(plan)&&(evidence.hotelId!==stay.quote.hotelId||evidence.offerId!==stay.quote.offerId)||evidence.stopLabel!==stop.point.label||evidence.currency!=='EUR'||!cents(evidence.priceCents)||evidence.source?.url!=='https://docs.liteapi.travel/reference/post_hotels-rates'||!sourceCurrent(evidence,expiry,now,600000))throw new TypeError('invalid');
   return evidence.priceCents;
  }
  if(evidence.status!=='unknown'||evidence.priceCents!==null)throw new TypeError('invalid');return null;
 }
 const toll=context.tolls;
 let tollCents=null;
 if(toll?.status==='ready'){
  if(basic(plan)||toll.currency!=='EUR'||!cents(toll.tollCents)||toll.source?.url!=='https://tollguru.com/toll-api-docs'||toll.paymentMethod!=='cash'||toll.timingScope!=='initial-departure-whole-polyline-estimate'||!departureMatches(toll.departureAt,plan)||!sourceCurrent(toll,expiry,now,900000))throw new TypeError('invalid');tollCents=toll.tollCents;
 }else if(toll?.status!=='unknown'||toll.tollCents!==null)throw new TypeError('invalid');
 if(basic(plan)){
  cost('energy','energy-unassessed',null);cost('tolls','tolls',null);
  for(const stay of plan.stays)cost(`stay:${stay.stopId}`,'lodging',lodging(stay),stay.stopId);
  return expected;
 }
 cost(`${prefix}/cost:toll-estimate`,'tolls',tollCents);
 if(plan.stays.length&&tollCents!==null)cost(`${prefix}/cost:toll-timing`,'toll-timing',null);
 for(const stop of plan.journey.energy.stops){for(const item of stop.costs)cost(`${prefix}/stop:${stop.id}/cost:${item.id}`,'stop-extra',item.cents,stop.id);const stay=plan.stays.find(value=>value.stopId===stop.id);if(stay)cost(`${prefix}/stop:${stop.id}/cost:hotel-quote`,'lodging',lodging(stay),stop.id);}
 if(!Array.isArray(row.actions))throw new TypeError('invalid');
 const actions=new Set(),actionStops=new Set();
 for(const action of row.actions){
  const stop=plan.journey.energy.stops.find(value=>value.id===action.stopId),offer=stop?.energyOffers.find(value=>value.id===action.offerId),actionKey=JSON.stringify([action.stopId,action.offerId]);
  if(!offer||actions.has(actionKey)||actionStops.has(action.stopId)||action.purchaseMilliUnits!==offer.purchaseMilliUnits||action.durationSeconds!==offer.durationSeconds)throw new TypeError('invalid');actions.add(actionKey);actionStops.add(action.stopId);
  let value=offer.costCents,unknown=offer.unknownComponents;
  const fuel=plan.journey.energy.fuelPrices?.find(value=>value.stopId===stop.id&&value.offerId===offer.id),ev=plan.journey.energy.evSessions?.find(value=>value.stopId===stop.id&&value.offerId===offer.id);
  if(fuel||ev){
   const source=(fuel?context.fuelPrices:context.evSessions)?.find(value=>value.stopId===stop.id&&value.offerId===offer.id),selector=fuel??ev;
   if(!source||!['estimated','unknown'].includes(source.status)||source.extraCostCents!==selector.extraCostCents||source.purchaseMilliUnits!==offer.purchaseMilliUnits||source.payableQuote!==false)throw new TypeError('invalid');
   let sourceCost=null;
   if(fuel){
    if(source.stationId!==fuel.stationId||source.fuel!==fuel.fuel)throw new TypeError('invalid');
    if(source.status==='estimated'){
     if(!Number.isSafeInteger(source.priceMilliEurosPerLitre)||source.priceMilliEurosPerLitre<1||source.priceMilliEurosPerLitre>9999||source.source?.url!=='https://www.prix-carburants.gouv.fr/rubrique/opendata/'||!sourceCurrent(source,expiry,now,600000)||instant(source.observedAt)>now||instant(source.observedAt)+86400000<=now||instant(source.quoteExpiresAt)>instant(source.observedAt)+86400000)throw new TypeError('invalid');
     sourceCost=Number((BigInt(offer.purchaseMilliUnits)*BigInt(source.priceMilliEurosPerLitre)+5000n)/10000n);if(source.pumpCostCents!==sourceCost)throw new TypeError('invalid');
    }else if(source.priceMilliEurosPerLitre!==null||source.pumpCostCents!==null)throw new TypeError('invalid');
   }else{
    if(source.vehicleId!==ev.vehicleId||source.tariffId!==ev.tariffId||source.plug!==ev.plug||source.powerKw!==ev.powerKw||source.durationSeconds!==offer.durationSeconds||source.fromMilliUnits!==offer.fromMilliUnits||source.feesComplete!==false||source.arrivalTariffVerified!==false)throw new TypeError('invalid');
    if(source.status==='estimated'){if(!cents(source.sessionCents)||source.source?.url!=='https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/'||!sourceCurrent(source,expiry,now,600000,'observedAt'))throw new TypeError('invalid');sourceCost=source.sessionCents;}else if(source.sessionCents!==null)throw new TypeError('invalid');
   }
   const cashCap=planBudget(plan)!==null;
   value=sourceCost===null?(cashCap?selector.extraCostCents??0:null):sourceCost+(selector.extraCostCents??0);
   unknown=[...(ev?['charging-fees','arrival-tariff']:[]),...(sourceCost===null&&cashCap?[fuel?'fuel-price':'session-price']:[]),...(selector.extraCostCents===null?['extra-cost']:[])];
   if(source.costCents!==value||!sameJson(sorted(source.unknownComponents??[]),sorted(unknown)))throw new TypeError('invalid');
   if(ev){const qualified=evSessionActionPrice(source,action,plan.journey.context.schedule.timeZone);if(!evSessionClockCurrent(action.evSessionClock,qualified.clock))throw new TypeError('invalid');value=qualified.costCents;unknown=qualified.unknownComponents;}
  }
  const id=`${prefix}/stop:${stop.id}/offer:${offer.id}`,obligations=[...(value===null?[id+'/cost']:[]),...unknown.map(key=>id+'/'+key)];
  if(action.costCents!==value||!sameJson(sorted(action.unknownComponents??[]),sorted(obligations)))throw new TypeError('invalid');
  expected.push({id,kind:'energy-purchase',stopId:stop.id,offerId:offer.id,cents:value,unknownComponents:sorted(obligations)});
 }
 for(const stop of plan.journey.energy.stops)if(stop.energyRequired&&!row.actions.some(action=>action.stopId===stop.id))throw new TypeError('invalid');
 return expected;
}
function expenseResponseCurrent(result,plans,now){
 try{
  if(plans.some(plan=>!expensesOf(plan))||result.cashAccountingScope!=='declared-trip-expenses-and-source-estimates'||result.payableQuote!==false)return false;
  const expiry=instant(result.quoteExpiresAt);
  for(const plan of plans){
   const context=result.candidateContexts.find(row=>row.candidateId===plan.id),route=plan.snapshot.result.routes.find(row=>row.id===plan.snapshot.selectedRouteId),road=context?.roads?.[0];
   if(!context||!sameJson(normalizeTripExpenses(context.expenses),expensesOf(plan))||context.roadDataMode!=='provider-reference'||context.roadFetchedAt!==plan.snapshot.result.fetchedAt||context.roads.length!==1||road.id!==route.id||road.originLabel!==plan.snapshot.origin.label||road.destinationLabel!==plan.snapshot.destination.label||!sameJson(road.stopLabels,plan.snapshot.stops.map(stop=>stop.point.label))||road.distanceMeters!==route.distanceMeters||road.durationSeconds!==route.durationSeconds)return false;
   for(const row of result.plans.filter(row=>row.candidateId===plan.id)){
    const expected=expenseBreakdownExpected(plan,row,context,expiry,now),actual=row.cashBreakdown;
    if(!Array.isArray(actual)||actual.length!==expected.length||new Set(actual.map(value=>value.id)).size!==actual.length)return false;
    for(const item of expected){const value=actual.find(row=>row.id===item.id);if(!value||Object.keys(value).length!==6||!['id','kind','stopId','offerId','cents'].every(key=>value[key]===item[key])||!sameJson(sorted(value.unknownComponents??[]),sorted(item.unknownComponents)))return false;}
    const subtotal=expected.reduce((sum,row)=>sum+(row.cents??0),0),unknown=sorted([...new Set(expected.flatMap(row=>row.unknownComponents))]);
    if(row.knownSubtotalCents!==subtotal||!sameJson(sorted(row.unknownComponents),unknown)||row.totalTripCostCents!==null)return false;
    const estimate=unknown.length?null:subtotal;
    if(row.cashCostCents!==estimate||row.estimatedTripCashCents!==estimate)return false;
   }
  }
  const cap=planBudget(plans[0]),relevant=result.plans.filter(row=>cap===null||row.knownSubtotalCents<=cap),moneyComplete=relevant.length>0&&relevant.every(row=>row.estimatedTripCashCents!==null),complete=result.search?.exhaustive!==false&&moneyComplete&&relevant.every(row=>row.constraintsComplete===true);
  if(result.completeComparable===true&&!complete)return false;
  for(const id of [result.recommendedPlanId,result.cheapestPlanId])if(id!==null&&id!==undefined&&(!complete||!result.plans.some(row=>row.planId===id&&row.eligible===true&&row.constraintsComplete===true&&row.estimatedTripCashCents!==null)))return false;
  return true;
 }catch{return false;}
}
function expenseBudgetResponseCurrent(result,plans,isBasic=false){
 const caps=plans.map(validateBudgetBinding);if(new Set(caps).size!==1)return false;const cap=caps[0];if(cap===null)return true;
 if(result.budget?.maxCashCostCents!==cap||result.budget.scope!=='whole-trip-cash')return false;
 for(const row of result.plans){const status=row.knownSubtotalCents>cap?'exceeded':row.estimatedTripCashCents===null?'unverified':'within-estimated-costs';if(row.budgetStatus!==status||status==='exceeded'&&row.eligible!==false)return false;}
 const rows=isBasic?result.candidateContexts:result.plans;
 if(isBasic&&rows.some(row=>row.budgetStatus!==budgetStatus(row.knownSubtotalCents,cap)))return false;
 const relevant=result.plans.filter(row=>row.knownSubtotalCents<=cap),exhaustive=isBasic||result.search?.exhaustive!==false;
 const status=rows.length&&exhaustive&&rows.every(row=>row.budgetStatus==='exceeded')?'exceeded':!isBasic&&exhaustive&&relevant.length&&relevant.every(row=>row.estimatedTripCashCents!==null)?'within-estimated-costs':'unverified';
 return result.budget.status===status&&result.recommendationBasis==='cash-budget-'+status;
}

/** Roads and stay offers can be compared without inventing an energy profile. */
export function projectRoadsStaysJourney(input){
 const road=pick(input?.road,['quoteToken','routeId']),context=pick(input?.context,['departureDate','schedule','party','stops']);
 const cap=normalizeBudget(input.context.totalBudgetCents);if(cap!==null)context.totalBudgetCents=cap;
 const departure=Date.parse(`${context.departureDate}T00:00:00Z`);
 if(context.departureDate!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(context.departureDate)||!Number.isFinite(departure)||new Date(departure).toISOString().slice(0,10)!==context.departureDate))throw new TypeError('invalid');
 context.stops=normalizeTripStops(context.stops);context.schedule=normalizeTripSchedule(context.schedule,context.stops);
 if(Object.hasOwn(input.context,'meals'))context.meals=normalizeTripMeals(input.context.meals,context.stops);
 context.party=context.party===null?null:pick(context.party,['adults','children','rooms']);
 if(context.party&&(!Number.isInteger(context.party.adults)||context.party.adults<1||context.party.adults>6||!Number.isInteger(context.party.children)||context.party.children<0||context.party.children>4||!Number.isInteger(context.party.rooms)||context.party.rooms<1||context.party.rooms>3))throw new TypeError('invalid');
 return {road,context};
}

/** Project only the endpoint's declared assumptions, never hotel/provider prices. */
export function projectItineraryJourney(input){
 const energy=pick(input?.energy,['quoteToken','routeIds','vehicle','stops','terminal','ranking']);
 energy.vehicle=pick(energy.vehicle,['kind','capacityMilliUnits','initialMilliUnits','reserveMilliUnits','consumptionMilliUnitsPer100Km']);
 energy.terminal=pick(energy.terminal,['minimumMilliUnits','comparisonMode','inventoryPriceMilliEurosPerUnit']);
 energy.ranking=pick(energy.ranking,['valueOfTimeCentsPerHour','maxExtraSeconds']);
 const cap=normalizeBudget(input.energy.ranking.maxCashCostCents);if(cap!==null)energy.ranking.maxCashCostCents=cap;
 if(!Array.isArray(energy.stops))throw new TypeError('invalid');
 energy.stops=energy.stops.map(stop=>({...pick(stop,['id','elapsedSeconds','energyRequired']),point:pick(stop.point,['label','coordinates']),costs:stop.costs.map(row=>pick(row,['id','cents'])),energyOffers:stop.energyOffers.map(row=>pick(row,['id','purchaseMilliUnits','fromMilliUnits','durationSeconds','costCents','unknownComponents']))}));
 if(input.energy.fuelPrices!==undefined){
  if(!Array.isArray(input.energy.fuelPrices)||input.energy.fuelPrices.length<1||input.energy.fuelPrices.length>32)throw new TypeError('invalid');
  energy.fuelPrices=input.energy.fuelPrices.map(row=>pick(row,['stopId','offerId','fuelToken','stationId','fuel','compatible','extraCostCents']));
 }
 if(input.energy.evSessions!==undefined){
  if(!Array.isArray(input.energy.evSessions)||input.energy.evSessions.length<1||input.energy.evSessions.length>32)throw new TypeError('invalid');
  energy.evSessions=input.energy.evSessions.map(row=>pick(row,['stopId','offerId','sessionToken','tariffId','plug','powerKw','vehicleId','compatible','eligible','extraCostCents']));
 }
 const context=pick(input?.context,['departureDate','schedule','party','stops','rules','initialContinuousDrivingSeconds','initialDailyDrivingSeconds','restSeconds']);
 context.stops=normalizeTripStops(context.stops);context.schedule=normalizeTripSchedule(context.schedule,context.stops);
 if(Object.hasOwn(input.context,'meals'))context.meals=normalizeTripMeals(input.context.meals,context.stops);
 context.rules=pick(context.rules,['maxContinuousDrivingSeconds','maxDailyDrivingSeconds','minimumBreakSeconds','minimumOvernightRestSeconds']);
 context.party=context.party===null?null:pick(context.party,['adults','children','rooms']);
 context.restSeconds=context.restSeconds.map(row=>pick(row,['stopId','seconds']));
 if(input.context.arrivalWindows!==undefined){const window=row=>pick(row,['required','earliestLocal','latestLocal','allowWait']);const windows=input.context.arrivalWindows;context.arrivalWindows={version:windows.version,stops:windows.stops.map(row=>({stopId:row.stopId,...window(row)})),destination:window(windows.destination)};}
 return {energy,context};
}

/** Offers bind to the provider's exact point, full dates and requested party. */
export function itineraryHotelOptions(result,query,stops,{now=Date.now()}={}){
 const fetched=instant(result?.fetchedAt),expiry=Math.min(instant(result?.quoteExpiresAt),fetched+600000),ages=query?.children??query?.childAges;
 if(result?.status!=='ready'||result.sandbox!==false||result.environment!=='production'||!ticket(result.quoteToken)||!Number.isFinite(fetched)||fetched>now||!Number.isFinite(expiry)||expiry<=now||!Array.isArray(ages)||ages.some(age=>!Number.isInteger(age)||age<0||age>17)||!/^[A-Z]{2}$/.test(query?.guestNationality??'')||!Number.isInteger(query?.adults)||!Number.isInteger(query?.rooms))return [];
 const rows=[],seen=new Set();
 for(const stop of normalizeTripStops(stops)){
  if(stop.kind!=='stay'||!stop.party||stop.checkin!==query.checkin||stop.checkout!==query.checkout||stop.party.adults!==query.adults||stop.party.rooms!==query.rooms||stop.party.children!==ages.length)continue;
  for(const hotel of (result.hotels??[]).slice(0,12)){
   const pointExpiry=pointDeadline(hotel,expiry);
   if(!safeId(hotel.id)||hotel.sandbox!==false||!Number.isFinite(pointExpiry)||pointExpiry<=now||!pointEqual(stop.point,{coordinates:hotel.coordinates}))continue;
   for(const offer of (hotel.offers??[]).slice(0,3)){
    const key=JSON.stringify([result.quoteToken,stop.id,hotel.id,offer.id]);
    if(seen.has(key)||!safeId(offer.id)||offer.sandbox!==false||offer.occupancyConfirmed!==true||offer.checkin!==stop.checkin||offer.checkout!==stop.checkout)continue;
    seen.add(key);rows.push({key,stopId:stop.id,name:human(hotel.name)||stop.point.label,room:human(offer.roomName),expiry:pointExpiry,quote:{quoteToken:result.quoteToken,hotelId:hotel.id,offerId:offer.id,childAges:[...ages],guestNationality:query.guestNationality}});
   }
  }
 }
 return rows;
}

/** At most 24 fresh, detached rate tickets are retained in session memory. */
export function retainItineraryHotelQuotes(records,result,query,{now=Date.now()}={}){
 const retained=(Array.isArray(records)?records:[]).filter(row=>row.expiry>now).slice(-24).map(clone);
 if(result===null||result===undefined)return retained;
 const fetched=instant(result.fetchedAt),expiry=Math.min(instant(result.quoteExpiresAt),fetched+600000),ages=query?.children??query?.childAges;
 if(result.status!=='ready'||result.environment!=='production'||result.sandbox!==false||!ticket(result.quoteToken)||!Number.isFinite(fetched)||fetched>now||!Number.isFinite(expiry)||expiry<=now||!Array.isArray(ages)||ages.length>4||ages.some(age=>!Number.isInteger(age)||age<0||age>17)||!/^[A-Z]{2}$/.test(query?.guestNationality??'')||!Number.isInteger(query?.adults)||!Number.isInteger(query?.rooms))return retained;
 const normalizedQuery={checkin:query.checkin,checkout:query.checkout,adults:query.adults,rooms:query.rooms,children:[...ages],guestNationality:query.guestNationality};
 const hotels=(Array.isArray(result.hotels)?result.hotels:[]).slice(0,12).filter(hotel=>safeId(hotel?.id)&&hotel.sandbox===false).map(hotel=>({id:hotel.id,name:human(hotel.name),coordinates:Array.isArray(hotel.coordinates)&&hotel.coordinates.length===2&&hotel.coordinates.every(Number.isFinite)&&Math.abs(hotel.coordinates[0])<=180&&Math.abs(hotel.coordinates[1])<=90&&Number.isFinite(pointDeadline(hotel,expiry))&&pointDeadline(hotel,expiry)>now?[...hotel.coordinates]:null,pointExpiresAt:new Date(Number.isFinite(pointDeadline(hotel,expiry))?pointDeadline(hotel,expiry):now).toISOString(),address:human(hotel.address),phone:/^\+[1-9]\d{6,14}$/.test(hotel.phone??'')?hotel.phone:null,sourceUrl:contactUrl(hotel.sourceUrl),sandbox:false,offers:(Array.isArray(hotel.offers)?hotel.offers:[]).slice(0,3).filter(offer=>safeId(offer?.id)&&offer.sandbox===false).map(offer=>({id:offer.id,roomName:human(offer.roomName),checkin:offer.checkin,checkout:offer.checkout,occupancyConfirmed:offer.occupancyConfirmed===true,sandbox:false}))}));
 const found=retained.findIndex(row=>row.result.quoteToken===result.quoteToken);
 if(found>=0){
  const original=retained[found];if(JSON.stringify(original.query)!==JSON.stringify(normalizedQuery))return retained;
  original.expiry=Math.min(original.expiry,expiry);original.result.quoteExpiresAt=new Date(original.expiry).toISOString();
  // Details may fill a missing provider point; they cannot replace a known point or rates.
  for(const hotel of original.result.hotels){const incoming=hotels.find(row=>row.id===hotel.id);if(!incoming)continue;if(hotel.coordinates===null&&incoming.coordinates!==null){hotel.coordinates=[...incoming.coordinates];hotel.pointExpiresAt=incoming.pointExpiresAt;}else if(hotel.coordinates!==null&&incoming.coordinates!==null&&pointEqual(hotel,incoming))hotel.pointExpiresAt=new Date(Math.min(instant(hotel.pointExpiresAt),instant(incoming.pointExpiresAt))).toISOString();if(hotel.coordinates!==null&&incoming.coordinates!==null&&pointEqual(hotel,incoming)){if(incoming.name)hotel.name=incoming.name;if(incoming.address)hotel.address=incoming.address;hotel.phone=incoming.phone;hotel.sourceUrl=incoming.sourceUrl;}}
  return retained;
 }
 retained.push({expiry,query:normalizedQuery,result:{status:'ready',environment:'production',sandbox:false,quoteToken:result.quoteToken,quoteExpiresAt:new Date(expiry).toISOString(),fetchedAt:new Date(fetched).toISOString(),...(typeof result.roadExpiresAt==='string'?{roadExpiresAt:result.roadExpiresAt}:{}),...(typeof result.detailExpiresAt==='string'?{detailExpiresAt:result.detailExpiresAt}:{}),hotels}});
 return retained.slice(-24);
}

export function itineraryCollectedHotelOptions(records,stops,{now=Date.now()}={}){
 return (Array.isArray(records)?records:[]).filter(row=>row.expiry>now).flatMap(row=>itineraryHotelOptions(row.result,row.query,stops,{now}));
}

export function itineraryCompatibilityKey(plan){
 const cap=validateBudgetBinding(plan),mealPolicy=tripMealPolicy(planMeals(plan),plan.snapshot.stops),budget={mealPolicy,...(cap===null?{}:{maxCashCostCents:cap}),...expensePolicy(plan)};
 if(basic(plan))return JSON.stringify({...budget,mode:'roads-stays',origin:plan.snapshot.origin?.coordinates,destination:plan.snapshot.destination?.coordinates,party:plan.journey.context.party,departureDate:plan.journey.context.departureDate,departureTime:plan.journey.context.schedule.departureTime,timeZone:plan.journey.context.schedule.timeZone});
 const ranking=clone(plan.journey.energy.ranking);if(cap===null)delete ranking.maxCashCostCents;
 return JSON.stringify({mealPolicy,...expensePolicy(plan),origin:plan.snapshot.origin?.coordinates,destination:plan.snapshot.destination?.coordinates,vehicle:plan.journey.energy.vehicle,party:plan.journey.context.party,ranking,terminal:plan.journey.energy.terminal,departureDate:plan.journey.context.departureDate,departureTime:plan.journey.context.schedule.departureTime,timeZone:plan.journey.context.schedule.timeZone,rules:plan.journey.context.rules,initialContinuousDrivingSeconds:plan.journey.context.initialContinuousDrivingSeconds,initialDailyDrivingSeconds:plan.journey.context.initialDailyDrivingSeconds});
}
function planMeals(plan){
 const fromSnapshot=Object.hasOwn(plan.snapshot,'meals')?normalizeTripMeals(plan.snapshot.meals,plan.snapshot.stops):null,fromContext=Object.hasOwn(plan.journey.context,'meals')?normalizeTripMeals(plan.journey.context.meals,plan.snapshot.stops):null;
 if(fromSnapshot&&fromContext&&!sameJson(fromSnapshot,fromContext))throw new TypeError('invalid');
 return fromSnapshot??fromContext??emptyTripMeals();
}
function projectedPlanJourney(plan){
 const meals=planMeals(plan),input={...plan.journey,context:{...plan.journey.context,...(tripMealCount(meals)?{meals}:{})}};
 return basic(plan)?projectRoadsStaysJourney(input):projectItineraryJourney(input);
}
function mealBounds(intent){
 const from=resolveScheduleLocal(`${intent.localDate}T${intent.start}`,intent.timeZone),to=resolveScheduleLocal(`${intent.localDate}T${intent.end}`,intent.timeZone);
 return from.status==='ready'&&to.status==='ready'&&from.instant<=to.instant?{start:instant(from.instant),end:instant(to.instant)}:null;
}
/** Replay source driving and the selected purchases; displayed schedule activity is not kernel activity. */
function advancedMealClocksCurrent(plan,row,meals){
 const context=plan.journey.context,route=plan.snapshot.result.routes.find(value=>value.id===plan.snapshot.selectedRouteId),legs=route.legs,start=resolveScheduleLocal(`${context.departureDate}T${context.schedule.departureTime}`,context.schedule.timeZone);
 if(![context.initialContinuousDrivingSeconds,context.initialDailyDrivingSeconds].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=31536000)||context.initialContinuousDrivingSeconds>context.initialDailyDrivingSeconds)return false;
 // Match the source-bound energy service's leg rounding tolerance, not the presentation timetable's.
 if(!Array.isArray(legs)||legs.length!==context.stops.length+1||Reflect.ownKeys(legs).length!==legs.length+1||!legs.every(leg=>Number.isSafeInteger(leg.distanceMeters)&&leg.distanceMeters>=0&&leg.distanceMeters<=50000000&&Number.isSafeInteger(leg.durationSeconds)&&leg.durationSeconds>=0&&leg.durationSeconds<=10000000)||Math.abs(legs.reduce((sum,leg)=>sum+leg.distanceMeters,0)-route.distanceMeters)>legs.length+1||Math.abs(legs.reduce((sum,leg)=>sum+leg.durationSeconds,0)-route.durationSeconds)>legs.length+1||start.status!=='ready'||!Array.isArray(row.timingRows)||row.timingRows.length!==context.stops.length+1||!Array.isArray(row.actions)||new Set(row.actions.map(action=>action.stopId)).size!==row.actions.length||row.actions.some(action=>!context.stops.some(stop=>stop.id===action.stopId)))return false;
 let clock=instant(start.instant);
 const enter=(window,arrival)=>{
  if(!window?.required)return arrival;
  const from=resolveScheduleLocal(window.earliestLocal,context.schedule.timeZone),to=resolveScheduleLocal(window.latestLocal,context.schedule.timeZone);
  if(from.status!=='ready'||to.status!=='ready'||from.instant>to.instant||arrival>instant(to.instant)||arrival<instant(from.instant)&&!window.allowWait)throw new TypeError('invalid');
  return Math.max(arrival,instant(from.instant));
 };
 for(let index=0;index<context.stops.length;index++){
  const stop=context.stops[index],energy=plan.journey.energy.stops[index],timing=row.timingRows[index],rest=context.restSeconds[index]?.seconds,declared=context.schedule.stops[index],action=row.actions.find(value=>value.stopId===stop.id),offer=action?energy.energyOffers.find(value=>value.id===action.offerId):null;
  if(timing.stopId!==stop.id||rest===null||!Number.isSafeInteger(rest)||rest<0||stop.kind==='break'&&rest!==declared.breakMinutes*60||action&&(!offer||action.durationSeconds!==offer.durationSeconds||action.purchaseMilliUnits!==offer.purchaseMilliUnits)||!action&&energy.energyRequired)return false;
  clock+=legs[index].durationSeconds*1000;
  const entered=enter(context.arrivalWindows?.stops[index],clock),purchase=entered+energy.elapsedSeconds*1000,seconds=offer?.durationSeconds??0,mealStart=purchase+seconds*1000,end=mealStart+rest*1000;
  const next=stop.kind==='stay'?resolveScheduleLocal(declared.nextDepartureLocal,context.schedule.timeZone):null,departure=next?.status==='ready'?instant(next.instant):end;
  const diningHost=meals.stayDining?.find(host=>host.hostStopId===stop.id),dining=diningHost?assessStayDining({...stayDiningTiming(diningHost),readyInstant:new Date(mealStart).toISOString(),nextDepartureInstant:new Date(departure).toISOString(),restSeconds:rest}):null;
  if(dining&&(diningHost.restMinutes*60!==rest||dining.status!=='fits'||!sameJson(timing.stayDining,dining)))return false;
  if(!dining&&Object.hasOwn(timing,'stayDining'))return false;
  const diningSeconds=diningHost?stayDiningTiming(diningHost).events.reduce((sum,event)=>sum+(Date.parse(event.endInstant)-Date.parse(event.startInstant))/1000+event.outboundSeconds+event.returnSeconds,0):0;
  if(stop.kind==='stay'&&(next?.status!=='ready'||departure<end)||timing.arrivalInstant!==new Date(clock).toISOString()||timing.activityStartInstant!==new Date(entered).toISOString()||timing.departureInstant!==new Date(departure).toISOString()||timing.restSeconds!==rest||timing.purchaseSeconds!==seconds||timing.waitingSeconds!==(entered-clock+departure-end)/1000-diningSeconds||action&&(action.startInstant!==new Date(purchase).toISOString()||action.endInstant!==new Date(mealStart).toISOString()))return false;
  const meal=meals.meals.find(value=>value.stopId===stop.id);
  if(meal){const bounds=mealBounds(meal.intent);if(!bounds||rest<meal.intent.minimumMinutes*60||mealStart<bounds.start||end>bounds.end||!sameJson(timing.mealTiming,{status:'fits',startInstant:new Date(mealStart).toISOString(),endInstant:new Date(end).toISOString(),timingOnly:true}))return false;}
  else if(Object.hasOwn(timing,'mealTiming'))return false;
  clock=departure;
 }
 clock+=legs.at(-1).durationSeconds*1000;
 const destination=row.timingRows.at(-1),arrived=enter(context.arrivalWindows?.destination,clock);
 return destination.stopId===null&&destination.arrivalInstant===new Date(clock).toISOString()&&destination.activityStartInstant===new Date(arrived).toISOString()&&row.elapsedSeconds===(arrived-instant(start.instant))/1000;
}
function mealResponseCurrent(result,plans){
 try{
  for(const plan of plans){
   const request=projectedPlanJourney(plan),expected=request.context.meals,context=result.candidateContexts.find(value=>value.candidateId===plan.id),rows=result.plans.filter(value=>value.candidateId===plan.id);
   if(!expected){if(Object.hasOwn(context,'meals')||rows.some(row=>row.mealTiming||row.timingRows?.some(timing=>timing.mealTiming)))return false;continue;}
   if(!sameJson(normalizeTripMeals(context.meals,plan.snapshot.stops),expected))return false;
   if(basic(plan)){
    const route=plan.snapshot.result.routes.find(value=>value.id===plan.snapshot.selectedRouteId),assessment=assessTripMeals(route,plan.snapshot.stops,plan.schedule,expected,{departureDate:plan.journey.context.departureDate});
    if(rows.some(row=>!sameJson(row.mealTiming,assessment)||row.mealsEligible!==assessment.rows.every(meal=>meal.status==='fits')))return false;
   }else{
    const statuses=plan.snapshot.stops.filter(stop=>expected.meals.some(meal=>meal.stopId===stop.id)).map(stop=>({stopId:stop.id,status:mealBounds(expected.meals.find(meal=>meal.stopId===stop.id).intent)?'known':'unknown'}));
    if(!sameJson(context.mealWindowStatuses,statuses))return false;
    if(tripMealCount(expected)){
     const route=plan.snapshot.result.routes.find(value=>value.id===plan.snapshot.selectedRouteId),road=context.roads?.[0];
     if(context.roadDataMode!=='provider-reference'||context.roadFetchedAt!==plan.snapshot.result.fetchedAt||context.roads?.length!==1||road.id!==route.id||road.distanceMeters!==route.distanceMeters||road.durationSeconds!==route.durationSeconds||road.originLabel!==plan.snapshot.origin.label||road.destinationLabel!==plan.snapshot.destination.label||!sameJson(road.stopLabels,plan.snapshot.stops.map(stop=>stop.point.label))||rows.some(row=>!advancedMealClocksCurrent(plan,row,expected)))return false;
    }
   }
  }
  return true;
 }catch{return false;}
}
export function itineraryIdentity(plan){const cap=validateBudgetBinding(plan),journey=clone(plan.journey);if(basic(plan)){delete journey.road.quoteToken;if(cap===null)delete journey.context.totalBudgetCents;}else{delete journey.energy.quoteToken;if(cap===null)delete journey.energy.ranking.maxCashCostCents;}return JSON.stringify({...(basic(plan)?{mode:'roads-stays'}:{}),...(expensesOf(plan)?{expenses:expensesOf(plan)}:{}),journey,...(Object.hasOwn(plan.snapshot,'meals')?{meals:mealsForStops(plan.snapshot.meals,plan.snapshot.stops)}:{}),origin:plan.snapshot.origin.coordinates,destination:plan.snapshot.destination.coordinates,stays:plan.stays.map(row=>({...row,quote:row.quote===null?null:pick(row.quote,['hotelId','offerId','childAges','guestNationality'])}))});}

/** Read-only projection for immediate presentation; retaining a plan owns detachment. */
function projectCurrentItinerary(current,selections={},options=[],{id='plan-1',now=Date.now()}={}){
 if(!current?.snapshot||current.snapshot.historical||current.snapshot.result?.status!=='ready'||current.snapshot.result.dataMode!=='provider-reference'||current.snapshot.result.sandbox===true)throw new TypeError('need');
 if(!current.settings||!current.schedule||!current.energyDraft||!Array.isArray(current.snapshot.stops))throw new TypeError('invalid');
 if(current.mode!==undefined&&current.mode!=='roads-stays')throw new TypeError('invalid');
 if(basic(current)&&current.energyDraft.joint!==false)throw new TypeError('invalid');
 const isBasic=basic(current),journey=/** @type {any} */(isBasic?projectRoadsStaysJourney(current.journey):projectItineraryJourney(current.journey)),snapshot=current.snapshot,stops=normalizeTripStops(snapshot.stops),routeId=snapshot.selectedRouteId,route=snapshot.result.routes?.find(row=>row.id===routeId);
 validateBudgetBinding({...current,journey});const expenses=expensesOf(current);
 const roadToken=isBasic?journey.road.quoteToken:journey.energy.quoteToken,routeIds=isBasic?[journey.road.routeId]:journey.energy.routeIds;
 if(!safeId(id)||!ticket(roadToken)||roadToken!==snapshot.result.quoteToken||!Array.isArray(routeIds)||routeIds.length!==1||routeIds[0]!==routeId||!route||!snapshot.origin||!snapshot.destination)throw new TypeError('need');
 if(JSON.stringify(normalizeTripSchedule(current.schedule,stops))!==JSON.stringify(journey.context.schedule)||JSON.stringify(stops)!==JSON.stringify(journey.context.stops)||JSON.stringify(tripWaypointPoints(stops))!==JSON.stringify(snapshot.result.waypoints??[])||!isBasic&&(journey.energy.stops.length!==stops.length||journey.energy.stops.some((row,i)=>row.id!==stops[i].id||JSON.stringify(row.point)!==JSON.stringify(stops[i].point))))throw new TypeError('invalid');
 if(isBasic&&(JSON.stringify(current.settings.party)!==JSON.stringify(journey.context.party)||current.settings.departureDate!==journey.context.departureDate))throw new TypeError('invalid');
 const fetched=instant(snapshot.result.fetchedAt);if(!Number.isFinite(fetched)||fetched>now)throw new TypeError('need');
 let expiry=Math.min(instant(current.sourceExpiry),instant(snapshot.result.quoteExpiresAt),fetched+900000);
 if(!Number.isFinite(expiry)||expiry<=now)throw new TypeError('expired');
 if(!isBasic&&journey.energy.fuelPrices!==undefined){
  const fuelExpiry=instant(current.fuelExpiry);if(!Number.isFinite(fuelExpiry)||fuelExpiry<=now)throw new TypeError('expired');
  expiry=Math.min(expiry,fuelExpiry);
 }
 if(!isBasic&&journey.energy.evSessions!==undefined){
  const evExpiry=instant(current.evExpiry);if(!Number.isFinite(evExpiry)||evExpiry<=now)throw new TypeError('expired');
  expiry=Math.min(expiry,evExpiry);
 }
 const stays=stops.filter(stop=>stop.kind==='stay').map(stop=>{
  const selected=selections[stop.id];if(!selected)return {stopId:stop.id,quote:null};
  const option=options.find(row=>row.stopId===stop.id&&row.key===selected);
  if(!option||option.expiry<=now)throw new TypeError('expired');
  expiry=Math.min(expiry,option.expiry);
  return {stopId:stop.id,quote:pick(option.quote,['quoteToken','hotelId','offerId','childAges','guestNationality'])};
 });
 return {...(isBasic?{mode:'roads-stays'}:{}),...(expenses?{expenses}:{}),id,journey,snapshot:{...snapshot,stops,...(Object.hasOwn(snapshot,'meals')?{meals:mealsForStops(snapshot.meals,stops)}:{})},settings:current.settings,schedule:current.schedule,energyDraft:current.energyDraft,stays,expiry};
}

/** Captures source snapshots and opaque selections only in this session's memory. */
export function captureItineraryPlan(current,selections={},options=[],{id='plan-1',now=Date.now()}={}){
 return freeze(clone(projectCurrentItinerary(current,selections,options,{id,now})));
}

export function itineraryComparisonRequest(plans,{requestTolls=false,now=Date.now(),online=true}={}){
 if(!online)throw new TypeError('offline');
 if(!Array.isArray(plans)||plans.length<1||plans.length>3||new Set(plans.map(row=>row.id)).size!==plans.length)throw new TypeError('invalid');
 if(plans.some(row=>!Number.isFinite(row.expiry)||row.expiry<=now))throw new TypeError('expired');
 if(new Set(plans.map(planMode)).size!==1)throw new TypeError('mismatch');
 if(new Set(plans.map(itineraryCompatibilityKey)).size!==1)throw new TypeError('mismatch');
 const isBasic=basic(plans[0]);if(isBasic&&requestTolls)throw new TypeError('invalid');
 return {...(isBasic?{mode:'roads-stays'}:{}),candidates:plans.map(row=>({id:row.id,...(expensesOf(row)?{expenses:expensesOf(row)}:{}),journey:projectedPlanJourney(row),stays:row.stays.map(stay=>({stopId:stay.stopId,quote:stay.quote===null?null:pick(stay.quote,['quoteToken','hotelId','offerId','childAges','guestNationality'])})),tolls:requestTolls?'request':'unknown'}))};
}

function roadsStaysResponseCurrent(result,plans,now){
 try{
  if(result?.mode!=='roads-stays'||result.status!=='incomplete'||result.completeComparable!==false||result.recommendedPlanId!==null||result.cheapestPlanId!==null||result.constraintsComplete!==false||result.energyStatus!=='unknown'||result.totalTripCostCents!==null||result.recommendationScope!=='selected-roads-and-stay-quotes-only'||!Array.isArray(result.plans)||result.plans.length!==plans.length||!Array.isArray(result.candidateContexts)||result.candidateContexts.length!==plans.length||plans.some(plan=>!basic(plan)||plan.expiry<=now))return false;
  const expiry=instant(result.quoteExpiresAt);if(!Number.isFinite(expiry)||expiry<=now||expiry>Math.min(...plans.map(plan=>plan.expiry)))return false;
  const planIds=new Set(),candidateIds=new Set();
  for(const plan of plans){
   const rows=result.plans.filter(row=>row.candidateId===plan.id),contexts=result.candidateContexts.filter(row=>row.candidateId===plan.id),route=plan.snapshot.result.routes.find(row=>row.id===plan.snapshot.selectedRouteId);
   if(rows.length!==1||contexts.length!==1)return false;
   const row=rows[0],context=contexts[0],road=context.roads?.[0];
   if(!sameJson(plan.snapshot.stops,plan.journey.context.stops)||!sameJson(plan.schedule,plan.journey.context.schedule))return false;
   // Replay the same canonical dated assumptions against the captured road,
   // including missing clocks and fixed overnight departures.
   const schedule=assessTripSchedule(route,plan.snapshot.stops,plan.schedule,{departureDate:plan.journey.context.departureDate});
   const elapsedSeconds=schedule.status==='estimated'&&schedule.issues.length===0&&Number.isSafeInteger(schedule.elapsedSeconds)&&schedule.elapsedSeconds>=0&&schedule.elapsedSeconds<=366*86400?schedule.elapsedSeconds:null;
   if(typeof row.planId!=='string'||!row.planId||planIds.has(row.planId)||candidateIds.has(row.candidateId)||row.routeId!==route.id||row.distanceMeters!==route.distanceMeters||row.drivingSeconds!==route.durationSeconds||!Number.isFinite(row.distanceMeters)||row.distanceMeters<0||!Number.isFinite(row.drivingSeconds)||row.drivingSeconds<0||!Number.isSafeInteger(row.knownSubtotalCents)||row.knownSubtotalCents<0||row.cashCostCents!==null||row.totalTripCostCents!==null||row.elapsedSeconds!==elapsedSeconds||row.constraintsComplete!==false||!Array.isArray(row.unknownComponents)||row.unknownComponents.some(value=>typeof value!=='string')||!row.unknownComponents.includes('energy')||!row.unknownComponents.includes('tolls'))return false;
   if(context.departureDate!==plan.journey.context.departureDate||JSON.stringify(context.schedule)!==JSON.stringify(plan.journey.context.schedule)||JSON.stringify(context.party)!==JSON.stringify(plan.journey.context.party)||context.roadDataMode!=='provider-reference'||context.energyDataMode!=='unknown'||context.roadFetchedAt!==plan.snapshot.result.fetchedAt||!Array.isArray(context.roads)||context.roads.length!==1||road.id!==route.id||road.originLabel!==plan.snapshot.origin.label||road.destinationLabel!==plan.snapshot.destination.label||JSON.stringify(road.stopLabels)!==JSON.stringify(plan.snapshot.stops.map(stop=>stop.point.label))||road.distanceMeters!==route.distanceMeters||road.durationSeconds!==route.durationSeconds||context.tolls?.status!=='unknown'||!Array.isArray(context.stayQuotes)||context.stayQuotes.length!==plan.stays.length)return false;
   let subtotal=0;
   for(let index=0;index<plan.stays.length;index++){
    const stay=plan.stays[index],evidence=context.stayQuotes[index];if(evidence?.stopId!==stay.stopId)return false;
    if(evidence.status==='ready'){
     const fetched=instant(evidence.fetchedAt),deadline=instant(evidence.quoteExpiresAt),stop=plan.journey.context.stops.find(stop=>stop.id===stay.stopId);
     if(stay.quote===null||evidence.hotelId!==stay.quote.hotelId||evidence.offerId!==stay.quote.offerId||evidence.stopLabel!==stop?.point.label||evidence.currency!=='EUR'||!Number.isSafeInteger(evidence.priceCents)||evidence.priceCents<0||evidence.priceCents>1000000000||evidence.source?.url!=='https://docs.liteapi.travel/reference/post_hotels-rates'||!Number.isFinite(fetched)||fetched>now||fetched+600000<=now||!Number.isFinite(deadline)||deadline<=now||deadline>fetched+600000||expiry>deadline)return false;
     subtotal+=evidence.priceCents;if(!Number.isSafeInteger(subtotal))return false;
    }else if(evidence.status!=='unknown'||evidence.priceCents!==null||!row.unknownComponents.includes(`stay:${stay.stopId}`))return false;
   }
   if(row.knownSubtotalCents!==subtotal+(expensesOf(plan)?tripExpensesKnownSubtotal(plan.expenses):0)||planBudget(plan)!==null&&context.quotedStaysCents!==subtotal||expensesOf(plan)&&context.knownSubtotalCents!==row.knownSubtotalCents)return false;
   planIds.add(row.planId);candidateIds.add(row.candidateId);
  }
  return mealResponseCurrent(result,plans)&&(!plans.some(plan=>expensesOf(plan))||expenseResponseCurrent(result,plans,now))&&budgetResponseCurrent(result,plans,true);
 }catch{return false;}
}

function evClockResponseCurrent(result,plans,expiry,now){
 try{
  for(const plan of plans){
   const selectors=plan.journey.energy.evSessions??[];if(!selectors.length)continue;
   const context=result.candidateContexts.find(row=>row.candidateId===plan.id);
   if(!Array.isArray(context?.evSessions)||context.evSessions.length!==selectors.length)return false;
   for(const row of result.plans.filter(row=>row.candidateId===plan.id)){
    if(!advancedMealClocksCurrent(plan,row,planMeals(plan)))return false;
    const costs=expenseBreakdownExpected(plan,row,context,expiry,now),subtotal=costs.reduce((sum,item)=>sum+(item.cents??0),0),obligations=sorted([...new Set(costs.flatMap(item=>item.unknownComponents))]);
    if(row.knownSubtotalCents!==subtotal||!sameJson(sorted(row.unknownComponents),obligations)||row.cashCostCents!==(obligations.length?null:subtotal))return false;
    if(!Array.isArray(row.actions))return false;
    for(const action of row.actions){
     const selector=selectors.find(value=>value.stopId===action.stopId&&value.offerId===action.offerId);if(!selector){if(Object.hasOwn(action,'evSessionClock'))return false;continue;}
     const sources=context.evSessions.filter(value=>value.stopId===action.stopId&&value.offerId===action.offerId);if(sources.length!==1)return false;const source=sources[0];
     if(!['estimated','unknown'].includes(source.status)||source.vehicleId!==selector.vehicleId||source.tariffId!==selector.tariffId||source.plug!==selector.plug||source.powerKw!==selector.powerKw||source.extraCostCents!==selector.extraCostCents||source.feesComplete!==false||source.arrivalTariffVerified!==false||source.payableQuote!==false)return false;
     if(source.status==='estimated'&&(!cents(source.sessionCents)||source.source?.url!=='https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/'||!sourceCurrent(source,expiry,now,600000,'observedAt')))return false;
     const expectedCost=source.status==='estimated'?source.sessionCents+(selector.extraCostCents??0):planBudget(plan)!==null?selector.extraCostCents??0:null;
     const expectedUnknown=['charging-fees','arrival-tariff',...(source.status==='unknown'&&planBudget(plan)!==null?['session-price']:[]),...(selector.extraCostCents===null?['extra-cost']:[])];
     if(source.costCents!==expectedCost||!sameJson(sorted(source.unknownComponents??[]),sorted(expectedUnknown)))return false;
     const captured=plan.energyDraft?.stops?.find(value=>value.id===action.stopId)?.offers?.find(value=>value.id===action.offerId)?.evSource;
     if(source.status==='estimated'&&captured&&(source.sessionCents!==captured.sessionCents||source.startTimeMinutes!==captured.startTimeMinutes||source.observedAt!==captured.observedAt||source.purchaseMilliUnits!==captured.purchaseMilliUnits||source.durationSeconds!==captured.durationSeconds))return false;

     const qualified=evSessionActionPrice(source,action,plan.journey.context.schedule.timeZone),prefix=`candidate:${plan.id}/stop:${action.stopId}/offer:${action.offerId}`,unknown=sorted([...(qualified.costCents===null?[prefix+'/cost']:[]),...qualified.unknownComponents.map(key=>prefix+'/'+key)]);
     if(!evSessionClockCurrent(action.evSessionClock,qualified.clock)||action.costCents!==qualified.costCents||!sameJson(sorted(action.unknownComponents??[]),unknown)||row.cashCostCents!==null||!unknown.every(key=>row.unknownComponents.includes(key)))return false;
    }
   }
  }
  return true;
 }catch{return false;}
}

export function itineraryComparisonResponseCurrent(result,plans,{now=Date.now()}={}){
 if(Array.isArray(plans)&&plans.some(basic))return roadsStaysResponseCurrent(result,plans,now);
 if(!result||!['ready','incomplete','no-feasible','search-limit'].includes(result.status)||!Array.isArray(result.plans)||result.plans.length>128||result.totalTripCostCents!==null||result.recommendationScope!=='selected-finite-itineraries-and-entered-constraints-only'||plans.some(row=>row.expiry<=now))return false;
 const expiry=instant(result.quoteExpiresAt);if(!Number.isFinite(expiry)||expiry<=now||expiry>Math.min(...plans.map(row=>row.expiry))||!Array.isArray(result.candidateContexts)||result.candidateContexts.length!==plans.length||new Set(result.candidateContexts.map(row=>row.candidateId)).size!==plans.length||result.candidateContexts.some(row=>!plans.some(plan=>plan.id===row.candidateId)))return false;
 const ids=new Set(plans.map(row=>row.id)),planIds=new Set();
 for(const row of result.plans){if(typeof row.planId!=='string'||!row.planId||planIds.has(row.planId)||!ids.has(row.candidateId)||!Number.isSafeInteger(row.knownSubtotalCents)||row.knownSubtotalCents<0||row.cashCostCents!==null&&(!Number.isSafeInteger(row.cashCostCents)||row.cashCostCents<0)||!Number.isSafeInteger(row.elapsedSeconds)||row.elapsedSeconds<0||!Array.isArray(row.unknownComponents)||row.unknownComponents.some(value=>typeof value!=='string'))return false;planIds.add(row.planId);}
 if(!mealResponseCurrent(result,plans)||!evClockResponseCurrent(result,plans,expiry,now)||plans.some(plan=>expensesOf(plan))&&!expenseResponseCurrent(result,plans,now)||!budgetResponseCurrent(result,plans))return false;
 return result.recommendedPlanId===null||result.status==='ready'&&result.completeComparable===true&&result.plans.some(row=>row.planId===result.recommendedPlanId&&row.cashCostCents!==null&&row.unknownComponents.length===0&&row.eligible!==false&&row.constraintsComplete!==false);
}

/** Materialize one reviewed finite result without turning estimates into source declarations.
 * @param {any} plan
 * @param {any} result
 * @param {any[]} allPlans
 * @param {{planId?:string,now?:number}} options
 */
export function itineraryPlanForApply(plan,result,allPlans,{planId,now=Date.now()}={}){
 const invalid=()=>{throw new TypeError('invalid');};
 try{
  if(!Number.isFinite(now)||!Array.isArray(allPlans)||!allPlans.some(value=>sameJson(value,plan))||!itineraryComparisonResponseCurrent(result,allPlans,{now}))return invalid();
  const rows=result.plans.filter(row=>row.planId===planId&&row.candidateId===plan.id);
  if(rows.length!==1||!['ready','incomplete'].includes(result.status))return invalid();
  const row=rows[0],context=result.candidateContexts.find(value=>value.candidateId===plan.id),expiry=Math.min(plan.expiry,instant(result.quoteExpiresAt));
  if(!Number.isFinite(expiry)||expiry<=now||row.budgetStatus==='exceeded')return invalid();
  if(basic(plan)){const prepared=clone(plan);delete prepared.appliedJourney;return prepared;}
  if(row.elapsedSeconds>366*86400||row.constraintsComplete!==true||!Array.isArray(row.unknownConstraints)||row.unknownConstraints.length||row.extraSeconds>plan.journey.energy.ranking.maxExtraSeconds&&plan.journey.energy.ranking.maxExtraSeconds!==null)return invalid();
  const route=plan.snapshot.result.routes.find(value=>value.id===plan.snapshot.selectedRouteId),road=context?.roads?.[0],fetched=instant(plan.snapshot.result.fetchedAt),assessed=instant(result.assessedAt),stops=plan.snapshot.stops,kind=plan.journey.energy.vehicle.kind;
  if(!road||context.roads.length!==1||context.roadDataMode!=='provider-reference'||context.roadFetchedAt!==plan.snapshot.result.fetchedAt||context.routeSource?.url!==plan.snapshot.result.source?.url||road.id!==route.id||road.distanceMeters!==route.distanceMeters||road.durationSeconds!==route.durationSeconds||road.originLabel!==plan.snapshot.origin.label||road.destinationLabel!==plan.snapshot.destination.label||!sameJson(road.stopLabels,stops.map(stop=>stop.point.label))||!Number.isFinite(assessed)||assessed<fetched||assessed>now)return invalid();
  const project=(candidate)=>{
   const projected=journeyRequestFromDraft(candidate.snapshot,kind,candidate.snapshot.stops,candidate.energyDraft,{...candidate.settings,schedule:candidate.schedule,stops:candidate.snapshot.stops});
   projected.energy.routeIds=[candidate.snapshot.selectedRouteId];
   if(Object.hasOwn(candidate.journey.context,'meals'))projected.context.meals=normalizeTripMeals(candidate.journey.context.meals,candidate.snapshot.stops);
   return projectItineraryJourney(projected);
  };
  if(plan.energyDraft.joint!==true||!sameJson(project(plan),plan.journey))return invalid();
  // The source service uses total metrics as its sole leg for a road without stops.
  const legs=stops.length===0&&Array.isArray(route.legs)&&route.legs.length===0?[{distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds}]:route.legs;
  const clockPlan=clone(plan);if(legs!==route.legs)clockPlan.snapshot.result.routes.find(value=>value.id===route.id).legs=clone(legs);
  if(!advancedMealClocksCurrent(clockPlan,row,planMeals(plan)))return invalid();
  const vehicle=plan.journey.energy.vehicle,rules=plan.journey.context.rules;
  let remaining=vehicle.initialMilliUnits,continuous=plan.journey.context.initialContinuousDrivingSeconds,daily=plan.journey.context.initialDailyDrivingSeconds;
  if(continuous>rules.maxContinuousDrivingSeconds||daily>rules.maxDailyDrivingSeconds||!Array.isArray(row.legs)||row.legs.length!==legs.length)return invalid();
  const dateAt=value=>{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn',{timeZone:plan.journey.context.schedule.timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value)).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));return `${parts.year}-${parts.month}-${parts.day}`;};
  for(let index=0;index<legs.length;index++){
   const leg=legs[index],actual=row.legs[index],consumed=Number((BigInt(leg.distanceMeters)*BigInt(vehicle.consumptionMilliUnitsPer100Km)+99999n)/100000n);
   remaining-=consumed;continuous+=leg.durationSeconds;daily+=leg.durationSeconds;
   if(remaining<vehicle.reserveMilliUnits||continuous>rules.maxContinuousDrivingSeconds||daily>rules.maxDailyDrivingSeconds||!sameJson(actual,{index,distanceMeters:leg.distanceMeters,durationSeconds:leg.durationSeconds,consumedMilliUnits:consumed,remainingMilliUnits:remaining}))return invalid();
   const timing=row.timingRows[index],stop=stops[index];
   if(timing.arrivalContinuousDrivingSeconds!==continuous||timing.arrivalDailyDrivingSeconds!==daily)return invalid();
   if(stop){
    const declared=plan.journey.energy.stops[index],action=row.actions.find(value=>value.stopId===stop.id),offer=action?declared.energyOffers.find(value=>value.id===action.offerId):null,rest=plan.journey.context.restSeconds[index].seconds;
    if(action){if(!offer||offer.fromMilliUnits!==null&&offer.fromMilliUnits!==remaining||action.fromMilliUnits!==remaining||action.toMilliUnits!==remaining+offer.purchaseMilliUnits||action.purchaseMilliUnits!==offer.purchaseMilliUnits||action.durationSeconds!==offer.durationSeconds||remaining+offer.purchaseMilliUnits>vehicle.capacityMilliUnits)return invalid();remaining+=offer.purchaseMilliUnits;}
    if(stop.kind==='stay'){
     if(rest<rules.minimumOvernightRestSeconds||stop.checkin===null||stop.checkout===null||dateAt(timing.activityStartInstant)!==stop.checkin||dateAt(timing.departureInstant)!==stop.checkout||stop.reservation==='confirmed'&&(!stop.party||!plan.journey.context.party||!['adults','children','rooms'].every(key=>stop.party[key]===plan.journey.context.party[key])))return invalid();
     continuous=0;daily=0;
    }else if(rest>=rules.minimumBreakSeconds)continuous=0;
   }else if(timing.departureInstant!==null||timing.restSeconds!==0||timing.purchaseSeconds!==0||timing.waitingSeconds!==(instant(timing.activityStartInstant)-instant(timing.arrivalInstant))/1000)return invalid();
   if(timing.continuousDrivingSeconds!==continuous||timing.dailyDrivingSeconds!==daily)return invalid();
  }
  const start=resolveScheduleLocal(`${plan.journey.context.departureDate}T${plan.journey.context.schedule.departureTime}`,plan.journey.context.schedule.timeZone),destination=row.timingRows.at(-1).activityStartInstant;
  if(remaining<plan.journey.energy.terminal.minimumMilliUnits||row.terminalMilliUnits!==remaining||row.finalContinuousDrivingSeconds!==continuous||row.finalDailyDrivingSeconds!==daily||row.departureInstant!==start.instant||row.destinationInstant!==destination)return invalid();
  const prepared=clone(plan),byId=new Map(row.actions.map(action=>[action.stopId,action]));
  prepared.energyDraft.stops=prepared.energyDraft.stops.map(draftStop=>{const action=byId.get(draftStop.id),offers=action?draftStop.offers.filter(offer=>offer.id===action.offerId):[];if(action&&offers.length!==1)return invalid();return {...draftStop,required:Boolean(action),offers};});
  const activities=declaredJourneyActivity(prepared.energyDraft,stops);if(activities.some(value=>value.seconds===null))return invalid();
  prepared.schedule=normalizeTripSchedule({...prepared.schedule,stops:prepared.schedule.stops.map(timing=>({...timing,activitySeconds:activities.find(value=>value.stopId===timing.stopId).seconds}))},stops);
  const expected=clone(plan.journey);expected.context.schedule=clone(prepared.schedule);
  expected.energy.stops=expected.energy.stops.map(stop=>({...stop,energyRequired:byId.has(stop.id),energyOffers:stop.energyOffers.filter(offer=>byId.get(stop.id)?.offerId===offer.id)}));
  for(const key of ['fuelPrices','evSessions'])if(expected.energy[key]){expected.energy[key]=expected.energy[key].filter(source=>byId.get(source.stopId)?.offerId===source.offerId);if(!expected.energy[key].length)delete expected.energy[key];}
  prepared.journey=project(prepared);if(!sameJson(prepared.journey,expected))return invalid();
  prepared.snapshot.schedule=clone(prepared.schedule);
  prepared.appliedJourney={planId:row.planId,expiresAt:expiry,departureInstant:row.departureInstant,destinationInstant:row.destinationInstant,elapsedSeconds:row.elapsedSeconds,drivingSeconds:legs.reduce((sum,leg)=>sum+leg.durationSeconds,0),timingRows:clone(row.timingRows)};
  return prepared;
 }catch{return invalid();}
}

/** Shell visibility does not depend on valid joint assumptions. */
export function itineraryComparisonVisible(preciseVisible,plans){return Boolean(preciseVisible)||Array.isArray(plans)&&plans.length>0;}

/** Restore selectors for the applied points, including newly prepared hotel choices. */
export function itineraryPlanSelections(plan,hotelRecords,{now=Date.now()}={}) {
 const available=itineraryCollectedHotelOptions(hotelRecords,plan.snapshot?.stops??[],{now}),selectors={};
 const stayStops=(plan.snapshot?.stops??[]).filter(stop=>stop.kind==='stay');
 if(!Array.isArray(plan.stays)||plan.stays.length!==stayStops.length||plan.stays.some((stay,index)=>stay.stopId!==stayStops[index].id))throw new TypeError('invalid');
 for(const stay of plan.stays){if(stay.quote!==null){const option=available.find(row=>row.stopId===stay.stopId&&JSON.stringify(row.quote)===JSON.stringify(stay.quote));if(!option)throw new TypeError('expired');selectors[stay.stopId]=option.key;}}
 return selectors;
}

/** Revalidate a complete prepared batch before retaining any option. */
export function retainPreparedItineraries(existing,incoming,{hotelRecords=[],now=Date.now(),online=true}={}) {
 if(!Array.isArray(existing)||!Array.isArray(incoming)||incoming.length<1||incoming.length>3)throw new TypeError('invalid');
 if(existing.length+incoming.length>3)throw new TypeError('limit');
 const prepared=incoming.map(plan=>{
  const available=itineraryCollectedHotelOptions(hotelRecords,plan.snapshot?.stops??[],{now}),selectors=itineraryPlanSelections(plan,hotelRecords,{now});
  return captureItineraryPlan({...plan,sourceExpiry:plan.expiry,fuelExpiry:plan.expiry,evExpiry:plan.expiry},selectors,available,{id:plan.id,now});
 });
 const combined=[...existing,...prepared];
 if(new Set(combined.map(itineraryIdentity)).size!==combined.length)throw new TypeError('duplicate');
 itineraryComparisonRequest(combined,{now,online});
 return combined;
}

export function createItineraryComparison({container,getLanguage,getCurrentPlan,onApplyPlan,onFeedback=message=>{},isVisible=()=>true,canApplyPlan=null}){
 let plans=[],selections={},pickedResults={},hotelQuotes=[],result=null,status='',open=false,tolls=false,controller=null,generation=0,contextKey='',expiryTimer=null,destroyed=false,sequence=0,presentationPaused=false,inputDirty=false;
 const q=selector=>container.querySelector(selector),online=()=>typeof navigator==='undefined'||navigator.onLine!==false,language=()=>getLanguage()==='fr'?'fr':'en',t=key=>itineraryComparisonMessages[language()][key]??key;
 const current=()=>{try{return getCurrentPlan();}catch{return null;}};
 const canApply=()=>typeof canApplyPlan==='function'?Boolean(canApplyPlan()):Boolean(current()?.snapshot);
 const currentKey=()=>{try{return JSON.stringify(current());}catch{return '';}};
 const options=()=>{try{return itineraryCollectedHotelOptions(hotelQuotes,current()?.snapshot?.stops??[]);}catch{return [];}};
 const money=value=>new Intl.NumberFormat(language()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:'EUR'}).format(value/100);
 const duration=value=>{const minutes=Math.ceil(value/60);return `${Math.floor(minutes/60)} h ${minutes%60} min`;};
 const date=value=>{const at=instant(value);return Number.isFinite(at)?new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{dateStyle:'medium',timeStyle:'short'}).format(at):t('unknownLabel');};
 function invalidate(){controller?.abort();controller=null;generation++;result=null;pickedResults={};}
 function checkCurrent(){const next=currentKey();if(next!==contextKey){if(contextKey&&result)status='changed';invalidate();contextKey=next;}if(!online()){invalidate();status='offline';}if((result||controller)&&(plans.some(row=>row.expiry<=Date.now())||result&&instant(result.quoteExpiresAt)<=Date.now())){invalidate();status='expired';}clearTimeout(expiryTimer);const expiries=[...plans.map(row=>row.expiry),...options().map(row=>row.expiry),instant(result?.quoteExpiresAt)].filter(value=>value>Date.now());if(expiries.length)expiryTimer=setTimeout(()=>{if(destroyed)return;invalidate();status='expired';render();},Math.min(2147483647,Math.max(1,Math.min(...expiries)-Date.now()+1)));}
 function notify(key){status=Object.hasOwn(itineraryComparisonMessages.en,key)?key:'invalid';onFeedback(t(status));}
 function evClockMarkup(action){const clock=action?.evSessionClock,status=clock?.status??'unchecked',planned=Number.isInteger(clock?.plannedStartTimeMinutes)?String(Math.floor(clock.plannedStartTimeMinutes/60)).padStart(2,'0')+':'+String(clock.plannedStartTimeMinutes%60).padStart(2,'0'):null;return `<p class="itinerary-note" data-itinerary-ev-clock="${escape(status)}">${icon('clock')}${escape(t(status==='matched'?'evClockMatched':status==='mismatched'?'evClockMismatch':'evClockUnchecked'))}${planned?' · '+escape(clock.localDate)+' · '+escape(planned)+' · '+escape(clock.timeZone):''}</p>`;}
 function ledgerMarkup(plan,selected){const evidence=result?.candidateContexts?.find(row=>row.candidateId===plan.id);if(!evidence)return '';return `<p class="itinerary-note" data-itinerary-toll-status="${escape(evidence.tolls?.status??'unknown')}">${escape(t(evidence.tolls?.status==='ready'?'tollsEstimated':'tollsUnknown'))}${evidence.tolls?.status==='ready'&&Number.isSafeInteger(evidence.tolls.tollCents)?' · '+escape(money(evidence.tolls.tollCents)):''}</p>${(evidence.stayQuotes??[]).map(row=>`<p class="itinerary-note" data-itinerary-stay-status="${escape(row.status??'unknown')}">${escape(human(plan.journey.context.stops.find(stop=>stop.id===row.stopId)?.point.label??''))} · ${escape(t(row.status==='ready'?'hotelEstimated':'hotelsUnknown'))}${row.status==='ready'&&Number.isSafeInteger(row.priceCents)?' · '+escape(money(row.priceCents)):''}</p>`).join('')}${(evidence.fuelPrices??[]).map(row=>`<p class="itinerary-note" data-itinerary-fuel-status="${escape(row.status??'unknown')}">${escape(human(plan.journey.context.stops.find(stop=>stop.id===row.stopId)?.point.label??''))} · ${escape(t(row.status==='estimated'?'fuelEstimated':'fuelUnknown'))}${row.status==='estimated'&&Number.isSafeInteger(row.priceMilliEurosPerLitre)?' · '+escape(row.fuel)+' · '+escape(new Intl.NumberFormat(language(),{minimumFractionDigits:3,maximumFractionDigits:3}).format(row.priceMilliEurosPerLitre/1000))+' €/L':''}</p>`).join('')}${evidence.fuelPrices?.length?`<p class="itinerary-note" data-itinerary-fuel-scope>${escape(t('fuelScope'))}</p>`:''}${(evidence.evSessions??[]).filter(row=>selected?.actions?.some(action=>action.stopId===row.stopId&&action.offerId===row.offerId)).map(row=>`<p class="itinerary-note" data-itinerary-ev-status="${escape(row.status??'unknown')}">${escape(human(plan.journey.context.stops.find(stop=>stop.id===row.stopId)?.point.label??''))} · ${escape(t(row.status==='estimated'?'evEstimated':'evUnknown'))}${row.status==='estimated'&&selected.actions.find(action=>action.stopId===row.stopId&&action.offerId===row.offerId)?.evSessionClock?.status==='matched'&&Number.isSafeInteger(row.sessionCents)?' · '+escape(money(row.sessionCents)):''}${row.plug?' · '+escape(row.plug):''}${Number.isFinite(row.startTimeMinutes)?' · '+escape(String(Math.floor(row.startTimeMinutes/60)).padStart(2,'0')+':'+String(row.startTimeMinutes%60).padStart(2,'0')):''}</p>${evClockMarkup(selected.actions.find(action=>action.stopId===row.stopId&&action.offerId===row.offerId))}`).join('')}${evidence.evSessions?.length?`<p class="itinerary-note" data-itinerary-ev-scope>${escape(t('evScope'))}</p>`:''}`;}
 function budgetMarkup(plan,row){
  const cap=planBudget(plan);if(cap===null)return '';
  const evidence=basic(plan)?result?.candidateContexts?.find(value=>value.candidateId===plan.id):row,status=evidence?.budgetStatus??'unverified';
  return `<p class="itinerary-warning itinerary-facts" data-itinerary-budget-status="${escape(status)}"><span>${icon('info')}<b>${escape(t(status==='exceeded'?'budgetExceeded':status==='within-estimated-costs'?'budgetWithinEstimated':'budgetUnverified'))}</b> · ${escape(money(cap))}</span><span>${escape(t('budgetScope'))}</span></p>`;
 }
 function estimateMarkup(plan,row){
  const budget=budgetMarkup(plan,row);
  if(basic(plan))return `${budget}<div class="itinerary-estimate" data-itinerary-estimate-mode="roads-stays"><span>${escape(t(expensesOf(plan)?'basicLedgerSubtotal':'basicSubtotal'))}<b>${escape(money(row.knownSubtotalCents))}${row.unknownComponents.some(value=>value.startsWith('stay:'))?' + ?':''}</b></span><p class="itinerary-warning">${escape(t('basicUnknown'))}</p></div>`;
  return `${budget}<div class="itinerary-estimate" ${expensesOf(plan)?'data-itinerary-estimated-trip':''}><span>${escape(t(row.cashCostCents===null?'subtotal':expensesOf(plan)?'estimatedTrip':'cash'))}<b>${escape(money(row.knownSubtotalCents))}${row.cashCostCents===null?' + ?':''}</b></span><span>${escape(t('elapsed'))}<b>${escape(duration(row.elapsedSeconds))}</b></span>${row.unknownComponents.length?`<p class="itinerary-warning">${escape(t('unknown'))}</p>`:''}</div>`;
 }
 function expensesMarkup(plan){
  const expenses=expensesOf(plan);if(!expenses)return '';
  const labels=tripExpensesMessages[language()];
  return `<div class="itinerary-facts" data-itinerary-trip-expenses>${[['mealsCents','meals','food'],['parkingCents','parking','parking'],['otherCents','other','wallet']].map(([field,label,glyph])=>`<span data-itinerary-trip-expense="${field}">${icon(glyph)}${escape(labels[label])} <b>${escape(expenses[field]===null?t('unknownLabel'):money(expenses[field]))}</b></span>`).join('')}</div>`;
 }
 function mealRows(plan,rows){const notes=planMeals(plan);return basic(plan)?rows[0]?.mealTiming?.rows??[]:[...notes.meals.map(meal=>({stopId:meal.stopId,intent:meal.intent,...rows[0]?.timingRows?.find(row=>row.stopId===meal.stopId)?.mealTiming})),...(notes.stayDining??[]).flatMap(host=>host.events.map(event=>({stopId:event.id,intent:event.intent,...rows[0]?.timingRows?.find(row=>row.stopId===host.hostStopId)?.stayDining?.events.find(row=>row.id===event.id)})))];}
 function mealsReady(plan,rows){const count=tripMealCount(planMeals(plan));if(!count)return true;const assessed=mealRows(plan,rows);return rows.length>0&&assessed.length===count&&assessed.every(row=>row.status==='fits')&&(!basic(plan)||rows[0].mealsEligible===true);}
 function mealMarkup(plan,rows){
  const assessed=mealRows(plan,rows);
  return [...planMeals(plan).meals,...(planMeals(plan).stayDining??[]).flatMap(host=>host.events.map(event=>({...event,stopId:event.id,host})))].map(meal=>{const row=assessed.find(row=>row.stopId===meal.stopId),status=row?.status??'unknown',clock=value=>new Intl.DateTimeFormat(language(),{timeZone:meal.intent.timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));return `<p class="${status==='fits'?'itinerary-note':'itinerary-warning'} itinerary-facts" data-itinerary-meal-stop="${escape(meal.stopId)}" data-itinerary-meal-status="${escape(status)}"><span>${icon('food')}<b>${escape(t(meal.intent.meal))}</b> · ${escape(t(status==='fits'?'mealFits':status==='too-short'?'mealShort':status==='outside-window'?'mealOutside':'mealUnknown'))}</span><span>${escape(meal.intent.localDate)} · ${escape(meal.intent.start)}–${escape(meal.intent.end)}</span>${row?.startInstant&&row?.endInstant?`<span>${escape(clock(row.startInstant))}–${escape(clock(row.endInstant))} · ${escape(t('mealTimingOnly'))}</span>`:''}${meal.host?diningLinksMarkup(meal):''}</p>`;}).join('');
 }
 function diningLinksMarkup(meal){const links=buildDiningWalkingHandoffs(meal.host.hostPoint,meal.point),fr=language()==='fr';return `<span data-stay-dining-access>${icon('food')}${escape(meal.point.label)} · ${meal.outboundMinutes} + ${meal.returnMinutes} min · ${fr?'marche déclarée':'reviewed walking'}</span><span data-stay-dining-rest>${icon('bed')}${escape(meal.host.restStartLocal.replace('T',' · '))} · ${meal.host.restMinutes} min · ${fr?'repos ininterrompu déclaré':'declared uninterrupted rest'}</span><span><a class="secondary-button" data-dining-walk-out href="${escape(links.outbound.google)}" target="_blank" rel="noopener noreferrer">${icon('route')}${fr?'À pied au restaurant':'Walk to restaurant'}</a><a class="secondary-button" data-dining-walk-back href="${escape(links.return.google)}" target="_blank" rel="noopener noreferrer">${icon('bed')}${fr?'Retour au séjour':'Return to hotel'}</a></span>`;}
 function chosenResult(plan,rows){return rows.find(row=>row.planId===pickedResults[plan.id])??rows.find(row=>row.planId===result?.recommendedPlanId)??rows.find(row=>row.constraintsComplete===true&&row.budgetStatus!=='exceeded')??rows[0];}
 function resultReady(plan,row){if(!row||basic(plan))return true;try{itineraryPlanForApply(plan,result,plans,{planId:row.planId});return true;}catch{return false;}}
 function purchaseMarkup(plan,row){
  if(!row||basic(plan))return '';
  return `<ul class="itinerary-stays" data-itinerary-selected-purchases>${(row.actions??[]).map(action=>`<li>${icon(plan.journey.energy.vehicle.kind==='ev'?'bolt':'fuel')}<span>${escape(human(plan.snapshot.stops.find(stop=>stop.id===action.stopId)?.point.label))}<small><b>${escape(new Intl.NumberFormat(language(),{maximumFractionDigits:3}).format(action.purchaseMilliUnits/1000))} ${escape(plan.journey.energy.vehicle.kind==='ev'?'kWh':'L')}</b> · ${escape(duration(action.durationSeconds))}</small></span></li>`).join('')}${(row.timingRows??[]).filter(timing=>timing.stopId!==null&&instant(timing.activityStartInstant)>instant(timing.arrivalInstant)).map(timing=>`<li>${icon('clock')}<span>${escape(t('plannedWait'))} · ${escape(duration((instant(timing.activityStartInstant)-instant(timing.arrivalInstant))/1000))}</span></li>`).join('')}</ul>`;
 }
 function resultPicker(plan,rows,selected){return !basic(plan)&&rows.length>1?`<label class="itinerary-label">${escape(t('chooseResult'))}<select data-itinerary-assessed="${escape(plan.id)}" data-itinerary-focus="result-${escape(plan.id)}">${rows.map((row,index)=>`<option value="${escape(row.planId)}" ${row.planId===selected?.planId?'selected':''}>${escape(t('option'))} ${index+1} · ${escape(duration(row.elapsedSeconds))} · ${escape(money(row.knownSubtotalCents))}${row.cashCostCents===null?' + ?':''}</option>`).join('')}</select></label>`:'';}
 function card(plan,index){
  const route=plan.snapshot.result.routes.find(row=>row.id===plan.snapshot.selectedRouteId),allRows=(result?.plans??[]).filter(row=>row.candidateId===plan.id),selected=chosenResult(plan,allRows),rows=basic(plan)?allRows:selected?[selected]:[],expired=plan.expiry<=Date.now(),stayStops=plan.journey.context.stops.filter(row=>row.kind==='stay'),recommended=result?.status==='ready'&&result.completeComparable===true&&selected?.planId===result.recommendedPlanId;
  return `<article class="itinerary-card ${recommended?'is-recommended':''}" data-itinerary-plan="${escape(plan.id)}"><div class="itinerary-head"><strong>${escape(t('option'))} ${index+1}</strong><button type="button" class="itinerary-button itinerary-remove" data-itinerary-remove="${escape(plan.id)}" data-itinerary-focus="remove-${escape(plan.id)}" aria-label="${escape(t('remove'))} ${escape(t('option'))} ${index+1}">${icon('close')}</button></div><p class="itinerary-place">${escape(human(plan.snapshot.origin.label))} → ${escape(human(plan.snapshot.destination.label))}</p><p class="itinerary-note">${escape(plan.journey.context.departureDate??t('datesUnknown'))} · ${escape(plan.journey.context.schedule.departureTime??t('unknownLabel'))}</p><div class="itinerary-facts"><span>${icon('route')}${escape(t('distance'))} <b>${Number.isFinite(route.distanceMeters)?escape(new Intl.NumberFormat(language(),{maximumFractionDigits:1}).format(route.distanceMeters/1000))+' km':escape(t('unknownLabel'))}</b></span><span>${icon('clock')}${escape(t('driving'))} <b>${Number.isFinite(route.durationSeconds)?escape(duration(route.durationSeconds)):escape(t('unknownLabel'))}</b></span></div>${expensesMarkup(plan)}${resultPicker(plan,allRows,selected)}${mealMarkup(plan,rows)}${purchaseMarkup(plan,selected)}${stayStops.length?`<ul class="itinerary-stays">${stayStops.map(stop=>`<li>${icon('bed')}<span>${escape(human(stop.point.label))}<small>${escape(stop.checkin??t('datesUnknown'))} → ${escape(stop.checkout??t('datesUnknown'))} · ${escape(t(plan.stays.find(row=>row.stopId===stop.id)?.quote?'quote':'noQuote'))}</small></span></li>`).join('')}</ul>`:''}${expired?`<p class="itinerary-warning">${escape(t('expiredCard'))}</p>`:`<p class="itinerary-note">${escape(t('freshUntil'))} ${escape(date(plan.expiry))}</p>`}${recommended?`<p class="itinerary-pick">${icon('check')}${escape(t('pick'))}</p>`:''}${rows.length?rows.map(row=>estimateMarkup(plan,row)).join(''):budgetMarkup(plan,null)}${ledgerMarkup(plan,selected)}${result&&!rows.length?`<p class="itinerary-note">${escape(t('noResult'))}</p>`:''}<button type="button" class="itinerary-button" data-itinerary-apply="${escape(plan.id)}" ${selected&&!basic(plan)?`data-itinerary-plan-result="${escape(selected.planId)}"`:''} data-itinerary-focus="apply-${escape(plan.id)}" ${expired||!online()||!canApply()||!mealsReady(plan,rows)||!resultReady(plan,selected)?'disabled':''}>${icon('arrow')}${escape(t(!basic(plan)&&!selected?'restoreVersion':'apply'))}</button></article>`;
 }
 function render(){
  if(destroyed)return;inputDirty=false;presentationPaused=false;container.hidden=!itineraryComparisonVisible(isVisible(),plans);checkCurrent();const focused=typeof document==='undefined'?null:document.activeElement,focusKey=focused instanceof HTMLElement&&container.contains(focused)?focused.getAttribute('data-itinerary-focus'):null,available=options();let draft,blocked='';try{draft=projectCurrentItinerary(current(),selections,available);}catch(error){blocked=error.message==='expired'?'expired':error.message==='invalid'?'invalid':'need';}if(blocked==='need'&&basic(current()))blocked='basicNeed';if(!online())blocked='offline';
  const modeMismatch=draft&&plans.length>0&&planMode(draft)!==planMode(plans[0]),isBasic=basic(draft??current())||basic(plans[0]);
  let compareBlocked=modeMismatch?'modeMismatch':blocked;try{if(plans.length>=1)itineraryComparisonRequest(plans,{online:online()});}catch(error){compareBlocked=error.message;}const stays=draft?.journey.context.stops.filter(row=>row.kind==='stay')??current()?.snapshot?.stops?.filter(row=>row.kind==='stay')??[];
  container.classList.add('itinerary-comparison');container.dataset.itineraryMode=isBasic?'roads-stays':'energy';container.innerHTML=`<details class="itinerary-panel" data-itinerary-panel ${open?'open':''}><summary>${icon('layers')}<span>${escape(t(isBasic?'basicTitle':'title'))}<small>${plans.length}/3</small></span>${icon('chevron')}</summary><div class="itinerary-body"><p class="itinerary-note">${escape(t(isBasic?'basicIntro':'intro'))}</p>${blocked?`<p class="itinerary-warning" data-itinerary-blocked>${escape(t(blocked))}</p>`:''}<div class="itinerary-quote-choices">${stays.map(stop=>{const rows=available.filter(row=>row.stopId===stop.id);return `<label><span>${icon('bed')}${escape(human(stop.point.label))}</span><select data-itinerary-quote="${escape(stop.id)}" data-itinerary-focus="quote-${escape(stop.id)}"><option value="">${escape(t('noQuote'))}</option>${selections[stop.id]&&!rows.some(row=>row.key===selections[stop.id])?`<option value="${escape(selections[stop.id])}" selected disabled>${escape(t('quoteChanged'))}</option>`:''}${rows.map(row=>`<option value="${escape(row.key)}" ${selections[stop.id]===row.key?'selected':''}>${escape(row.name)}${row.room?' · '+escape(row.room):''}</option>`).join('')}</select>${!rows.length?`<small>${escape(t('noOffers'))}</small>`:''}</label>`;}).join('')}</div><button type="button" class="itinerary-button itinerary-primary" data-itinerary-keep data-itinerary-focus="keep" ${blocked||modeMismatch||plans.length>=3||controller?'disabled':''}>${icon('save')}${escape(t('keep'))}</button><div class="itinerary-cards">${plans.map(card).join('')}</div>${!plans.length?`<p class="itinerary-note">${escape(t('empty'))}</p>`:''}${isBasic?'':`<label class="itinerary-toll-toggle"><input type="checkbox" data-itinerary-tolls data-itinerary-focus="tolls" ${tolls?'checked':''}><span>${escape(t('tolls'))}</span></label><p class="itinerary-note">${escape(t('tollHint'))}</p>`}${compareBlocked&&plans.length>=1&&compareBlocked!==blocked?`<p class="itinerary-warning">${escape(t(compareBlocked))}</p>`:''}<div class="itinerary-actions"><button type="button" class="itinerary-button itinerary-primary" data-itinerary-compare data-itinerary-focus="compare" ${compareBlocked||plans.length<1||controller?'disabled':''}>${icon('route')}${escape(t(plans.length===1?'assess':'compare'))}</button><button type="button" class="itinerary-button" data-itinerary-clear data-itinerary-focus="clear" ${!plans.length?'disabled':''}>${escape(t('clear'))}</button>${controller?`<button type="button" class="itinerary-button" data-itinerary-cancel>${escape(t('cancel'))}</button>`:''}</div><p class="itinerary-status" role="status" aria-live="polite" data-itinerary-status>${escape(t(controller?'loading':status)||'')}</p><p class="itinerary-note">${escape(t(plans.some(plan=>expensesOf(plan))?'ledgerScope':isBasic?'basicScope':'scope'))}</p><p class="itinerary-note">${escape(t('noBooking'))}</p></div></details>`;
  if(focusKey){const node=[...container.querySelectorAll('[data-itinerary-focus]')].find(node=>node.getAttribute('data-itinerary-focus')===focusKey);if(node instanceof HTMLElement)node.focus({preventScroll:true});}
 }
 async function compare(){checkCurrent();let body;try{const draft=captureItineraryPlan(current(),selections,options());if(plans.some(plan=>planMode(plan)!==planMode(draft)))throw new TypeError('modeMismatch');body=itineraryComparisonRequest(plans,{requestTolls:basic(draft)?false:tolls,online:online()});}catch(error){notify(error.message);render();return;}invalidate();const active=new AbortController(),version=generation,key=contextKey,captured=plans;controller=active;status='';render();try{const raw=await fetch('/api/itinerary-comparison',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:active.signal}),data=await raw.json();if(destroyed||active.signal.aborted||generation!==version||key!==currentKey()||!online())return;if(!raw.ok||!itineraryComparisonResponseCurrent(data,captured)){notify(raw.status===429?'retry':raw.status===400?'expired':'unavailable');return;}result=data;status=data.mode==='roads-stays'?'basicIncomplete':data.status==='ready'&&data.completeComparable?'':data.status==='no-feasible'?'noFeasible':data.status==='search-limit'?'searchLimit':'incomplete';}catch{if(!active.signal.aborted&&generation===version)notify('unavailable');}finally{if(controller===active){controller=null;render();}}}
 function click(event){if(presentationPaused)return;const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLButtonElement)||button.disabled)return;checkCurrent();if(button.hasAttribute('data-itinerary-keep')){try{const plan=captureItineraryPlan(current(),selections,options(),{id:`plan-${++sequence}`});if(plans.length>=3)notify('limit');else if(plans.some(row=>planMode(row)!==planMode(plan)))notify('modeMismatch');else if(plans.some(row=>itineraryIdentity(row)===itineraryIdentity(plan)))notify('duplicate');else{invalidate();plans=[...plans,plan];notify('kept');}}catch(error){notify(error.message);}render();}else if(button.dataset.itineraryRemove){invalidate();plans=plans.filter(row=>row.id!==button.dataset.itineraryRemove);status='';render();}else if(button.hasAttribute('data-itinerary-clear'))reset();else if(button.hasAttribute('data-itinerary-cancel')){invalidate();status='';render();}else if(button.hasAttribute('data-itinerary-compare'))void compare();else if(button.dataset.itineraryApply){const plan=plans.find(row=>row.id===button.dataset.itineraryApply);if(!plan||plan.expiry<=Date.now()||!online()||!canApply()||!mealsReady(plan,(result?.plans??[]).filter(row=>row.candidateId===plan.id)))return;let restored,prepared;try{const rows=(result?.plans??[]).filter(row=>row.candidateId===plan.id),selected=chosenResult(plan,rows);if(!mealsReady(plan,basic(plan)?rows:selected?[selected]:[]))return;prepared=selected&&!basic(plan)?itineraryPlanForApply(plan,result,plans,{planId:button.dataset.itineraryPlanResult}):clone(plan);restored=itineraryPlanSelections(prepared,hotelQuotes);}catch(error){notify(error.message);render();return;}if(onApplyPlan(prepared)!==false){invalidate();selections=restored;}render();}}
 function change(event){const input=event.target;if(!(input instanceof HTMLSelectElement||input instanceof HTMLInputElement))return;if(input.hasAttribute('data-itinerary-assessed')){const plan=plans.find(row=>row.id===input.getAttribute('data-itinerary-assessed'));if(plan&&result?.plans?.some(row=>row.candidateId===plan.id&&row.planId===input.value)){pickedResults={...pickedResults,[plan.id]:input.value};render();}}else if(input.hasAttribute('data-itinerary-quote')){selections={...selections,[input.getAttribute('data-itinerary-quote')]:input.value};invalidate();render();}else if(input.hasAttribute('data-itinerary-tolls')){tolls=/** @type {HTMLInputElement} */(input).checked;invalidate();render();}}
 function toggle(event){if(event.target instanceof HTMLDetailsElement&&event.target.hasAttribute('data-itinerary-panel')){open=event.target.open;if(open&&inputDirty)render();}}
 function reset(){invalidate();plans=[];selections={};hotelQuotes=[];tolls=false;status='';render();}
 // Other reviewed draft panels use the same source revalidation and selector
 // restoration as this panel. No mutation starts until every ticket resolves.
 function applyPreparedPlan(plan){
  if(destroyed||!online()||!canApply())return false;
  let prepared,restored;
  try{prepared=retainPreparedItineraries([], [plan],{hotelRecords:hotelQuotes,online:online()})[0];restored=itineraryPlanSelections(prepared,hotelQuotes);}catch{return false;}
  if(!online()||!canApply()||prepared.expiry<=Date.now())return false;
  if(onApplyPlan(prepared)===false)return false;
  invalidate();selections=restored;render();return true;
 }
 // Joint drafts must be recaptured before reconstructing the selected private
 // assessment. Recapture deliberately discards transient timetable proofs.
 /** @param {any} plan @param {any} assessment @param {any[]} allPlans
  * @param {{planId?:string}} selected
  */
 function applyAssessedPreparedPlan(plan,assessment,allPlans,{planId}={}){
  if(destroyed||controller||!online()||!canApply())return false;
  checkCurrent();
  const key=currentKey(),version=generation;
  if(!key||key!==contextKey)return false;
  let prepared,restored,expiry;
  try{
   if(basic(plan)||!Array.isArray(allPlans)||allPlans.some(row=>Object.hasOwn(row,'appliedJourney'))||Object.hasOwn(plan,'appliedJourney'))return false;
   const retained=retainPreparedItineraries([],allPlans,{hotelRecords:hotelQuotes,online:online()});
   if(!sameJson(retained,allPlans)||allPlans.filter(row=>row.id===plan.id&&sameJson(row,plan)).length!==1)return false;
   const present=captureItineraryPlan(current(),selections,options());
   if(planMode(present)!==planMode(plan)||!sameJson(present.settings,plan.settings))return false;
   const common=value=>{const policy=JSON.parse(itineraryCompatibilityKey(value));delete policy.mealPolicy;return policy;};
   const globals=value=>Object.fromEntries(Object.entries(value.energyDraft).filter(([name])=>name!=='stops'));
   if(!sameJson(common(present),common(plan))||!sameJson(globals(present),globals(plan)))return false;
   prepared=itineraryPlanForApply(plan,assessment,allPlans,{planId});
   restored=itineraryPlanSelections(prepared,hotelQuotes);
   expiry=prepared.appliedJourney.expiresAt;
  }catch{return false;}
  if(destroyed||controller||generation!==version||!online()||!canApply()||currentKey()!==key||expiry<=Date.now())return false;
  if(onApplyPlan(prepared)===false)return false;
  invalidate();selections=restored;render();return true;
 }
 function connectivity(){invalidate();status=online()?'':'offline';render();}
 container.addEventListener('click',click);container.addEventListener('change',change);container.addEventListener('toggle',toggle,true);globalThis.addEventListener?.('offline',connectivity);globalThis.addEventListener?.('online',connectivity);render();
 return {render,sync:render,syncAfterInput(){if(destroyed)return;if(!open&&!q('[data-itinerary-panel]')?.open&&!plans.length&&!hotelQuotes.length&&!result&&!controller){inputDirty=true;return;}render();},revokeContext(){if(destroyed)return;const active=Boolean(controller||result||plans.length);invalidate();clearTimeout(expiryTimer);status='changed';inputDirty=true;if(active){presentationPaused=true;container.hidden=true;}},applyPreparedPlan,applyAssessedPreparedPlan,getPlans:()=>clone(plans),getStaySelections:()=>clone(selections),getHotelRecords:()=>clone(hotelQuotes),getHotelOptions:()=>itineraryCollectedHotelOptions(hotelQuotes,current()?.snapshot?.stops??[]),retainPreparedPlans(incoming){if(destroyed||!canApply())return false;checkCurrent();try{const next=retainPreparedItineraries(plans,incoming,{hotelRecords:hotelQuotes,online:online()});invalidate();plans=next;status='kept';open=true;render();q('[data-itinerary-compare]')?.focus({preventScroll:true});return true;}catch(error){notify(error.message);render();return false;}},setHotelQuotes(value,query){if(destroyed)return;invalidate();hotelQuotes=retainItineraryHotelQuotes(hotelQuotes,value,query);render();},reset,destroy(){destroyed=true;invalidate();clearTimeout(expiryTimer);container.removeEventListener('click',click);container.removeEventListener('change',change);container.removeEventListener('toggle',toggle,true);globalThis.removeEventListener?.('offline',connectivity);globalThis.removeEventListener?.('online',connectivity);container.replaceChildren();}};
}
