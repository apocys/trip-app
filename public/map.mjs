import {isIgnRouteSource} from './ign-route-source.mjs';
// Raster tiles: IGN Plan IGN v2, WMTS 1.0.0, documented at
// https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/diffusion/wmts/
// Geometry belongs to the routing provider; this module never invents a route.
import {icon} from './icons.mjs';
import {groupDiscoveryMarkers} from './discovery-layout.mjs';
const MAX_LATITUDE = 85.05112878;
const MAX_TILES = 25;
const TILE_RETRY_DELAYS_MS = [1000, 4000];
const MIN_ZOOM = 2;
const MAX_ZOOM = 18;

/** @param {unknown} value @returns {value is [number, number]} */
export function validCoordinates(value) {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
    && value[0] >= -180 && value[0] <= 180 && value[1] >= -90 && value[1] <= 90;
}

/** Keep geographic storage values out of visible and accessible place names. */
export function humanPlaceLabel(value, fallback = 'Map pin') {
  const text=String(value??'').trim();
  if (/^[+-]?\d{1,3}(?:\.\d+)?\s*[,;]\s*[+-]?\d{1,3}(?:\.\d+)?$/.test(text)) return fallback;
  return text.replace(/\(?[+-]?\d{1,3}\.\d+\s*[,;]\s*[+-]?\d{1,3}\.\d+\)?/g,'').replace(/\s*[·,;]\s*$/,'').trim()||fallback;
}

/** Keep legacy point-only pins; only validated, unique stable IDs become controls. */
export function normalizeMapStops(points) {
  if(!Array.isArray(points))return [];
  const seen=new Set();
  return points.filter(point=>point&&validCoordinates(point.coordinates)).slice(0,8).map(point=>{
    const stop=/** @type {Place} */({label:humanPlaceLabel(point.label),coordinates:[...point.coordinates]});
    const id=point.stopId;
    if(typeof id==='string'&&id.trim()===id&&id.length>0&&id.length<=100&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(id)&&!seen.has(id)){stop.stopId=id;seen.add(id);}
    return stop;
  });
}

/** A reported unit distinguishes a localized amount from a coordinate pair. */
export function normalizeDiscoveryBadge(value,kind) {
  if(typeof value!=='string'||value.length>64)return '';
  const badge=value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
  if(badge.length>16)return '';
  if(kind==='fuel'){
    const match=badge.match(/^(?:€\s*(\d[.,]\d{3})|(\d[.,]\d{3})\s*€)(?:\s*\/L)?$/);
    const price=match?Number((match[1]??match[2]).replace(',','.')):NaN;
    return price>0&&price<10?badge:'';
  }
  if(kind==='charging'){
    const match=badge.match(/^(\d{1,4}(?:[.,]\d{1,3})?)\s+kW$/);
    const power=match?Number(match[1].replace(',','.')):NaN;
    return power>0&&power<=1500?badge:'';
  }
  return '';
}

/** Provider discoveries remain bounded, geographic and safe for plain-text labels. */
export function normalizeDiscoveries(items) {
  if(!Array.isArray(items))return [];
  const seen=new Set(),result=[];
  const text=(value,limit)=>typeof value==='string'?humanPlaceLabel(value.slice(0,4096).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/<[^>]*>/g,'').replace(/\(?[+-]?\b\d{1,3}(?:\.\d+)?\s*[,;]\s*[+-]?\d{1,3}(?:\.\d+)?\b\)?/g,''),'').replace(/\s+/g,' ').trim().slice(0,limit):'';
  for(const item of items.slice(0,200)){
    if(!item||typeof item!=='object'||!['fuel','charging','food'].includes(item.kind)||!validCoordinates(item.coordinates))continue;
    const id=typeof item.id==='string'?item.id.trim():'';
    if(!id||id.length>160||/[\u0000-\u001f\u007f]/.test(item.id)||seen.has(id))continue;
    const label=text(item.label,160);
    if(!label)continue;
    seen.add(id);result.push({id,kind:item.kind,label,coordinates:[...item.coordinates],badge:normalizeDiscoveryBadge(item.badge,item.kind)});
    if(result.length===20)break;
  }
  return result;
}

/** Exact geographic screen anchor, including the nearest antimeridian world copy. */
export function discoveryScreenPoint(coordinates,center,zoom,width,height,tileSize=256) {
  if(!validCoordinates(coordinates)||!Array.isArray(center)||center.length!==2||!center.every(Number.isFinite)||!Number.isFinite(zoom)||zoom<MIN_ZOOM||zoom>MAX_ZOOM||![width,height,tileSize].every(value=>Number.isFinite(value)&&value>0))return null;
  const point=project(coordinates),scale=tileSize*2**zoom;
  point[0]+=Math.round(center[0]-point[0]);
  const result=[(point[0]-center[0])*scale+width/2,(point[1]-center[1])*scale+height/2];
  return result.every(Number.isFinite)?result:null;
}

/** Hide obstructed targets instead of shifting them away from the actual place. */
export function discoveryMarkerVisible(point,bounds,obstacles=[],width=44,height=44) {
  if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||![width,height,bounds?.left,bounds?.right,bounds?.top,bounds?.bottom].every(Number.isFinite)||width<44||height<44)return false;
  const box={left:point[0]-width/2,right:point[0]+width/2,top:point[1]-height/2,bottom:point[1]+height/2};
  return box.left>=bounds.left&&box.right<=bounds.right&&box.top>=bounds.top&&box.bottom<=bounds.bottom
    &&!obstacles.some(obstacle=>box.left<obstacle.right&&box.right>obstacle.left&&box.top<obstacle.bottom&&box.bottom>obstacle.top);
}

/** A two-finger transform keeps the initial world point under the moving midpoint. */
export function pinchView(start, points, width, height, tileSize=tileSizeFor(width,height)) {
  const midpoint=value=>[(value[0][0]+value[1][0])/2,(value[0][1]+value[1][1])/2];
  const distance=value=>Math.hypot(value[0][0]-value[1][0],value[0][1]-value[1][1]);
  const initialDistance=distance(start.points),nextDistance=distance(points);
  if(initialDistance<1||nextDistance<1)return {center:[...start.center],zoom:start.zoom};
  const zoom=Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,start.zoom+Math.round(Math.log2(nextDistance/initialDistance))));
  const size=tileSize,initialScale=size*2**start.zoom,nextScale=size*2**zoom;
  const initial=midpoint(start.points),next=midpoint(points);
  const anchor=[start.center[0]+(initial[0]-width/2)/initialScale,start.center[1]+(initial[1]-height/2)/initialScale];
  return {center:[anchor[0]-(next[0]-width/2)/nextScale,Math.max(0,Math.min(1,anchor[1]-(next[1]-height/2)/nextScale))],zoom};
}

/** Screen radius of a reported GPS accuracy, adjusted for Mercator latitude. */
export function accuracyRadius(meters,latitude,zoom,tileSize=256) {
  if(!Number.isFinite(meters)||meters<0||!Number.isFinite(latitude))return null;
  return meters*tileSize*2**zoom/(40075016.686*Math.cos(Math.max(-MAX_LATITUDE,Math.min(MAX_LATITUDE,latitude))*Math.PI/180));
}

/** Coordinates to normalized Web Mercator world coordinates. */
export function project(coordinates) {
  if (!validCoordinates(coordinates)) throw new RangeError('Invalid longitude or latitude');
  const latitude = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, coordinates[1])) * Math.PI / 180;
  return [(coordinates[0] + 180) / 360, (1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2];
}

/** Web Mercator world coordinates to longitude/latitude; wraps longitude. */
export function unproject(point) {
  if (!Array.isArray(point) || !point.every(Number.isFinite)) throw new RangeError('Invalid projected point');
  const x = ((point[0] % 1) + 1) % 1;
  const y = Math.max(0, Math.min(1, point[1]));
  return [x * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI];
}

function tileSizeFor(width, height) {
  let size = 256;
  while ((Math.ceil(width / size) + 1) * (Math.ceil(height / size) + 1) > MAX_TILES) size *= 1.15;
  return size;
}

/** Fit geographic points without loading tiles or making provider requests. */
export function fitCoordinates(coordinates, width, height, padding = 48, tileSize = tileSizeFor(width,height)) {
  return fitProjectedBounds(projectedBounds(coordinates.filter(validCoordinates).map(project)),width,height,padding,tileSize);
}

function projectedBounds(points) {
  if (!points.length) return null;
  // Keep points crossing the antimeridian together rather than fitting the entire world.
  const referenceX = points[0][0];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [rawX, y] of points) { const x=rawX+Math.round(referenceX-rawX);minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return {minX,maxX,minY,maxY,count:points.length};
}

function fitProjectedBounds(bounds, width, height, padding, tileSize) {
  if (!bounds) return { center: project([2.35, 46.6]), zoom: 5 };
  const {minX,maxX,minY,maxY,count}=bounds;
  const size = tileSize;
  const xScale = Math.max(1, width - padding * 2) / Math.max(0.000001, maxX - minX);
  const yScale = Math.max(1, height - padding * 2) / Math.max(0.000001, maxY - minY);
  return {
    center: [(minX + maxX) / 2, (minY + maxY) / 2],
    zoom: Math.max(MIN_ZOOM, Math.min(count === 1 ? 13 : MAX_ZOOM, Math.floor(Math.log2(Math.min(xScale, yScale) / size))))
  };
}

