import test from 'node:test';
import assert from 'node:assert/strict';
import {createStayQuoteRegistry} from '../server/stay-quotes.mjs';
import {createHotelProvider,validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../server/hotels.mjs';
const START=Date.parse('2026-10-01T12:00:00Z');
const request=()=>({coordinates:[4.84,47.02],radiusKm:10,checkin:'2026-10-03',checkout:'2026-10-04',adults:3,children:[5,10],rooms:2,guestNationality:'FR',currency:'EUR'});
const price=()=>({currency:'EUR',totalCents:12050,retailTotalCents:11000,publicPriceCents:12000,providerPublicSubtotalCents:12000,excludedTaxesAndFeesCents:50,taxesAndFees:[{included:false,amountCents:50,currency:'EUR',description:'TEST ONLY city fee'}],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true});
function result(){const query=validateHotelQuery(request(),START);return {...query,status:'ready',environment:'production',sandbox:false,provider:'TEST ONLY normalized supplier',sourceUrl:HOTEL_SOURCE,fetchedAt:new Date(START).toISOString(),fromCache:false,hotels:[{id:'hotel-one',name:'TEST ONLY hotel',address:'TEST ONLY public address',coordinates:[4.85,47.01],sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:'offer-one',checkin:query.checkin,checkout:query.checkout,nights:query.nights,occupancies:structuredClone(query.occupancies),occupancyConfirmed:true,sandbox:false,price:price()}]}]};}
const selector=quoteToken=>({quoteToken,hotelId:'hotel-one',offerId:'offer-one',point:{label:'TEST ONLY hotel address',coordinates:[4.85,47.01]},checkin:'2026-10-03',checkout:'2026-10-04',party:{adults:3,children:2,rooms:2},childAges:[5,10],guestNationality:'FR'});
const details=(hotelId='hotel-one',coordinates=[4.85,47.01])=>({status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_DETAILS_SOURCE,fetchedAt:new Date(START).toISOString(),hotel:{id:hotelId,coordinates,sourceUrl:HOTEL_DETAILS_SOURCE}});
function setup(options={}){let clock=START;const registry=createStayQuoteRegistry({now:()=>clock,...options});return {registry,setClock:value=>{clock=value;},register:(value=result())=>registry.register({result:value,request:request()})};}

test('production quote price is source-bound, includes mandatory fees and never exposes private fields',()=>{
 const {registry,register}=setup(),value=result();value.apiKey='private-key';value.hotels[0].bookingId='private-booking';value.hotels[0].offers[0].bookingUrl='https://secret.example/booking';value.hotels[0].offers[0].price.quoteToken='private-ticket';
 const registered=register(value);assert.match(registered.quoteToken,/^[A-Za-z0-9_-]{32}$/);assert.equal(registered.quoteExpiresAt,new Date(START+600000).toISOString());
 const quoted=registry.resolve(selector(registered.quoteToken));assert.equal(quoted.status,'ready');assert.equal(quoted.priceCents,12050);assert.equal(quoted.currency,'EUR');assert.equal(quoted.source.url,HOTEL_SOURCE);assert.deepEqual(quoted.reasons,[]);assert.doesNotMatch(JSON.stringify(quoted),/private-key|private-booking|private-ticket|bookingUrl|apiKey|coordinates|occupancies/);
});

test('selectors reject client money and malformed fields and withhold evidence for tampered identity or assumptions',()=>{
 const {registry,register}=setup(),registered=register(),valid=selector(registered.quoteToken);
 for(const patch of [{priceCents:1},{totalCents:0},{bookingId:'invented'},{point:{...valid.point,hotelId:'hotel-one'}},{party:{...valid.party,priceCents:0}},{childAges:['5',10]},{childAges:new Array(2)},{guestNationality:'fr'}])assert.throws(()=>registry.resolve({...valid,...patch}),error=>error.code==='INVALID_PROVIDER_REQUEST');
 for(const patch of [{quoteToken:'x'.repeat(32)},{hotelId:'another-hotel'},{offerId:'another-offer'},{point:{label:'TEST ONLY nearby door',coordinates:[4.850001,47.01]}},{checkin:'2026-10-04',checkout:'2026-10-05'},{party:{adults:4,children:2,rooms:2}},{childAges:[10,5]},{childAges:[5,11]},{guestNationality:'GB'}]){const row=registry.resolve({...valid,...patch});assert.equal(row.status,'unknown');assert.equal(row.priceCents,null);assert.ok(row.reasons.length);}
});

