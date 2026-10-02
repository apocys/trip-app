import test from 'node:test';
import assert from 'node:assert/strict';
import {googleReviewSearchLink,googleReviewSearchMessages} from '../public/google-reviews.mjs';

test('review search carries independently sourced name and address without claiming a matched Google ID',()=>{
  const url=new URL(googleReviewSearchLink({name:'Hôtel Le Clos',address:'22 rue des Gravières, Montagny-lès-Beaune'}));
  assert.equal(url.origin,'https://www.google.com');
  assert.equal(url.pathname,'/maps/search/');
  assert.equal(url.searchParams.get('api'),'1');
  assert.equal(url.searchParams.get('query'),'Hôtel Le Clos, 22 rue des Gravières, Montagny-lès-Beaune');
  assert.deepEqual([...url.searchParams.keys()],['api','query']);
});

test('charging coordinates use source lon/lat ordering only when no address or locality exists',()=>{
  const place={name:'Station publique',coords:[4.8,45.7]};
  assert.equal(new URL(googleReviewSearchLink(place)).searchParams.get('query'),'Station publique, 45.7,4.8');
  assert.equal(new URL(googleReviewSearchLink({...place,locality:'Lyon'})).searchParams.get('query'),'Station publique, Lyon');
  assert.equal(new URL(googleReviewSearchLink({...place,locality:'Lyon',address:'Place Bellecour'})).searchParams.get('query'),'Station publique, Place Bellecour');
});

test('missing identity/location and unsafe text cannot produce a misleading review search',()=>{
  for(const input of [null,[],{}, {name:'Outlet'}, {name:'',address:'Lyon'}, {name:'\u202eHotel',address:'Lyon'}, {name:'Hotel\nSpoof',address:'Lyon'}, {name:'x'.repeat(301),address:'Lyon'}, {name:'Station',coords:[181,45]}, {name:'Station',coords:[4,91]}, {name:'Station',coords:['4',45]}])assert.equal(googleReviewSearchLink(input),null);
});

test('queries are URL encoded and do not change the fixed destination host',()=>{
  const url=new URL(googleReviewSearchLink({name:'A & B #? <script>',address:'Lyon & key=private'}));
  assert.equal(url.hostname,'www.google.com');
  assert.equal(url.searchParams.get('query'),'A & B #? <script>, Lyon & key=private');
  assert.equal(url.hash,'');
  assert.equal(url.searchParams.has('key'),false);
  for(const language of ['en','fr']){
    assert.ok(googleReviewSearchMessages[language].label.includes('Google Maps'));
    assert.ok(googleReviewSearchMessages[language].note);
  }
});