/** Reserve map space occupied by address/search controls and the trip sheet. */
export function safeMapInsets(viewport,overlays) {
  const insets={left:0,right:0,top:0,bottom:0};
  const horizontal=[];
  for(const box of overlays){
    const left=Math.max(viewport.left,box.left),right=Math.min(viewport.right,box.right);
    const top=Math.max(viewport.top,box.top),bottom=Math.min(viewport.bottom,box.bottom);
    if(right<=left||bottom<=top)continue;
    const width=right-left,height=bottom-top;
    if(width<viewport.width*.65&&height>viewport.height*.5){
      if(left<viewport.left+viewport.width*.2)insets.left=Math.max(insets.left,right-viewport.left+16);
      else if(right>viewport.right-viewport.width*.2)insets.right=Math.max(insets.right,viewport.right-left+16);
    }else if(width>viewport.width*.7){
      horizontal.push({top,bottom});
      // A tall expanded sheet can begin near the top while belonging to the
      // bottom band. Let edge connectivity below establish its side instead
      // of excluding it or misclassifying it as an address panel.
      if(height<viewport.height*.65){
        if(top<viewport.top+viewport.height*.2)insets.top=Math.max(insets.top,bottom-viewport.top+12);
        else if(bottom>viewport.bottom-viewport.height*.2)insets.bottom=Math.max(insets.bottom,viewport.bottom-top+12);
      }
    }
  }
  // A short landscape map can have a sheet above a footer that itself uses
  // more than 20% of the viewport. Reserve their complete edge-connected
  // band; an isolated panel in the middle must not extend this band.
  let topEdge=viewport.top,bottomEdge=viewport.bottom;
  for(let pass=0;pass<horizontal.length;pass++){
    const previousTop=topEdge,previousBottom=bottomEdge;
    for(const box of horizontal){
      if(box.top<=topEdge+1&&box.bottom>topEdge)topEdge=box.bottom;
      if(box.bottom>=bottomEdge-1&&box.top<bottomEdge)bottomEdge=box.top;
    }
    if(topEdge===previousTop&&bottomEdge===previousBottom)break;
  }
  if(topEdge>viewport.top)insets.top=Math.max(insets.top,topEdge-viewport.top+12);
  if(bottomEdge<viewport.bottom)insets.bottom=Math.max(insets.bottom,viewport.bottom-bottomEdge+12);
  // Keep a useful map window when a small screen has both panels expanded.
  for(const [first,second,dimension]of [['left','right','width'],['top','bottom','height']]){
    const total=insets[first]+insets[second],maximum=Math.max(0,viewport[dimension]-96);
    if(total>maximum){insets[first]*=maximum/total;insets[second]*=maximum/total;}
  }
  return insets;
}

/** Separate screen-space labels without changing any geographic anchors.
 * At most ten labels, 64 nearby candidates and a bounded fallback grid per label.
 * Offscreen anchors stay offscreen; moving their label onto the map would mislead.
 */
export function layoutMapMarkers(anchors,bounds,{viewport=bounds,obstacles=[],radius=16,gap=4,squareTargets=false}={}) {
  const minimum=radius*2+gap;
  const fitsWidth=bounds.right-bounds.left>=radius*2,fitsHeight=bounds.bottom-bounds.top>=radius*2;
  const left=fitsWidth?bounds.left+radius:(bounds.left+bounds.right)/2,right=fitsWidth?bounds.right-radius:left;
  const top=fitsHeight?bounds.top+radius:(bounds.top+bounds.bottom)/2,bottom=fitsHeight?bounds.bottom-radius:top;
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const inside=(point,box)=>point.every(Number.isFinite)&&point[0]>=box.left&&point[0]<=box.right&&point[1]>=box.top&&point[1]<=box.bottom;
  const blocked=point=>obstacles.some(box=>box.right>box.left&&box.bottom>box.top&&(squareTargets?Math.max(Math.abs(point[0]-clamp(point[0],box.left,box.right)),Math.abs(point[1]-clamp(point[1],box.top,box.bottom))):Math.hypot(point[0]-clamp(point[0],box.left,box.right),point[1]-clamp(point[1],box.top,box.bottom)))<radius+2);
  const placed=[];
  return anchors.map(anchor=>{
    if(!inside(anchor,viewport))return {anchor:[...anchor],position:[...anchor],offset:false,visible:false,crowded:false};
    const base=[clamp(anchor[0],left,right),clamp(anchor[1],top,bottom)];
    const candidates=[base];
    for(let ring=1;ring<=4;ring++)for(let angle=0;angle<16;angle++){
      const radians=angle*Math.PI/8;
      candidates.push([base[0]+Math.cos(radians)*minimum*ring,base[1]+Math.sin(radians)*minimum*ring]);
    }
    const columns=Math.min(32,Math.max(1,Math.floor((right-left)/minimum)+1));
    const rows=Math.min(16,Math.max(1,Math.floor((bottom-top)/minimum)+1));
    for(let row=0;row<rows;row++)for(let column=0;column<columns;column++)candidates.push([columns===1?(left+right)/2:left+column*(right-left)/(columns-1),rows===1?(top+bottom)/2:top+row*(bottom-top)/(rows-1)]);
    let best=base,bestScore=Infinity,crowded=true;
    for(const candidate of candidates){
      if(candidate[0]<left||candidate[0]>right||candidate[1]<top||candidate[1]>bottom)continue;
      const collisions=placed.filter(point=>(squareTargets?Math.max(Math.abs(point[0]-candidate[0]),Math.abs(point[1]-candidate[1])):Math.hypot(point[0]-candidate[0],point[1]-candidate[1]))<minimum-.001).length;
      const obstruction=blocked(candidate);
      const distance=(candidate[0]-anchor[0])**2+(candidate[1]-anchor[1])**2;
      const score=distance+(collisions?1e12*collisions:0)+(obstruction?1e14:0);
      if(score<bestScore){best=candidate;bestScore=score;crowded=Boolean(collisions||obstruction||!fitsWidth||!fitsHeight);}
    }
    placed.push(best);
    return {anchor:[...anchor],position:best,offset:Math.hypot(best[0]-anchor[0],best[1]-anchor[1])>.5,visible:true,crowded};
  });
}

/** Visible tiles only, capped to 25 even on very wide or tall screens. */
export function visibleTiles(center, zoom, width, height) {
  const tileSize = tileSizeFor(width, height);
  const count = 2 ** zoom;
  const left = center[0] * count - width / (2 * tileSize);
  const top = center[1] * count - height / (2 * tileSize);
  const tiles = [];
  for (let y = Math.max(0, Math.floor(top)); y <= Math.min(count - 1, Math.floor(top + height / tileSize)); y++) {
    for (let x = Math.floor(left); x <= Math.floor(left + width / tileSize); x++) {
      tiles.push({ x: ((x % count) + count) % count, column: x, y, zoom, left: (x - left) * tileSize, top: (y - top) * tileSize, size: tileSize });
    }
  }
  return tiles;
}

export function tileUrl(tile) {
  const params = new URLSearchParams({ SERVICE: 'WMTS', REQUEST: 'GetTile', VERSION: '1.0.0', LAYER: 'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', STYLE: 'normal', FORMAT: 'image/png', TILEMATRIXSET: 'PM_0_19', TILEMATRIX: String(tile.zoom), TILEROW: String(tile.y), TILECOL: String(tile.x) });
  return `https://data.geopf.fr/wmts?${params}`;
}

/** A padded square covers the viewport at every heading, still using the tile cap. */
export function drivingMapFrame(width,height,tilted=false) {
  const side=Math.ceil(Math.hypot(Math.max(1,width),Math.max(1,height))*(tilted?1.35:1.05));
  return {width:side,height:side,left:(width-side)/2,top:(height-side)/2};
}

/** Heading is clockwise from north; absent fixes must never become a made-up angle. */
export function normalizeDrivingHeading(value) {
  return Number.isFinite(value)?((value%360)+360)%360:null;
}

/** @typedef {{id?:string,geometry?:{type:string,coordinates:number[][]},distanceMeters?:number,durationSeconds?:number}} Route */
/** @typedef {{label?:string, coordinates:number[],stopId?:string}} Place */
/**
 * @param {HTMLElement} container
 * @param {{onPointSelected?:(point:{coordinates:number[],target:'origin'|'destination'})=>void,getLabel?:(key:string)=>string,onDrivingFollowChanged?:(follow:boolean)=>void,onDiscoverySelected?:(id:string)=>void,onStopSelected?:(id:string)=>void}} options
 */
