import test from 'node:test';
import assert from 'node:assert/strict';
import {groupDiscoveryMarkers} from '../public/discovery-layout.mjs';
import {normalizeDiscoveries} from '../public/map.mjs';

const bounds={left:0,right:500,top:0,bottom:400};
const marker=(id,x,y=150,width=44,kind='fuel')=>({id,kind,point:[x,y],width,height:44});
const box=(item,gap=0)=>({left:item.point[0]-item.width/2-gap/2,right:item.point[0]+item.width/2+gap/2,top:item.point[1]-item.height/2-gap/2,bottom:item.point[1]+item.height/2+gap/2});
const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;

test('isolated markers preserve exact screen anchors and independent dimensions',()=>{
  const markers=[marker('z',350,220,100),{...marker('a',100),height:50}];
  assert.deepEqual(groupDiscoveryMarkers(markers,{bounds}),[
    {id:'a',ids:['a'],point:[100,150],width:44,height:50,cluster:false,kind:'fuel'},
    {id:'z',ids:['z'],point:[350,220],width:100,height:44,cluster:false,kind:'fuel'}
  ]);
});

test('coincident reports become one count target with a deterministic member identity',()=>{
  const result=groupDiscoveryMarkers([marker('b',150),marker('a',150)],{bounds});
  assert.deepEqual(result,[{id:'cluster:["a","b"]',ids:['a','b'],point:[150,150],width:60,height:44,cluster:true,kind:'fuel'}]);
});

test('transitive overlap groups every connected marker and computes the original-point centroid',()=>{
  const result=groupDiscoveryMarkers([marker('c',190),marker('a',100),marker('b',145)],{bounds});
  assert.equal(result.length,1);assert.deepEqual(result[0].ids,['a','b','c']);assert.deepEqual(result[0].point,[145,150]);
});

test('new cluster boxes are checked again and merge a previously separated singleton',()=>{
  // A large vertical pill links two points while their centroid meets a third target.
  const markers=[{...marker('a',100,100),height:160},marker('b',100,175),marker('c',157,137.5)];
  const result=groupDiscoveryMarkers(markers,{bounds});
  assert.equal(result.length,1);assert.deepEqual(result[0].ids,['a','b','c']);
  assert.deepEqual(result[0].point,[119,137.5]);
});

test('dense screen layouts are deterministic across reorderings and never mutate inputs',()=>{
  const markers=Array.from({length:20},(_,index)=>marker(`station:${String(index).padStart(2,'0')}`,90+(index%5)*37,90+Math.floor(index/5)*36,90));
  const before=structuredClone(markers),expected=groupDiscoveryMarkers(markers,{bounds});
  assert.equal(expected.length,1);assert.equal(expected[0].ids.length,20);
  for(let offset=0;offset<20;offset++)assert.deepEqual(groupDiscoveryMarkers([...markers.slice(offset),...markers.slice(0,offset)].reverse(),{bounds}),expected);
  expected[0].ids[0]='changed';expected[0].point[0]=0;assert.deepEqual(markers,before);
});

test('a compact cluster can fit where its individual price pills cannot',()=>{
  const result=groupDiscoveryMarkers([marker('a',45,150,100),marker('b',55,150,100)],{bounds});
  assert.equal(result.length,1);assert.equal(result[0].cluster,true);assert.deepEqual(result[0].point,[50,150]);
  assert.deepEqual(groupDiscoveryMarkers([marker('a',45,150,100)],{bounds}),[]);
});

test('offscreen and obstructed minimum targets are excluded without relocating them',()=>{
  const obstacles=[{left:180,right:260,top:100,bottom:200}];
  const result=groupDiscoveryMarkers([marker('outside',21),marker('covered',200),marker('touches',158),marker('visible',90,260)],{bounds,obstacles});
  assert.deepEqual(result.map(item=>item.id),['touches','visible']);
  assert.deepEqual(result[0].point,[158,150]);
  assert.deepEqual(groupDiscoveryMarkers([marker('wide',158,150,100)],{bounds,obstacles}),[]);
});

test('clusters still must fit the final bounds and obstacle clearance',()=>{
  assert.deepEqual(groupDiscoveryMarkers([marker('a',22),marker('b',24)],{bounds}),[]);
  const obstacles=[{left:120,right:170,top:130,bottom:170}];
  const markers=[{...marker('a',145,100),height:160},{...marker('b',145,200),height:160}];
  assert.deepEqual(groupDiscoveryMarkers(markers,{bounds,obstacles}),[]);
});

