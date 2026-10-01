export const MAX_TRIP_STOPS = 8;

const STOP_FIELDS = ['id', 'point', 'kind', 'reservation', 'checkin', 'checkout', 'phone', 'sourceUrl', 'party'];
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
const COORDINATE_PAIR = /^[+-]?\d{1,3}(?:[.,]\d+)?\s*(?:,|;)\s*[+-]?\d{1,3}(?:[.,]\d+)?$/;

function record(value, fields, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new TypeError(`Invalid ${name}.`);
  const keys = Reflect.ownKeys(value);
  if (keys.length !== fields.length || keys.some(key => typeof key !== 'string' || !fields.includes(key))) throw new TypeError(`Invalid ${name} fields.`);
}

function label(value) {
  if (typeof value !== 'string' || CONTROL.test(value)) throw new TypeError('Use a human address or place name.');
  const cleaned = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!cleaned || cleaned.length > 240 || COORDINATE_PAIR.test(cleaned)) throw new TypeError('Use a human address or place name.');
  return cleaned;
}

function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new TypeError('Use a valid date.');
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value) throw new TypeError('Use a valid date.');
  return value;
}

function source(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > 2000 || CONTROL.test(value) || /\s/.test(value)) throw new TypeError('Use a public HTTPS source.');
  let url;
  try { url = new URL(value); } catch { throw new TypeError('Use a public HTTPS source.'); }
  if (url.protocol !== 'https:' || url.username || url.password) throw new TypeError('Use a public HTTPS source.');
  // A source is a public venue reference, never an offer, authenticated reservation or token URL.
  if ([...url.searchParams.keys()].some(key => /(?:token|secret|password|credential|api[-_]?key|authorization|offer|reservation|price)/i.test(key)) || /(?:token|secret|password|credential|api[-_]?key|authorization|offer|reservation|price)=/i.test(url.hash)) throw new TypeError('Use a public HTTPS source.');
  return url.href;
}

function normalizeStop(value) {
  record(value, STOP_FIELDS, 'trip stop');
  if (typeof value.id !== 'string' || !value.id.trim() || value.id.length > 100 || CONTROL.test(value.id)) throw new TypeError('Invalid trip stop ID.');
  record(value.point, ['label', 'coordinates'], 'trip stop point');
  const coordinates = value.point.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2 || Reflect.ownKeys(coordinates).length !== 3 || ![coordinates[0], coordinates[1]].every(number => typeof number === 'number' && Number.isFinite(number)) || Math.abs(coordinates[0]) > 180 || Math.abs(coordinates[1]) > 90) throw new TypeError('Invalid trip stop point.');
  if (!['stay', 'break'].includes(value.kind) || !['planned', 'confirmed'].includes(value.reservation)) throw new TypeError('Invalid trip stop type.');
  let checkin = null; let checkout = null;
  if (value.checkin !== null || value.checkout !== null) {
    checkin = date(value.checkin); checkout = date(value.checkout);
    if (checkout <= checkin) throw new TypeError('Check-out must follow check-in.');
  }
  if (value.phone !== null && (typeof value.phone !== 'string' || !/^\+[1-9]\d{1,14}$/.test(value.phone))) throw new TypeError('Use an international phone number.');
  let party = null;
  if (value.party !== null) {
    record(value.party, ['adults', 'children', 'rooms'], 'trip stop party');
    if (!Number.isInteger(value.party.adults) || value.party.adults < 1 || value.party.adults > 6 || !Number.isInteger(value.party.children) || value.party.children < 0 || value.party.children > 4 || !Number.isInteger(value.party.rooms) || value.party.rooms < 1 || value.party.rooms > 3) throw new TypeError('Invalid trip stop party.');
    party = { adults: value.party.adults, children: value.party.children, rooms: value.party.rooms };
  }
  return { id: value.id, point: { label: label(value.point.label), coordinates: [coordinates[0], coordinates[1]] }, kind: value.kind, reservation: value.reservation, checkin, checkout, phone: value.phone, sourceUrl: source(value.sourceUrl), party };
}

/** Confirmed is the user's reported reservation state, not verified booking inventory. */
export function normalizeTripStops(input) {
  if (!Array.isArray(input) || input.length > MAX_TRIP_STOPS || Reflect.ownKeys(input).some(key => key !== 'length' && (typeof key !== 'string' || !/^(?:0|[1-9]\d*)$/.test(key) || Number(key) >= input.length))) throw new TypeError('Use at most eight trip stops.');
  const ids = new Set(); const stops = [];
  for (const value of input) {
    const stop = normalizeStop(value);
    if (ids.has(stop.id)) throw new TypeError('Duplicate trip stop ID.');
    ids.add(stop.id); stops.push(stop);
  }
  return stops;
}

export function addTripStop(current, candidate, index = current?.length) {
  const stops = normalizeTripStops(current);
  if (stops.length >= MAX_TRIP_STOPS) throw new RangeError('A trip can have at most eight stops.');
  if (!Number.isInteger(index) || index < 0 || index > stops.length) throw new RangeError('Choose an insertion position within the trip.');
  return normalizeTripStops([...stops.slice(0,index), candidate, ...stops.slice(index)]);
}

