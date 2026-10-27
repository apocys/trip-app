import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function harness(){
 const listeners={},counts={refresh:0,budgetRefresh:0,modelRefresh:0,presentationCommit:0,notifyingRoad:0,summary:0,stops:0,range:0};
 class Input{constructor(name,value){this.name=name;this.value=value;}}
 class Select extends Input{}
 const scope={tripModelInputDirty:false,HTMLInputElement:Input,HTMLSelectElement:Select,queueMicrotask,form:{addEventListener(type,handler){listeners[type]=handler;}},updateRange(){counts.range++;},refreshEnergyContext(){counts.refresh++;},refreshTripBudgetContext(){counts.budgetRefresh++;},refreshTripModelInputContext(){counts.modelRefresh++;},tripInputPresentation:{expedite(){counts.presentationCommit++;},cancel(){}},tripBudgetPresentation:{expedite(){counts.presentationCommit++;}},validateTripBudget(){},refreshChargingContext(){},precisePlanner:{withSnapshotBatch:run=>run(),render(options={}){counts.summary++;if(options.notify!==false)counts.notifyingRoad++;}},tripStops:{render(){counts.stops++;}},tripSchedule:{clearAssessedJourney(){},render(){}},energyPlanner:{setSnapshot(){}},planningMode:'precise'};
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
 const h=harness();h.change(h.field('food','vegetarian'));assert.equal(h.counts.modelRefresh,1);assert.equal(h.counts.refresh,0);assert.equal(h.counts.notifyingRoad,0);assert.equal(h.counts.summary,0);
});
test('select inputs invalidate the vehicle before change and a later different value is not suppressed',()=>{
 const h=harness(),vehicle=h.select('vehicle','ev');h.input(vehicle);assert.equal(h.counts.modelRefresh,1);h.change(vehicle);assert.equal(h.counts.modelRefresh,1);vehicle.value='diesel';h.change(vehicle);assert.equal(h.counts.modelRefresh,2);assert.equal(h.counts.notifyingRoad,0);
});
test('daily driving input refreshes its visible summary without a notifying route cascade',()=>{
 const h=harness(),field=h.field('dailyHours','7');h.input(field);h.change(field);assert.equal(h.counts.summary,0);assert.equal(h.counts.stops,0);assert.equal(h.counts.notifyingRoad,0);assert.equal(h.counts.modelRefresh,1);
});

test('a context refresh reuses the installed energy road instead of cloning large geometry',()=>{
 const calls={copy:0,render:0};const geometry=Array.from({length:20000},(_,i)=>[2+i/100000,48]);
 const scope={tripInputPresentation:{cancel(){}},tripBudgetPresentation:{cancel(){}},tripFlow:null,livePlanner:null,renderSimpleCosts(){},renderGuidedTripControls(){},precisePlanner:{withSnapshotBatch:run=>run(),snapshot(){calls.copy++;return structuredClone({result:{routes:[{geometry:{coordinates:geometry}}]}});}},planningMode:'precise',energyPlanner:{setSnapshot(){},render(){calls.render++;}}};
 for(const name of ['fuelDetours','navigationJourney','guidedTripFlow','tripSchedule','restaurantSearch','mealRoadSearch','motorwaySearch','stayComparison','areaComparison','chargingComparison','itineraryComparison','overnightAlternatives','overnightJourneys','tripInputReview','tripSourcePreparation','fuelJourneys','chargingJourneys','evBackup','evQuotes'])scope[name]={sync(){},render(){},refresh(){},clearAssessedJourney(){},syncSelection(){}};
 const start=source.indexOf('function refreshEnergyContext()'),end=source.indexOf('\nfunction energyPlanningContext()',start);vm.runInNewContext(source.slice(start,end)+'\nrefreshEnergyContext();',scope);assert.equal(calls.copy,0);assert.equal(calls.render,1);
});

