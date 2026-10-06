import test from 'node:test';
import assert from 'node:assert/strict';
import { project, unproject, validCoordinates, fitCoordinates, visibleTiles, tileUrl } from '../public/map.mjs';

test('itinerary map points retain exact coordinates and only unique validated IDs become interactive',async()=>{
 const {normalizeMapStops}=await import('../public/map.mjs');
 const source={label:'Hotel Central · 48.856600, 2.352200',coordinates:[2.3522,48.8566],stopId:'stay-1'};
 const normalized=normalizeMapStops([source,{...source,label:'Duplicate'},...['',' whitespace ','bad\n','\u202eevil',3].map(stopId=>({...source,stopId})),{label:'Legacy pause',coordinates:[2,48]},null,{...source,coordinates:[181,48]}]);
 assert.equal(normalized.length,8);assert.equal(normalized[0].stopId,'stay-1');assert.equal(normalized[0].label,'Hotel Central');
 assert.ok(normalized.slice(1).every(point=>!Object.hasOwn(point,'stopId')));assert.deepEqual(normalized[0].coordinates,source.coordinates);
 normalized[0].coordinates[0]=0;assert.equal(source.coordinates[0],2.3522);assert.equal(source.label,'Hotel Central · 48.856600, 2.352200');
 assert.deepEqual(normalizeMapStops(null),[]);assert.equal(normalizeMapStops(Array.from({length:10},(_,i)=>({...source,stopId:String(i)}))).length,8);
});

test('44px stop targets have square separation and avoid furniture corners while preserving anchors',async()=>{
 const {layoutMapMarkers,discoveryMarkerVisible}=await import('../public/map.mjs');
 const anchors=Array.from({length:5},()=>[195,310]),bounds={left:0,right:390,top:190,bottom:460};
 const furniture=[{left:180,right:235,top:295,bottom:350}];
 const layout=layoutMapMarkers(anchors,bounds,{obstacles:furniture,radius:22,gap:4,squareTargets:true});
 for(const [i,marker]of layout.entries()){
  assert.equal(marker.crowded,false);assert.deepEqual(marker.anchor,anchors[i]);assert.equal(discoveryMarkerVisible(marker.position,bounds,furniture),true);
  for(const other of layout.slice(0,i))assert.ok(Math.max(Math.abs(marker.position[0]-other.position[0]),Math.abs(marker.position[1]-other.position[1]))>=47.999);
 }
 const impossible=layoutMapMarkers([[20,20],[20,20]],{left:0,right:40,top:0,bottom:40},{radius:22,gap:4,squareTargets:true});
 assert.ok(impossible.every(marker=>marker.crowded));
});

test('fuel decimal-comma prices and charging power survive normalization while unrecognized badges stay absent',async()=>{
  const {normalizeDiscoveries}=await import('../public/map.mjs');
  const item={id:'place',kind:'fuel',label:'Station Centrale',coordinates:[2.35,48.85]};
  for(const badge of ['1,789 €','1.789 €','€1.789','€1.789 /L'])assert.equal(normalizeDiscoveries([{...item,badge}])[0].badge,badge);
  for(const badge of ['1,789 € 48,2','48.8566, 2.3522','48,2','1.789 USD','1.789 kW','€','0.000 €','10.000 €','1.78 €','<b>1,789 €</b>'])assert.equal(normalizeDiscoveries([{...item,badge}])[0].badge,'');
  for(const badge of ['22 kW','22.5 kW','22,5 kW','1500 kW'])assert.equal(normalizeDiscoveries([{...item,kind:'charging',badge}])[0].badge,badge);
  for(const badge of ['0 kW','1501 kW','Infinity kW','22 kWh','1,789 €','48.85,2.35 kW','50 kW extra'])assert.equal(normalizeDiscoveries([{...item,kind:'charging',badge}])[0].badge,'');
});

test('discovery normalization rejects invalid places, duplicates and raw coordinate labels without fabricating a point',async()=>{
  const {normalizeDiscoveries}=await import('../public/map.mjs');
  const original={id:' petrol ',kind:'fuel',label:'<b>Station Centrale</b> · 48.8566, 2.3522',coordinates:[2.3522,48.8566],badge:'€1.820\n/L'};
  const items=[original,{...original,id:'petrol',label:'Duplicate'},null,{...original,id:'invalid',coordinates:[182,48]},
    {...original,id:'wrong-kind',kind:'hotel'},{...original,id:'coordinate-name',label:'48, 2'},
    {...original,id:'raw',label:'<span>  </span>'},{...original,id:'control\n',label:'Bad ID'},
    {id:'electric',kind:'charging',label:'25 Rue de Paris, 75008 Paris',coordinates:[2.35,48.85],badge:'48.8566, 2.3522'}];
  assert.deepEqual(normalizeDiscoveries(items),[
    {id:'petrol',kind:'fuel',label:'Station Centrale',coordinates:[2.3522,48.8566],badge:'€1.820 /L'},
    {id:'electric',kind:'charging',label:'25 Rue de Paris, 75008 Paris',coordinates:[2.35,48.85],badge:''}
  ]);
  assert.equal(original.label,'<b>Station Centrale</b> · 48.8566, 2.3522');
  const normalized=normalizeDiscoveries([original]);normalized[0].coordinates[0]=100;assert.equal(original.coordinates[0],2.3522);
  for(const value of [null,{},'[]'])assert.deepEqual(normalizeDiscoveries(value),[]);
});

