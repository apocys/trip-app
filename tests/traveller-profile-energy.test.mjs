import test from 'node:test';
import assert from 'node:assert/strict';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
import {energyRequestFromDraft,createEnergyPlanner} from '../public/energy-plan-ui.mjs';
import {travellerProfileMessages} from '../public/traveller-profile-i18n.mjs';
const container=()=>({hidden:true,querySelector:()=>null,querySelectorAll:()=>[],replaceChildren(){},addEventListener(){},removeEventListener(){}});
const stop={id:'test-profile-stop',kind:'break',point:{label:'TEST ONLY Stop',coordinates:[4.85,45.79]},reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
const energy={capacity:'72',reserve:'7.5',consumption:'18',minimum:'8',timeValue:'15.5',maxExtra:'30'};
test('same-kind profile reuse clears departure inventory, retains this trip offers/activity and does not copy profile extras',()=>{
 const planner=createEnergyPlanner({container:container(),t:key=>key,getLanguage:()=> 'en',getKind:()=> 'ev',getStops:()=>[stop]});
 const draft=planner.snapshotDraft();Object.assign(draft,{capacity:'65',initial:'40',joint:true,priorDaily:'60',inventoryPrice:'0.50',mode:'explicit-inventory-value'});draft.stops=[{id:stop.id,pointIdentity:JSON.stringify(stop.point),stopKind:'break',pause:'30',cost:'25',required:true,offers:[{id:'this-trip-only',quantity:'10',from:'8',duration:'20',price:'5'}],window:{required:false,earliest:'',latest:'',allowWait:false,open:false}}];planner.restoreDraft(draft);
 planner.applyProfile({...energy,initial:'999',offers:[{id:'profile-offer'}],priorDaily:'0'});const next=planner.snapshotDraft();for(const key of Object.keys(energy))assert.equal(next[key],energy[key]);assert.equal(next.initial,'');assert.equal(next.priorDaily,'60');assert.equal(next.joint,true);assert.equal(next.inventoryPrice,'0.50');assert.deepEqual(next.stops[0].offers,draft.stops[0].offers);assert.equal(next.stops[0].pause,'30');assert.equal(next.stops[0].cost,'25');assert.equal('offers' in next,false);planner.destroy();
});
test('switching fuel/EV units resets incompatible transactions while keeping actual stop identity',()=>{
 let kind='petrol',changes=0;const planner=createEnergyPlanner({container:container(),t:key=>key,getLanguage:()=> 'fr',getKind:()=>kind,getStops:()=>[stop],onContextChange:()=>changes++});const draft=planner.snapshotDraft();Object.assign(draft,{capacity:'55',initial:'40',joint:true});draft.stops=[{id:stop.id,pointIdentity:JSON.stringify(stop.point),stopKind:'break',pause:'30',cost:'25',required:true,offers:[{id:'litres',quantity:'20',price:'35',duration:'5'}],window:{required:false,earliest:'',latest:'',allowWait:false,open:false}}];planner.restoreDraft(draft);kind='ev';planner.applyProfile(energy);const next=planner.snapshotDraft();assert.equal(next.capacity,'72');assert.equal(next.initial,'');assert.equal(next.joint,false);assert.equal(next.stops[0].id,stop.id);assert.deepEqual(next.stops[0].offers,[]);assert.equal(next.stops[0].cost,'');assert.equal(changes,1);planner.destroy();
});
test('profile EN/FR messages cover the same readable states',()=>{assert.deepEqual(Object.keys(travellerProfileMessages.en).sort(),Object.keys(travellerProfileMessages.fr).sort());for(const language of ['en','fr'])for(const value of Object.values(travellerProfileMessages[language]))assert.ok(typeof value==='string'&&value.trim());});
test('profile rest rules reuse explicit declarations, preserve current driving history and reject invalid rules atomically',()=>{
 const planner=createEnergyPlanner({container:container(),t:key=>key,getLanguage:()=> 'en',getKind:()=> 'ev',getStops:()=>[stop]});
 const draft=planner.snapshotDraft();Object.assign(draft,{initial:'30',priorDaily:'75',priorContinuous:'20',minimumBreak:'15',minimumOvernight:'480'});planner.restoreDraft(draft);
 planner.applyProfile(energy,{minimumBreakMinutes:25,minimumOvernightRestMinutes:540});let next=planner.snapshotDraft();assert.equal(next.minimumBreak,'25');assert.equal(next.minimumOvernight,'540');assert.equal(next.priorDaily,'75');assert.equal(next.priorContinuous,'20');assert.equal(next.initial,'');
 planner.applyProfile(energy);assert.equal(planner.snapshotDraft().minimumBreak,'25','Legacy profile leaves current rest rules intact');
 planner.applyProfile(energy,{minimumBreakMinutes:null,minimumOvernightRestMinutes:null});next=planner.snapshotDraft();assert.equal(next.minimumBreak,'');assert.equal(next.minimumOvernight,'');
 for(const invalid of [null,{},[],{minimumBreakMinutes:0,minimumOvernightRestMinutes:480},{minimumBreakMinutes:15,minimumOvernightRestMinutes:1441},{minimumBreakMinutes:'15',minimumOvernightRestMinutes:480}]){assert.throws(()=>planner.applyProfile({...energy,capacity:'99'},invalid));assert.deepEqual(planner.snapshotDraft(),next);}
 planner.destroy();
});
test('profile reuse retains fresh source purchases but blocks their use until vehicle and tariff confirmations are renewed',t=>{
 t.mock.method(Date,'now',()=>SELECTED_ITINERARY_CLOCK);
 for(const kind of ['petrol','ev']){
  const source=selectedItineraryFixture({kind,source:true}),draft=source.draft;
  const planner=createEnergyPlanner({container:container(),t:key=>key,getLanguage:()=> 'en',getKind:()=>kind,getStops:()=>source.stops});
  assert.doesNotThrow(()=>energyRequestFromDraft(source.current.snapshot,kind,source.stops,draft,{now:SELECTED_ITINERARY_CLOCK}));
  planner.restoreDraft(draft);planner.applyProfile(Object.fromEntries(Object.keys(energy).map(key=>[key,draft[key]])));
  const next=planner.snapshotDraft(),offers=next.stops[0].offers;
  assert.deepEqual(offers[0],draft.stops[0].offers[0]);assert.deepEqual(offers[1],{...draft.stops[0].offers[1],compatible:false,...(kind==='ev'?{eligible:false}:{})});
  next.initial=draft.initial;assert.throws(()=>energyRequestFromDraft(source.current.snapshot,kind,source.stops,next,{now:SELECTED_ITINERARY_CLOCK}));
  offers[1].compatible=true;if(kind==='ev')offers[1].eligible=true;assert.doesNotThrow(()=>energyRequestFromDraft(source.current.snapshot,kind,source.stops,next,{now:SELECTED_ITINERARY_CLOCK}));planner.destroy();
 }
});