export function removeTripStop(current, id) {
  const stops = normalizeTripStops(current);
  if (!stops.some(stop => stop.id === id)) throw new TypeError('Unknown trip stop ID.');
  return stops.filter(stop => stop.id !== id);
}

/** Planned stay assumptions may change locally; confirmed reservation notes remain locked. */
export function updatePlannedStay(current, id, details) {
  const stops = normalizeTripStops(current), stop = stops.find(item => item.id === id);
  if (!stop || stop.kind !== 'stay' || stop.reservation !== 'planned') throw new TypeError('Only planned stay details can be edited.');
  record(details, ['checkin', 'checkout', 'party'], 'planned stay details');
  return normalizeTripStops(stops.map(item => item.id === id ? { ...item, checkin: details.checkin, checkout: details.checkout, party: details.party } : item));
}

export function moveTripStop(current, id, direction) {
  const stops = normalizeTripStops(current);
  if (direction !== -1 && direction !== 1) throw new TypeError('Move a trip stop up or down.');
  const index = stops.findIndex(stop => stop.id === id);
  if (index < 0) throw new TypeError('Unknown trip stop ID.');
  const destination = index + direction;
  if (destination >= 0 && destination < stops.length) [stops[index], stops[destination]] = [stops[destination], stops[index]];
  return stops;
}

/** @returns {{label:string,coordinates:[number,number]}[]} */
export function tripWaypointPoints(stops) {
  return normalizeTripStops(stops).map(stop => ({ label: stop.point.label, coordinates: /** @type {[number,number]} */([stop.point.coordinates[0],stop.point.coordinates[1]]) }));
}

/** Exact serialized routing identity avoids hash collisions; reservation/contact metadata is excluded. */
export function tripStopsFingerprint(stops) {
  return `trip-stops-v1:${JSON.stringify(tripWaypointPoints(stops))}`;
}

/**
 * Provider driving metrics only: breaks/charging/rest time and booking verification are not inferred.
 * @param {any} route
 * @param {any} stops
 * @param {{maxDailyDrivingHours?:number,departureDate?:string|null,party?:{adults:number,children:number,rooms:number}|null}} options
 */
export function assessTripDrivingDays(route, stops, { maxDailyDrivingHours = 6, departureDate, party } = {}) {
  const unknown = { status: 'unknown', days: [], warnings: [] };
  let normalized;
  try { normalized = normalizeTripStops(stops); } catch { return unknown; }
  const legs = route?.legs;
  if (typeof maxDailyDrivingHours !== 'number' || !Number.isFinite(maxDailyDrivingHours) || maxDailyDrivingHours <= 0 || maxDailyDrivingHours > 24 || !Array.isArray(legs) || legs.length !== normalized.length + 1) return unknown;
  for (const leg of legs) {
    try { record(leg, ['distanceMeters', 'durationSeconds'], 'route leg'); } catch { return unknown; }
    if (!leg || typeof leg !== 'object' || Array.isArray(leg) || typeof leg.distanceMeters !== 'number' || !Number.isFinite(leg.distanceMeters) || leg.distanceMeters < 0 || leg.distanceMeters > Number.MAX_SAFE_INTEGER || typeof leg.durationSeconds !== 'number' || !Number.isFinite(leg.durationSeconds) || leg.durationSeconds < 0 || leg.durationSeconds > Number.MAX_SAFE_INTEGER) return unknown;
  }
  const warnings = new Set(); const days = [];
  let currentDay = null;
  if (departureDate !== undefined && departureDate !== null) {
    try { currentDay = date(departureDate); } catch { warnings.add('date-conflict'); }
  }
  if (!currentDay) warnings.add('schedule-unconfirmed');
  let durationSeconds = 0; let distanceMeters = 0;
  const finishDay = overnightStopId => {
    const withinDailyLimit = durationSeconds <= maxDailyDrivingHours * 3600;
    if (!withinDailyLimit) warnings.add('driving-limit');
    days.push({ day: currentDay, durationSeconds, distanceMeters, overnightStopId, withinDailyLimit });
    durationSeconds = 0; distanceMeters = 0;
  };
  for (let index = 0; index < legs.length; index++) {
    durationSeconds += legs[index].durationSeconds; distanceMeters += legs[index].distanceMeters;
    if (durationSeconds > Number.MAX_SAFE_INTEGER || distanceMeters > Number.MAX_SAFE_INTEGER) return unknown;
    const stop = normalized[index];
    if (!stop) { finishDay(null); continue; }
    if (stop.reservation === 'confirmed' && party !== undefined && party !== null) {
      if (!stop.party) warnings.add('schedule-unconfirmed');
      else if (['adults', 'children', 'rooms'].some(key => stop.party[key] !== party[key])) warnings.add('reservation-party-conflict');
    }
    if (stop.kind === 'stay') {
      finishDay(stop.id);
      if (stop.checkin === null || stop.checkout === null) { warnings.add('schedule-unconfirmed'); currentDay = null; }
      else {
        if (currentDay && stop.checkin !== currentDay) warnings.add('date-conflict');
        if (!currentDay) warnings.add('schedule-unconfirmed');
        currentDay = stop.checkout;
      }
    }
  }
  return { status: 'estimated', days, warnings: ['driving-limit', 'date-conflict', 'reservation-party-conflict', 'schedule-unconfirmed'].filter(warning => warnings.has(warning)) };
}