test('closed source entry reads road once and cheap current busy flags without walking retained pools',()=>{
 let roadReads=0,kind='diesel',busy=false;const snapshot={result:{routes:[{geometry:{coordinates:Array.from({length:20000},(_,i)=>[i/100000,48])}}]}};
 const scope={planningMode:'precise',tripSchedule:{requiresMealPreferencesReview:()=>false},currentItineraryPlan:()=>{roadReads++;return {snapshot};},livePlanner:{getPreparationContext:()=>({areas:{anchors:[]},busy:false})},value:()=>kind,mealRoadSearch:{isBusy:()=>false},fuelJourneys:{isBusy:()=>busy,getReviewKey(){throw new Error('Retained pool must remain lazy');}},chargingJourneys:{isBusy:()=>busy,getReviewKey(){throw new Error('Retained pool must remain lazy');}},chargingController:null,fuelSearch:{getPreparationState:()=>({busy:false})}};
 const start=source.indexOf('function tripSourceEntryInput()'),end=source.indexOf('\nfunction tripSourceInput()',start);vm.runInNewContext(source.slice(start,end),scope);
 assert.equal(scope.tripSourceEntryInput().sourceBusy,false);assert.equal(roadReads,1);busy=true;assert.equal(scope.tripSourceEntryInput().sourceBusy,true);kind='ev';assert.equal(scope.tripSourceEntryInput().sourceBusy,true);assert.equal(roadReads,3);
});

test('budget-only input immediately revokes authority with zero geometry, context or presentation work',()=>{
 const calls=[];let pendingEnergy=true;
 const scope={tripModelInputDirty:false,tripInputPresentation:{cancel(){}},guidedTripState:'routing',profileReviewReturn:{purpose:'fresh'},tripBudgetPresentation:{queue(){calls.push('queue');}},precisePlanner:new Proxy({},{get(){throw new Error('Typing must not read or batch road geometry');}}),energyPlanner:{clearAssessment(){calls.push('energy');pendingEnergy=false;},render(){throw new Error('Budget must not rebuild energy field markup');}},guidedTripFlow:{revokeContext(){assert.equal(pendingEnergy,false);calls.push('guided');return true;},refresh(){throw new Error('No presentation during input');}}};
 const required=['stayComparison','areaComparison','itineraryComparison','overnightAlternatives','overnightJourneys','tripInputReview','tripSourcePreparation','fuelJourneys','evBackup','evQuotes','tripReadiness','tripRecheck','tripStopChange'];
 for(const name of required)scope[name]={revokeContext(){calls.push(name);},sync(){throw new Error('No synchronous '+name+' presentation');},render(){throw new Error('No synchronous '+name+' presentation');}};
 for(const name of ['tripFlow','livePlanner','fuelDetours','navigationJourney','tripSchedule','restaurantSearch','mealRoadSearch','motorwaySearch','chargingComparison','chargingJourneys'])scope[name]=new Proxy({},{get(){throw new Error('Budget must not refresh unrelated '+name);}});
 scope.renderSimpleCosts=()=>{throw new Error('Unchanged tolls must not rerender');};scope.renderGuidedTripControls=()=>{throw new Error('No callback-driven context work while typing');};
 const start=source.indexOf('function refreshTripBudgetContext('),end=source.indexOf('\nfunction energyPlanningContext()',start);assert.ok(start>=0&&end>start);vm.runInNewContext(source.slice(start,end)+'\nrefreshTripBudgetContext();',scope);
 assert.equal(pendingEnergy,false);assert.equal(scope.profileReviewReturn,null);assert.equal(scope.guidedTripState,'changed');assert.deepEqual(calls,['energy','guided',...required,'queue']);
 // Reverting the raw form still revokes again; a delayed refresh cannot restore authority.
 vm.runInNewContext('refreshTripBudgetContext();',scope);assert.equal(calls.filter(value=>value==='energy').length,2);
});
test('budget change-only fallback uses the same selective immediate path',()=>{
 const h=harness();h.change(h.field('tripBudget','125'));assert.equal(h.counts.budgetRefresh,1);assert.equal(h.counts.refresh,0);assert.equal(h.counts.notifyingRoad,0);assert.equal(h.counts.summary,0);assert.equal(h.counts.presentationCommit,1);
});