test('registration copies trusted query and offer fields and resolutions are detached',()=>{
 const {registry}=setup(),query=request(),value=result(),registered=registry.register({result:value,request:query});
 query.children[0]=17;query.adults=1;value.hotels[0].coordinates[0]=0;value.hotels[0].offers[0].price.totalCents=1;value.occupancies[0].adults=1;
 const row=registry.resolve(selector(registered.quoteToken));assert.equal(row.priceCents,12050);row.reasons.push('client-mutated');row.priceCents=0;
 assert.equal(registry.resolve(selector(registered.quoteToken)).priceCents,12050);assert.deepEqual(registry.resolve(selector(registered.quoteToken)).reasons,[]);
});

test('sandbox, future, malformed, wrong-source and expired provider responses cannot register production evidence',()=>{
 const {register,setClock}=setup();
 for(const patch of [{sandbox:true},{environment:'sandbox'},{environment:null},{status:'no-data'},{fetchedAt:null},{fetchedAt:new Date(START+1).toISOString()},{sourceUrl:'https://docs.liteapi.travel/reference/post_hotels-rates?api_key=secret'},{guestNationality:'GB'},{occupancies:[{adults:3,children:[5,10]}]},{currency:'USD'}])assert.equal(register({...result(),...patch}),null);
 const sandboxOffer=result();sandboxOffer.hotels[0].offers[0].sandbox=true;assert.equal(register(sandboxOffer),null);
 setClock(START+600000);assert.equal(register(),null);
});

test('cached registration and later details never refresh the original ten-minute age',()=>{
 const {registry,register,setClock}=setup(),first=register();setClock(START+590000);const cached=register({...result(),fromCache:true});assert.equal(cached.quoteExpiresAt,first.quoteExpiresAt);assert.equal(registry.resolve(selector(cached.quoteToken)).status,'ready');
 setClock(START+600000);assert.equal(registry.resolve(selector(first.quoteToken)).priceCents,null);assert.equal(registry.resolve(selector(cached.quoteToken)).status,'unknown');assert.equal(register({...result(),fromCache:true}),null);
});

test('unknown or malformed complete prices remain unknown without becoming zero or accepting totals alone',()=>{
 const patches=[{complete:false,totalCents:null},{totalCents:0},{excludedTaxesAndFeesCents:null},{taxesAndFees:[]},{totalCents:12000},{currency:'USD'},{publicPriceCents:null},{providerPublicSubtotalCents:11000},{basis:'per-room'},{totalCents:1.5}];
 for(const patch of patches){const {registry,register}=setup(),value=result();Object.assign(value.hotels[0].offers[0].price,patch);const registered=register(value),row=registry.resolve(selector(registered.quoteToken));assert.equal(row.status,'unknown');assert.equal(row.priceCents,null);assert.ok(row.reasons.length);}
 const {registry,register}=setup(),value=result();value.hotels[0].offers[0].occupancyConfirmed=false;const row=registry.resolve(selector(register(value).quoteToken));assert.equal(row.priceCents,null);assert.ok(row.reasons.includes('occupancy-unconfirmed'));
});

test('offer occupancy and dates must exactly match the trusted original per-room query',()=>{
 for(const mutate of [value=>{value.hotels[0].offers[0].occupancies.reverse();},value=>{value.hotels[0].offers[0].occupancies[0].children=[10];},value=>{value.hotels[0].offers[0].checkin='2026-10-04';},value=>{value.hotels[0].offers[0].nights=2;}]){const {registry,register}=setup(),value=result();mutate(value);const row=registry.resolve(selector(register(value).quoteToken));assert.equal(row.status,'unknown');assert.equal(row.priceCents,null);}
});

test('missing points bind only from same-hotel fresh production details and mismatches cannot overwrite',()=>{
 const {registry,register}=setup(),value=result();value.hotels[0].coordinates=null;const token=register(value).quoteToken;
 assert.equal(registry.resolve(selector(token)).priceCents,null);assert.equal(registry.registerDetails({quoteToken:token,hotelId:'hotel-one',result:details('another-hotel')}),false);assert.equal(registry.registerDetails({quoteToken:token,hotelId:'hotel-one',result:{...details(),sandbox:true}}),false);
 const data=details();assert.equal(registry.registerDetails({quoteToken:token,hotelId:'hotel-one',result:data}),true);data.hotel.coordinates[0]=0;assert.equal(registry.resolve(selector(token)).priceCents,12050);
 assert.equal(registry.registerDetails({quoteToken:token,hotelId:'hotel-one',result:details('hotel-one',[4.9,47.1])}),false);assert.equal(registry.resolve(selector(token)).priceCents,12050);
});

