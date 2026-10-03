import * as ui from '../../public/itinerary-comparison-ui.mjs';
import {journeyRequestFromDraft} from '../../public/energy-plan-ui.mjs';
import {createItineraryComparisonService} from '../../server/itinerary-comparison.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';
import {FUEL_ENERGY_SOURCE,selectFuelEnergySource} from '../../public/fuel-energy.mjs';
import {EV_ENERGY_SOURCE,selectEvEnergySource} from '../../public/ev-energy.mjs';

// Deterministic private source fixtures; no provider/device/booking calls.
export const SELECTED_ITINERARY_CLOCK=Date.parse('2026-10-03T06:00:00.000Z');
const CLOCK=SELECTED_ITINERARY_CLOCK,iso=seconds=>new Date(CLOCK+seconds*1000).toISOString(),clone=structuredClone;
const window=()=>({required:false,earliest:'',latest:'',allowWait:false,open:false});
const point=(label,lon)=>({label:'TEST ONLY '+label,coordinates:[lon,48]});
const breakStop=()=>({id:'meal-break',point:point('meal stop',2.4),kind:'break',reservation:'planned',checkin:null,checkout:null,phone:'+33123456789',sourceUrl:'https://example.com/meal',party:null});
export function selectedItineraryFixture({kind='petrol',optional=false,overnight=false,source=false,noStops=false}={}){
 const stops=noStops?[]:[breakStop()],party={adults:2,children:0,rooms:1},origin=point('origin',2),destination=point('destination',3);
 if(overnight)stops.unshift({id:'confirmed-stay',point:point('reserved stay',2.2),kind:'stay',reservation:'confirmed',checkin:'2026-10-03',checkout:'2026-10-04',phone:'+33111111111',sourceUrl:'https://example.com/hotel',party:clone(party)});
 const schedule={version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:stop.kind==='break'?15:null,nextDepartureLocal:stop.kind==='stay'?'2026-10-04T08:00':null}))};
 const draft={joint:true,capacity:'10',initial:kind==='ev'?'5':'5',reserve:'1',consumption:'1',minimum:'1',timeValue:'10',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480',destinationWindow:window(),stops:stops.map(stop=>({id:stop.id,pause:'0',rest:stop.kind==='stay'?'480':'',cost:'0',required:stop.kind==='break'&&!optional,offers:stop.kind==='break'?[{id:'fast',quantity:'1',from:kind==='ev'?'4':'',duration:'0',price:'1',sourceMode:'manual'},{id:'selected',quantity:'2',from:kind==='ev'?'4':'',duration:'10',price:'2',sourceMode:'manual'}]:[],window:window(),pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind}))};
 const legs=Array.from({length:stops.length+1},()=>({distanceMeters:100000,durationSeconds:3600})),road={id:'selected-road',distanceMeters:legs.length*100000,durationSeconds:legs.length*3600,legs:noStops?[]:legs,geometry:{type:'LineString',coordinates:[origin,...stops.map(stop=>stop.point),destination].map(value=>value.coordinates)}};
 const request={origin,destination,waypoints:stops.map(stop=>stop.point)},result={status:'ready',...clone(request),routes:[clone(road)],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(0),quoteToken:'r'.repeat(32),quoteExpiresAt:iso(900)};
 const current={settings:{vehicle:{kind},party,departureDate:'2026-10-03',preferences:{maxContinuousDrivingMinutes:120,maxDailyDrivingHours:4,totalBudgetCents:null}},schedule,energyDraft:draft,snapshot:{origin,destination,stops,selectedRouteId:road.id,result},sourceExpiry:iso(900)};
 const expiry=source?iso(300):undefined;
 if(source&&kind==='petrol'){
  const offer=draft.stops[0].offers[1],bound={fuelToken:'f'.repeat(32),stationId:'fr-fuel-one',fuel:'E10',point:clone(stops[0].point),priceMilliEurosPerLitre:1750,observedAt:iso(0),fetchedAt:iso(0),expiresAt:CLOCK+300000,sourceUrl:FUEL_ENERGY_SOURCE};
  Object.assign(offer,{sourceMode:'reported',price:'',compatible:true,extraCost:'0.05',fuelSource:selectFuelEnergySource(bound,stops[0],kind,{now:CLOCK})});current.fuelExpiry=expiry;
 }
 if(source&&kind==='ev'){
  const offer=draft.stops[0].offers[1],bound={sessionToken:'e'.repeat(32),stationId:'charger-one',tariffId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',vehicleId:'11111111-2222-4333-8444-555555555555',vehicleLabel:'TEST ONLY EV',point:clone(stops[0].point),plug:'ccs',powerKw:50,socStart:40,socEnd:60,startTimeMinutes:540,purchaseMilliUnits:2000,durationSeconds:600,sessionCents:100,observedAt:iso(0),expiresAt:CLOCK+300000,sourceUrl:EV_ENERGY_SOURCE};
  Object.assign(offer,{sourceMode:'ev-session',price:'',compatible:true,eligible:true,extraCost:'0.05',evSource:selectEvEnergySource(bound,stops[0],kind,{now:CLOCK})});current.evExpiry=expiry;
 }
 function project(){current.journey=journeyRequestFromDraft(current.snapshot,kind,stops,draft,{...current.settings,schedule,stops});current.journey.energy.routeIds=[road.id];return current;}
 function capture(){project();return ui.captureItineraryPlan(current,{},[],{id:'captured-candidate',now:CLOCK});}
 const entry={request:clone(request),routes:[clone(road)],result:clone(result),expiresAt:CLOCK+900000};
 const options={now:()=>CLOCK,getRouteEntry:()=>entry,
 resolveFuelPrice:input=>({status:'ready',stationId:input.stationId,fuel:input.fuel,point:clone(stops[0].point),priceMilliEurosPerLitre:1750,observedAt:iso(0),fetchedAt:iso(0),quoteExpiresAt:iso(300),source:{url:FUEL_ENERGY_SOURCE}}),
 resolveEvSession:input=>({status:'ready',vehicleId:input.vehicleId,tariffId:input.tariffId,plug:input.plug,powerKw:input.powerKw,purchaseMilliUnits:2000,durationSeconds:600,socStart:40,socEnd:60,startTimeMinutes:540,sessionCents:100,observedAt:iso(0),quoteExpiresAt:iso(300),source:{url:EV_ENERGY_SOURCE}})};
 async function assess(plan=capture()){return {plan,result:await createItineraryComparisonService(options).compare(ui.itineraryComparisonRequest([plan],{now:CLOCK}))};}
 return {current,draft,stops,schedule,road,entry,capture,assess};
}
