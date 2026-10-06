import {parseEnergyDecimal} from './energy-plan-ui.mjs';

const kinds=['petrol','diesel','ev'];
const fractions={'quarter':[1,4],'half':[1,2],'three-quarters':[3,4],'full':[1,1]};
const decimal=milli=>`${Math.floor(milli/1000)}${milli%1000?'.'+String(milli%1000).padStart(3,'0').replace(/0+$/,''):''}`;

/** Departure quantities belong to this trip, never a saved traveller profile.
 * @param {string} kind
 * @param {{initial?:string,capacity?:string,consumption?:string,reserve?:string}} draft */
export function departureEnergyFromDraft(kind,draft={}){
 if(!kinds.includes(kind))throw new TypeError('departure-kind');
 return {kind,mode:typeof draft.initial==='string'&&draft.initial.trim()?'units':'unknown',level:draft.initial??'',capacity:draft.capacity??'',consumption:draft.consumption??'',reserve:draft.reserve??''};
}

/** Exact milliunit projection. Fractions/SOC round downward if below source precision.
 * The range is arithmetic from user assumptions, not a station reachability proof. */
export function departureEnergySummary(input){
 if(!input||!kinds.includes(input.kind))throw new TypeError('departure-kind');
 const invalid=[],missing=[];
 const read=(field,places=3,max=1000000000)=>{
  const raw=input[field];
  if(raw===undefined||raw===''){missing.push(field);return null;}
  const value=parseEnergyDecimal(raw,places,max);
  if(value===null){invalid.push(field);return null;}
  return value;
 };
 const capacity=read('capacity'),reserve=read('reserve'),consumption=read('consumption',3,2000000);
 if(capacity===0)invalid.push('capacity');if(consumption===0)invalid.push('consumption');
 if(capacity!==null&&reserve!==null&&reserve>capacity)invalid.push('reserve');
 const allowed=input.kind==='ev'?['unknown','percent','units']:['unknown','units','fraction'];
 let initial=null;
 if(!allowed.includes(input.mode))invalid.push('mode');
 else if(input.mode==='unknown')missing.push('level');
 else if(input.mode==='units')initial=read('level');
 else if(input.mode==='percent'){
  const percent=read('level',2,10000);
  if(capacity!==null&&percent!==null)initial=Number(BigInt(capacity)*BigInt(percent)/10000n);
 }else{
  const fraction=fractions[input.level];
  if(!fraction){(input.level===undefined||input.level===''?missing:invalid).push('level');}
  else if(capacity!==null)initial=Number(BigInt(capacity)*BigInt(fraction[0])/BigInt(fraction[1]));
 }
 if(initial!==null&&capacity!==null&&initial>capacity)invalid.push('level');
 const valid=invalid.length===0;
 const ready=valid&&missing.length===0&&initial!==null;
 const usable=ready?Math.max(0,initial-reserve):null;
 const rangeKm=usable===null?null:Math.floor(usable*100/consumption);
 return {status:!valid?'invalid':!ready?'unknown':initial<reserve?'below-reserve':'estimated',invalid:[...new Set(invalid)],missing:[...new Set(missing)],initialMilliUnits:valid?initial:null,rangeKm,capacityMilliUnits:valid?capacity:null,reserveMilliUnits:valid?reserve:null,consumptionMilliUnitsPer100Km:valid?consumption:null};
}

/** Changes only the four vehicle inputs already understood by the energy planner.
 * Missing starting energy stays blank, so the server cannot assess it as full. */
export function projectDepartureEnergy(input){
 const summary=departureEnergySummary(input);
 if(summary.invalid.length)throw Object.assign(new TypeError('departure-energy'),{fields:summary.invalid});
 return {capacity:summary.capacityMilliUnits===null?'':decimal(summary.capacityMilliUnits),initial:summary.initialMilliUnits===null?'':decimal(summary.initialMilliUnits),reserve:summary.reserveMilliUnits===null?'':decimal(summary.reserveMilliUnits),consumption:summary.consumptionMilliUnitsPer100Km===null?'':decimal(summary.consumptionMilliUnitsPer100Km)};
}

/** EV kWh remain authoritative when opening a draft. A display percentage must
 * not round that quantity and then silently change it on Apply.
 * @param {string} kind
 * @param {{initial?:string,capacity?:string,consumption?:string,reserve?:string}} draft */
export function departureEnergyForKind(kind,draft={}){
 const value=departureEnergyFromDraft(kind,draft);
 if(kind==='ev'&&typeof draft.initial==='string'&&draft.initial.trim()){value.mode='units';value.level=draft.initial;}
 return value;
}