test('already projected nearby world-copy points group without geographic interpretation',()=>{
  const result=groupDiscoveryMarkers([marker('east-copy',245.5,120),marker('west-copy',254.5,120)],{bounds});
  assert.deepEqual(result[0].point,[250,120]);assert.deepEqual(result[0].ids,['east-copy','west-copy']);
});

test('mixed overlapping report types use a neutral cluster and cannot hide each other',()=>{
  const result=groupDiscoveryMarkers([marker('fuel',150),marker('electric',150,150,44,'charging')],{bounds});
  assert.equal(result.length,1);assert.equal(result[0].kind,'mixed');
});

test('food discoveries survive the map layout and preserve individual place identity',()=>{
  const places=normalizeDiscoveries([
    {id:'food:osm-node-901',kind:'food',label:'Reported restaurant',coordinates:[2.3522,48.8566],badge:'4.8 stars'},
    {id:'food:osm-way-902',kind:'food',label:'Reported café',coordinates:[2.3532,48.8576],badge:''},
  ]);
  assert.equal(places.length,2);assert.ok(places.every(place=>place.badge===''));
  const markers=places.map((place,index)=>marker(place.id,index?350:100,150,44,place.kind));
  const before=structuredClone(markers),groups=groupDiscoveryMarkers(markers,{bounds});
  assert.deepEqual(groups.map(group=>({ids:group.ids,kind:group.kind,cluster:group.cluster,point:group.point})),[
    {ids:['food:osm-node-901'],kind:'food',cluster:false,point:[100,150]},
    {ids:['food:osm-way-902'],kind:'food',cluster:false,point:[350,150]},
  ]);
  assert.deepEqual(markers,before);
});

test('overlapping food targets remain reachable in a food or mixed cluster',()=>{
  const food=[marker('food:osm-node-901',150,150,44,'food'),marker('food:osm-way-902',150,150,44,'food')];
  const groups=groupDiscoveryMarkers(food,{bounds});
  assert.equal(groups.length,1);assert.equal(groups[0].kind,'food');assert.equal(groups[0].cluster,true);
  assert.deepEqual(groups[0].ids,['food:osm-node-901','food:osm-way-902']);
  const mixed=groupDiscoveryMarkers([...food,marker('fuel:station',150),marker('charging:station',150,150,44,'charging')],{bounds});
  assert.equal(mixed.length,1);assert.equal(mixed[0].kind,'mixed');assert.equal(mixed[0].ids.length,4);
  assert.deepEqual(groupDiscoveryMarkers([...food].reverse(),{bounds}),groups);
});

test('invalid arguments and duplicate identities fail safely with order-independent filtering',()=>{
  for(const options of [null,[],1,{},{bounds:{...bounds,right:0}},{bounds:{...bounds,right:Infinity}},{bounds,gap:-1},{bounds,gap:NaN},{bounds,obstacles:null},{bounds,obstacles:[{}]}])assert.deepEqual(groupDiscoveryMarkers([marker('a',100)],options),[]);
  assert.deepEqual(groupDiscoveryMarkers(null,{bounds}),[]);
  assert.deepEqual(groupDiscoveryMarkers(Array.from({length:21},(_,index)=>marker(`${index}`,100)),{bounds}),[]);
  const markers=[marker('duplicate',100),marker('duplicate',300),null,marker('',100),marker(' white ',100),marker('control\n',100),marker('a',Infinity),{...marker('b',100),width:43},{...marker('c',100),kind:'hotel'},marker('valid',200)];
  assert.deepEqual(groupDiscoveryMarkers(markers,{bounds}).map(item=>item.id),['valid']);
  assert.deepEqual(groupDiscoveryMarkers(markers,{bounds}),groupDiscoveryMarkers([...markers].reverse(),{bounds}));
});

test('cluster IDs cannot collide with an input marker identity',()=>{
  const result=groupDiscoveryMarkers([marker('a',100),marker('b',100),marker('cluster:["a","b"]',350)],{bounds});
  assert.equal(new Set(result.map(item=>item.id)).size,result.length);
});

test('bounded varied layouts maintain pairwise collision clearance after all merges',()=>{
  let seed=718;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
  for(let run=0;run<100;run++){
    const markers=Array.from({length:20},(_,index)=>marker(`id:${index}`,22+random()*456,22+random()*356,44+random()*90));
    const groups=groupDiscoveryMarkers(markers,{bounds});
    for(let index=0;index<groups.length;index++)for(let next=index+1;next<groups.length;next++)assert.equal(overlaps(box(groups[index],6),box(groups[next],6)),false);
    const ids=groups.flatMap(group=>group.ids);assert.equal(new Set(ids).size,ids.length);
  }
});
