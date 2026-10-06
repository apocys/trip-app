import test from 'node:test';
import assert from 'node:assert/strict';
import {tollCostSummary,tollCostSummaryMarkup} from '../public/trip-cost-summary.mjs';
const now=Date.parse('2026-10-06T10:00:00Z'),iso=value=>new Date(value).toISOString();
const quote=()=>({status:'ready',provider:'tollguru',quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:'cash',sourceUrl:'https://tollguru.com/toll-api-docs',currency:'EUR',tollCents:4215,observedAt:iso(now-1000),hasTolls:true});
test('fresh road-bound provider price retains cents, source, vehicle and payment assumptions',()=>{
 const q=quote(),before=structuredClone(q),summary=tollCostSummary(q,{now,current:true,expiry:now+5000});assert.equal(summary.cents,4215);assert.equal(summary.state,'estimate');assert.equal(summary.expiresAt,iso(now+5000));assert.equal(summary.paymentLabel,'Card / cash');assert.deepEqual(q,before);assert.match(tollCostSummaryMarkup(summary),/TollGuru|42\.15/);
});
test('unknown prices are never zero and unavailable states retain distinct reasons in EN and FR',()=>{
 for(const [status,state]of [['disabled','disabled'],['not-configured','disabled'],['budget-exhausted','budget'],['unmatched-route','unmatched'],['unmatched-vehicle','unmatched'],['unavailable','unavailable'],['busy','busy'],['unknown','unknown']])for(const language of ['en','fr']){const summary=tollCostSummary({...quote(),status,tollCents:null},{now,current:true,language});assert.equal(summary.state,state);assert.equal(summary.cents,null);assert.ok(summary.statusLabel);assert.match(summary.price,/unknown|inconnu/);assert.equal(summary.observedAt,null);}
});
test('a source-supported zero toll remains a valid zero estimate',()=>{
 const summary=tollCostSummary({...quote(),tollCents:0,hasTolls:false},{now,current:true});assert.equal(summary.cents,0);assert.equal(summary.state,'estimate');
});
test('expiry, route change, source mismatch, unsupported vehicle/currency and invalid cents suppress amounts',()=>{
 for(const patch of [{observedAt:iso(now-900000)},{observedAt:iso(now+1)},{observedAt:'invalid'},{quoteExpiresAt:iso(now)},{currency:'USD'},{sourceUrl:'https://example.com'},{vehicleType:'truck'},{paymentMethod:'other'},{tollCents:-1},{tollCents:0.5},{tollCents:1000000001},{hasTolls:false}])assert.equal(tollCostSummary({...quote(),...patch},{now,current:true}).cents,null);
 assert.equal(tollCostSummary(quote(),{now,current:false}).state,'expired');assert.equal(tollCostSummary(quote(),{now,current:true,expiry:now}).cents,null);
});
test('validated itinerary evidence preserves its own source deadline and no-source data stays unknown',()=>{
 const evidence={status:'ready',tollCents:4215,currency:'EUR',paymentMethod:'cash',source:{name:'TollGuru',url:'https://tollguru.com/toll-api-docs'},timingScope:'initial-departure-whole-polyline-estimate',fetchedAt:iso(now-1000),quoteExpiresAt:iso(now+7000)};assert.equal(tollCostSummary(evidence,{now,current:true}).expiresAt,iso(now+7000));assert.equal(tollCostSummary({...evidence,timingScope:'unknown'},{now,current:true}).cents,null);
 assert.equal(tollCostSummary({status:'ready',tollCents:4215,currency:'EUR'},{now,current:true}).cents,null);
});

test('compact estimates retain vehicle/payment, source clock and future-price limitation in EN and FR',()=>{
 for(const language of ['en','fr']){
  const summary=tollCostSummary(quote(),{now,current:true,language}),html=tollCostSummaryMarkup(summary,{language,compact:true});
  assert.ok(html.includes(summary.vehicleLabel));assert.ok(html.includes(summary.paymentLabel));assert.match(html,/TollGuru/);assert.match(html,/06\/10\/2026/);
  assert.match(html,language==='fr'?/tarifs actuels.*changer avant le départ/:/Current tariff estimate.*change before departure/);
  assert.doesNotMatch(html,/guaranteed|confirmed price|prix confirmé/);
 }
});
test('compact zero-toll estimate discloses assumptions and unknown tolls never imply a current priced quote',()=>{
 const zero=tollCostSummary({...quote(),tollCents:0,hasTolls:false},{now,current:true});assert.match(tollCostSummaryMarkup(zero,{compact:true}),/Current tariff estimate|Two-axle passenger car|Card \/ cash/);
 const unknown=tollCostSummary({status:'not-configured'},{now,current:true});const html=tollCostSummaryMarkup(unknown,{compact:true});assert.match(html,/Price unknown|Provider not connected/);assert.doesNotMatch(html,/Current tariff estimate|Two-axle passenger car|Card \/ cash/);
});