test('bound detail evidence expiry is conservative and cannot prolong a cached rate quote',()=>{
 const {registry,register,setClock}=setup(),value=result();value.hotels[0].coordinates=null;const token=register(value).quoteToken,data=details();data.fetchedAt=new Date(START-590000).toISOString();assert.equal(registry.registerDetails({quoteToken:token,hotelId:'hotel-one',result:data}),true);
 assert.equal(registry.resolve(selector(token)).quoteExpiresAt,new Date(START+10000).toISOString());setClock(START+10000);assert.equal(registry.resolve(selector(token)).priceCents,null);
});

test('bounded registry rejects admission while live quotes remain and supports explicit revocation',()=>{
 const {registry,register}=setup({maxEntries:2}),first=register(),second=register();assert.throws(register,error=>error.code==='PLANNER_CAPACITY');assert.equal(registry.resolve(selector(first.quoteToken)).status,'ready');assert.equal(registry.resolve(selector(second.quoteToken)).status,'ready');assert.equal(registry.revoke(second.quoteToken),true);assert.equal(registry.resolve(selector(second.quoteToken)).priceCents,null);const third=register();assert.equal(registry.resolve(selector(third.quoteToken)).status,'ready');assert.equal(registry.revoke(second.quoteToken),false);assert.throws(()=>createStayQuoteRegistry({maxEntries:201}));
});


test('selector key order is immaterial and invalid clocks cannot attest a live price',()=>{
 const {registry,register,setClock}=setup(),token=register().quoteToken,selection=selector(token);selection.party={rooms:2,children:2,adults:3};assert.equal(registry.resolve(selection).priceCents,12050);
 setClock(NaN);assert.equal(registry.resolve(selection).priceCents,null);setClock(Infinity);assert.equal(registry.resolve(selection).priceCents,null);
});

test('fresh matching details can refresh only point evidence within the unchanged original rate lifetime',()=>{
 const {registry,register,setClock}=setup(),value=result();value.hotels[0].coordinates=null;const token=register(value).quoteToken,old=details();old.fetchedAt=new Date(START-590000).toISOString();assert.equal(registry.registerDetails({quoteToken:token,hotelId:'hotel-one',result:old}),true);
 setClock(START+10000);assert.equal(registry.resolve(selector(token)).priceCents,null);const current=details();current.fetchedAt=new Date(START+10000).toISOString();assert.equal(registry.registerDetails({quoteToken:token,hotelId:'hotel-one',result:current}),true);assert.equal(registry.resolve(selector(token)).priceCents,12050);assert.equal(registry.resolve(selector(token)).quoteExpiresAt,new Date(START+600000).toISOString());
});

test('a genuinely complete zero supplier price is distinct from incomplete price evidence',()=>{
 const {registry,register}=setup(),value=result(),offer=value.hotels[0].offers[0];Object.assign(offer.price,{totalCents:0,retailTotalCents:0,publicPriceCents:0,providerPublicSubtotalCents:0,excludedTaxesAndFeesCents:0,taxesAndFees:[]});const row=registry.resolve(selector(register(value).quoteToken));assert.equal(row.status,'ready');assert.equal(row.priceCents,0);
});


test('actual normalized read-only provider results register without exposing supplier credentials',async()=>{
 const provider=createHotelProvider({env:{TRIP_HOTELS_ENABLED:'true',TRIP_LITEAPI_ENV:'production',TRIP_LITEAPI_KEY:'prod_TESTONLY123456',TRIP_LITEAPI_READ_ONLY_APPROVED:'true'},now:()=>START,budget:{reserve:async()=>true},fetchImpl:async()=>new Response(JSON.stringify({data:[{hotelId:'hotel-one',roomTypes:[{offerId:'offer-one',suggestedSellingPrice:{amount:'120',currency:'EUR'},rates:[{adultCount:2,childCount:1,occupancyNumber:1,retailRate:{total:[{amount:'55',currency:'EUR'}],taxesAndFees:[{included:false,amount:'0.50',currency:'EUR'}]}},{adultCount:1,childCount:1,occupancyNumber:2,retailRate:{total:[{amount:'55',currency:'EUR'}],taxesAndFees:null}}]}]}],hotels:[{id:'hotel-one',name:'TEST ONLY supplier hotel',location:{longitude:4.85,latitude:47.01}}]}),{headers:{'content-type':'application/json'}})});
 const normalized=await provider.query(request()),registry=createStayQuoteRegistry({now:()=>START}),registered=registry.register({result:normalized,request:request()});assert.ok(registered);const evidence=registry.resolve(selector(registered.quoteToken));assert.equal(evidence.status,'ready');assert.equal(evidence.priceCents,12050);assert.doesNotMatch(JSON.stringify(evidence),/prod_TESTONLY|booking|X-API-Key/);
});
