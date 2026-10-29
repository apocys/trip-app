import test from 'node:test';
import assert from 'node:assert/strict';
import {restaurantCards} from '../public/restaurant-cards.mjs';
import {RESTAURANT_ODS_SOURCE} from '../public/restaurant-source.mjs';

const osm={name:'OpenStreetMap',url:'https://www.openstreetmap.org/copyright',attribution:'© OpenStreetMap contributors · ODbL'};
function listings({dataset=true,type='node'}={}){
 return {source:structuredClone(dataset?RESTAURANT_ODS_SOURCE:osm),truncated:false,candidates:[{id:`osm-${type}-17`,osm:{type,id:17},name:'TEST ONLY café',kind:'cafe',coordinates:[2.3,48.85],pointBasis:dataset?'dataset-point':type==='node'?'mapped-node':'geometry-center',distanceMeters:1250,address:null,cuisine:null,openingHours:null,phone:null,website:null,sourceUrl:`https://www.openstreetmap.org/${type}/17`,rating:null,costCents:null,openingStatus:'unknown',dietarySuitability:'unknown',entranceVerified:false}]};
}
for(const language of ['en','fr'])test(`monthly France cards identify dataset coordinates and exact source provenance · ${language}`,()=>{
 const result=listings(),before=structuredClone(result),html=restaurantCards(result,{language});
 assert.match(html,language==='fr'?/France · extrait mensuel/:/France · monthly extract/);
 assert.match(html,language==='fr'?/Point du jeu de données · entrée non vérifiée/:/Dataset point · entrance unverified/);
 assert.doesNotMatch(html,language==='fr'?/Point cartographié · entrée non vérifiée/:/Mapped point · entrance unverified/);
 assert.ok(html.includes(`href="${RESTAURANT_ODS_SOURCE.url}"`));assert.ok(html.includes(RESTAURANT_ODS_SOURCE.attribution));assert.ok(html.includes('href="https://www.openstreetmap.org/node/17"'));
 assert.match(html,language==='fr'?/Régime alimentaire à confirmer/:/Dietary suitability unconfirmed/);assert.match(html,language==='fr'?/Note à confirmer/:/Rating unconfirmed/);assert.match(html,language==='fr'?/Horaires à confirmer/:/Hours unconfirmed/);assert.match(html,language==='fr'?/Menus et prix à confirmer/:/Menus and prices unconfirmed/);assert.doesNotMatch(html,/ratingValue|aggregateRating|stars|€|\$|entrance verified/);assert.deepEqual(result,before);
});
for(const language of ['en','fr'])for(const type of ['node','way'])test(`ordinary Overpass ${type} keeps its original geometry and attribution copy · ${language}`,()=>{
 const html=restaurantCards(listings({dataset:false,type}),{language});
 assert.ok(html.endsWith('<a class="restaurant-source" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors · ODbL</a>'));
 assert.match(html,type==='node'?(language==='fr'?/Point cartographié · entrée non vérifiée/:/Mapped point · entrance unverified/):(language==='fr'?/Centre du bâtiment\/de la zone · entrée non vérifiée/:/Building\/area centre · entrance unverified/));assert.doesNotMatch(html,/monthly extract|extrait mensuel|Dataset point|Point du jeu de données/);assert.ok(html.includes(`href="https://www.openstreetmap.org/${type}/17"`));
});
for(const patch of [{url:'javascript:alert(1)'},{url:'https://forged.example/dataset'},{name:'<img src=x onerror=alert(1)>'},{attribution:'<script>forged()</script>'}])test(`unvalidated dataset provenance cannot create a source link · ${JSON.stringify(patch)}`,()=>{
 const result=listings();result.source={...result.source,...patch};const html=restaurantCards(result);
 assert.equal(html.includes(`href="${RESTAURANT_ODS_SOURCE.url}"`),false);assert.doesNotMatch(html,/href="javascript:|href="https:\/\/forged\.example|<img src=x|<script>forged/);assert.ok(html.includes('href="https://www.openstreetmap.org/node/17"'),'The separate valid venue source remains available.');
});
for(const sourceUrl of ['javascript:alert(1)','https://forged.example/venue','https://www.openstreetmap.org/node/18'])test(`a forged venue source is not rendered as a link · ${sourceUrl}`,()=>{
 const result=listings();result.candidates[0].sourceUrl=sourceUrl;assert.equal(restaurantCards(result).includes(`href="${sourceUrl}"`),false);
});
test('dataset cards escape reported text while retaining limited coverage and capacity warnings',()=>{
 const result=listings();result.truncated=true;Object.assign(result.candidates[0],{name:'<img src=x> & "café"',cuisine:'<script>menu()</script>',openingHours:'<b>24/7</b>'});const html=restaurantCards(result,{stopCount:8});
 assert.ok(html.includes('&lt;img src=x&gt; &amp; &quot;café&quot;'));assert.ok(html.includes('&lt;script&gt;menu()&lt;/script&gt;'));assert.ok(html.includes('&lt;b&gt;24/7&lt;/b&gt;'));assert.doesNotMatch(html,/<img src=x>|<script>menu\(\)<\/script>|<b>24\/7<\/b>/);assert.match(html,/Limited coverage · other places may exist/);assert.match(html,/Source result limit reached/);assert.match(html,/Straight-line distance/);assert.match(html,/Eight stops already/);assert.match(html,/data-restaurant-choose="osm-node-17" disabled/);
});
