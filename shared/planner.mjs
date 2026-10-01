import { CORRIDORS, DEMO_SOURCE } from './demo-data.mjs';

export class RequestError extends Error {
  constructor(message, fields = [], code = 'INVALID_REQUEST') {
    super(message);
    this.name = 'RequestError';
    this.code = code;
    this.fields = fields;
  }
}

const ALLOWED_FOOD = ['vegetarian', 'vegan', 'halal', 'glutenFree', 'coffee', 'sandwiches', 'localFood'];
const ALLOWED_AMENITIES = ['parking', 'lateCheckIn', 'petFriendly', 'evCharging', 'stepFreeAccess', 'vegetarianBreakfast'];
const ALLOWED_AREA_AMENITIES = ['toilets', 'parking', 'stepFreeAccess', 'playground', 'picnic'];
const number = (value, fallback, min, max, path, integer = false) => {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new RequestError(`Check ${path}.`, [path]);
  }
  return value;
};
const bool = (value, fallback, path) => {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') throw new RequestError(`Check ${path}.`, [path]);
  return value;
};
const object = (value, path) => {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new RequestError(`Check ${path}.`, [path]);
  return value;
};
function choices(value, allowed, path) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 12 || value.some(item => typeof item !== 'string' || !allowed.includes(item))) {
    throw new RequestError(`Unsupported value in ${path}.`, [path]);
  }
  return [...new Set(value)];
}
const cents = (value, fallback, path) => value === null ? null : number(value, fallback, 0, 10000000, path, true);
const isCalendarDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(`${value}T12:00:00Z`))
  && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;

export function isValidPhone(phone) {
  return typeof phone === 'string' && /^\+[1-9]\d{6,14}$/.test(phone);
}

/** A contact is callable only when the number and its verification source exist. */
export function reservationContact(place) {
  const source = place?.phoneSource;
  if (!isValidPhone(place?.phone) || !source || !/^\d{4}-\d{2}-\d{2}$/.test(source.verifiedAt || '')) return null;
  try {
    const url = new URL(source.url);
    const date = new Date(`${source.verifiedAt}T12:00:00Z`);
    if (url.protocol !== 'https:' || url.username || url.password || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== source.verifiedAt) return null;
  } catch { return null; }
  return { phone: place.phone, href: `tel:${place.phone}`, source,
    purpose: place.phonePurpose ?? 'Venue contact — purpose not specified' };
}

