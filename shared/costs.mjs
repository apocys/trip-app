/** Deterministic EUR driving-cost estimates. This model never schedules fuel or charging stops. */
const MAX_DISTANCE_METERS=50000000,MAX_DURATION_SECONDS=31536000,MAX_CENTS=1000000000;
const KNOWN_TOLL_STATUSES=new Set(['known','verified','confirmed','reported','estimated']);
const integer=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const optionalInteger=(value,max)=>value===undefined||value===null||integer(value,max);
function consumptionMilli(value) {
  if(typeof value!=='number'||!Number.isFinite(value)||value<=0||value>200)return null;
  const scaled=value*1000,rounded=Math.round(scaled);
  return Math.abs(scaled-rounded)<1e-8?rounded:null;
}
/**
 * kind: petrol/diesel/ev. consumptionPer100: L/100km or kWh/100km, up to 3 decimals.
 * priceMilliEurosPerUnit: integer milli-EUR/L or milli-EUR/kWh, null preserves unknown.
 * Optional EV fixedSessionCents/sessionCount are user-declared, not inferred from route length.
 * reservePercent is descriptive only; it cannot prove reachability or reduce consumed-energy cost.
 * @returns {boolean}
 */
export function validateCostProfile(profile) {
  if(!profile||!['petrol','diesel','ev'].includes(profile.kind)||!['EUR',undefined].includes(profile.currency))return false;
  if(profile.consumptionPer100!==undefined&&profile.consumptionPer100!==null&&consumptionMilli(profile.consumptionPer100)===null)return false;
  if(!optionalInteger(profile.priceMilliEurosPerUnit,100000)||!optionalInteger(profile.fixedSessionCents,1000000)||!optionalInteger(profile.sessionCount,1000))return false;
  return profile.reservePercent===undefined||profile.reservePercent===null||(typeof profile.reservePercent==='number'&&Number.isFinite(profile.reservePercent)&&profile.reservePercent>=0&&profile.reservePercent<=100);
}
function validateRoute(route) {
  if(!route||typeof route.id!=='string'||!route.id.trim()||route.id.length>100||/[\u0000-\u001f\u007f]/.test(route.id)||!integer(route.distanceMeters,MAX_DISTANCE_METERS)||!integer(route.durationSeconds,MAX_DURATION_SECONDS))throw new TypeError('Route requires a unique id, whole distanceMeters and whole durationSeconds.');
}
function roundRational(numerator,denominator) {
  const rounded=(numerator+denominator/2n)/denominator;
  if(rounded>BigInt(Number.MAX_SAFE_INTEGER))throw new RangeError('Cost exceeds safe integer cents.');
  return Number(rounded);
}
function energyCost(distanceMeters,profile) {
  const consumption=consumptionMilli(profile.consumptionPer100),price=profile.priceMilliEurosPerUnit;
  if(consumption===null||price===null||price===undefined)return null;
  // metres × milli-units/100km × milli-EUR/unit → cents; round half up once.
  return roundRational(BigInt(distanceMeters)*BigInt(consumption)*BigInt(price),1000000000n);
}
function tollCost(tolls) {
  return tolls&&KNOWN_TOLL_STATUSES.has(tolls.status)&&integer(tolls.costCents,MAX_CENTS)&&['EUR',undefined].includes(tolls.currency)?tolls.costCents:null;
}
function sessionCost(profile) {
  if(profile.kind!=='ev')return 0;
  if(profile.sessionCount===0)return 0;
  if(profile.sessionCount===null||profile.sessionCount===undefined||profile.fixedSessionCents===null||profile.fixedSessionCents===undefined)return null;
  return profile.sessionCount*profile.fixedSessionCents;
}
/** Return a driving-only estimate; missing inputs or unverified toll amounts remain null. */
export function calculateRouteCost(route,profile) {
  validateRoute(route);if(!validateCostProfile(profile))throw new TypeError('Invalid EUR cost profile or explicit units.');
  const energyEstimateCents=energyCost(route.distanceMeters,profile),tollEstimateCents=tollCost(route.tolls),sessionEstimateCents=sessionCost(profile);
  const components=[['energy',energyEstimateCents],['tolls',tollEstimateCents],...(profile.kind==='ev'?[['chargingFees',sessionEstimateCents]]:[])];
  const unknownComponents=components.filter(([,amount])=>amount===null).map(([name])=>name);
  const knownSubtotalCents=[energyEstimateCents,tollEstimateCents,sessionEstimateCents].filter(amount=>amount!==null).reduce((sum,amount)=>sum+amount,0);
  if(!Number.isSafeInteger(knownSubtotalCents))throw new RangeError('Cost exceeds safe integer cents.');
  const consumption=consumptionMilli(profile.consumptionPer100);
  return {routeId:route.id,distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds,currency:'EUR',scope:'driving-only',estimated:true,
    energyEstimateCents,tollEstimateCents,sessionEstimateCents,knownSubtotalCents,totalEstimateCents:unknownComponents.length?null:knownSubtotalCents,unknownComponents,
    energyConsumedUnits:consumption===null?null:route.distanceMeters*consumption/100000000,energyUnit:profile.kind==='ev'?'kWh':'litres',
    assumptions:{consumptionPer100:profile.consumptionPer100??null,consumptionUnit:profile.kind==='ev'?'kWh/100km':'L/100km',priceMilliEurosPerUnit:profile.priceMilliEurosPerUnit??null,priceSource:'user-input',costBasis:'energy-consumed',
      fixedSessionCents:profile.kind==='ev'?profile.fixedSessionCents??null:null,sessionCount:profile.kind==='ev'?profile.sessionCount??null:null,reservePercent:profile.reservePercent??null,reservePlanning:'not-modelled',
      tollStatus:route.tolls?.status??'unknown',tollCurrency:route.tolls?.currency??'EUR',chargingRoute:'not-modelled',conditions:'constant-user-consumption',excludes:['accommodation','food','parking','idle-fees']}};
}
const lexical=(a,b)=>a<b?-1:a>b?1:0;
/**
 * Compare only evaluated routes. A complete Pareto/price ranking requires every route's scoped costs.
 * options.valueOfTimeCentsPerHour defaults to 0 (no hidden monetary value assigned to the driver's time).
 * options.maxExtraMinutes limits candidates against the fastest provided route, never a global fastest.
 */
