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