export function normalizeRequest(input, today = new Date().toISOString().slice(0, 10)) {
  input = object(input, 'request');
  if (input.origin !== undefined && typeof input.origin !== 'string') throw new RequestError('Choose a supported departure city.', ['origin']);
  if (input.destination !== undefined && typeof input.destination !== 'string') throw new RequestError('Choose a supported destination.', ['destination']);
  const routeId = input.routeId ?? (input.origin?.toLowerCase() === 'paris'
    ? `paris-${String(input.destination).toLowerCase()}` : 'paris-barcelona');
  if (typeof routeId !== 'string' || !Object.hasOwn(CORRIDORS, routeId)) {
    throw new RequestError('Choose one of the supported example corridors.', ['routeId'], 'UNSUPPORTED_CORRIDOR');
  }
  if (input.origin !== undefined && (typeof input.origin !== 'string' || input.origin.toLowerCase() !== 'paris')) {
    throw new RequestError('These examples start in Paris.', ['origin'], 'UNSUPPORTED_CORRIDOR');
  }
  if (input.destination !== undefined && (typeof input.destination !== 'string' || input.destination.toLowerCase() !== CORRIDORS[routeId].destination.toLowerCase())) {
    throw new RequestError('Destination and corridor do not match.', ['destination'], 'UNSUPPORTED_CORRIDOR');
  }
  const departureDate = input.departureDate ?? today;
  if (!isCalendarDate(departureDate)) {
    throw new RequestError('Choose a valid departure date.', ['departureDate']);
  }
  const departureTime = input.departureTime ?? '08:00';
  if (typeof departureTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(departureTime)) {
    throw new RequestError('Choose a valid departure time.', ['departureTime']);
  }
  const party = object(input.party, 'party');
  const vehicle = object(input.vehicle, 'vehicle');
  const prefs = object(input.preferences, 'preferences');
  const kind = vehicle.kind ?? 'petrol';
  if (!['petrol', 'diesel', 'ev'].includes(kind)) throw new RequestError('Choose petrol, diesel, or electric.', ['vehicle.kind']);
  if (vehicle.connector !== undefined && !['ccs2', 'type2', 'chademo'].includes(vehicle.connector)) throw new RequestError('Unsupported EV connector.', ['vehicle.connector']);
  if (prefs.fuelType !== undefined && !['petrol', 'diesel', 'lpg', 'ev'].includes(prefs.fuelType)) throw new RequestError('Unsupported fuel type.', ['preferences.fuelType']);
  const adults = number(party.adults, 2, 1, 12, 'party.adults', true);
  const children = number(party.children, 0, 0, 12, 'party.children', true);
  const rooms = number(party.rooms, 1, 1, 12, 'party.rooms', true);
  if (rooms > adults) throw new RequestError('Each room needs at least one adult in this example model.', ['party.rooms']);
  const selected = input.selectedStays ?? [];
  if (!Array.isArray(selected) || selected.length > 3) throw new RequestError('Choose at most three overnight stops.', ['selectedStays']);
  const selectedStays = selected.map((value, i) => {
    const item = object(value, `selectedStays.${i}`);
    const day = number(item.day, undefined, 1, 3, `selectedStays.${i}.day`, true);
    if (day === undefined || typeof item.stayId !== 'string' || !CORRIDORS[routeId].stays.some(stay => stay.id === item.stayId)) {
      throw new RequestError('A selected stay does not belong to this example corridor.', [`selectedStays.${i}`]);
    }
    if (item.bookingDate !== undefined && !isCalendarDate(item.bookingDate)) throw new RequestError('Check the booked stay date.', [`selectedStays.${i}.bookingDate`]);
    return { day, stayId: item.stayId, booked: bool(item.booked, false, `selectedStays.${i}.booked`),
      ...(item.bookingDate === undefined ? {} : { bookingDate: item.bookingDate }),
      ...(item.bookingRooms === undefined ? {} : { bookingRooms: number(item.bookingRooms, undefined, 1, 12, `selectedStays.${i}.bookingRooms`, true) }),
      ...(item.bookingGuests === undefined ? {} : { bookingGuests: number(item.bookingGuests, undefined, 1, 24, `selectedStays.${i}.bookingGuests`, true) }),
    };
  });
  if (new Set(selectedStays.map(stay => stay.day)).size !== selectedStays.length) throw new RequestError('Choose one stay per overnight stop.', ['selectedStays']);
  if (input.dataMode !== undefined && input.dataMode !== 'demo') throw new RequestError('Live itinerary planning is not connected yet.', ['dataMode'], 'LIVE_DATA_UNAVAILABLE');
  return {
    routeId, origin: 'Paris', destination: CORRIDORS[routeId].destination,
    departureDate, departureTime, dataMode: 'demo',
    party: { adults, children, rooms },
    vehicle: {
      kind, consumptionPer100: number(vehicle.consumptionPer100, kind === 'ev' ? 18 : 6.5, 2, 50, 'vehicle.consumptionPer100'),
      fuelPriceCentsPerUnit: cents(vehicle.fuelPriceCentsPerUnit, kind === 'ev' ? 58 : kind === 'diesel' ? 178 : 190, 'vehicle.fuelPriceCentsPerUnit'),
      startingEnergyPercent: number(vehicle.startingEnergyPercent, 80, 10, 100, 'vehicle.startingEnergyPercent'),
      capacity: number(vehicle.capacity, kind === 'ev' ? 64 : 55, 10, 150, 'vehicle.capacity'),
      arrivalReservePercent: number(vehicle.arrivalReservePercent, 10, 5, 40, 'vehicle.arrivalReservePercent'),
      connector: vehicle.connector ?? 'ccs2',
    },
    preferences: {
      maxDailyDrivingHours: number(prefs.maxDailyDrivingHours, 6, 1, 14, 'preferences.maxDailyDrivingHours'),
      maxContinuousDrivingMinutes: number(prefs.maxContinuousDrivingMinutes, 120, 30, 240, 'preferences.maxContinuousDrivingMinutes'),
      overnightBudgetCents: cents(prefs.overnightBudgetCents, 18000, 'preferences.overnightBudgetCents'),
      totalBudgetCents: cents(prefs.totalBudgetCents, null, 'preferences.totalBudgetCents'),
      maxOvernightStops: number(prefs.maxOvernightStops, 3, 0, 3, 'preferences.maxOvernightStops', true),
      foodPreferences: choices(prefs.foodPreferences, ALLOWED_FOOD, 'preferences.foodPreferences'),
      requiredAmenities: choices(prefs.requiredAmenities, ALLOWED_AMENITIES, 'preferences.requiredAmenities'),
      serviceAreaAmenities: choices(prefs.serviceAreaAmenities, ALLOWED_AREA_AMENITIES, 'preferences.serviceAreaAmenities'),
      fuelType: prefs.fuelType ?? kind,
      requireEvCharging: bool(prefs.requireEvCharging, kind === 'ev', 'preferences.requireEvCharging'),
      avoidNightDriving: bool(prefs.avoidNightDriving, false, 'preferences.avoidNightDriving'),
    }, selectedStays,
  };
}

