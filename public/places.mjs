/** Verified directory facts, not live offers or a routing graph. */
const PARKING_LISTED = new Set(['listed-by-property', 'garage-parking-service-listed', 'private-parking-and-garage']);
const CHARGING_LISTED = new Set(['listed', 'listed-by-property', 'two-chargers-listed']);
const AREA_SOURCE_HOSTS = new Set([
  'voyage.aprr.fr', 'www.vinci-autoroutes.com', 'www.autogrill.fr',
  'www.aires-autoroute-areas.com', 'app-ulys-v2-lin-prod-va.azurewebsites.net',
  'app-fondation-prod-va-front.azurewebsites.net',
]);
const OUTBOUND_DIRECTION = {
  A6: 'paris-lyon',
  A7: 'lyon-marseille',
  A9: 'orange-spain/leperthus',
};
const KNOWN_ROUTES = new Set(['paris-barcelona', 'paris-nice']);
const FEATURE_NAMES = { toilets: 'toilets', playground: 'play-area', picnic: 'picnic-tables' };
const list = value => Array.isArray(value) ? value : [];

function httpsUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url : null;
  } catch { return null; }
}

function validDate(value) {
  if (typeof value !== 'string' || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Expose only a verified public contact; this does not reserve a room or charger. */
export function getReservationContact(place) {
  const source = place?.phoneSource;
  const phone = place?.phone;
  if (typeof phone !== 'string' || phone.trim() !== phone || !/^\+[1-9]\d{6,14}$/.test(phone)
    || !httpsUrl(source?.url) || !validDate(source?.verifiedAt)) return null;
  return { phone, href: `tel:${phone}`, purpose: place.phonePurpose ?? null, source: { ...source } };
}

function hasEvidence(place) {
  return validDate(place.checkedDate) && list(place.sources).some(source => httpsUrl(source));
}

function hasListedDirection(area) {
  const direction = typeof area.direction === 'string'
    ? area.direction.normalize('NFKC').replace(/[→➜]/g, '-').replace(/\s/g, '').toLowerCase() : '';
  return direction === OUTBOUND_DIRECTION[area.motorway] && list(area.sources).some(source => {
    const url = httpsUrl(source);
    return url && AREA_SOURCE_HOSTS.has(url.hostname);
  });
}

function confirmedAmenity(place, amenity) {
  if (!hasEvidence(place)) return false;
  if (amenity === 'parking') return PARKING_LISTED.has(place.parking?.status);
  if (amenity === 'petFriendly') return place.petFriendly?.status === 'confirmed';
  if (amenity === 'stepFreeAccess') return place.accessible?.status === 'confirmed-step-free';
  if (amenity === 'evCharging') return CHARGING_LISTED.has(place.evCharging?.status);
  if (Object.hasOwn(FEATURE_NAMES, amenity)) return list(place.features).includes(FEATURE_NAMES[amenity]);
  // Reception hours, outlet names and broad accessibility claims do not confirm specific needs.
  return false;
}

function amenityReason(place, amenity) {
  if (amenity === 'stepFreeAccess' && place.accessible?.status === 'not-adapted') {
    return 'Property says its rooms are not adapted for guests with reduced mobility';
  }
  return `No confirmed ${amenity}; unknown information does not satisfy a required amenity`;
}

function record(place, routeId, preferences, vehicle, isArea, directoryMode=false) {
  const matchReasons = [];
  const notices = [];
  if (!directoryMode && (!KNOWN_ROUTES.has(routeId) || !list(place.routeIds).includes(routeId))) {
    matchReasons.push('Not listed for this supported outbound corridor');
  }
  if (!hasEvidence(place)) matchReasons.push('No dated published source confirms this directory record');
  const listedDirection = isArea && hasEvidence(place) && hasListedDirection(place);
  if (isArea && !listedDirection) matchReasons.push('Listed travel direction and official operator evidence are unconfirmed');
  if (listedDirection) notices.push('Listed direction, routing access still unverified; do not treat this as a navigable stop');

  const amenities = list(isArea ? preferences.serviceAreaAmenities : preferences.requiredAmenities);
  for (const amenity of new Set(amenities)) {
    if (!confirmedAmenity(place, amenity)) matchReasons.push(amenityReason(place, amenity));
  }
  for (const food of new Set(list(preferences.foodPreferences))) {
    if (!hasEvidence(place) || !list(place.confirmedFoodPreferences).includes(food)) {
      matchReasons.push(`No confirmed ${food} option; outlet names do not confirm menu or dietary suitability`);
    }
  }

  const chargingListed = hasEvidence(place) && CHARGING_LISTED.has(place.evCharging?.status);
  const chargingRequired = preferences.requireEvCharging === true || amenities.includes('evCharging')
    || (isArea && vehicle.kind === 'ev');
  if (chargingRequired && !chargingListed) matchReasons.push('No confirmed listed EV charger');
  if (chargingListed) notices.push('EV charger listed; compatibility, availability and price need confirmation');
  if (isArea && chargingRequired && vehicle.connector
    && !list(place.evCharging?.connectors).includes(vehicle.connector)) {
    matchReasons.push(`No confirmed compatible ${vehicle.connector} connector`);
  }
  if (isArea && preferences.fuelType && preferences.fuelType !== 'ev') {
    const confirmedFuel = preferences.fuelType === 'lpg' && place.fuel?.gplListed === true
      || list(place.fuel?.types).includes(preferences.fuelType);
    if (!confirmedFuel) matchReasons.push(`No confirmed ${preferences.fuelType} supply; fuel brand does not establish fuel grade`);
  }
  if (!isArea) notices.push('Room price, availability and check-in conditions need confirmation; calling does not create a reservation');
  if (place.parking?.reservationRequired) notices.push('Parking requires a reservation');
  if (place.evCharging?.reservationRequired) notices.push('The property requires a charger reservation');

  return {
    ...place,
    contact: getReservationContact(place),
    matchReasons: [...new Set(matchReasons)],
    notices,
    accessStatus: isArea ? (listedDirection ? 'listed-direction-routing-unverified' : 'unknown') : 'routing-unverified',
    chargingStatus: chargingListed ? 'needs-confirmation' : 'unknown',
  };
}

/** Strictly filter published directory facts without estimating prices, ratings or reachability. */
export function filterCuratedPlaces(data, request = {}) {
  const preferences = request.preferences ?? request;
  const vehicle = request.vehicle ?? {};
  const result = { stays: [], areas: [], excludedStays: [], excludedAreas: [] };
  /** @type {Array<[string, keyof typeof result, keyof typeof result, boolean]>} */
  const groups = [
    ['overnightProperties', 'stays', 'excludedStays', false],
    ['motorwayAreas', 'areas', 'excludedAreas', true],
  ];
  for (const [source, included, excluded, isArea] of groups) {
    for (const place of list(data?.[source])) {
      const item = record(place, request.routeId, preferences, vehicle, isArea, request.directoryMode === true);
      result[item.matchReasons.length ? excluded : included].push(item);
    }
  }
  return result;
}