test('discovery normalization bounds work and text lengths, retaining at most twenty valid points',async()=>{
  const {normalizeDiscoveries}=await import('../public/map.mjs');
  const make=index=>({id:`place:${index}`,kind:index%2?'fuel':'charging',label:'A'.repeat(1000),coordinates:[179,0],badge:'€'.repeat(1000)});
  const places=normalizeDiscoveries(Array.from({length:40},(_,index)=>make(index)));
  assert.equal(places.length,20);assert.equal(places[19].id,'place:19');
  assert.ok(places.every(place=>place.label.length===160&&place.badge===''));
  assert.deepEqual(normalizeDiscoveries([...Array(200).fill(null),make(201)]),[]);
});

test('discovery projection preserves exact geographic anchors and nearby antimeridian copies',async()=>{
  const {discoveryScreenPoint}=await import('../public/map.mjs');
  assert.deepEqual(discoveryScreenPoint([2.35,48.85],project([2.35,48.85]),13,390,700),[195,350]);
  const center=project([179.9,0]),point=discoveryScreenPoint([-179.9,0],center,8,390,700);
  assert.ok(Math.abs(point[0]-195-(.2/360)*256*2**8)<1e-8);assert.equal(point[1],350);
  assert.deepEqual(discoveryScreenPoint([-179.9,0],[center[0]+1,center[1]],8,390,700),point);
  for(const invalid of [[181,0],null,[2,NaN]])assert.equal(discoveryScreenPoint(invalid,center,8,390,700),null);
  for(const invalid of [Infinity,NaN,1,19])assert.equal(discoveryScreenPoint([2,48],center,invalid,390,700),null);
  assert.equal(discoveryScreenPoint([2,48],[Infinity,.5],8,390,700),null);
  assert.equal(discoveryScreenPoint([2,48],center,8,0,700),null);
});

test('discovery hit targets behind furniture or outside safe bounds are hidden at their exact position',async()=>{
  const {discoveryMarkerVisible}=await import('../public/map.mjs');
  const bounds={left:0,right:390,top:150,bottom:500},furniture=[{left:310,right:370,top:180,bottom:300}];
  assert.equal(discoveryMarkerVisible([195,300],bounds,furniture),true);
  assert.equal(discoveryMarkerVisible([330,230],bounds,furniture),false);
  assert.equal(discoveryMarkerVisible([295,230],bounds,furniture),false);
  assert.equal(discoveryMarkerVisible([260,230],bounds,furniture,110),false);
  assert.equal(discoveryMarkerVisible([20,300],bounds,furniture),false);
  assert.equal(discoveryMarkerVisible([195,510],bounds,furniture),false);
  assert.equal(discoveryMarkerVisible([195,160],bounds,furniture),false);
  assert.equal(discoveryMarkerVisible([195,300],bounds,furniture,40),false);
  assert.equal(discoveryMarkerVisible([Infinity,300],bounds,furniture),false);
});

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

test('compact map reserves the complete edge-connected sheet and footer without consuming floating panels',async()=>{
 const {safeMapInsets}=await import('../public/map.mjs');
 const viewport={left:0,right:740,top:58,bottom:320,width:740,height:262};
 const sheet={left:0,right:740,top:199,bottom:255},footer={left:0,right:740,top:255,bottom:320};
 for(const overlays of [[sheet,footer],[footer,sheet]])assert.deepEqual(safeMapInsets(viewport,overlays),{left:0,right:0,top:0,bottom:133});
 assert.deepEqual(safeMapInsets(viewport,[sheet]),{left:0,right:0,top:0,bottom:0});
 assert.deepEqual(safeMapInsets(viewport,[{...sheet,bottom:253},footer]),{left:0,right:0,top:0,bottom:77});
 assert.deepEqual(safeMapInsets(viewport,[{left:300,right:440,top:199,bottom:255},footer]),{left:0,right:0,top:0,bottom:77});
});

test('a tall mobile sheet joins the footer without being mistaken for a top panel',async()=>{
 const {safeMapInsets}=await import('../public/map.mjs');
 const viewport={left:0,right:434,top:58,bottom:1134,width:434,height:1076};
 const sheet={left:0,right:434,top:252.53125,bottom:1069},footer={left:0,right:434,top:1069,bottom:1134};
 for(const overlays of [[sheet,footer],[footer,sheet]])assert.deepEqual(safeMapInsets(viewport,overlays),{left:0,right:0,top:0,bottom:893.46875});
 // A tall floating panel does not establish an edge-connected band alone.
 assert.deepEqual(safeMapInsets(viewport,[sheet]),{left:0,right:0,top:0,bottom:0});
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
