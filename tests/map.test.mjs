import test from 'node:test';
import assert from 'node:assert/strict';
import { project, unproject, validCoordinates, fitCoordinates, visibleTiles, tileUrl } from '../public/map.mjs';

test('coordinate validation rejects malformed locations and Mercator clamps poles', () => {
  for (const point of [[181, 0], [0, 91], [NaN, 0], ['2', 48], [], null]) assert.equal(validCoordinates(point), false);
  assert.equal(validCoordinates([2.35, 48.85]), true);
  assert.throws(() => project([181, 0]), RangeError);
  assert.ok(project([0, 90]).every(Number.isFinite));
  assert.ok(project([0, -90])[1] <= 1.000000001);
});

test('projection roundtrips exact locations and wraps world copies', () => {
  for (const point of [[2.3522, 48.8566], [3.8772, 43.6119], [-170, -42]]) {
    const result = unproject(project(point));
    assert.ok(Math.abs(result[0] - point[0]) < 1e-8);
    assert.ok(Math.abs(result[1] - point[1]) < 1e-8);
  }
  assert.deepEqual(unproject([1.5, .5]), [0, 0]);
});

test('fit keeps Paris and Montpellier visible and crosses the antimeridian locally', () => {
  const points = [[2.3522, 48.8566], [3.8772, 43.6119]];
  const width = 720, height = 390;
  const fit = fitCoordinates(points, width, height);
  for (const point of points.map(project)) {
    const scale = 256 * 2 ** fit.zoom;
    assert.ok(Math.abs(point[0] - fit.center[0]) * scale <= width / 2 - 40);
    assert.ok(Math.abs(point[1] - fit.center[1]) * scale <= height / 2 - 40);
  }
  assert.ok(fitCoordinates([[179, 0], [-179, 1]], 720, 390).zoom > 5);
  assert.equal(fitCoordinates([[2, 48]], 720, 390).zoom, 13);
});

test('tile requests remain viewport bounded and always use valid matrix coordinates', () => {
  for (const size of [[320, 320], [1440, 390], [4000, 3000]]) {
    for (const center of [[.51, .34], [-.01, -.02], [1.01, .99]]) {
      const tiles = visibleTiles(center, 6, ...size);
      assert.ok(tiles.length <= 25);
      assert.ok(tiles.every(tile => tile.x >= 0 && tile.y >= 0 && tile.x < 64 && tile.y < 64));
    }
  }
  const url = new URL(tileUrl({ zoom: 6, x: 32, y: 22 }));
  assert.equal(url.origin, 'https://data.geopf.fr');
  assert.equal(url.searchParams.get('TILEMATRIXSET'), 'PM_0_19');
  assert.equal(url.searchParams.get('LAYER'), 'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2');
});

test('place labels hide legacy coordinate suffixes while keeping street addresses', async () => {
  const {humanPlaceLabel}=await import('../public/map.mjs');
  assert.equal(humanPlaceLabel('Map pin · 48.856600, 2.352200'),'Map pin');
  assert.equal(humanPlaceLabel('Eiffel Tower (48.85840, 2.29450)'),'Eiffel Tower');
  assert.equal(humanPlaceLabel('48, 2','Selected point'),'Selected point');
  assert.equal(humanPlaceLabel('25 Rue de Paris, 75008 Paris'),'25 Rue de Paris, 75008 Paris');
});

test('pinch zoom keeps its world anchor, supports panning and clamps extremes', async () => {
  const {pinchView}=await import('../public/map.mjs');
  const start={center:[.51,.35],zoom:8,points:[[200,150],[400,150]]};
  const next=pinchView(start,[[150,180],[550,180]],600,400);
  assert.equal(next.zoom,9);
  const initialScale=256*2**8,nextScale=256*2**next.zoom;
  const initialAnchor=[start.center[0],start.center[1]-50/initialScale];
  const nextAnchor=[next.center[0]+50/nextScale,next.center[1]-20/nextScale];
  nextAnchor.forEach((value,index)=>assert.ok(Math.abs(value-initialAnchor[index])<1e-10));
  assert.equal(pinchView({...start,zoom:18},[[0,0],[4000,0]],600,400).zoom,18);
  assert.equal(pinchView({...start,zoom:2},[[0,0],[1,0]],600,400).zoom,2);
  assert.deepEqual(pinchView({...start,points:[[0,0],[0,0]]},[[0,0],[1,0]],600,400),{center:start.center,zoom:start.zoom});
});

