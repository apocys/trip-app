import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function harness(){
 const listeners={},counts={refresh:0,budgetRefresh:0,notifyingRoad:0,summary:0,stops:0,range:0};
 class Input{constructor(name,value){this.name=name;this.value=value;}}
 class Select extends Input{}
 const scope={HTMLInputElement:Input,HTMLSelectElement:Select,queueMicrotask,form:{addEventListener(type,handler){listeners[type]=handler;}},updateRange(){counts.range++;},refreshEnergyContext(){counts.refresh++;},refreshTripBudgetContext(){counts.budgetRefresh++;},validateTripBudget(){},refreshChargingContext(){},precisePlanner:{withSnapshotBatch:run=>run(),render(options={}){counts.summary++;if(options.notify!==false)counts.notifyingRoad++;}},tripStops:{render(){counts.stops++;}},tripSchedule:{clearAssessedJourney(){},render(){}},energyPlanner:{setSnapshot(){}},planningMode:'precise'};
 for(const name of ['stayComparison','areaComparison','chargingComparison','itineraryComparison','overnightAlternatives','overnightJourneys','tripInputReview','tripSourcePreparation','fuelJourneys','chargingJourneys','evBackup','fuelSearch','fuelDetours','restaurantSearch','mealRoadSearch','motorwaySearch'])scope[name]={sync(){},refresh(){},render(){},syncSelection(){},refreshContext(){}};
 scope.renderPlaces=()=>{};scope.renderServices=()=>{};
 let start=source.indexOf("  form.addEventListener('reset',");
 const state=source.lastIndexOf("  const contextInputValues=",start);if(state>=start-80)start=state;
 const end=source.indexOf("  element('motion-toggle')",start);
 assert.ok(start>=0&&end>start,'form event binding boundary exists');
 vm.runInNewContext(source.slice(start,end),scope);
 return {counts,input:(field)=>listeners.input({target:field}),change:(field)=>listeners.change({target:field}),field:(name,value)=>new Input(name,value),select:(name,value)=>new Select(name,value)};
}
test('numeric context edits invalidate immediately and their trailing change does not rebuild the same context',()=>{
 const h=harness(),budget=h.field('tripBudget','100');h.input(budget);assert.equal(h.counts.budgetRefresh,1);assert.equal(h.counts.refresh,0);h.change(budget);assert.equal(h.counts.budgetRefresh,1);
 budget.value='101';h.input(budget);assert.equal(h.counts.budgetRefresh,2);h.change(budget);assert.equal(h.counts.budgetRefresh,2);assert.equal(h.counts.refresh,0);
});
test('commit-only edits refresh once without notifying an unchanged road',()=>{
 const h=harness();h.change(h.field('food','vegetarian'));assert.equal(h.counts.refresh,1);assert.equal(h.counts.notifyingRoad,0);assert.equal(h.counts.summary,1);
});
test('select inputs invalidate the vehicle before change and a later different value is not suppressed',()=>{
 const h=harness(),vehicle=h.select('vehicle','ev');h.input(vehicle);assert.equal(h.counts.refresh,1);h.change(vehicle);assert.equal(h.counts.refresh,1);vehicle.value='diesel';h.change(vehicle);assert.equal(h.counts.refresh,2);assert.equal(h.counts.notifyingRoad,0);
});
test('daily driving input refreshes its visible summary without a notifying route cascade',()=>{
 const h=harness(),field=h.field('dailyHours','7');h.input(field);h.change(field);assert.equal(h.counts.summary,1);assert.equal(h.counts.stops,1);assert.equal(h.counts.notifyingRoad,0);assert.equal(h.counts.refresh,1);
});

test('a context refresh reuses the installed energy road instead of cloning large geometry',()=>{
 const calls={copy:0,render:0};const geometry=Array.from({length:20000},(_,i)=>[2+i/100000,48]);
 const scope={tripFlow:null,livePlanner:null,renderSimpleCosts(){},renderGuidedTripControls(){},precisePlanner:{withSnapshotBatch:run=>run(),snapshot(){calls.copy++;return structuredClone({result:{routes:[{geometry:{coordinates:geometry}}]}});}},planningMode:'precise',energyPlanner:{setSnapshot(){},render(){calls.render++;}}};
 for(const name of ['fuelDetours','navigationJourney','guidedTripFlow','tripSchedule','restaurantSearch','mealRoadSearch','motorwaySearch','stayComparison','areaComparison','chargingComparison','itineraryComparison','overnightAlternatives','overnightJourneys','tripInputReview','tripSourcePreparation','fuelJourneys','chargingJourneys','evBackup','evQuotes'])scope[name]={sync(){},render(){},refresh(){},clearAssessedJourney(){},syncSelection(){}};
 const start=source.indexOf('function refreshEnergyContext()'),end=source.indexOf('\nfunction energyPlanningContext()',start);vm.runInNewContext(source.slice(start,end)+'\nrefreshEnergyContext();',scope);assert.equal(calls.copy,0);assert.equal(calls.render,1);
});

