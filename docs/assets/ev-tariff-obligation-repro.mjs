/** TEST ONLY read-only actual finite-comparison reproduction. No supplier, browser, parent or candidate source writes. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as clock} from '../candidate/tests/fixtures/selected-itinerary-fixture.mjs';
import {itineraryComparisonRequest} from '../candidate/public/itinerary-comparison-ui.mjs';
import {createItineraryComparisonService} from '../candidate/server/itinerary-comparison.mjs';
import {tripDecisionFacts,tripDecisionDeltas} from '../candidate/public/trip-source-preparation-ui.mjs';
Date.now=()=>clock;
const paths=['public/trip-source-preparation-ui.mjs','public/itinerary-comparison-ui.mjs','server/itinerary-comparison.mjs','tests/fixtures/selected-itinerary-fixture.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(paths.map(async file=>[file,createHash('sha256').update(await readFile(new URL('../candidate/'+file,import.meta.url))).digest('hex')])));
const sourceHashes=await hashes(),results=[];
for(const ledger of [false,true])for(const differentTariff of [false,true]){
 const f=selectedItineraryFixture({kind:'ev',source:true}),g=selectedItineraryFixture({kind:'ev',source:true});
 // Replace the frozen selector with a new valid synthetic selector; both private resolutions match their exact input.
 if(differentTariff)g.draft.stops[0].offers[1].evSource={...g.draft.stops[0].offers[1].evSource,tariffId:'22222222-3333-4444-8555-666666666666'};
 g.draft.stops[0].cost='0.10';
 if(ledger)for(const x of [f,g])x.current.expenses={version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:0,parkingCents:0,otherCents:0};
 const plans=[structuredClone(f.capture()),structuredClone(g.capture())];plans.forEach((p,i)=>p.id='review-'+i);
 const service=createItineraryComparisonService({now:()=>clock,getRouteEntry:()=>f.entry,resolveEvSession:input=>({status:'ready',vehicleId:input.vehicleId,tariffId:input.tariffId,plug:input.plug,powerKw:input.powerKw,purchaseMilliUnits:2000,durationSeconds:600,socStart:40,socEnd:60,startTimeMinutes:540,sessionCents:100,observedAt:new Date(clock).toISOString(),quoteExpiresAt:new Date(clock+300000).toISOString(),source:{url:'https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/'}})});
 const assessment=await service.compare(itineraryComparisonRequest(plans,{now:clock}));
 const rows=plans.map(plan=>assessment.plans.find(row=>row.candidateId===plan.id&&row.actions.some(a=>a.offerId==='selected')));
 assert.ok(rows.every(Boolean));assert.ok(rows.every(row=>Boolean(row.cashBreakdown)===ledger));
 const facts=plans.map((plan,i)=>tripDecisionFacts({plan,assessment,plans,row:rows[i],now:clock}));assert.ok(facts.every(Boolean),'actual comparison/source authority must validate, rather than forged facts');
 const delta=tripDecisionDeltas(facts[1],facts[0],true),expectedCashCents=differentTariff?null:10,passed=delta.cashCents===expectedCashCents;
 if(!passed)process.exitCode=1;
 results.push({ledger,differentTariff,status:passed?'pass':'fail',expectedCashCents,actualDelta:delta,coverageEqual:facts[0].cashCoverage===facts[1].cashCoverage,cashCoverage:facts.map(f=>f.cashCoverage),tariffs:plans.map(p=>p.energyDraft.stops[0].offers[1].evSource.tariffId),unknownComponents:rows.map(r=>r.unknownComponents),knownSubtotals:rows.map(r=>r.knownSubtotalCents),factsAccepted:facts.map(Boolean)});
}
const verifiedSourceHashes=await hashes();assert.deepEqual(verifiedSourceHashes,sourceHashes,'source drift during read-only reproduction');
console.log(JSON.stringify({scope:'TEST ONLY actual finite service/private synthetic selectors; no supplier calls or source edits',clock,sourceHashes,verifiedSourceHashes,results},null,2));