export function createRouteMap(container, options = {}) {
  const labels = {
    mapRouteFix:'Fix map',mapRouteLabel:'Routes',mapRouteUnknown:'Route source unconfirmed',mapRouteSample:'Sample',mapRouteSaved:'Saved',mapRouteReplay:'Replay',
    mapStopsLabel:'Trip stops',mapOpenStop:'Open stop',
    discoveryMapLabel:'Reported places',discoveryGroupTitle:'Reported places',discoveryGroupNote:'From this search · access and availability unconfirmed.',discoveryFuelGroup:'fuel stations · view options',discoveryChargingGroup:'charging stations · view options',discoveryFoodGroup:'food places · view options',discoveryZoomGroup:'Zoom to these places',close:'Close',
    mapLabel: 'Road map. Drag to pan. Use the buttons to zoom.', mapZoomIn: 'Zoom in', mapZoomOut: 'Zoom out', mapFit: 'Fit route',
    mapPickOrigin: 'Choose your departure on the map. Click or press Enter at the centre.',
    mapPickDestination: 'Choose your destination on the map. Click or press Enter at the centre.',
    mapLoading: 'Loading IGN map…', mapReady: 'Plan IGN map', mapUnavailable: 'Some map tiles are unavailable. Your pins and routes remain visible.',
    mapKeyboardHint: 'Arrow keys pan; + and − zoom. Enter selects the centre when choosing a point.'
  };
  const label = key => options.getLabel?.(key) || labels[key] || key;
  container.classList.add('route-map');
  container.innerHTML = '<div class="route-map__viewport" tabindex="0" role="group"><div class="route-map__tiles" aria-hidden="true"></div><svg class="route-map__lines" aria-hidden="true"></svg><div class="route-map__crosshair" aria-hidden="true">+</div></div><div class="route-map__controls"><button type="button" data-map="in">+</button><button type="button" data-map="out">−</button><button type="button" data-map="fit">⌖</button></div><p class="route-map__status" aria-live="polite"></p><p class="route-map__coordinates"></p><div class="route-map__attribution"><a href="https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_PLAN-IGN" target="_blank" rel="noopener noreferrer">© IGN / Géoplateforme</a><span data-map-route-credit hidden></span></div>';
  const routeCredit = /** @type {HTMLElement} */ (container.querySelector('[data-map-route-credit]'));
  const retrievalDate = document.createElement('span');
  retrievalDate.textContent = ` · Plan IGN · ${new Date().toISOString().slice(0, 10)}`;
  retrievalDate.title = 'Map tile retrieval date, not the map data update date';
  container.querySelector('.route-map__attribution').append(retrievalDate);
  const viewport = /** @type {HTMLElement} */ (container.querySelector('.route-map__viewport'));
  const discoveriesLayer=document.createElement('div');
  discoveriesLayer.className='route-map__discoveries';discoveriesLayer.setAttribute('role','group');viewport.append(discoveriesLayer);
  const discoveryNodes=new Map();
  const clusterNodes=new Map();
  const stopsLayer=document.createElement('div');stopsLayer.className='route-map__stops';stopsLayer.setAttribute('role','group');viewport.append(stopsLayer);
  const stopNodes=new Map();let selectedStopId='',focusedStopId='';
  /** @type {{id:string,initiator:Element|null}|null} */ let pendingStopFocus=null;
  /** @type {{id:string,initiator:Element|null}|null} */ let pendingDiscoveryFocus=null;
  const discoveryDialog=document.createElement('dialog');
  discoveryDialog.dataset.discoveryDialog='';discoveryDialog.className='route-map__discovery-dialog';
  discoveryDialog.setAttribute('aria-labelledby','discovery-group-title');container.append(discoveryDialog);
  let openGroupIds=[],openGroupKey='',groupDialogFingerprint='';
  let discoveries=[],selectedDiscoveryId='',focusedDiscoveryId='';
  const tilesLayer = container.querySelector('.route-map__tiles');
  const svg = container.querySelector('svg');
  const status = container.querySelector('.route-map__status');
  const coordinatesText = container.querySelector('.route-map__coordinates');
  const tileNodes = new Map();
  /** @type {Place|null} */ let origin = null;
  /** @type {Place|null} */ let destination = null;
  /** @type {Place[]} */ let stops = [];
  /** @type {Place|null} */ let userLocation = null;
  let userAccuracy = null;
  /** @type {Route[]} */ let routes = [];
  // Display projections only: explicit road/point changes invalidate these;
  // layout, keyboard and font changes never re-read provider geometry.
  let projectedRoutes=[],overviewBounds=null,overviewBoundsReady=false;
  let routeRevision=0,routeDrawingKey='',routePaths=[];
  let observerFitRequested=false,layoutOnlyFrame=false,lastLayoutKey='';
  let selectedId = '';
  /** @type {{source?:{url?:string,attribution?:string,fixMapUrl?:string},dataMode?:string,historical?:boolean,replay?:boolean}} */ let routeContext = {};
  let center = project([2.35, 46.6]);
  let zoom = 5;
  /** @type {'origin'|'destination'|null} */ let pickTarget = null;
  let frame = 0;
  let destroyed = false;
  let active = true;
  let drag = null;
  const pointers=new Map();
  let pinch=null;
  let initialFit = true;
  let currentTileSize = 256;
  let driving={active:false,coordinates:null,headingDegrees:null,follow:false,tilted:false};

  function pauseDrivingFollow() {
    if(!driving.active||!driving.follow)return;
    driving.follow=false;
    options.onDrivingFollowChanged?.(false);
    schedule();
  }
  function focusDriving() {
    if(!driving.active||!validCoordinates(driving.coordinates))return;
    driving.follow=true;center=project(driving.coordinates);zoom=16;
    options.onDrivingFollowChanged?.(true);scheduleCamera();
  }
  function resetDriving() {
    driving={active:false,coordinates:null,headingDegrees:null,follow:false,tilted:false};
    container.classList.remove('route-map--driving','route-map--following','route-map--perspective');
    fit();
  }

  function schedule(layoutOnly=false) {
    if(destroyed)return;
    if(!frame){layoutOnlyFrame=layoutOnly;frame=requestAnimationFrame(render);}
    else if(!layoutOnly)layoutOnlyFrame=false;
  }
  function scheduleLayout(refit=true) {
    if(destroyed)return;
    observerFitRequested=observerFitRequested||refit;
    schedule(true);
  }
  // A layout frame queued earlier must not undo a newer deliberate camera move.
  function scheduleCamera(){observerFitRequested=false;schedule();}
  function invalidateOverview(){overviewBounds=null;overviewBoundsReady=false;}
  function routeOverviewBounds(){
    if(!overviewBoundsReady){
      const pins=[origin?.coordinates,...stops.map(point=>point.coordinates),destination?.coordinates].filter(validCoordinates).map(project);
      overviewBounds=projectedBounds([...pins,...projectedRoutes.flatMap(route=>route.points)]);overviewBoundsReady=true;
    }
    return overviewBounds;
  }
  function updateStatus() {
    const visible = [...tileNodes.values()];
    const failed = visible.some(tile => tile.node.dataset.state === 'error');
    let message;
    if (pickTarget) message = label(pickTarget === 'origin' ? 'mapPickOrigin' : 'mapPickDestination');
    else if (failed) message = label('mapUnavailable');
    else message = label(visible.some(tile => tile.node.dataset.state === 'loading') ? 'mapLoading' : 'mapReady');
    container.classList.toggle('route-map--unavailable', failed);
    if (status.textContent !== message) {
      status.textContent = message;
      schedule();
    }
  }

  function loadTile(key, url, attempt = 0, previousStyle = '') {
    const node = document.createElement('img');
    node.alt = '';
    node.draggable = false;
    node.decoding = 'async';
    node.referrerPolicy = 'no-referrer';
    node.style.cssText = previousStyle;
    // Keep the warning visible until the replacement image actually loads.
    node.dataset.state = attempt ? 'error' : 'loading';
    if (attempt) node.classList.add('route-map__tile--error');
    const tile = {node, timer: null};
    const current = () => !destroyed && tileNodes.get(key) === tile;
    node.addEventListener('load', () => {
      if (!current()) return;
      clearTimeout(tile.timer);
      tile.timer = null;
      node.dataset.state = 'loaded';
      node.classList.remove('route-map__tile--error');
      updateStatus();
    });
    node.addEventListener('error', () => {
      if (!current()) return;
      node.dataset.state = 'error';
      node.classList.add('route-map__tile--error');
      updateStatus();
      if (attempt < TILE_RETRY_DELAYS_MS.length && tile.timer === null) {
        tile.timer = setTimeout(() => {
          if (!current()) return;
          node.remove();
          loadTile(key, url, attempt + 1, node.style.cssText);
        }, TILE_RETRY_DELAYS_MS[attempt]);
      }
    });
    tileNodes.set(key, tile);
    tilesLayer.append(node);
    node.src = url;
    return tile;
  }
  function screenPoint(coordinate, width, height) {
    const point = project(coordinate);
    point[0] += Math.round(center[0] - point[0]);
    const scale = currentTileSize * 2 ** zoom;
    return [(point[0] - center[0]) * scale + width / 2, (point[1] - center[1]) * scale + height / 2];
  }
  function clearStopSelection(){selectedStopId='';focusedStopId='';pendingStopFocus=null;schedule();}
  function focusStop(id,{focusButton=false}={}){
    if(destroyed||!active||pickTarget||driving.active)return false;
    const point=stops.find(stop=>stop.stopId===id);
    if(!point)return false;
    closeDiscoveryGroup({restoreFocus:false});selectedDiscoveryId='';focusedDiscoveryId='';pendingDiscoveryFocus=null;
    pendingStopFocus=focusButton?{id,initiator:document.activeElement}:null;
    selectedStopId=id;focusedStopId=id;fit(false,[point.coordinates]);return true;
  }
  function syncStops(){
    const ids=new Set(stops.flatMap(point=>point.stopId?[point.stopId]:[]));
    for(const [id,node]of stopNodes)if(!ids.has(id)){const focused=document.activeElement===node;node.remove();stopNodes.delete(id);if(focused&&!destroyed)viewport.focus({preventScroll:true});}
    if(!ids.has(selectedStopId))selectedStopId='';if(!ids.has(focusedStopId))focusedStopId='';
    if(pendingStopFocus&&!ids.has(pendingStopFocus.id))pendingStopFocus=null;
    for(const [index,point]of stops.entries()){
      if(!point.stopId)continue;
      const id=point.stopId;let node=stopNodes.get(id);
      if(!node){
        node=document.createElement('button');node.type='button';node.className='route-map__stop';node.dataset.mapStopId=id;
        for(const type of ['pointerdown','pointermove','pointerup','pointercancel','keydown'])node.addEventListener(type,event=>event.stopPropagation());
        node.addEventListener('click',event=>{event.stopPropagation();if(node.disabled||!focusStop(id))return;options.onStopSelected?.(id);});
        stopsLayer.append(node);stopNodes.set(id,node);
      }
      node.textContent=String(index+1);node.setAttribute('aria-label',`${label('mapOpenStop')} ${index+1} · ${humanPlaceLabel(point.label)}`);node.title=humanPlaceLabel(point.label);
    }
    // Keyboard order must follow the itinerary even when stable buttons are
    // reused. Move only out-of-order nodes, retaining focus across DOM moves.
    const focused=[...stopNodes.values()].find(node=>document.activeElement===node);
    const ordered=stops.flatMap(point=>point.stopId?[stopNodes.get(point.stopId)]:[]);
    ordered.forEach((node,index)=>{if(stopsLayer.children[index]!==node)stopsLayer.insertBefore(node,stopsLayer.children[index]??null);});
    if(focused&&document.activeElement!==focused)focused.focus({preventScroll:true});
  }
  function renderStops(pins,layout,bounds,furniture){
    const hidden=!active||Boolean(pickTarget)||driving.active,boxes=[],handled=new Set();
    stopsLayer.hidden=hidden;stopsLayer.setAttribute('aria-label',label('mapStopsLabel'));
    pins.forEach(([point],index)=>{
      const node=stopNodes.get(point?.stopId);if(!node)return;
      handled.add(point.stopId);
      const marker=layout[index],position=marker.position;
      const visible=!hidden&&marker.visible&&!marker.crowded&&discoveryMarkerVisible(position,bounds,[...furniture,...boxes]);
      if(!visible&&document.activeElement===node){
        // Preserve a temporarily obscured keyboard target through resize, but
        // only while the map's own fallback remains focused.
        pendingStopFocus=!hidden&&point.stopId===selectedStopId?{id:point.stopId,initiator:viewport}:null;
        viewport.focus({preventScroll:true});
      }
      node.hidden=!visible;node.disabled=!visible;node.style.left=`${position[0]}px`;node.style.top=`${position[1]}px`;
      const number=stops.findIndex(stop=>stop.stopId===point.stopId)+1;
      node.setAttribute('aria-label',`${label('mapOpenStop')} ${number} · ${humanPlaceLabel(point.label)}`);node.title=humanPlaceLabel(point.label);
      node.classList.toggle('route-map__stop--selected',point.stopId===selectedStopId);node.setAttribute('aria-pressed',String(point.stopId===selectedStopId));
      if(visible)boxes.push({left:position[0]-22,right:position[0]+22,top:position[1]-22,bottom:position[1]+22});
    });
    for(const [id,node]of stopNodes)if(!handled.has(id)){node.hidden=true;node.disabled=true;}
    if(pendingStopFocus){
      const node=stopNodes.get(pendingStopFocus.id);
      if(hidden||!node||document.activeElement!==pendingStopFocus.initiator&&document.activeElement!==node)pendingStopFocus=null;
      else if(!node.hidden&&!node.disabled){pendingStopFocus=null;node.focus({preventScroll:true});}
    }
    return boxes;
  }
  function onStopFocusChange(event){
    if(pendingStopFocus&&event.target!==pendingStopFocus.initiator&&event.target!==stopNodes.get(pendingStopFocus.id))pendingStopFocus=null;
    if(pendingDiscoveryFocus&&event.target!==pendingDiscoveryFocus.initiator&&event.target!==discoveryNodes.get(pendingDiscoveryFocus.id))pendingDiscoveryFocus=null;
  }
  document.addEventListener?.('focusin',onStopFocusChange);
  function syncDiscoveries() {
    const ids=new Set(discoveries.map(item=>item.id));
    for(const [id,node]of discoveryNodes)if(!ids.has(id)){const focused=document.activeElement===node;node.remove();discoveryNodes.delete(id);if(focused&&!destroyed)viewport.focus({preventScroll:true});}
    if(pendingDiscoveryFocus&&!ids.has(pendingDiscoveryFocus.id))pendingDiscoveryFocus=null;
    for(const item of discoveries){
      let node=discoveryNodes.get(item.id);
      if(!node){
        node=document.createElement('button');node.type='button';node.dataset.discoveryId=item.id;
        const symbol=document.createElement('span');symbol.className='route-map__discovery-symbol';
        const badge=document.createElement('span');badge.className='route-map__discovery-badge';badge.setAttribute('aria-hidden','true');
        node.append(symbol,badge);
        // Discovery targets own their gesture; the viewport must not pan or pick A/B.
        for(const type of ['pointerdown','pointermove','pointerup','pointercancel','keydown'])node.addEventListener(type,event=>event.stopPropagation());
        node.addEventListener('click',event=>{
          event.stopPropagation();
          if(node.disabled||!active||pickTarget||driving.active)return;
          clearStopSelection();pendingDiscoveryFocus=null;selectedDiscoveryId=item.id;schedule();options.onDiscoverySelected?.(item.id);
        });
        discoveriesLayer.append(node);discoveryNodes.set(item.id,node);
      }
      node.className=`route-map__discovery route-map__discovery--${item.kind}`;
      node.setAttribute('aria-label',item.badge?`${item.label} · ${item.badge}`:item.label);node.title=item.label;
      node.firstElementChild.innerHTML=icon(item.kind==='fuel'?'fuel':item.kind==='food'?'food':'bolt');
      node.lastElementChild.textContent=item.badge;node.lastElementChild.hidden=!item.badge;
    }
  }
  function closeDiscoveryGroup({restoreFocus=true}={}) {
    const opener=clusterNodes.get(openGroupKey);
    openGroupIds=[];openGroupKey='';groupDialogFingerprint='';
    if(discoveryDialog.open)discoveryDialog.close();
    for(const node of clusterNodes.values())node.setAttribute('aria-expanded','false');
    if(restoreFocus&&!destroyed)(opener&&!opener.hidden&&!opener.disabled&&!discoveriesLayer.hidden?opener:viewport).focus({preventScroll:true});
  }
  function renderDiscoveryGroup() {
    if(!openGroupIds.length)return;
    const members=openGroupIds.map(id=>discoveries.find(item=>item.id===id)).filter(Boolean);
    if(members.length!==openGroupIds.length||!active||pickTarget||driving.active){closeDiscoveryGroup();return;}
    const texts=['discoveryGroupTitle','discoveryGroupNote','close','discoveryZoomGroup'].map(label);
    const canZoom=zoom<MAX_ZOOM&&members.some(item=>item.coordinates.some((value,index)=>value!==members[0].coordinates[index]));
    const fingerprint=JSON.stringify({members,texts,canZoom});
    if(fingerprint===groupDialogFingerprint)return;
    groupDialogFingerprint=fingerprint;
    const focusedChoice=/** @type {HTMLElement} */(document.activeElement)?.dataset?.discoveryChoice;
    const wasZoom=document.activeElement?.hasAttribute('data-discovery-zoom'),wasClose=document.activeElement?.hasAttribute('data-discovery-close');
    const scrollTop=discoveryDialog.querySelector('.route-map__group-list')?.scrollTop??0;
    discoveryDialog.replaceChildren();
    const header=document.createElement('div');header.className='route-map__group-header';
    const heading=document.createElement('h3');heading.id='discovery-group-title';heading.textContent=`${members.length} · ${label('discoveryGroupTitle')}`;
    const close=document.createElement('button');close.type='button';close.dataset.discoveryClose='';close.setAttribute('aria-label',label('close'));close.innerHTML=icon('close');
    header.append(heading,close);
    const list=document.createElement('div');list.className='route-map__group-list';
    for(const item of members){
      const button=document.createElement('button');button.type='button';button.dataset.discoveryChoice=item.id;
      const symbol=document.createElement('span');symbol.className='route-map__group-symbol';symbol.innerHTML=icon(item.kind==='fuel'?'fuel':item.kind==='food'?'food':'bolt');symbol.setAttribute('aria-hidden','true');
      const copy=document.createElement('span');copy.className='route-map__group-label';copy.textContent=item.label;
      const badge=document.createElement('strong');badge.className='route-map__group-badge';badge.textContent=item.badge;badge.hidden=!item.badge;
      button.append(symbol,copy,badge);list.append(button);
    }
    const note=document.createElement('p');note.textContent=label('discoveryGroupNote');
    const zoomButton=document.createElement('button');zoomButton.type='button';zoomButton.dataset.discoveryZoom='';zoomButton.disabled=!canZoom;zoomButton.className='route-map__group-zoom';zoomButton.innerHTML=icon('pin');
    const zoomCopy=document.createElement('span');zoomCopy.textContent=label('discoveryZoomGroup');zoomButton.append(zoomCopy);
    discoveryDialog.append(header,list,note,zoomButton);
    if(discoveryDialog.open){list.scrollTop=scrollTop;const target=[...list.querySelectorAll('button')].find(node=>node.dataset.discoveryChoice===focusedChoice)??(wasZoom?zoomButton:wasClose?close:null);target?.focus({preventScroll:true});}
  }
  discoveryDialog.addEventListener('cancel',event=>{event.preventDefault();closeDiscoveryGroup();});
  discoveryDialog.addEventListener('click',event=>{
    const button=event.target instanceof Element?event.target.closest('button'):null;
    if(button?.hasAttribute('data-discovery-close')){closeDiscoveryGroup();return;}
    if(button?.hasAttribute('data-discovery-zoom')){
      if(/** @type {HTMLButtonElement} */(button).disabled)return;
      const members=openGroupIds.map(id=>discoveries.find(item=>item.id===id)).filter(Boolean);
      closeDiscoveryGroup({restoreFocus:false});clearStopSelection();pendingDiscoveryFocus=null;focusedDiscoveryId='';fit(false,members.map(item=>item.coordinates),Math.min(MAX_ZOOM,zoom+1));viewport.focus({preventScroll:true});return;
    }
    const id=/** @type {HTMLElement} */(button)?.dataset?.discoveryChoice;
    if(id&&discoveries.some(item=>item.id===id)){closeDiscoveryGroup({restoreFocus:false});clearStopSelection();pendingDiscoveryFocus=null;selectedDiscoveryId=id;schedule();options.onDiscoverySelected?.(id);return;}
    if(event.target===discoveryDialog){const rect=discoveryDialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeDiscoveryGroup();}
  });
  function renderDiscoveries(width,height,bounds,furniture) {
    const hidden=!active||Boolean(pickTarget)||driving.active;
    // Move focus before hiding the ancestor; browsers can otherwise blur its
    // focused child synchronously and leave keyboard users on document.body.
    if(hidden&&[...discoveryNodes.values(),...clusterNodes.values()].some(node=>document.activeElement===node)){pendingDiscoveryFocus=null;viewport.focus({preventScroll:true});}
    discoveriesLayer.hidden=hidden;
    discoveriesLayer.setAttribute('aria-label',label('discoveryMapLabel'));
    if(hidden&&openGroupIds.length)closeDiscoveryGroup();
    const markers=[];
    for(const item of discoveries){
      const node=discoveryNodes.get(item.id),point=discoveryScreenPoint(item.coordinates,center,zoom,width,height,currentTileSize);
      // Measure the real pill before visibility testing, including a short price.
      node.hidden=false;
      const markerWidth=Math.max(44,node.offsetWidth),markerHeight=Math.max(44,node.offsetHeight);
      // Defer visibility until the complete layout is known: toggling a visible
      // target off during measurement would discard its keyboard focus.
      node.classList.toggle('route-map__discovery--selected',item.id===selectedDiscoveryId);
      node.setAttribute('aria-pressed',String(item.id===selectedDiscoveryId));
      if(point){node.style.left=`${point[0]}px`;node.style.top=`${point[1]}px`;}
      if(!hidden&&point&&(!focusedDiscoveryId||item.id===focusedDiscoveryId))markers.push({id:item.id,kind:item.kind,point,width:markerWidth,height:markerHeight});
    }
    const groups=groupDiscoveryMarkers(markers,{bounds,obstacles:furniture}),keys=new Set();
    const visibleIds=new Set(groups.filter(group=>!group.cluster).map(group=>group.ids[0]));
    for(const [id,node]of discoveryNodes){
      const visible=visibleIds.has(id);
      if(!visible&&document.activeElement===node){
        pendingDiscoveryFocus=!hidden&&id===selectedDiscoveryId?{id,initiator:viewport}:null;
        viewport.focus({preventScroll:true});
      }
      node.hidden=!visible;node.disabled=!visible;
    }
    for(const group of groups){
      if(!group.cluster)continue;
      keys.add(group.id);let node=clusterNodes.get(group.id);
      if(!node){
        node=document.createElement('button');node.type='button';node.dataset.discoveryCluster=group.id;node.setAttribute('aria-haspopup','dialog');
        for(const type of ['pointerdown','pointermove','pointerup','pointercancel','keydown'])node.addEventListener(type,event=>event.stopPropagation());
        node.addEventListener('click',event=>{event.stopPropagation();if(node.disabled||!active||pickTarget||driving.active)return;clearStopSelection();pendingDiscoveryFocus=null;openGroupIds=[...group.ids];openGroupKey=group.id;renderDiscoveryGroup();if(openGroupIds.length){discoveryDialog.showModal();node.setAttribute('aria-expanded','true');}});
        discoveriesLayer.append(node);clusterNodes.set(group.id,node);
      }
      node.className=`route-map__discovery route-map__discovery--${group.kind} route-map__discovery-cluster`;
      node.classList.toggle('route-map__discovery--selected',group.ids.includes(selectedDiscoveryId));
      node.setAttribute('aria-label',`${group.ids.length} ${label(group.kind==='fuel'?'discoveryFuelGroup':group.kind==='charging'?'discoveryChargingGroup':group.kind==='food'?'discoveryFoodGroup':'discoveryGroupTitle')}`);
      node.setAttribute('aria-expanded',String(openGroupKey===group.id));node.disabled=false;node.hidden=false;
      node.style.left=`${group.point[0]}px`;node.style.top=`${group.point[1]}px`;
      node.innerHTML=`${icon(group.kind==='fuel'?'fuel':group.kind==='charging'?'bolt':group.kind==='food'?'food':'pin')}<span aria-hidden="true">${group.ids.length}</span>`;
    }
    for(const [id,node]of clusterNodes)if(!keys.has(id)){const focused=document.activeElement===node;node.remove();clusterNodes.delete(id);if(focused)viewport.focus({preventScroll:true});}
    renderDiscoveryGroup();
    if(pendingDiscoveryFocus){
      const node=discoveryNodes.get(pendingDiscoveryFocus.id);
      if(hidden||!node||document.activeElement!==pendingDiscoveryFocus.initiator&&document.activeElement!==node)pendingDiscoveryFocus=null;
      else if(!node.hidden&&!node.disabled){pendingDiscoveryFocus=null;node.focus({preventScroll:true});}
    }
  }
  // Credits describe the captured geometry source, including saved geometry. They
  // grant no supplier rights and say nothing about traffic or current availability.
  let routeCreditKey='';
  function renderRouteCredit() {
    const context=routeContext,source=context.source;
    const sample=['sample','demo'].includes(context.dataMode);
    const providers={
      'https://www.tomtom.com/legal/copyrights/':'© TomTom',
      'https://www.tomtom.com/copyright':'© TomTom',
      'https://routing.openstreetmap.de/about.html':'© OpenStreetMap contributors · OSRM · FOSSGIS',
      'https://project-osrm.org/':'© OpenStreetMap contributors · OSRM'
    };
    const known=!sample&&context.dataMode==='provider-reference'&&source&&typeof source.url==='string'&&(isIgnRouteSource(source)||Object.hasOwn(providers,source.url)&&providers[source.url]===source.attribution);
    const fixMap=known&&['https://routing.openstreetmap.de/about.html','https://project-osrm.org/'].includes(source.url)&&source.fixMapUrl==='https://www.openstreetmap.org/fixthemap'?source.fixMapUrl:null;
    const scope=[sample?label('mapRouteSample'):null,context.historical?label('mapRouteSaved'):null,context.replay?label('mapRouteReplay'):null].filter(Boolean);
    const hidden=!active||!routes.length;
    const key=JSON.stringify([hidden,Boolean(known),sample,known?source.url:null,known?source.attribution:null,fixMap,scope,label('mapRouteLabel'),label('mapRouteUnknown'),label('mapRouteFix')]);
    if(key===routeCreditKey)return;
    routeCreditKey=key;routeCredit.replaceChildren();routeCredit.hidden=hidden;
    if(hidden)return;
    const prefix=document.createElement('span');
    prefix.textContent=` · ${label('mapRouteLabel')}${scope.length?` · ${scope.join(' · ')}`:''} · `;
    routeCredit.append(prefix);
    if(known){const link=document.createElement('a');link.dataset.mapRouteSource='';link.href=source.url==='https://www.tomtom.com/copyright'?'https://www.tomtom.com/legal/copyrights/':source.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=source.attribution;routeCredit.append(link);if(fixMap){const separator=document.createElement('span');separator.textContent=' · ';const fix=document.createElement('a');fix.dataset.mapRouteFix='';fix.href=fixMap;fix.target='_blank';fix.rel='noopener noreferrer';fix.textContent=label('mapRouteFix');routeCredit.append(separator,fix);}}
    else if(!sample){const note=document.createElement('span');note.textContent=label('mapRouteUnknown');routeCredit.append(note);}
    // Sample has no supplier attribution to borrow from a previous road.
    else prefix.textContent=prefix.textContent.replace(/ · $/,'');
  }
  function render() {
    frame = 0;
    if (destroyed) return;
    const layoutOnly=layoutOnlyFrame;layoutOnlyFrame=false;
    if(observerFitRequested){observerFitRequested=false;updateFit();}
    renderRouteCredit();
    if(driving.active){
      const instruction=document.querySelector?.('.drive-top')?.getBoundingClientRect();
      if(instruction?.height)container.style?.setProperty?.('--map-driving-credit-top',`${Math.ceil(instruction.bottom-viewport.getBoundingClientRect().top+8)}px`);
    }
    const viewportWidth=Math.max(1,viewport.clientWidth),viewportHeight=Math.max(1,viewport.clientHeight);
    const perspective=driving.active&&driving.follow&&driving.tilted;
    const camera=driving.active?drivingMapFrame(viewportWidth,viewportHeight,perspective):{width:viewportWidth,height:viewportHeight,left:0,top:0};
    const {width,height}=camera;
    const rotation=driving.active&&driving.follow?(driving.headingDegrees??0):0;
    const rect=viewport.getBoundingClientRect();
    const overlays=[...document.querySelectorAll('.journey-sidebar,.journey-panel,.journey-content,.bottom-nav,#trip-flow-navigation')].filter(node=>!/** @type {HTMLElement} */(node).hidden).map(node=>node.getBoundingClientRect());
    const insets=safeMapInsets(rect,overlays);
    const bounds={left:insets.left-camera.left,top:insets.top-camera.top,right:viewportWidth-insets.right-camera.left,bottom:viewportHeight-insets.bottom-camera.top};
    const furniture=[...document.querySelectorAll('.journey-sidebar,.journey-panel,.journey-content,.bottom-nav,#trip-flow-navigation,.route-map__attribution,.route-map__controls,.route-map__status,.map-category-bar,.map-locate,.map-milo')].filter(node=>!/** @type {HTMLElement} */(node).hidden).map(node=>node.getBoundingClientRect()).filter(box=>box.width>0&&box.height>0).map(box=>({left:box.left-rect.left-camera.left,right:box.right-rect.left-camera.left,top:box.top-rect.top-camera.top,bottom:box.bottom-rect.top-camera.top}));
    const layoutKey=JSON.stringify([width,height,camera.left,camera.top,center,zoom,bounds,furniture]);
    if(layoutOnly&&layoutKey===lastLayoutKey)return;
    lastLayoutKey=layoutKey;
    const cameraStyle=driving.active?`width:${width}px;height:${height}px;left:${camera.left}px;top:${camera.top}px;transform:${perspective?'perspective(1000px) rotateX(35deg) ':''}rotate(${-rotation}deg);transform-origin:50% 50%`:'';
    /** @type {HTMLElement} */(tilesLayer).style.cssText=cameraStyle;
    /** @type {SVGSVGElement} */(svg).style.cssText=cameraStyle;
    container.classList.toggle('route-map--driving',driving.active);
    container.classList.toggle('route-map--following',driving.active&&driving.follow);
    container.classList.toggle('route-map--perspective',perspective);
    const tiles = visibleTiles(center, zoom, width, height);
    currentTileSize = tileSizeFor(width, height);
    const keys = new Set();
    for (const tile of tiles) {
      const key = `${tile.zoom}/${tile.column}/${tile.y}`;
      keys.add(key);
      const {node} = tileNodes.get(key) ?? loadTile(key, tileUrl(tile));
      node.style.cssText = `left:${tile.left}px;top:${tile.top}px;width:${tile.size + 0.5}px;height:${tile.size + 0.5}px`;
    }
    for (const [key, tile] of tileNodes) {
      if (keys.has(key)) continue;
      clearTimeout(tile.timer);
      tile.node.remove();
      tileNodes.delete(key);
    }
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const drawingKey=JSON.stringify([routeRevision,active,selectedId,center,zoom,width,height,currentTileSize]);
    if(drawingKey!==routeDrawingKey){
      routeDrawingKey=drawingKey;routePaths=[];
      const scale=currentTileSize*2**zoom;
      const orderedRoutes=(active?[...projectedRoutes]:[]).sort((a,b)=>Number(a.id===selectedId)-Number(b.id===selectedId));
      for(const route of orderedRoutes){
        if(route.reduced.length<2)continue;
        const d=route.reduced.map(([rawX,y],index)=>{
          const x=rawX+Math.round(center[0]-rawX);
          return `${index?'L':'M'}${((x-center[0])*scale+width/2).toFixed(1)},${((y-center[1])*scale+height/2).toFixed(1)}`;
        }).join(' ');
        const path=document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d',d);path.setAttribute('class',route.id===selectedId?'route-map__route route-map__route--selected':'route-map__route');routePaths.push(path);
      }
    }
    svg.replaceChildren(...routePaths);
    if(active&&userLocation&&!driving.active){
      const [x,y]=screenPoint(userLocation.coordinates,width,height);
      const radius=accuracyRadius(userAccuracy,userLocation.coordinates[1],zoom,currentTileSize);
      if(radius!==null&&radius>0){
        const accuracy=document.createElementNS('http://www.w3.org/2000/svg','circle');
        accuracy.setAttribute('cx',String(x));accuracy.setAttribute('cy',String(y));accuracy.setAttribute('r',String(radius));accuracy.setAttribute('class','route-map__accuracy');svg.append(accuracy);
      }
      const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
      dot.setAttribute('cx',String(x));dot.setAttribute('cy',String(y));dot.setAttribute('r','8');dot.setAttribute('class','route-map__gps');svg.append(dot);
    }
    /** @type {[Place|null,string][]} */
    const pins = active?[[origin, 'A'], ...stops.map((point,index)=>/** @type {[Place,string]} */([point,String(index+1)])), [destination, 'B']]:[];
    const visiblePins=pins.filter(([point])=>point&&validCoordinates(point.coordinates));
    // During driving pins retain exact anchors; collision offsets are for the overview only.
    const anchors=visiblePins.map(([point])=>screenPoint(point.coordinates,width,height));
    // Give the explicitly selected stop first use of the safe window, without
    // changing waypoint order, geographic anchors or displayed numbering.
    const layoutOrder=anchors.map((_,index)=>index),focusedIndex=visiblePins.findIndex(([point])=>point.stopId===selectedStopId);
    if(focusedIndex>0)layoutOrder.unshift(...layoutOrder.splice(focusedIndex,1));
    const orderedLayout=driving.active?layoutOrder.map(index=>({anchor:anchors[index],position:anchors[index],offset:false,visible:true,crowded:false})):layoutMapMarkers(layoutOrder.map(index=>anchors[index]),bounds,{viewport:{left:0,top:0,right:width,bottom:height},obstacles:furniture,radius:stopNodes.size?22:16,gap:4,squareTargets:Boolean(stopNodes.size)});
    const layout=anchors.map((_,index)=>orderedLayout[layoutOrder.indexOf(index)]);
    const stopBoxes=renderStops(visiblePins,layout,bounds,furniture);
    renderDiscoveries(width,height,bounds,[...furniture,...stopBoxes]);
    for(const marker of layout){
      if(!marker.offset)continue;
      const [x,y]=marker.anchor,[labelX,labelY]=marker.position;
      const distance=Math.hypot(labelX-x,labelY-y),end=[labelX-(labelX-x)*14/distance,labelY-(labelY-y)*14/distance];
      const line=document.createElementNS('http://www.w3.org/2000/svg','path');
      line.setAttribute('d',`M${x},${y} L${end[0]},${end[1]}`);line.setAttribute('class','route-map__marker-leader');svg.append(line);
      const anchor=document.createElementNS('http://www.w3.org/2000/svg','circle');
      anchor.setAttribute('cx',String(x));anchor.setAttribute('cy',String(y));anchor.setAttribute('r','3.5');anchor.setAttribute('class','route-map__marker-anchor');svg.append(anchor);
    }
    visiblePins.forEach(([,name],index)=>{
      const marker=layout[index],[x,y]=marker.position;
      const group=document.createElementNS('http://www.w3.org/2000/svg','g');
      group.setAttribute('transform',`translate(${x} ${y})${rotation?` rotate(${rotation})`:''}`);group.setAttribute('data-marker',name);
      group.setAttribute('data-anchor-x',String(marker.anchor[0]));group.setAttribute('data-anchor-y',String(marker.anchor[1]));
      const circle=document.createElementNS('http://www.w3.org/2000/svg','circle');circle.setAttribute('r','14');circle.setAttribute('class','route-map__pin');
      // Fixed graphic baseline: native WebKit scales em offsets during text enlargement.
      const text=document.createElementNS('http://www.w3.org/2000/svg','text');text.setAttribute('class','route-map__pin-label');text.setAttribute('dy','4.2');text.textContent=String(name);
      group.append(circle,text);svg.append(group);
    });
    if(driving.active&&validCoordinates(driving.coordinates)){
      const [x,y]=screenPoint(driving.coordinates,width,height);
      const car=document.createElementNS('http://www.w3.org/2000/svg','g');
      car.setAttribute('class','route-map__car');car.setAttribute('data-driving-car','true');
      car.setAttribute('transform',`translate(${x} ${y}) rotate(${driving.headingDegrees??0})`);
      car.innerHTML='<circle class="route-map__car-halo" r="27"/><path class="route-map__car-direction" d="M0 -37 L-10 -23 L10 -23 Z"/><rect class="route-map__car-body" x="-11" y="-20" width="22" height="40" rx="8"/><path class="route-map__car-window" d="M-7 -10 Q0 -14 7 -10 L6 -3 L-6 -3 Z M-6 9 L6 9 L6 14 Q0 17 -6 14 Z"/><path class="route-map__car-lights" d="M-7 -17 L-3 -17 M3 -17 L7 -17"/>';
      if(driving.headingDegrees===null)car.classList.add('route-map__car--heading-unknown');
      svg.append(car);
    }
    coordinatesText.textContent = pins.map(([point,name]) => point && validCoordinates(point.coordinates) ? `${name} · ${humanPlaceLabel(point.label)}` : '').filter(Boolean).join(' → ');
    viewport.setAttribute('aria-label', `${label('mapLabel')} ${label('mapKeyboardHint')} ${coordinatesText.textContent} ${active&&userLocation?humanPlaceLabel(userLocation.label,'Current location'):''}`);
    container.querySelector('[data-map="in"]').setAttribute('aria-label', label('mapZoomIn'));
    container.querySelector('[data-map="out"]').setAttribute('aria-label', label('mapZoomOut'));
    container.querySelector('[data-map="fit"]').setAttribute('aria-label', label('mapFit'));
    updateStatus();
  }
  // Text-only native scaling changes furniture heights without changing the
  // viewport width. Measure the existing shell instead of reserving 58/65px.
  function measureShell() {
    const shell=document.documentElement;
    if(!shell?.style||typeof document.createRange!=='function')return;
    const measure=selector=>document.querySelector(selector)?.getBoundingClientRect().height??0;
    const set=(name,value)=>{const next=`${Math.ceil(value)}px`;if(shell.style.getPropertyValue(name)!==next)shell.style.setProperty(name,next);};
    set('--app-header-height',measure('.site-header'));
    set('--app-nav-height',measure('.bottom-nav'));
    set('--app-sheet-handle-height',measure('#sheet-toggle'));
    const title=['#sheet-title','#preferences-summary'].map(selector=>document.querySelector(selector)).find(node=>node&&node.getBoundingClientRect().height>0);
    if(title){
      const range=document.createRange(),walker=document.createTreeWalker(title,NodeFilter.SHOW_TEXT);let text=walker.nextNode();while(text&&!text.textContent.trim())text=walker.nextNode();range.selectNodeContents(text??title);
      const lineHeight=Math.max(0,...Array.from(range.getClientRects(),box=>box.height));
      // Detect actual glyph growth, including WebKit's text-size-adjust where
      // computed font-size can still report the unadjusted CSS value.
      const large=lineHeight>=22?'true':'false';
      if(shell.dataset.largeText!==large){
        const previous=shell.dataset.largeText;
        const focused=document.activeElement;
        shell.dataset.largeText=large;
        const workspace=document.querySelector('.workspace');
        if(previous==='true'&&large==='false'&&workspace)workspace.scrollTo({top:0,left:0,behavior:'instant'});
        // A real focused address must stay visible when its overlay becomes
        // document flow. Preserve the same field, focus and value; reveal it
        // only after that layout transition, never on each map fit/pan.
        if(focused?.matches?.('.journey-panel input,.journey-panel select,.journey-panel textarea')){
          requestAnimationFrame(()=>{if(!destroyed&&focused.isConnected&&document.activeElement===focused)focused.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});});
        }
      }
    }
    const attributionHeight=measure('.route-map__attribution');
    set('--map-attribution-height',attributionHeight);
    set('--large-map-height',Math.max(220,measure('.route-map__status')+attributionHeight+measure('.map-category-bar')+244));
  }
  function updateFit(force=false,discoveryPoints=null,minZoom=MIN_ZOOM) {
    if(destroyed)return;
    measureShell();
    if(driving.active&&!force)return;
    const discoveryFit=discoveries.find(item=>item.id===focusedDiscoveryId);
    const stopFit=!pickTarget&&stops.find(item=>item.stopId===focusedStopId);
    const points=active?(discoveryPoints??(force?null:stopFit?[stopFit.coordinates]:!pickTarget&&discoveries.length?(discoveryFit?[discoveryFit.coordinates]:discoveries.map(item=>item.coordinates)):null)):[];
    const projected=points===null?routeOverviewBounds():projectedBounds(points.filter(validCoordinates).map(project));
    const rect=viewport.getBoundingClientRect();
    const overlays=[...document.querySelectorAll('.journey-sidebar,.journey-panel,.journey-content,.bottom-nav,#trip-flow-navigation')].filter(node=>!/** @type {HTMLElement} */(node).hidden).map(node=>node.getBoundingClientRect());
    if(document.documentElement?.dataset?.largeText==='true'){
      document.querySelectorAll('.route-map__status,.route-map__attribution,.map-category-bar').forEach(node=>overlays.push(node.getBoundingClientRect()));
    }
    const insets=safeMapInsets(rect,overlays);
    const layoutHost=container.closest?.('.workspace')??container;
    /** @type {HTMLElement} */(layoutHost).style?.setProperty?.('--map-safe-top',`${insets.top}px`);
    // Source controls need their actual clearance, independently of camera
    // inset clamping and the sheet that consumes this CSS variable.
    const searchBoxes=[...document.querySelectorAll('.journey-panel')].map(node=>node.getBoundingClientRect());
    const searchBottom=Math.max(0,...searchBoxes.filter(box=>box.width>0&&box.height>0&&box.bottom>rect.top&&box.top<rect.bottom).map(box=>Math.min(box.bottom,rect.bottom)-rect.top+12));
    /** @type {HTMLElement} */(layoutHost).style?.setProperty?.('--map-search-bottom',`${searchBottom}px`);
    const width=viewport.clientWidth,height=viewport.clientHeight,camera=driving.active?drivingMapFrame(width,height,false):{width,height};
    const size=tileSizeFor(camera.width,camera.height);
    const bounds = fitProjectedBounds(projected,Math.max(96,width-insets.left-insets.right),Math.max(96,height-insets.top-insets.bottom),24,size);
    zoom=Math.min(MAX_ZOOM,Math.max(bounds.zoom,minZoom));const scale=size*2**zoom;
    center=[bounds.center[0]-(insets.left-insets.right)/(2*scale),bounds.center[1]-(insets.top-insets.bottom)/(2*scale)];
  }
  function fit(force=false,discoveryPoints=null,minZoom=MIN_ZOOM){observerFitRequested=false;updateFit(force,discoveryPoints,minZoom);schedule();}
  function changeZoom(delta) { pauseDrivingFollow();zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + delta)); scheduleCamera(); }
  function pick(x, y) {
    if (!pickTarget) return;
    const rect = viewport.getBoundingClientRect(), scale = currentTileSize * 2 ** zoom;
    options.onPointSelected?.({ coordinates: unproject([center[0] + (x - rect.left - rect.width / 2) / scale, center[1] + (y - rect.top - rect.height / 2) / scale]), target: pickTarget });
  }
  function onControl(event) {
    const button = event.target.closest('[data-map]');
    if (!button) return;
    if (button.dataset.map === 'fit') {pauseDrivingFollow();clearStopSelection();pendingDiscoveryFocus=null;focusedDiscoveryId='';fit(true);} else changeZoom(button.dataset.map === 'in' ? 1 : -1);
  }
  function localPointers() {
    const rect=viewport.getBoundingClientRect();
    return [...pointers.values()].map(point=>[point.x-rect.left,point.y-rect.top]);
  }
  function onPointerDown(event) {
    if(event.target?.closest?.('[data-discovery-id],[data-map-stop-id]'))return;
    if(event.button!==0||pointers.size>=2)return;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    viewport.setPointerCapture(event.pointerId);
    if(pointers.size===2){pauseDrivingFollow();pinch={points:localPointers(),center:[...center],zoom};drag=null;}
    else drag={x:event.clientX,y:event.clientY,center:[...center],moved:false,pointerId:event.pointerId};
  }
  function onPointerMove(event) {
    if(!pointers.has(event.pointerId))return;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(pinch&&pointers.size===2){
      const next=pinchView(pinch,localPointers(),viewport.clientWidth,viewport.clientHeight,driving.active?currentTileSize:undefined);
      center=next.center;zoom=next.zoom;scheduleCamera();return;
    }
    if(!drag||drag.pointerId!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(Math.hypot(dx,dy)>5)drag.moved=true;
    if(drag.moved){
      pauseDrivingFollow();const scale=currentTileSize*2**zoom;
      center=[drag.center[0]-dx/scale,Math.max(0,Math.min(1,drag.center[1]-dy/scale))];scheduleCamera();
    }
  }
  function onPointerUp(event) {
    if(!pointers.has(event.pointerId))return;
    const wasPinch=Boolean(pinch),moved=drag?.moved??true;
    pointers.delete(event.pointerId);pinch=null;drag=null;
    if(viewport.hasPointerCapture(event.pointerId))viewport.releasePointerCapture(event.pointerId);
    if(wasPinch&&pointers.size){
      const [pointerId,point]=[...pointers.entries()][0];
      drag={x:point.x,y:point.y,center:[...center],moved:true,pointerId};
    }else if(!moved&&event.type==='pointerup')pick(event.clientX,event.clientY);
  }
  function onKey(event) {
    if(event.target?.closest?.('[data-discovery-id],[data-map-stop-id]'))return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))pauseDrivingFollow();
    const shift = 80 / (currentTileSize * 2 ** zoom);
    if (event.key === '+' || event.key === '=') changeZoom(1);
    else if (event.key === '-') changeZoom(-1);
    else if (event.key === 'ArrowLeft') center[0] -= shift;
    else if (event.key === 'ArrowRight') center[0] += shift;
    else if (event.key === 'ArrowUp') center[1] = Math.max(0, center[1] - shift);
    else if (event.key === 'ArrowDown') center[1] = Math.min(1, center[1] + shift);
    else if (event.key === 'Enter' && pickTarget) { const rect = viewport.getBoundingClientRect(); pick(rect.left + rect.width / 2, rect.top + rect.height / 2); }
    else return;
    event.preventDefault(); scheduleCamera();
  }
  container.addEventListener('click', onControl);
  viewport.addEventListener('pointerdown', onPointerDown);
  viewport.addEventListener('pointermove', onPointerMove);
  viewport.addEventListener('pointerup', onPointerUp);
  viewport.addEventListener('pointercancel', onPointerUp);
  viewport.addEventListener('lostpointercapture', onPointerUp);
  viewport.addEventListener('keydown', onKey);
  const observer = new ResizeObserver(() => {scheduleLayout(Boolean(initialFit||focusedDiscoveryId||focusedStopId));initialFit=false;});
  observer.observe(viewport);
  // Bottom-sheet max-height animates after the click's animation frame. Its
  // actual size, rather than the requested state, determines the safe window.
  const overlayObserver=new ResizeObserver(()=>scheduleLayout());
  document.querySelectorAll('.site-header,#trip-flow-navigation,.journey-panel,.journey-content,.bottom-nav,#sheet-toggle,.route-map__status,.route-map__attribution,.map-category-bar').forEach(node=>overlayObserver.observe(node));
  schedule();
  return {
    refreshLabels:()=>schedule(),
    setActive(value) {active=Boolean(value);if(!active){clearStopSelection();pendingDiscoveryFocus=null;discoveries=[];selectedDiscoveryId='';focusedDiscoveryId='';syncDiscoveries();pickTarget=null;container.classList.remove('route-map--picking');if(driving.active)resetDriving();}fit();},
    setDiscoveries(items,{selectedId='',fit:fitResults=false}={}) {
      if(destroyed)return;
      const next=normalizeDiscoveries(items),identity=values=>JSON.stringify(values.map(({id,kind,coordinates})=>({id,kind,coordinates})));
      if(pendingDiscoveryFocus&&(fitResults||selectedId!==pendingDiscoveryFocus.id||identity(next)!==identity(discoveries)))pendingDiscoveryFocus=null;
      if(openGroupIds.length&&identity(next)!==identity(discoveries))closeDiscoveryGroup();
      discoveries=next;selectedDiscoveryId=discoveries.some(item=>item.id===selectedId)?selectedId:'';
      if(openGroupIds.some(id=>!discoveries.some(item=>item.id===id)))closeDiscoveryGroup();
      if(fitResults||!discoveries.some(item=>item.id===focusedDiscoveryId))focusedDiscoveryId='';
      syncDiscoveries();if(fitResults)fit();else schedule();
    },
    focusDiscovery(id,{focusButton=false}={}) {
      if(destroyed)return;
      const item=discoveries.find(item=>item.id===id);
      if(!item||!active||driving.active||pickTarget)return;
      clearStopSelection();
      pendingDiscoveryFocus=focusButton?{id,initiator:document.activeElement}:null;
      selectedDiscoveryId=id;focusedDiscoveryId=id;fit(false,[item.coordinates]);
    },
    setPoints(from, to) { origin = from && validCoordinates(from.coordinates) ? from : null; destination = to && validCoordinates(to.coordinates) ? to : null;invalidateOverview();fit(); },
    setStops(points) {stops=normalizeMapStops(points);invalidateOverview();syncStops();fit();},focusStop,clearStopSelection,
    setRoutes(nextRoutes, selected, context={}) {
      routes=Array.isArray(nextRoutes)?nextRoutes:[];
      projectedRoutes=routes.filter(route=>route.geometry?.type==='LineString').map(route=>{
        const points=route.geometry.coordinates.filter(validCoordinates).map(project),stride=Math.max(1,Math.ceil(points.length/2500));
        return {id:route.id,points,reduced:points.filter((_,index)=>index%stride===0||index===points.length-1)};
      });
      routeRevision++;invalidateOverview();selectedId=selected||routes[0]?.id||'';routeContext=structuredClone(context??{});renderRouteCredit();fit();
    },
    focusUserLocation(point,accuracyMeters=null) {
      if(!point||!validCoordinates(point.coordinates))return;
      userLocation=point;userAccuracy=Number.isFinite(accuracyMeters)&&accuracyMeters>=0?accuracyMeters:null;
      if(!driving.active){center=project(point.coordinates);zoom=13;scheduleCamera();}else schedule();
    },
    setUserLocation(point,accuracyMeters=null) {
      userLocation=point&&validCoordinates(point.coordinates)?point:null;
      userAccuracy=Number.isFinite(accuracyMeters)&&accuracyMeters>=0?accuracyMeters:null;
      if(!driving.active&&userLocation&&!origin&&!destination&&!routes.length){center=project(userLocation.coordinates);zoom=13;observerFitRequested=false;}
      schedule();
    },
    selectRoute(id) { selectedId = id; schedule(); }, fit,
    setDrivingState(value) {
      if(!value?.active){resetDriving();return;}
      const started=!driving.active;
      pendingStopFocus=null;pendingDiscoveryFocus=null;
      driving={active:true,coordinates:validCoordinates(value.coordinates)?[...value.coordinates]:null,headingDegrees:normalizeDrivingHeading(value.headingDegrees),follow:Boolean(value.follow),tilted:Boolean(value.tilted)};
      pickTarget=null;container.classList.remove('route-map--picking');
      if(driving.follow&&driving.coordinates){center=project(driving.coordinates);if(started)zoom=16;observerFitRequested=false;}
      schedule();
    },focusDriving,resetDriving,
    setPickTarget(target) { pickTarget = active&&!driving.active&&(target === 'origin' || target === 'destination') ? target : null;if(pickTarget){pendingStopFocus=null;pendingDiscoveryFocus=null;} container.classList.toggle('route-map--picking', Boolean(pickTarget)); schedule(); },
    destroy() { destroyed = true;closeDiscoveryGroup({restoreFocus:false});selectedStopId='';focusedStopId='';pendingStopFocus=null;pendingDiscoveryFocus=null;document.removeEventListener?.('focusin',onStopFocusChange);stopNodes.clear();discoveries=[];discoveryNodes.clear();clusterNodes.clear();cancelAnimationFrame(frame); observer.disconnect(); overlayObserver.disconnect(); container.removeEventListener('click', onControl); viewport.removeEventListener('pointerdown', onPointerDown); viewport.removeEventListener('pointermove', onPointerMove); viewport.removeEventListener('pointerup', onPointerUp); viewport.removeEventListener('pointercancel', onPointerUp); viewport.removeEventListener('lostpointercapture', onPointerUp); pointers.clear(); viewport.removeEventListener('keydown', onKey); for (const tile of tileNodes.values()) clearTimeout(tile.timer); tileNodes.clear(); container.replaceChildren(); container.classList.remove('route-map', 'route-map--picking', 'route-map--unavailable','route-map--driving','route-map--following','route-map--perspective'); }
  };
}