test('GPS accuracy follows map scale and latitude, unknown values create no halo', async () => {
  const {accuracyRadius}=await import('../public/map.mjs');
  const equator=accuracyRadius(100,0,15);
  assert.ok(Math.abs(accuracyRadius(100,60,15)/equator-2)<1e-10);
  assert.equal(accuracyRadius(100,0,16),equator*2);
  for(const meters of [null,undefined,NaN,-1])assert.equal(accuracyRadius(meters,48,13),null);
  assert.equal(accuracyRadius(0,48,13),0);
});

test('map fitting reserves desktop sidebar and mobile search/sheet space',async()=>{
 const {safeMapInsets}=await import('../public/map.mjs');
 const viewport={left:0,right:1440,top:0,bottom:900,width:1440,height:900};
 assert.deepEqual(safeMapInsets(viewport,[{left:18,right:398,top:18,bottom:814}]),{left:414,right:0,top:0,bottom:0});
 const mobile={left:0,right:390,top:58,bottom:844,width:390,height:786};
 const result=safeMapInsets(mobile,[{left:12,right:378,top:70,bottom:350},{left:12,right:378,top:530,bottom:779}]);
 assert.deepEqual(result,{left:0,right:0,top:304,bottom:326});
 const compact=safeMapInsets({...mobile,bottom:500,height:442},[{left:12,right:378,top:70,bottom:300},{left:12,right:378,top:310,bottom:500}]);
 assert.ok(compact.top+compact.bottom<=442-96);
 const box={left:100,right:200,top:100,bottom:200};
 assert.deepEqual(safeMapInsets(viewport,[box]),{left:0,right:0,top:0,bottom:0});
});

test('close marker labels separate deterministically while their geographic screen anchors remain exact',async()=>{
 const {layoutMapMarkers}=await import('../public/map.mjs');
 const anchors=[[257,344],[259,348],[272,370]];
 const bounds={left:0,right:530,top:315,bottom:431};
 const positions=layoutMapMarkers(anchors,bounds);
 assert.deepEqual(positions,layoutMapMarkers(anchors,bounds));
 assert.deepEqual(positions.map(marker=>marker.anchor),anchors);assert.deepEqual(anchors,[[257,344],[259,348],[272,370]]);
 assert.equal(positions[0].offset,false);assert.ok(positions.slice(1).some(marker=>marker.offset));
 for(let index=0;index<positions.length;index++){
  const marker=positions[index];assert.equal(marker.visible,true);assert.equal(marker.crowded,false);
  assert.ok(marker.position[0]>=16&&marker.position[0]<=514);assert.ok(marker.position[1]>=331&&marker.position[1]<=415);
  for(const other of positions.slice(0,index))assert.ok(Math.hypot(marker.position[0]-other.position[0],marker.position[1]-other.position[1])>=35.999);
 }
});

test('eight coincident stops and both endpoints remain readable inside a narrow map band',async()=>{
 const {layoutMapMarkers}=await import('../public/map.mjs');
 const anchors=Array.from({length:10},()=>[265,360]);
 const layout=layoutMapMarkers(anchors,{left:0,right:530,top:315,bottom:431});
 assert.equal(layout.length,10);assert.equal(layout.filter(marker=>marker.offset).length,9);
 for(let index=0;index<layout.length;index++){
  assert.deepEqual(layout[index].anchor,[265,360]);assert.equal(layout[index].crowded,false);
  for(const other of layout.slice(0,index))assert.ok(Math.hypot(layout[index].position[0]-other.position[0],layout[index].position[1]-other.position[1])>=35.999);
 }
});

test('marker labels avoid attribution obstacles and keep offscreen anchors offscreen',async()=>{
 const {layoutMapMarkers}=await import('../public/map.mjs');
 const bounds={left:0,right:390,top:200,bottom:330},viewport={left:0,right:390,top:0,bottom:700};
 const obstacles=[{left:120,right:270,top:270,bottom:290}];
 const layout=layoutMapMarkers([[190,280],[190,280],[-70,280],[190,740]],bounds,{viewport,obstacles});
 for(const marker of layout.slice(0,2)){
  assert.equal(marker.crowded,false);assert.equal(marker.offset,true);
  const [x,y]=marker.position;const nearest=[Math.max(120,Math.min(270,x)),Math.max(270,Math.min(290,y))];
  assert.ok(Math.hypot(x-nearest[0],y-nearest[1])>=18);
 }
 assert.deepEqual(layout[2],{anchor:[-70,280],position:[-70,280],offset:false,visible:false,crowded:false});
 assert.deepEqual(layout[3],{anchor:[190,740],position:[190,740],offset:false,visible:false,crowded:false});
 const impossible=layoutMapMarkers([[20,20],[20,20]],{left:0,right:40,top:0,bottom:40});
 assert.equal(impossible.length,2);assert.equal(impossible[1].crowded,true);
});
