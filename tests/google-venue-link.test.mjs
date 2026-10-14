import test from 'node:test';
import assert from 'node:assert/strict';
import {googleVenueButton} from '../public/google-venue-link.mjs';
const venue={namespace:'restaurant-osm',id:'osm-node-123',name:'TEST ONLY — Cafe',address:'TEST ONLY — Food avenue',coordinates:[4.8,45.7]};
test('Google venue control carries exact source identity with safe human labels, not a Google place ID or rating',()=>{
 const html=googleVenueButton(venue,'fr');assert.match(html,/Note et avis Google/);assert.match(html,/type="button"/);assert.match(html,/restaurant-osm/);assert.doesNotMatch(html,/>[^<]*4\.8|rating|placeId/);
});
test('Google venue descriptors normalize identity text and escape attributes without executable markup',()=>{
 const html=googleVenueButton({...venue,name:'  Cafe  "<unsafe>" ',address:' Food  avenue '});assert.match(html,/&lt;unsafe&gt;/);const encoded=html.match(/data-google-venue="([^"]+)"/)[1];const decoded=encoded.replace(/&(amp|lt|gt|quot|#39);/g,(_match,key)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[key]));assert.equal(JSON.parse(decoded).name,'Cafe "<unsafe>"');assert.doesNotMatch(html,/<unsafe>/);assert.match(html,/Food avenue/);
});
test('No venue request button for unknown point, source namespace, incomplete address or unsafe text',()=>{
 for(const patch of [{coordinates:null},{coordinates:new Array(2)},{coordinates:[NaN,45]},{coordinates:[181,45]},{namespace:'nearby'},{address:''},{name:'Cafe\u202e'},{id:'https://forged'}])assert.equal(googleVenueButton({...venue,...patch}),'');
});

test('sparse descriptor coordinates padded by a named property never render a request',()=>{
 const coordinates=[,45.7];coordinates.extra=true;assert.equal(googleVenueButton({...venue,coordinates}),'');
});

test('motorway source identity supports an explicit exact view only with its reported address',()=>{
 assert.match(googleVenueButton({...venue,namespace:'motorway-osm'}),/motorway-osm/);
 assert.equal(googleVenueButton({...venue,namespace:'motorway-osm',address:null}),'');
});
