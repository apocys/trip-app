/** Fictional, illustrative planning fixtures. Never expose these as live offers. */
export const DEMO_SOURCE = Object.freeze({
  kind: 'demo',
  label: 'Fictional example — no reservation or availability',
  verifiedAt: null,
  url: null,
});

const hotel = (id, name, region, drivingMinute, nightlyCents, quality, amenities, extra = {}) => ({
  id, name, region, drivingMinute, nightlyCents, quality,
  amenities, detourMinutes: 8, parkingCents: 0, taxCentsPerAdult: 180,
  maxGuestsPerRoom: 3, checkInFrom: '15:00', checkInUntil: '22:00',
  phone: null, bookingUrl: null, availability: 'unknown',
  priceStatus: nightlyCents === null ? 'unknown' : 'illustrative-estimate',
  qualityConfidence: 'illustrative', source: DEMO_SOURCE, ...extra,
});

function corridor(id, destination, distanceKm, drivingMinutes, tollCents, clusters) {
  const stays = clusters.flatMap(([region, minute, slug, base]) => [
    hotel(`${slug}-simple`, `The ${region} Roadside — sample`, region, minute, base, 3.8,
      ['parking', 'lateCheckIn'], { detourMinutes: 4 }),
    hotel(`${slug}-garden`, `The ${region} Garden Inn — sample`, region, minute, base + 2100, 4.5,
      ['parking', 'lateCheckIn', 'petFriendly', 'evCharging', 'stepFreeAccess']),
    hotel(`${slug}-village`, `The ${region} Village House — sample`, region, minute, base + 4000, 4.8,
      ['parking', 'petFriendly', 'vegetarianBreakfast'], { detourMinutes: 20, parkingCents: 500 }),
    hotel(`${slug}-unknown`, `The ${region} Unpriced Stay — sample`, region, minute, null, 4.6,
      ['parking', 'evCharging'], { taxCentsPerAdult: null }),
  ]);
  const serviceAreas = [];
  for (let minute = 40, i = 1; minute < drivingMinutes; minute += 40, i += 1) {
    serviceAreas.push({
      id: `${id}-area-${i}`, name: `Sample motorway services ${i}`, region: destination,
      drivingMinute: minute, detourMinutes: 2, quality: 3.8 + (i % 3) * 0.2,
      qualityConfidence: 'illustrative', direction: 'compatible',
      directionDescription: 'Illustrative outbound carriageway; not a real location',
      foodPreferences: i % 2 ? ['coffee', 'sandwiches', 'vegetarian'] : ['coffee', 'sandwiches', 'vegan', 'vegetarian'],
      amenities: ['toilets', 'parking', ...(i % 3 ? ['stepFreeAccess'] : [])],
      fuelTypes: ['petrol', 'diesel', ...(i % 3 === 0 ? ['lpg'] : [])],
      evConnectors: ['ccs2'], evPowerKw: 50, chargingAvailability: 'unknown',
      openingHours: 'Illustrative 24-hour access', phone: null, source: DEMO_SOURCE,
      priceCentsPerUnit: { petrol: 185 + i % 4 * 3, diesel: 175 + i % 4 * 3, ev: 55 + i % 3 * 4 },
    });
  }
  serviceAreas.push({
    ...serviceAreas[1], id: `${id}-area-unknown-direction`, name: 'Sample services — access unconfirmed',
    direction: 'unknown', directionDescription: 'Carriageway and legal access are unconfirmed',
  });
  return { id, origin: 'Paris', destination, distanceKm, drivingMinutes, tollCents,
    geometry: id === 'paris-nice'
      ? [[48.8566, 2.3522], [47.322, 5.0415], [45.764, 4.8357], [44.9334, 4.8924], [43.2965, 5.3698], [43.7102, 7.262]]
      : [[48.8566, 2.3522], [47.322, 5.0415], [45.764, 4.8357], [43.6108, 3.8767], [42.6887, 2.8948], [41.3874, 2.1686]],
    stays, serviceAreas, source: DEMO_SOURCE };
}

export const CORRIDORS = Object.freeze({
  'paris-barcelona': corridor('paris-barcelona', 'Barcelona', 1040, 660, 9400,
    [['Burgundy', 175, 'bcn-burgundy', 6600], ['Lyon', 315, 'bcn-lyon', 7700],
      ['Montpellier', 490, 'bcn-montpellier', 7800], ['Perpignan', 570, 'bcn-perpignan', 7200]]),
  'paris-nice': corridor('paris-nice', 'Nice', 935, 600, 8700,
    [['Burgundy', 175, 'nice-burgundy', 6600], ['Lyon', 310, 'nice-lyon', 7700],
      ['Valence', 370, 'nice-valence', 7100], ['Provence', 510, 'nice-provence', 8800]]),
});