test('ordinary trip input routes changed drafts through immediate revocation without full context work',()=>{
 const h=harness();for(const name of ['adults','children','rooms','dailyHours','continuousMinutes','departureDate','vehicle','nightBudget']){const field=name==='vehicle'?h.select(name,'ev'):h.field(name,'7');h.input(field);}
 assert.equal(h.counts.refresh,0);assert.equal(h.counts.modelRefresh,8);assert.equal(h.counts.summary,0);assert.equal(h.counts.stops,0);
});

test('budget edits preserve pending broader trip changes and reset their presentation pause',()=>{
 const calls=[],scope={tripModelInputDirty:true,profileReviewReturn:null,guidedTripState:'idle',energyPlanner:null,guidedTripFlow:null,tripBudgetPresentation:{cancel(){calls.push('cancel budget');},queue(){throw new Error('Do not discard unsynchronized date/vehicle/energy changes');}},tripInputPresentation:{queue(){calls.push('queue model');}}};
 for(const name of ['stayComparison','areaComparison','itineraryComparison','overnightAlternatives','overnightJourneys','tripInputReview','tripSourcePreparation','fuelJourneys','evBackup','evQuotes','tripReadiness','tripRecheck','tripStopChange'])scope[name]=null;
 const start=source.indexOf('function refreshTripBudgetContext('),end=source.indexOf('\nfunction energyPlanningContext()',start);vm.runInNewContext(source.slice(start,end)+'\nrefreshTripBudgetContext();',scope);assert.deepEqual(calls,['cancel budget','queue model']);
});

test('draining charging presentation cannot revoke a freshly captured source guard a second time',()=>{
 const road={quoteToken:'r'.repeat(32),routeId:'road'},points=[{id:'origin',point:{label:'Start',coordinates:[2,48]}},{id:'destination',point:{label:'Finish',coordinates:[3,48]}}],nodes=new Map(),calls=[];
 const scope={chargingGeneration:10,chargingDisplayResetPending:false,chargingController:null,chargingData:null,chargingEvidenceTimer:null,chargingRoadTimer:null,chargingClearMessage:'',chargingContextKey:JSON.stringify({points,road,mode:'precise',vehicle:'petrol'}),planningMode:'precise',tripModelInputDirty:false,tripBudgetPresentation:{cancel(){}},tripInputPresentation:{queue(){}},refreshTripBudgetContext(){},currentChargingRoad:()=>road,chargingContextPoints:()=>points,value:()=> 'petrol',clearTimeout(){},setTimeout:()=>1,updateDiscoveryMap(){calls.push('clear map');},releaseMilo(){},chargingSearchDisabled:()=>false,chargingIsCorridor:()=>false,escapeHtml:value=>value,t:value=>value,evQuotes:{setStations(){}},chargingComparison:{revokeContext(){},refresh(){}},element(id){if(!nodes.has(id))nodes.set(id,{value:'corridor',disabled:false,innerHTML:'',textContent:'',setAttribute(){}});return nodes.get(id);},precisePlanner:{snapshot:()=>({result:{quoteExpiresAt:new Date(Date.now()+60000).toISOString(),fetchedAt:new Date().toISOString()}})}};
 for(const name of ['tripSchedule','livePlanner','fuelSearch','fuelDetours','restaurantSearch','mealRoadSearch','motorwaySearch','chargingJourneys'])scope[name]=null;
 const modelStart=source.indexOf('function refreshTripModelInputContext()'),modelEnd=source.indexOf('\nfunction energyPlanningContext()',modelStart),clearStart=source.indexOf('function clearCharging('),clearEnd=source.indexOf('\nfunction chargingFilters()',clearStart),refreshStart=source.indexOf('function refreshChargingContext()'),refreshEnd=source.indexOf('\nfunction filteredChargingStations()',refreshStart);
 vm.runInNewContext(source.slice(modelStart,modelEnd)+'\n'+source.slice(clearStart,clearEnd)+'\n'+source.slice(refreshStart,refreshEnd),scope);scope.refreshTripModelInputContext();const captured=scope.chargingGeneration;assert.equal(captured,11,'typing revokes first');scope.refreshChargingContext();assert.equal(scope.chargingGeneration,captured,'same factual road/vehicle display must preserve newly captured discovery authority');assert.ok(calls.includes('clear map'));points[1].point.coordinates[0]=3.1;scope.refreshChargingContext();assert.equal(scope.chargingGeneration,captured+1,'a subsequent actual road-point change still revokes discovery authority');scope.clearCharging();assert.equal(scope.chargingGeneration,captured+2,'an explicit new search still revokes its preceding discovery');
});