export function rankRouteCosts(routes,profile,{valueOfTimeCentsPerHour=0,maxExtraMinutes=null}={}) {
  if(!Array.isArray(routes)||routes.length>100)throw new TypeError('Provide at most 100 routes.');
  if(!validateCostProfile(profile)||!integer(valueOfTimeCentsPerHour,10000000)||!(maxExtraMinutes===null||integer(maxExtraMinutes,43200)))throw new TypeError('Invalid cost comparison preferences.');
  const costs=routes.map(route=>calculateRouteCost(route,profile));
  if(new Set(costs.map(cost=>cost.routeId)).size!==costs.length)throw new TypeError('Route ids must be unique.');
  if(!costs.length)return {costs:[],paretoRouteIds:[],recommendedRouteId:null,fastestRouteId:null,cheapestRouteId:null,completeComparable:false,recommendationBasis:'no-routes',valueOfTimeCentsPerHour,maxExtraMinutes,comparisonScope:'evaluated-routes'};
  const byTime=(a,b)=>a.durationSeconds-b.durationSeconds||a.distanceMeters-b.distanceMeters||lexical(a.routeId,b.routeId);
  const fastest=[...costs].sort(byTime)[0],completeComparable=costs.every(cost=>cost.totalEstimateCents!==null);
  const annotated=costs.map(cost=>({...cost,extraSeconds:cost.durationSeconds-fastest.durationSeconds,eligible:maxExtraMinutes===null||cost.durationSeconds-fastest.durationSeconds<=maxExtraMinutes*60,
    timePenaltyCents:completeComparable?roundRational(BigInt(cost.durationSeconds)*BigInt(valueOfTimeCentsPerHour),3600n):null}));
  const eligible=annotated.filter(cost=>cost.eligible);
  if(!completeComparable)return {costs:annotated,paretoRouteIds:[],recommendedRouteId:fastest.routeId,fastestRouteId:fastest.routeId,cheapestRouteId:null,completeComparable:false,recommendationBasis:'fastest-incomplete-costs',valueOfTimeCentsPerHour,maxExtraMinutes,comparisonScope:'evaluated-routes'};
  const pareto=eligible.filter(candidate=>!eligible.some(other=>other.totalEstimateCents<=candidate.totalEstimateCents&&other.durationSeconds<=candidate.durationSeconds&&(other.totalEstimateCents<candidate.totalEstimateCents||other.durationSeconds<candidate.durationSeconds)));
  const score=cost=>BigInt(cost.totalEstimateCents)*3600n+BigInt(cost.durationSeconds)*BigInt(valueOfTimeCentsPerHour);
  const ranked=[...pareto].sort((a,b)=>{const delta=score(a)-score(b);return delta<0n?-1:delta>0n?1:byTime(a,b);});
  const cheapest=[...eligible].sort((a,b)=>a.totalEstimateCents-b.totalEstimateCents||byTime(a,b))[0];
  return {costs:annotated,paretoRouteIds:pareto.map(cost=>cost.routeId).sort(lexical),recommendedRouteId:ranked[0].routeId,fastestRouteId:fastest.routeId,cheapestRouteId:cheapest.routeId,completeComparable:true,
    recommendationBasis:valueOfTimeCentsPerHour?'cost-time-estimate':'lowest-complete-estimate',valueOfTimeCentsPerHour,maxExtraMinutes,comparisonScope:'evaluated-routes'};
}