/** Strict filters retain an explanation for excluded/unknown-access places. */
export function filterServiceAreas(areas, preferences = {}, vehicle = {}) {
  const options = []; const excluded = [];
  for (const area of areas) {
    const reasons = [];
    if (area.direction !== 'compatible') reasons.push(area.direction === 'opposite' ? 'Opposite carriageway' : 'Legal access and travel direction are unconfirmed');
    for (const food of preferences.foodPreferences ?? []) {
      if (!(area.foodPreferences ?? []).includes(food)) reasons.push(`No confirmed ${food} option`);
    }
    for (const amenity of preferences.serviceAreaAmenities ?? []) {
      if (!(area.amenities ?? []).includes(amenity)) reasons.push(`No confirmed ${amenity}`);
    }
    const fuelType = preferences.fuelType ?? vehicle.kind;
    if (fuelType && fuelType !== 'ev' && !(area.fuelTypes ?? []).includes(fuelType)) reasons.push(`No confirmed ${fuelType} supply`);
    if (preferences.requireEvCharging || vehicle.kind === 'ev') {
      if (!(area.evConnectors ?? []).includes(vehicle.connector ?? 'ccs2')) reasons.push('No confirmed compatible EV connector');
    }
    const record = { ...area, contact: reservationContact(area), safelyReachable: area.direction === 'compatible', matchReasons: reasons };
    (reasons.length ? excluded : options).push(record);
  }
  options.sort((a, b) => b.quality - a.quality || a.drivingMinute - b.drivingMinute);
  return { options, excluded, status: options.length ? 'ready' : 'no-match' };
}