function globalInputHarness(){
 const listeners={},calls={guided:0,recheck:0,sync:0,refresh:0};
 class Element{constructor(attributes={}){this.attributes=attributes;this.id=attributes.id??'';}hasAttribute(name){return Object.hasOwn(this.attributes,name);}}
 let preview=true,ready=true,applyEnabled=false;
 const continuation={purpose:'fresh'};
 const scope={Element,document:{addEventListener(type,handler){listeners[type]=handler;}},vehicleConfirmed:true,departureEnergy:null,guidedTripState:'review',profileReviewReturn:continuation,guidedTripFlow:{revokeContext(){calls.guided++;return true;},refresh(){calls.refresh++;}},tripRecheck:{revokeContext(){calls.recheck++;preview=false;applyEnabled=false;},sync(){calls.sync++;applyEnabled=preview&&ready;}},refreshProfileReviewReturn(){}};
 const start=source.indexOf("for(const event of ['input','change'])document.addEventListener"),end=source.indexOf("for(const event of ['offline','pagehide'])",start);assert.ok(start>=0&&end>start,'global draft listener boundary exists');vm.runInNewContext(source.slice(start,end),scope);
 return {scope,calls,continuation,field:attributes=>new Element(attributes),input:target=>listeners.input({target}),change:target=>listeners.change({target}),isEnabled:()=>applyEnabled,expire:()=>{ready=false;}};
}
test('Recheck acknowledgement input preserves its preview and continuation before the existing fresh readiness check',()=>{
 const h=globalInputHarness(),review=h.field({'data-recheck-reviewed':''});h.input(review);h.change(review);assert.equal(h.calls.recheck,0,'acknowledgement is not a trip model edit');assert.equal(h.calls.guided,0);assert.equal(h.scope.profileReviewReturn,h.continuation);assert.equal(h.scope.guidedTripState,'review');assert.equal(h.calls.sync,1);assert.equal(h.isEnabled(),true,'existing change sync may authorize the unchanged reviewed preview');h.expire();h.change(review);assert.equal(h.isEnabled(),false,'acknowledgement must still pass the existing fresh readiness guard');
});
test('actual model input still revokes Recheck immediately and reverting cannot restore the preview',()=>{
 const h=globalInputHarness(),field=h.field({id:'trip-budget'});h.input(field);assert.equal(h.calls.recheck,1);assert.equal(h.calls.guided,1);assert.equal(h.scope.profileReviewReturn,null);assert.equal(h.scope.guidedTripState,'changed');h.input(field);h.change(field);assert.equal(h.calls.recheck,2);assert.equal(h.isEnabled(),false);
});

test('both host typing presentation queues synchronize source declarations without unconditional full rendering',()=>{
 const start=source.indexOf('const tripBudgetPresentation='),end=source.indexOf('let motorwaySearch',start),queues=source.slice(start,end);assert.ok(start>=0&&end>start);assert.equal((queues.match(/tripSourcePreparation\?\.syncAfterInput\(\)/g)??[]).length,2);assert.equal(queues.includes('tripSourcePreparation?.render()'),false);
});
