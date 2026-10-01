// Raster tiles: IGN Plan IGN v2, WMTS 1.0.0, documented at
// https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/diffusion/wmts/
// Geometry belongs to the routing provider; this module never invents a route.
const MAX_LATITUDE = 85.05112878;
const MAX_TILES = 25;
const MIN_ZOOM = 2;
const MAX_ZOOM = 18;

/** @param {unknown} value @returns {value is [number, number]} */
export function validCoordinates(value) {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
    && value[0] >= -180 && value[0] <= 180 && value[1] >= -90 && value[1] <= 90;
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
export function fitCoordinates(coordinates, width, height, padding = 48) {
  const points = coordinates.filter(validCoordinates).map(project);
  if (!points.length) return { center: project([2.35, 46.6]), zoom: 5 };
  // Keep points crossing the antimeridian together rather than fitting the entire world.
  const referenceX = points[0][0];
  for (const point of points) point[0] += Math.round(referenceX - point[0]);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const size = tileSizeFor(width, height);
  const xScale = Math.max(1, width - padding * 2) / Math.max(0.000001, maxX - minX);
  const yScale = Math.max(1, height - padding * 2) / Math.max(0.000001, maxY - minY);
  return {
    center: [(minX + maxX) / 2, (minY + maxY) / 2],
    zoom: Math.max(MIN_ZOOM, Math.min(points.length === 1 ? 13 : MAX_ZOOM, Math.floor(Math.log2(Math.min(xScale, yScale) / size))))
  };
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

/** @typedef {{id?:string,geometry?:{type:string,coordinates:number[][]},distanceMeters?:number,durationSeconds?:number}} Route */
/** @typedef {{label?:string, coordinates:number[]}} Place */
/**
 * @param {HTMLElement} container
 * @param {{onPointSelected?:(point:{coordinates:number[],target:'origin'|'destination'})=>void,getLabel?:(key:string)=>string}} options
 */
export function createRouteMap(container, options = {}) {
  const labels = {
    mapLabel: 'Road map. Drag to pan. Use the buttons to zoom.', mapZoomIn: 'Zoom in', mapZoomOut: 'Zoom out', mapFit: 'Fit route',
    mapPickOrigin: 'Choose your departure on the map. Click or press Enter at the centre.',
    mapPickDestination: 'Choose your destination on the map. Click or press Enter at the centre.',
    mapLoading: 'Loading IGN map…', mapReady: 'Plan IGN map', mapUnavailable: 'Some map tiles are unavailable. Coordinates and routes remain visible.',
    mapKeyboardHint: 'Arrow keys pan; + and − zoom. Enter selects the centre when choosing a point.'
  };
  const label = key => options.getLabel?.(key) || labels[key] || key;
  container.classList.add('route-map');
  container.innerHTML = '<div class="route-map__viewport" tabindex="0" role="group"><div class="route-map__tiles" aria-hidden="true"></div><svg class="route-map__lines" aria-hidden="true"></svg><div class="route-map__crosshair" aria-hidden="true">+</div></div><div class="route-map__controls"><button type="button" data-map="in">+</button><button type="button" data-map="out">−</button><button type="button" data-map="fit">⌖</button></div><p class="route-map__status" aria-live="polite"></p><p class="route-map__coordinates"></p><div class="route-map__attribution"><a href="https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_PLAN-IGN" target="_blank" rel="noopener noreferrer">© IGN / Géoplateforme</a><span> · </span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">Routes © OpenStreetMap contributors</a></div>';
  const retrievalDate = document.createElement('span');
  retrievalDate.textContent = ` · Plan IGN · ${new Date().toISOString().slice(0, 10)}`;
  retrievalDate.title = 'Map tile retrieval date, not the map data update date';
  container.querySelector('.route-map__attribution').append(retrievalDate);
  const viewport = /** @type {HTMLElement} */ (container.querySelector('.route-map__viewport'));
  const tilesLayer = container.querySelector('.route-map__tiles');
  const svg = container.querySelector('svg');
  const status = container.querySelector('.route-map__status');
  const coordinatesText = container.querySelector('.route-map__coordinates');
  const tileNodes = new Map();
  /** @type {Place|null} */ let origin = null;
  /** @type {Place|null} */ let destination = null;
  /** @type {Route[]} */ let routes = [];
  let selectedId = '';
  let center = project([2.35, 46.6]);
  let zoom = 5;
  /** @type {'origin'|'destination'|null} */ let pickTarget = null;
  let frame = 0;
  let destroyed = false;
  let drag = null;
  let initialFit = true;
  let currentTileSize = 256;

  function schedule() { if (!frame && !destroyed) frame = requestAnimationFrame(render); }
  function updateStatus() {
    if (pickTarget) status.textContent = label(pickTarget === 'origin' ? 'mapPickOrigin' : 'mapPickDestination');
    else if ([...tileNodes.values()].some(node => node.dataset.state === 'error')) status.textContent = label('mapUnavailable');
    else status.textContent = label([...tileNodes.values()].some(node => node.dataset.state === 'loading') ? 'mapLoading' : 'mapReady');
    container.classList.toggle('route-map--unavailable', [...tileNodes.values()].some(node => node.dataset.state === 'error'));
  }
  function screenPoint(coordinate, width, height) {
    const point = project(coordinate);
    point[0] += Math.round(center[0] - point[0]);
    const scale = currentTileSize * 2 ** zoom;
    return [(point[0] - center[0]) * scale + width / 2, (point[1] - center[1]) * scale + height / 2];
  }
  function render() {
    frame = 0;
    if (destroyed) return;
    const width = Math.max(1, viewport.clientWidth), height = Math.max(1, viewport.clientHeight);
    const tiles = visibleTiles(center, zoom, width, height);
    currentTileSize = tileSizeFor(width, height);
    const keys = new Set();
    for (const tile of tiles) {
      const key = `${tile.zoom}/${tile.column}/${tile.y}`;
      keys.add(key);
      let node = tileNodes.get(key);
      if (!node) {
        node = document.createElement('img'); node.alt = ''; node.draggable = false; node.decoding = 'async'; node.referrerPolicy = 'no-referrer'; node.dataset.state = 'loading';
        node.addEventListener('load', () => { if (!destroyed) { node.dataset.state = 'loaded'; updateStatus(); } });
        node.addEventListener('error', () => { if (!destroyed) { node.dataset.state = 'error'; node.classList.add('route-map__tile--error'); updateStatus(); } });
        node.src = tileUrl(tile); tilesLayer.append(node); tileNodes.set(key, node);
      }
      node.style.cssText = `left:${tile.left}px;top:${tile.top}px;width:${tile.size + 0.5}px;height:${tile.size + 0.5}px`;
    }
    for (const [key, node] of tileNodes) if (!keys.has(key)) { node.remove(); tileNodes.delete(key); }
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.replaceChildren();
    const orderedRoutes = [...routes].sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId));
    for (const route of orderedRoutes) {
      if (route.geometry?.type !== 'LineString') continue;
      const points = route.geometry.coordinates.filter(validCoordinates);
      if (points.length < 2) continue;
      const stride = Math.max(1, Math.ceil(points.length / 2500));
      const reduced = points.filter((_, index) => index % stride === 0 || index === points.length - 1);
      const d = reduced.map((point, index) => `${index ? 'L' : 'M'}${screenPoint(point, width, height).map(number => number.toFixed(1)).join(',')}`).join(' ');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d); path.setAttribute('class', route.id === selectedId ? 'route-map__route route-map__route--selected' : 'route-map__route'); svg.append(path);
    }
    /** @type {[Place|null,string][]} */
    const pins = [[origin, 'A'], [destination, 'B']];
    for (const [point, name] of pins) {
      if (!point || !validCoordinates(point.coordinates)) continue;
      const [x, y] = screenPoint(point.coordinates, width, height);
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.setAttribute('transform', `translate(${x} ${y})`);
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); circle.setAttribute('r', '14'); circle.setAttribute('class', 'route-map__pin');
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text'); text.setAttribute('class', 'route-map__pin-label'); text.setAttribute('dy', '.35em'); text.textContent = String(name);
      group.append(circle, text); svg.append(group);
    }
    coordinatesText.textContent = [origin, destination].map((point, index) => point && validCoordinates(point.coordinates) ? `${index ? 'B' : 'A'} · ${point.label || ''} (${point.coordinates[1].toFixed(5)}, ${point.coordinates[0].toFixed(5)})` : '').filter(Boolean).join(' → ');
    viewport.setAttribute('aria-label', `${label('mapLabel')} ${label('mapKeyboardHint')} ${coordinatesText.textContent}`);
    container.querySelector('[data-map="in"]').setAttribute('aria-label', label('mapZoomIn'));
    container.querySelector('[data-map="out"]').setAttribute('aria-label', label('mapZoomOut'));
    container.querySelector('[data-map="fit"]').setAttribute('aria-label', label('mapFit'));
    updateStatus();
  }
  function fit() {
    const points = [origin?.coordinates, destination?.coordinates, ...routes.flatMap(route => route.geometry?.type === 'LineString' ? route.geometry.coordinates : [])].filter(validCoordinates);
    const bounds = fitCoordinates(points, viewport.clientWidth, viewport.clientHeight);
    center = bounds.center; zoom = bounds.zoom; schedule();
  }
  function changeZoom(delta) { zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + delta)); schedule(); }
  function pick(x, y) {
    if (!pickTarget) return;
    const rect = viewport.getBoundingClientRect(), scale = currentTileSize * 2 ** zoom;
    options.onPointSelected?.({ coordinates: unproject([center[0] + (x - rect.left - rect.width / 2) / scale, center[1] + (y - rect.top - rect.height / 2) / scale]), target: pickTarget });
  }
  function onControl(event) {
    const button = event.target.closest('[data-map]');
    if (!button) return;
    if (button.dataset.map === 'fit') fit(); else changeZoom(button.dataset.map === 'in' ? 1 : -1);
  }
  function onPointerDown(event) {
    if (event.button !== 0 || !event.isPrimary) return;
    drag = { x: event.clientX, y: event.clientY, center: [...center], moved: false, pointerId: event.pointerId };
    viewport.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (drag.moved) {
      const scale = currentTileSize * 2 ** zoom;
      center = [drag.center[0] - dx / scale, Math.max(0, Math.min(1, drag.center[1] - dy / scale))];
      schedule();
    }
  }
  function onPointerUp(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const moved = drag.moved; drag = null;
    if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
    if (!moved && event.type === 'pointerup') pick(event.clientX, event.clientY);
  }
  function onKey(event) {
    const shift = 80 / (currentTileSize * 2 ** zoom);
    if (event.key === '+' || event.key === '=') changeZoom(1);
    else if (event.key === '-') changeZoom(-1);
    else if (event.key === 'ArrowLeft') center[0] -= shift;
    else if (event.key === 'ArrowRight') center[0] += shift;
    else if (event.key === 'ArrowUp') center[1] = Math.max(0, center[1] - shift);
    else if (event.key === 'ArrowDown') center[1] = Math.min(1, center[1] + shift);
    else if (event.key === 'Enter' && pickTarget) { const rect = viewport.getBoundingClientRect(); pick(rect.left + rect.width / 2, rect.top + rect.height / 2); }
    else return;
    event.preventDefault(); schedule();
  }
  container.addEventListener('click', onControl);
  viewport.addEventListener('pointerdown', onPointerDown);
  viewport.addEventListener('pointermove', onPointerMove);
  viewport.addEventListener('pointerup', onPointerUp);
  viewport.addEventListener('pointercancel', onPointerUp);
  viewport.addEventListener('keydown', onKey);
  const observer = new ResizeObserver(() => { if (initialFit) { fit(); initialFit = false; } else schedule(); });
  observer.observe(viewport); schedule();
  return {
    setPoints(from, to) { origin = from && validCoordinates(from.coordinates) ? from : null; destination = to && validCoordinates(to.coordinates) ? to : null; fit(); },
    setRoutes(nextRoutes, selected) { routes = Array.isArray(nextRoutes) ? nextRoutes : []; selectedId = selected || routes[0]?.id || ''; fit(); },
    selectRoute(id) { selectedId = id; schedule(); }, fit,
    setPickTarget(target) { pickTarget = target === 'origin' || target === 'destination' ? target : null; container.classList.toggle('route-map--picking', Boolean(pickTarget)); schedule(); },
    destroy() { destroyed = true; cancelAnimationFrame(frame); observer.disconnect(); container.removeEventListener('click', onControl); viewport.removeEventListener('pointerdown', onPointerDown); viewport.removeEventListener('pointermove', onPointerMove); viewport.removeEventListener('pointerup', onPointerUp); viewport.removeEventListener('pointercancel', onPointerUp); viewport.removeEventListener('keydown', onKey); tileNodes.clear(); container.replaceChildren(); container.classList.remove('route-map', 'route-map--picking', 'route-map--unavailable'); }
  };
}