test('closed source entry reads road once and cheap current busy flags without walking retained pools',()=>{
 let roadReads=0,kind='diesel',busy=false;const snapshot={result:{routes:[{geometry:{coordinates:Array.from({length:20000},(_,i)=>[i/100000,48])}}]}};
 const scope={planningMode:'precise',tripSchedule:{requiresMealPreferencesReview:()=>false},currentItineraryPlan:()=>{roadReads++;return {snapshot};},livePlanner:{getPreparationContext:()=>({areas:{anchors:[]},busy:false})},value:()=>kind,mealRoadSearch:{getPreparationState:()=>({busy:false})},fuelJourneys:{isBusy:()=>busy,getReviewKey(){throw new Error('Retained pool must remain lazy');}},chargingJourneys:{isBusy:()=>busy,getReviewKey(){throw new Error('Retained pool must remain lazy');}},chargingController:null,fuelSearch:{getPreparationState:()=>({busy:false})}};
 const start=source.indexOf('function tripSourceEntryInput()'),end=source.indexOf('\nfunction tripSourceInput()',start);vm.runInNewContext(source.slice(start,end),scope);
 assert.equal(scope.tripSourceEntryInput().sourceBusy,false);assert.equal(roadReads,1);busy=true;assert.equal(scope.tripSourceEntryInput().sourceBusy,true);kind='ev';assert.equal(scope.tripSourceEntryInput().sourceBusy,true);assert.equal(roadReads,3);
});

test('budget-only input synchronously revokes assessments and review authority without unrelated domain work',()=>{
 const calls=[];let pendingEnergy=true,batches=0;
 const scope={precisePlanner:{withSnapshotBatch:run=>{batches++;return run();}},energyPlanner:{clearAssessment(){calls.push('energy');pendingEnergy=false;},render(){throw new Error('Budget must not rebuild energy field markup');}},guidedTripFlow:{refresh(){assert.equal(pendingEnergy,false,'old energy authority is revoked before candidate work');calls.push('guided');}}};
 const required={stayComparison:'sync',areaComparison:'sync',itineraryComparison:'sync',overnightAlternatives:'sync',overnightJourneys:'sync',tripInputReview:'render',tripSourcePreparation:'render',fuelJourneys:'sync',evBackup:'render',evQuotes:'sync',tripReadiness:'render'};
 for(const [name,method]of Object.entries(required))scope[name]={[method](){calls.push(name);}};
 for(const name of ['tripFlow','livePlanner','fuelDetours','navigationJourney','tripSchedule','restaurantSearch','mealRoadSearch','motorwaySearch','chargingComparison','chargingJourneys'])scope[name]=new Proxy({},{get(){throw new Error('Budget must not refresh unrelated '+name);}});
 scope.renderSimpleCosts=()=>{throw new Error('Unchanged tolls must not rerender');};scope.renderGuidedTripControls=()=>{throw new Error('Unchanged controls must not rerender');};
 const start=source.indexOf('function refreshTripBudgetContext()'),end=source.indexOf('\nfunction energyPlanningContext()',start);assert.ok(start>=0&&end>start);vm.runInNewContext(source.slice(start,end)+'\nrefreshTripBudgetContext();',scope);
 assert.equal(pendingEnergy,false);assert.equal(batches,1);assert.deepEqual(calls,['energy','guided',...Object.keys(required)]);
});
test('budget change-only fallback uses the same selective immediate path',()=>{
 const h=harness();h.change(h.field('tripBudget','125'));assert.equal(h.counts.budgetRefresh,1);assert.equal(h.counts.refresh,0);assert.equal(h.counts.notifyingRoad,0);assert.equal(h.counts.summary,0);
});
