import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnergyPlanner} from '../public/energy-plan-ui.mjs';
import {EV_ENERGY_SOURCE,retainEvEnergyResults,evEnergyOptions,selectEvEnergySource,evEnergySourceKey} from '../public/ev-energy.mjs';
import {FUEL_ENERGY_SOURCE,retainFuelEnergyResults,fuelEnergyOptions,selectFuelEnergySource,fuelEnergySourceKey} from '../public/fuel-energy.mjs';
const now=Date.now(),iso=offset=>new Date(now+offset).toISOString(),stop={id:'stop-1',point:{label:'TEST ONLY charging street, Paris',coordinates:[2.3,48.8]},kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
const decode=value=>value.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
class Element {
 constructor(attrs={},value=''){this.attrs=attrs;this.value=value;this.checked=false;this.dataset={energyPath:attrs['data-energy-path']};}
 getAttribute(name){return this.attrs[name]??null;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}removeAttribute(name){delete this.attrs[name];}focus(){}
 closest(selector){return this.parents?.[selector]??null;}
}
class Input extends Element{}class Select extends Element{}
/** Only renders form values needed for controller capture; no browser/layout substitute. */
class Container {
 constructor(){this.listeners=new Map();this.fields=[];this.id='test-energy';this.html='';}
 addEventListener(name,handler){this.listeners.set(name,handler);}removeEventListener(name){this.listeners.delete(name);}contains(){return false;}
 querySelectorAll(selector){return selector==='[data-energy-path]'?this.fields:[];}
 querySelector(selector){if(selector==='[data-energy-panel]')return this.html?{open:true}:null;const path=selector.match(/^\[data-energy-path="([^"]+)"\]$/)?.[1];return path?this.fields.find(field=>field.dataset.energyPath===path):null;}
 replaceChildren(){this.html='';this.fields=[];}get innerHTML(){return this.html;}
 set innerHTML(html){this.html=html;const version=html.match(/data-energy-stop-version="(\d+)"/)?.[1],offer=html.match(/data-energy-offer="([^"]+)"/)?.[1],row=new Element({'data-energy-stop-id':stop.id,'data-energy-stop-version':version,'data-energy-stop-kind':'break'}),offerNode=new Element({'data-energy-offer':offer});this.fields=[];
  for(const match of html.matchAll(/<(input|select)\b([^>]*\bdata-energy-path="([^"]+)"[^>]*)>/g)){
   const [,tag,attrs,encodedPath]=match,children=html.slice(match.index+match[0].length).split('</select>')[0],path=decode(encodedPath),input=new(tag==='select'?Select:Input)({'data-energy-path':path},decode(attrs.match(/\bvalue="([^"]*)"/)?.[1]??''));input.checked=/\bchecked\b/.test(attrs);
   if(tag==='select'){const selected=[...children.matchAll(/<option\b([^>]*)>/g)].find(row=>/\bselected\b/.test(row[1]));input.value=decode(selected?.[1].match(/\bvalue="([^"]*)"/)?.[1]??'');}
   input.parents={'[data-energy-stop-id]':row,'[data-energy-offer]':offerNode,'[data-energy-window]':new Element({'data-energy-window-version':path.startsWith('destinationWindow.')?'1':version})};this.fields.push(input);
  }
 }
}
function feed(kind,token){if(kind==='ev')return {status:'ready',sourceUrl:EV_ENERGY_SOURCE,sessionToken:token.repeat(32),sessionExpiresAt:iso(600000),sessionPoint:stop.point,sessionVehicleLabel:'TEST ONLY Car60 kWh',stationId:'station-1',vehicleId:'12345678-1234-1234-1234-123456789012',socStart:20,socEnd:70,startTimeMinutes:540,observedAt:iso(0),offers:[{tariffId:'87654321-4321-4321-4321-210987654321',currency:'EUR',startTimeMinutes:540,pointEstimates:[{plug:'ccs',powerKw:150,energyKwh:30,durationMinutes:25,sessionCents:token==='a'?1800:2500,sessionEstimateAvailable:true,isAveragePrice:false,noPriceReason:null}]}]};return {status:'ready',searchMode:'coordinates',reportedPricesOnly:true,sourceUrl:FUEL_ENERGY_SOURCE,fuel:'E10',fuelToken:token.repeat(32),fuelExpiresAt:iso(600000),fetchedAt:iso(0),eligibleStationIds:['station-1'],stations:[{id:'station-1',address:stop.point.label,city:'Paris',fuel:'E10',priceMilliEurosPerLitre:1789,observedAt:iso(0),fetchedAt:iso(0),freshness:'reported-within-24h',stockStatus:'unknown',coordinates:{lon:2.3,lat:48.8},sourceUrl:FUEL_ENERGY_SOURCE}]};}
function source(kind,response){const retain=kind==='ev'?retainEvEnergyResults:retainFuelEnergyResults,options=kind==='ev'?evEnergyOptions:fuelEnergyOptions,select=kind==='ev'?selectEvEnergySource:selectFuelEnergySource;return select(options(retain([],response,{now}),stop,kind,{now})[0],stop,kind,{now});}
function exercise(kind,run,{draftInput=false}={}){
 const keys=['Element','HTMLElement','HTMLInputElement','HTMLSelectElement','document'],saved=Object.fromEntries(keys.map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));for(const [key,value]of Object.entries({Element,HTMLElement:Element,HTMLInputElement:Input,HTMLSelectElement:Select,document:{activeElement:null}}))Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
 const container=new Container(),first=feed(kind,'a'),second=feed(kind,'b'),selected=source(kind,first),sourceField=kind==='ev'?'evSource':'fuelSource',keyFor=kind==='ev'?evEnergySourceKey:fuelEnergySourceKey,sourceMode=kind==='ev'?'ev-session':'reported';let ui,reentrantReads=0,enabled=true,projectionStates=[],draftInputs=0;
 const planning=()=>{if(enabled&&ui){reentrantReads++;projectionStates.push(ui.snapshotDraft());}return {departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:[{stopId:stop.id,breakMinutes:15,nextDepartureLocal:null}]},party:{adults:2,children:0,rooms:1},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120},stops:[stop]};};
 ui=createEnergyPlanner({container,t:key=>key,getLanguage:()=> 'en',getKind:()=>kind,getStops:()=>[stop],getPlanningContext:planning,onContextChange(){if(enabled&&ui){reentrantReads++;projectionStates.push(ui.snapshotDraft());}},...(draftInput?{onDraftInput:()=>draftInputs++}:{} )});
 const set=value=>kind==='ev'?ui.setEvResult(value):ui.setFuelResult(value),field=path=>container.querySelector(`[data-energy-path="${path}"]`),input=(path,value)=>{const node=field(path);assert.ok(node,path);if(typeof value==='boolean')node.checked=value;else node.value=value;container.listeners.get('input')({target:node,type:'input'});};
 try{ui.setSnapshot({selectedRouteId:'road-1',destination:{label:'TEST ONLY destination',coordinates:[2.5,49]},result:{dataMode:'provider-reference',quoteToken:'r'.repeat(32),quoteExpiresAt:iso(900000),waypoints:[stop.point],routes:[{id:'road-1'}]}});set(first);ui.restoreDraft({joint:true,capacity:'60',initial:'20',reserve:'5',consumption:'18',minimum:'5',timeValue:'10',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:[{id:stop.id,pause:'0',rest:'',cost:'0',required:true,offers:[{id:'offer-1',quantity:'30',from:'12',duration:'25',price:'',sourceMode,[sourceField]:selected,compatible:true,eligible:true,extraCost:'2.50'}],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:'break'}]});
  run({ui,container,set,second,sourceField,keyFor,field,input,get reads(){return reentrantReads;},get draftInputs(){return draftInputs;},get projectionStates(){return projectionStates;},clearProjectionStates(){projectionStates=[];},set reentrant(value){enabled=value;}});
 }finally{ui.destroy();for(const key of keys){if(saved[key])Object.defineProperty(globalThis,key,saved[key]);else delete globalThis[key];}}
}
for(const kind of ['ev','petrol'])test(`${kind} source switching ignores old DOM confirmations during reentrant planning reads`,()=>exercise(kind,s=>{
 const before=s.ui.snapshotDraft().stops[0].offers[0];s.set(s.second);assert.deepEqual(s.ui.snapshotDraft().stops[0].offers[0],before,'Refresh cannot replace selected source or traveler confirmations');assert.ok(s.reads>0);
 const target=s.keyFor(source(kind,s.second));s.clearProjectionStates();s.input('stop.0.offer.0.sourceChoice',target);const after=s.ui.snapshotDraft().stops[0].offers[0];assert.equal(s.keyFor(after[s.sourceField]),target);assert.equal(after.compatible,false);assert.equal(after.eligible,kind==='ev'?false:true);assert.equal(after.extraCost,'');assert.ok(s.projectionStates.length>0);for(const state of s.projectionStates){const offer=state.stops[0].offers[0];assert.equal(offer.compatible,false);assert.equal(offer.extraCost,'');}
 s.input('stop.0.offer.0.compatible',true);if(kind==='ev')s.input('stop.0.offer.0.eligible',true);s.input('stop.0.offer.0.extraCost','3.50');assert.equal(s.ui.snapshotDraft().stops[0].offers[0].extraCost,'3.50','Ordinary edits remain capturable after rendering');
 s.input('stop.0.offer.0.sourceChoice','manual');const manual=s.ui.snapshotDraft().stops[0].offers[0];assert.equal(manual.sourceMode,'manual');assert.equal(manual.compatible,false);assert.equal(manual.eligible,false);assert.equal(manual.extraCost,'');assert.equal(manual[s.sourceField],null);
}));

for(const kind of ['ev','petrol'])test(`${kind} numeric input captures only the draft and revokes through the cheap callback`,()=>exercise(kind,s=>{
 const field=s.field('capacity'),html=s.container.innerHTML,reads=s.reads;s.input('capacity','61');
 assert.equal(s.ui.snapshotDraft().capacity,'61');assert.equal(s.draftInputs,1);assert.equal(s.reads,reads,'Per-key feedback must not project planning context');
 assert.equal(s.field('capacity'),field);assert.equal(s.container.innerHTML,html);
 s.input('capacity','60');assert.equal(s.draftInputs,2,'Edit/revert is another synchronous revocation');assert.equal(s.reads,reads);
 s.container.listeners.get('change')({target:field,type:'change'});assert.equal(s.draftInputs,2,'Trailing change cannot fan out the same edit twice');
}, {draftInput:true}));
