import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { filterCuratedPlaces, getReservationContact } from '../public/places.mjs';

const data = JSON.parse(await readFile(new URL('../public/data/places.json', import.meta.url), 'utf8'));
const request = preferences => ({ routeId: 'paris-barcelona', preferences });

test('real seed records preserve unknown prices, ratings and availability', () => {
  assert.equal(data.checkedDate, '2026-10-01');
  assert.equal(data.overnightProperties.length, 4);
  assert.equal(data.motorwayAreas.length, 4);
  const places = [...data.overnightProperties, ...data.motorwayAreas];
  assert.equal(new Set(places.map(place => place.id)).size, places.length);
  for (const place of places) {
    assert.equal(place.checkedDate, data.checkedDate);
    assert.equal(place.rating, null);
    assert.ok(place.sources.length);
    assert.ok(place.routeIds.every(id => ['paris-barcelona', 'paris-nice'].includes(id)));
    if (place.phone) {
      assert.ok(place.sources.includes(place.phoneSource.url));
      assert.ok(getReservationContact(place));
    }
    if (place.evCharging.availability) assert.equal(place.evCharging.availability, 'unknown');
    assert.equal(place.evCharging.connectors ?? null, null);
    if (place.roomAvailability) {
      assert.equal(place.roomAvailability, 'unknown');
      assert.equal(place.roomPrice, null);
      assert.equal(place.checkInWindow, null);
    }
    if (place.fuel) assert.equal(place.fuel.prices, null);
  }
  assert.deepEqual(data.overnightProperties.map(place => place.phone), [
    '+33380259798', '+33475440186', '+33467075161', '+33468321941',
  ]);
  assert.equal(data.motorwayAreas.find(place => place.id === 'aire-ambrussum-nord').phone, null);
});

test('phone actions require E.164 and a valid dated HTTPS source', () => {
  const hotel = data.overnightProperties[0];
  const contact = getReservationContact(hotel);
  assert.equal(contact.href, 'tel:+33380259798');
  assert.equal(contact.purpose, 'hotel reservations');
  assert.deepEqual(contact.source, hotel.phoneSource);
  for (const phone of [null, '03 80 25 97 98', '+03380259798', '+33380259798;123', '+33380259798\n']) {
    assert.equal(getReservationContact({ ...hotel, phone }), null);
  }
  for (const phoneSource of [null, {}, { ...hotel.phoneSource, url: 'http://www.hotelleclos.com/contact' },
    { ...hotel.phoneSource, url: 'https://user:password@example.com/' },
    { ...hotel.phoneSource, verifiedAt: '2026-02-30' }]) {
    assert.equal(getReservationContact({ ...hotel, phoneSource }), null);
  }
});

test('corridor lists retain source direction and never claim routing access was verified', () => {
  const result = filterCuratedPlaces(data, { routeId: 'paris-nice' });
  assert.equal(result.stays.length, 2);
  assert.equal(result.areas.length, 3);
  assert.ok(result.excludedStays.every(place => place.matchReasons.some(reason => /corridor/i.test(reason))));
  assert.ok(result.excludedAreas.some(place => place.id === 'aire-ambrussum-nord'));
  assert.ok(result.areas.every(place => place.accessStatus === 'listed-direction-routing-unverified'));
  assert.ok(result.areas.every(place => place.notices.some(notice => /routing access still unverified/i.test(notice))));
  const unsupported = filterCuratedPlaces(data, { routeId: 'barcelona-paris' });
  assert.equal(unsupported.stays.length, 0);
  assert.equal(unsupported.areas.length, 0);
});

test('unknown amenities are excluded and negative accessibility remains explicit', () => {
  const parking = filterCuratedPlaces(data, request({ requiredAmenities: ['parking'] }));
  assert.equal(parking.stays.length, 3);
  assert.ok(parking.excludedStays.find(place => place.id === 'hotel-la-residence-narbonne')
    .matchReasons.some(reason => /parking/i.test(reason)));
  const pets = filterCuratedPlaces(data, request({ requiredAmenities: ['petFriendly'] }));
  assert.equal(pets.stays.length, 0);
  const accessible = filterCuratedPlaces(data, request({ requiredAmenities: ['stepFreeAccess'] }));
  assert.equal(accessible.stays.length, 0);
  assert.ok(accessible.excludedStays.find(place => place.id === 'hotel-les-negociants-valence')
    .matchReasons.some(reason => /not adapted/i.test(reason)));
  const late = filterCuratedPlaces(data, request({ requiredAmenities: ['lateCheckIn'] }));
  assert.equal(late.stays.length, 0, '24-hour reception is not an unrestricted check-in promise');
});