const addDays = (date, days) => {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const clockMinutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
const formatTime = value => `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const moneyTotal = components => {
  const unknownComponents = components.filter(c => c.amountCents === null).map(c => c.label);
  const knownCents = components.reduce((sum, c) => sum + (c.amountCents ?? 0), 0);
  return { knownCents, estimatedCents: unknownComponents.length ? null : knownCents,
    unknownComponents, complete: !unknownComponents.length, priceStatus: 'illustrative-estimate' };
};

function stayCost(stay, request) {
  const roomAmount = stay.nightlyCents === null ? null : stay.nightlyCents * request.party.rooms;
  const taxAmount = stay.taxCentsPerAdult === null ? null : stay.taxCentsPerAdult * request.party.adults;
  return moneyTotal([
    { label: 'Accommodation', amountCents: roomAmount },
    { label: 'Tourist taxes', amountCents: taxAmount },
    { label: 'Overnight parking', amountCents: stay.parkingCents },
  ]);
}

function stayOptions(route, request) {
  return route.stays.map(stay => {
    const totalCost = stayCost(stay, request); const reasons = [];
    if (request.party.adults + request.party.children > stay.maxGuestsPerRoom * request.party.rooms) reasons.push('Requested party does not fit the selected room count');
    for (const amenity of request.preferences.requiredAmenities) if (!stay.amenities.includes(amenity)) reasons.push(`No confirmed ${amenity}`);
    if (request.preferences.overnightBudgetCents !== null) {
      if (!totalCost.complete) reasons.push('Price is unconfirmed; cannot verify the nightly budget');
      else if (totalCost.knownCents > request.preferences.overnightBudgetCents) reasons.push('Above the nightly budget for all requested rooms');
    }
    // Unknown stay prices are not an optimization candidate, even without a ceiling.
    if (!totalCost.complete && !reasons.some(reason => reason.includes('Price'))) reasons.push('Confirm the complete stay price before comparison');
    return { ...stay, totalCost, date: null, rooms: request.party.rooms, contact: reservationContact(stay),
      eligible: !reasons.length, ineligibleReasons: reasons,
      confirmationNeeded: ['Availability', 'Final price', ...(request.party.children ? ['Child ages and room configuration'] : [])],
    };
  });
}

function enumerateStops(options, maxNights, selected) {
  const sequences = [[]];
  function visit(sequence, after) {
    if (sequence.length === maxNights) return;
    const forced = selected.find(item => item.day === sequence.length + 1);
    for (const option of options) {
      if (option.drivingMinute <= after || (forced && forced.stayId !== option.id)) continue;
      const next = [...sequence, option];
      sequences.push(next);
      visit(next, option.drivingMinute);
    }
  }
  visit([], -1);
  return sequences.filter(sequence => selected.every(item => sequence[item.day - 1]?.id === item.stayId));
}

function makePlan(route, request, stays) {
  const { vehicle, preferences } = request;
  const capacity = vehicle.capacity;
  const reserve = capacity * vehicle.arrivalReservePercent / 100;
  let energy = capacity * vehicle.startingEnergyPercent / 100;
  if (energy <= reserve) return null;
  const kmPerMinute = route.distanceKm / route.drivingMinutes;
  const energyPerMinute = kmPerMinute * vehicle.consumptionPer100 / 100;
  const eligibleAreas = route.serviceAreas.filter(area => area.direction === 'compatible'
    && (vehicle.kind === 'ev' ? area.evConnectors.includes(vehicle.connector) : area.fuelTypes.includes(vehicle.kind))
    && preferences.serviceAreaAmenities.every(amenity => area.amenities.includes(amenity)));
  const days = []; let startMinute = 0; let previousStay = null; let totalDistanceKm = 0;
  for (let dayIndex = 0; dayIndex <= stays.length; dayIndex += 1) {
    const stay = stays[dayIndex];
    const selected = request.selectedStays.find(item => item.day === dayIndex + 1);
    if (selected?.booked && (
      (selected.bookingDate !== undefined && selected.bookingDate !== addDays(request.departureDate, dayIndex))
      || (selected.bookingRooms !== undefined && selected.bookingRooms !== request.party.rooms)
      || (selected.bookingGuests !== undefined && selected.bookingGuests !== request.party.adults + request.party.children)
    )) return null;
    const endMinute = stay?.drivingMinute ?? route.drivingMinutes;
    const initialDetour = previousStay ? previousStay.detourMinutes / 2 : 0;
    const finalDetour = stay ? stay.detourMinutes / 2 : 0;
    let position = startMinute; let continuous = initialDetour;
    let drivingMinutes = endMinute - startMinute + initialDetour + finalDetour;
    let breakMinutes = 0; const stops = [];
    energy -= initialDetour * energyPerMinute;
    while (endMinute - position + finalDetour + continuous > preferences.maxContinuousDrivingMinutes
      || (endMinute - position + finalDetour) * energyPerMinute > energy - reserve) {
      const area = eligibleAreas.filter(candidate => candidate.drivingMinute > position && candidate.drivingMinute < endMinute
        && candidate.drivingMinute - position + candidate.detourMinutes / 2 + continuous <= preferences.maxContinuousDrivingMinutes
        && (candidate.drivingMinute - position + candidate.detourMinutes / 2) * energyPerMinute <= energy - reserve).at(-1);
      if (!area) return null;
      const drive = area.drivingMinute - position;
      energy -= (drive + area.detourMinutes / 2) * energyPerMinute;
      const targetEnergy = capacity * (vehicle.kind === 'ev' ? 0.8 : 0.95);
      const energyAdded = Math.max(0, targetEnergy - energy);
      const duration = vehicle.kind === 'ev' ? Math.max(15, Math.ceil(energyAdded / Math.min(area.evPowerKw, 50) * 60)) : 15;
      stops.push({ ...area, type: vehicle.kind === 'ev' ? 'charge-and-break' : 'fuel-and-break',
        purpose: ['rest', 'energy'], foodMatch: preferences.foodPreferences.every(food => area.foodPreferences.includes(food)),
        foodNotice: 'This is a rest/energy stop, not a confirmed meal plan. No allergy or halal suitability is inferred.',
        durationMinutes: duration, energyAdded: Math.round(energyAdded * 100) / 100,
        energyUnit: vehicle.kind === 'ev' ? 'kWh' : 'litres',
        chargingStatus: vehicle.kind === 'ev' ? 'Illustrative calculation; live connector availability unknown' : null,
        contact: reservationContact(area), safelyReachable: true });
      energy += energyAdded;
      // The exit occurs after the break, so it belongs to the next continuous-driving segment.
      energy -= area.detourMinutes / 2 * energyPerMinute;
      position = area.drivingMinute; continuous = area.detourMinutes / 2;
      drivingMinutes += area.detourMinutes; breakMinutes += duration;
    }
    energy -= (endMinute - position + finalDetour) * energyPerMinute;
    if (energy < reserve - 0.00001 || drivingMinutes > preferences.maxDailyDrivingHours * 60) return null;
    totalDistanceKm += drivingMinutes * kmPerMinute;
    const startTime = dayIndex === 0 ? clockMinutes(request.departureTime) : 8 * 60;
    let elapsedMinutes = Math.ceil(drivingMinutes + breakMinutes);
    const arrivalMinute = startTime + elapsedMinutes;
    if (preferences.avoidNightDriving && (startTime < 6 * 60 || arrivalMinute > 20 * 60)) return null;
    if (stay && arrivalMinute > clockMinutes(stay.checkInUntil)) return null;
    const checkInWaitMinutes = stay ? Math.max(0, clockMinutes(stay.checkInFrom) - arrivalMinute) : 0;
    days.push({ day: dayIndex + 1, date: addDays(request.departureDate, dayIndex),
      from: previousStay?.region ?? route.origin, to: stay?.region ?? route.destination,
      departureTime: formatTime(startTime), arrivalTime: formatTime(arrivalMinute),
      arrivalDate: addDays(request.departureDate, dayIndex + Math.floor(arrivalMinute / 1440)),
      drivingMinutes: Math.ceil(drivingMinutes), elapsedMinutes, breakMinutes,
      distanceKm: Math.round(drivingMinutes * kmPerMinute),
      routeStartMinute: startMinute, routeEndMinute: endMinute,
      stops, overnight: stay ? { ...stay, date: addDays(request.departureDate, dayIndex),
        totalCost: stayCost(stay, request), rooms: request.party.rooms, contact: reservationContact(stay),
        booked: selected?.booked ?? false, checkInWaitMinutes,
        ...(selected?.booked ? { bookingDate: selected.bookingDate ?? null, bookingRooms: selected.bookingRooms ?? null, bookingGuests: selected.bookingGuests ?? null } : {}) } : null,
      arrivalEnergyPercent: Math.round(energy / capacity * 100),
      maxContinuousDrivingMinutes: preferences.maxContinuousDrivingMinutes,
    });
    if (stay?.amenities.includes('evCharging') && vehicle.kind === 'ev') {
      // The demo charging amenity is an illustrative assumption, not guaranteed availability.
      energy = Math.max(energy, capacity * 0.8);
    }
    previousStay = stay; startMinute = endMinute;
  }
  const distanceKm = Math.round(totalDistanceKm);
  const consumption = totalDistanceKm * vehicle.consumptionPer100 / 100;
  const energyCents = vehicle.fuelPriceCentsPerUnit === null ? null : Math.round(consumption * vehicle.fuelPriceCentsPerUnit);
  const costs = [
    { key: 'energy', label: vehicle.kind === 'ev' ? 'Electricity consumed' : 'Fuel consumed', amountCents: energyCents, status: energyCents === null ? 'unknown' : 'illustrative-estimate' },
    { key: 'tolls', label: 'Tolls', amountCents: route.tollCents, status: 'illustrative-estimate' },
    { key: 'accommodation', label: `Accommodation · ${request.party.rooms} room${request.party.rooms === 1 ? '' : 's'}`,
      amountCents: stays.reduce((sum, stay) => sum + stay.nightlyCents * request.party.rooms, 0), status: 'illustrative-estimate' },
    { key: 'touristTaxes', label: 'Tourist taxes', amountCents: stays.reduce((sum, stay) => sum + stay.taxCentsPerAdult * request.party.adults, 0), status: 'illustrative-estimate' },
    { key: 'parking', label: 'Overnight parking', amountCents: stays.reduce((sum, stay) => sum + stay.parkingCents, 0), status: 'illustrative-estimate' },
  ];
  // EV rates are blended estimates; unconfirmed session/idle fees must remain visible.
  if (vehicle.kind === 'ev') costs.push({ key: 'chargingFees', label: 'Charging session / idle fees', amountCents: null, status: 'unknown' });
  const totalCost = moneyTotal(costs);
  if (preferences.totalBudgetCents !== null && (!totalCost.complete || totalCost.knownCents > preferences.totalBudgetCents)) return null;
  const drivingMinutes = days.reduce((sum, day) => sum + day.drivingMinutes, 0);
  const elapsedMinutes = days.reduce((sum, day) => sum + day.elapsedMinutes, 0);
  const totalJourneyMinutes = (days.length - 1) * 1440 + 8 * 60 + days.at(-1).elapsedMinutes - clockMinutes(request.departureTime);
  const qualityScore = stays.length ? Math.round(stays.reduce((sum, stay) => sum + stay.quality, 0) / stays.length * 10) / 10 : null;
  return { id: stays.length ? `plan-${stays.map(stay => stay.id).join('--')}` : `plan-${route.id}-direct`,
    label: '', recommended: false, days, overnightCount: stays.length, totalCost, costBreakdown: costs,
    distanceKm, drivingMinutes, elapsedMinutes, additionalMinutes: drivingMinutes - route.drivingMinutes,
    totalJourneyMinutes: days.length === 1 ? elapsedMinutes : totalJourneyMinutes,
    qualityScore, qualityConfidence: 'illustrative', energyConsumed: Math.round(consumption * 100) / 100,
    energyUnit: vehicle.kind === 'ev' ? 'kWh' : 'litres',
    costBasis: 'Energy consumed, not the amount paid at the pump; meals and destination parking excluded',
    explanation: '', source: DEMO_SOURCE,
    nightlyBudgetVerified: stays.every(stay => preferences.overnightBudgetCents === null || stayCost(stay, request).knownCents <= preferences.overnightBudgetCents),
  };
}

function choosePlans(candidates, route) {
  if (!candidates.length) return [];
  const cost = plan => plan.totalCost.complete ? plan.totalCost.knownCents : Number.POSITIVE_INFINITY;
  const rank = plan => (plan.totalCost.complete ? plan.totalCost.knownCents : plan.totalCost.knownCents + 25000)
    + plan.additionalMinutes * 50 + plan.overnightCount * 1200
    + (5 - (plan.qualityScore ?? 3.8)) * 3500
    + Math.max(...plan.days.map(day => day.drivingMinutes)) * 20;
  const byCost = (a, b) => cost(a) - cost(b) || a.totalCost.knownCents - b.totalCost.knownCents || a.drivingMinutes - b.drivingMinutes;
  const byBalance = (a, b) => rank(a) - rank(b);
  const lowestCost = [...candidates].sort(byCost)[0];
  const bestBalance = [...candidates].sort(byBalance)[0];
  const lowestCostLabel = candidates.some(plan => plan.totalCost.complete) ? 'Lowest known cost' : 'Lower known subtotal';
  const chosen = [];
  const add = (sorter, label, recommended = false) => {
    const value = [...candidates].sort(sorter).find(plan => !chosen.some(existing => existing.id === plan.id));
    if (!value) return;
    chosen.push({ ...value, label, recommended,
      explanation: `${value.overnightCount ? `${value.overnightCount} overnight stop${value.overnightCount === 1 ? '' : 's'}; ` : ''}daily driving stays within your limit. ${label === 'Experience' ? 'Prioritizes illustrative stay quality, with the detour included.' : label === 'Lowest known cost' ? 'Lowest complete illustrative cost among the feasible candidates.' : label === 'Lower known subtotal' ? 'Lowest known subtotal; unconfirmed charges remain unknown.' : 'Balances illustrative cost, driving load, detour, and stay quality.'}` });
  };
  if (lowestCost.id === bestBalance.id) {
    add(byCost, lowestCostLabel, true);
    add(byBalance, 'Balanced');
  } else {
    add(byBalance, 'Balanced', true);
    add(byCost, lowestCostLabel);
  }
  add((a, b) => (b.qualityScore ?? 0) - (a.qualityScore ?? 0) || a.overnightCount - b.overnightCount || a.drivingMinutes - b.drivingMinutes, 'Experience');
  // Return more than one option whenever genuinely feasible; never invent an alternative.
  return chosen.sort((a, b) => Number(b.recommended) - Number(a.recommended));
}

export function planTrip(input, options = {}) {
  const request = normalizeRequest(input, options.today);
  const route = CORRIDORS[request.routeId];
  const stays = stayOptions(route, request);
  const sequences = enumerateStops(stays.filter(stay => stay.eligible), request.preferences.maxOvernightStops, request.selectedStays);
  const candidates = sequences.map(sequence => makePlan(route, request, sequence)).filter(Boolean);
  const plans = choosePlans(candidates, route);
  const services = filterServiceAreas(route.serviceAreas, request.preferences, request.vehicle);
  const warnings = [
    'Example corridors, stays, service areas, prices, and ratings are fictional. No booking or live availability is supplied.',
    'Traffic, weather, gradients, actual charging curves, and hotel child tariffs are not modeled.',
    'Food preferences filter the services directory; route breaks may be rest or energy stops without that food option.',
    'Meals, destination parking, and depreciation are outside the comparison. Unconfirmed charges are shown as unknown.',
  ];
  if (request.vehicle.kind === 'ev') warnings.push('EV planning assumes sample connectors work and sample hotel charging is available. Session/idle fees are unknown; charging times are illustrative.');
  if (request.preferences.avoidNightDriving) warnings.push('No-night-driving uses a fixed 06:00–20:00 demo driving window; actual daylight is not modeled.');
  if (request.selectedStays.some(stay => stay.booked)) warnings.push('Booked stays are fixed constraints; this app cannot cancel or modify a reservation.');
  if (request.selectedStays.some(stay => stay.booked && (stay.bookingDate === undefined || stay.bookingRooms === undefined || stay.bookingGuests === undefined))) warnings.push('Some fixed stays lack booking date, room, or guest metadata. Only supplied reservation fields are locked; confirm the other details separately.');
  if (!services.options.length) warnings.push('No motorway services match every selected filter; preferences have not been relaxed.');
  if (plans.length && plans.length < 3) warnings.push(`Only ${plans.length} distinct feasible itinerary option${plans.length === 1 ? '' : 's'} match all hard constraints.`);
  return { schemaVersion: 1, status: plans.length ? 'ready' : 'infeasible', dataMode: 'demo',
    disclosure: 'Fictional planning demo. Estimates only; no live prices, availability, reservations, or turn-by-turn guidance.',
    request, route: { id: route.id, origin: route.origin, destination: route.destination,
      distanceKm: route.distanceKm, drivingMinutes: route.drivingMinutes, geometry: route.geometry,
      geometryStatus: 'illustrative', source: route.source },
    plans, recommendedPlanId: plans.find(plan => plan.recommended)?.id ?? null,
    candidateCount: candidates.length, stayOptions: stays, serviceAreas: services.options,
    excludedServiceAreas: services.excluded, serviceAreaStatus: services.status, warnings,
    infeasibleReasons: plans.length ? [] : [
      'No candidate in the sample corridor meets every driving, energy, stay, check-in, and budget constraint.',
      ...(request.selectedStays.length ? ['Selected or booked stays remain fixed; no replacement was made.'] : []),
      ...(request.selectedStays.some(stay => stay.booked) ? ['Booking dates, room counts, and guest counts must match the supplied reservation metadata.'] : []),
      'Adjust your constraints deliberately or choose another supported corridor. Unknown prices cannot prove a budget fit.',
    ],
    model: { kind: 'bounded-preset-enumeration', optimality: 'Best of the evaluated sample candidates only',
      moneyPrecision: 'Integer cents for inputs; travel costs remain estimates',
      evaluatedCandidates: candidates.length, maxOvernightStops: 3 },
  };
}