test('listed hotel charging remains a confirmation task and does not imply connector compatibility', () => {
  const result = filterCuratedPlaces(data, request({ requireEvCharging: true }));
  assert.equal(result.stays.length, 2);
  assert.ok(result.stays.every(place => place.chargingStatus === 'needs-confirmation'));
  assert.ok(result.stays.every(place => place.notices.some(notice => /compatibility.*availability.*price/i.test(notice))));
  assert.ok(result.stays.every(place => place.evCharging.availability === 'unknown'));
  assert.equal(result.areas.length, 4, 'listed chargers can be shown without an inferred compatible connector');
  const compatible = filterCuratedPlaces(data, {
    ...request({ requireEvCharging: true }), vehicle: { kind: 'ev', connector: 'ccs2' },
  });
  assert.equal(compatible.areas.length, 0);
  assert.ok(compatible.excludedAreas.every(place => place.matchReasons.some(reason => /connector/i.test(reason))));
  assert.equal(compatible.stays.length, 2, 'hotel directory contacts can remain visible as needs-confirmation');
});

test('diet and fuel choices are not inferred from restaurant or fuel brands', () => {
  for (const food of ['vegetarian', 'vegan', 'halal', 'glutenFree', 'coffee', 'sandwiches', 'localFood']) {
    const result = filterCuratedPlaces(data, request({ foodPreferences: [food] }));
    assert.equal(result.areas.length, 0);
    assert.ok(result.excludedAreas.every(place => place.matchReasons.some(reason => reason.includes(food))));
  }
  const petrol = filterCuratedPlaces(data, request({ fuelType: 'petrol' }));
  assert.equal(petrol.areas.length, 0);
  const lpg = filterCuratedPlaces(data, request({ fuelType: 'lpg' }));
  assert.equal(lpg.areas.length, 3);
});

test('area amenities require specific confirmed features and filtering does not mutate sources', () => {
  const original = JSON.stringify(data);
  const playground = filterCuratedPlaces(data, request({ serviceAreaAmenities: ['playground'] }));
  assert.deepEqual(playground.areas.map(place => place.id), ['aire-beaune-tailly', 'aire-montelimar-ouest', 'aire-ambrussum-nord']);
  const parking = filterCuratedPlaces(data, request({ serviceAreaAmenities: ['parking'] }));
  assert.equal(parking.areas.length, 0, 'truck/camping-car parking is not verified passenger parking');
  assert.equal(JSON.stringify(data), original);
});

test('missing operator evidence or an opposite direction prevents area inclusion', () => {
  const first = data.motorwayAreas[0];
  for (const area of [{ ...first, sources: [] }, { ...first, direction: 'Lyon → Paris' },
    { ...first, direction: 'compatible' }, { ...first, routeIds: [] }]) {
    const result = filterCuratedPlaces({ ...data, motorwayAreas: [area] }, request({}));
    assert.equal(result.areas.length, 0);
    assert.equal(result.excludedAreas.length, 1);
    assert.ok(result.excludedAreas[0].matchReasons.length);
  }
});


test('explicit directory browsing skips corridor matching but keeps required amenity evidence',()=>{
  const browse=filterCuratedPlaces(data,{directoryMode:true,preferences:{requiredAmenities:[]}});
  assert.equal(browse.stays.length,4);
  assert.ok(browse.stays.every(place=>place.accessStatus==='routing-unverified'));
  const accessible=filterCuratedPlaces(data,{directoryMode:true,preferences:{requiredAmenities:['stepFreeAccess']}});
  assert.equal(accessible.stays.length,0);
  assert.equal(filterCuratedPlaces(data,{}).stays.length,0,'no implicit corridor bypass');
});
