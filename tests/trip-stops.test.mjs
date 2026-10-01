import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_TRIP_STOPS, normalizeTripStops, addTripStop, removeTripStop, moveTripStop, tripWaypointPoints, tripStopsFingerprint } from '../public/trip-stops.mjs';

const stop = (id = 'stay-1', changes = {}) => ({ id, point: { label: '  Hôtel  des Voyageurs, Beaune  ', coordinates: [4.84, 47.02] }, kind: 'stay', reservation: 'planned', checkin: null, checkout: null, phone: '+33380123456', sourceUrl: 'https://hotel.example/', party: { adults: 2, children: 1, rooms: 1 }, ...changes });

test('planned stay details update dates and guests without changing routing identity or contacts', async () => {
  const {updatePlannedStay}=await import('../public/trip-stops.mjs');
  const current=normalizeTripStops([stop('stay',{party:null}),stop('other',{kind:'break'})]),before=structuredClone(current);
  const details={checkin:'2026-10-02',checkout:'2026-10-03',party:{adults:3,children:0,rooms:2}};
  const updated=updatePlannedStay(current,'stay',details);
  assert.deepEqual(current,before);assert.equal(tripStopsFingerprint(updated),tripStopsFingerprint(current));
  assert.deepEqual(updated[0],{...current[0],...details});assert.deepEqual(updated[1],current[1]);
  updated[0].party.adults=6;assert.equal(details.party.adults,3);
  assert.equal(updatePlannedStay(current,'stay',{...details,checkin:null,checkout:null})[0].checkin,null);
});

test('stay detail updates reject confirmed stays, partial dates, invalid guests and extra fields', async () => {
  const {updatePlannedStay}=await import('../public/trip-stops.mjs');
  const details={checkin:'2026-10-02',checkout:'2026-10-03',party:{adults:2,children:0,rooms:1}};
  assert.throws(()=>updatePlannedStay([stop('stay',{reservation:'confirmed'})],'stay',details));
  assert.throws(()=>updatePlannedStay([stop('pause',{kind:'break'})],'pause',details));
  assert.throws(()=>updatePlannedStay([stop()],'missing',details));
  for(const changes of [{checkout:null},{checkin:'2026-02-30'},{checkout:'2026-10-01'},{party:{adults:7,children:0,rooms:1}},{party:{adults:2,children:0,rooms:0}},{point:{label:'Changed address',coordinates:[4,47]}},{quoteToken:'secret'}])assert.throws(()=>updatePlannedStay([stop()],'stay-1',{...details,...changes}));
});

test('evaluated fuel insertion preserves existing stops and confirmed reservation metadata',()=>{
  const current=[stop('stay',{reservation:'confirmed',checkin:'2026-10-01',checkout:'2026-10-02'}),stop('break',{kind:'break'})];
  const result=addTripStop(current,stop('fuel',{kind:'break'}),1);
  assert.deepEqual(result.map(item=>item.id),['stay','fuel','break']);assert.deepEqual(result[0],normalizeTripStops(current)[0]);assert.equal(current.length,2);
  assert.deepEqual(addTripStop(current,stop('fuel'),0).map(item=>item.id),['fuel','stay','break']);
  for(const index of [-1,3,0.5,NaN])assert.throws(()=>addTripStop(current,stop('fuel'),index));
});

test('normalization returns a safe independent clone with human labels and user-reported reservation metadata', () => {
  const input = [stop('a', { reservation: 'confirmed', checkin: '2026-10-01', checkout: '2026-10-02' })];
  const normalized = normalizeTripStops(input);
  assert.equal(normalized[0].point.label, 'Hôtel des Voyageurs, Beaune'); assert.equal(normalized[0].reservation, 'confirmed');
  assert.equal(normalized[0].id, input[0].id); normalized[0].point.coordinates[0] = 0; normalized[0].party.adults = 4;
  assert.equal(input[0].point.coordinates[0], 4.84); assert.equal(input[0].party.adults, 2);
  assert.deepEqual(normalizeTripStops([]), []);
});

test('strict records reject extra offer, token, price and nested data rather than persisting partial records', () => {
  for (const changes of [{ offerId: 'secret-offer' }, { priceCents: 12000 }, { accessToken: 'secret-token' }, { point: { label: 'Hotel', coordinates: [4, 47], sourceUrl: 'https://elsewhere.example' } }, { party: { adults: 2, children: 0, rooms: 1, price: 999 } }]) assert.throws(() => normalizeTripStops([stop('a', changes)]));
  const missing = stop(); delete missing.reservation; assert.throws(() => normalizeTripStops([missing]));
  for (const input of [null, undefined, {}, '[]', [null], new Array(1)]) assert.throws(() => normalizeTripStops(input));
  const symbol = stop(); symbol[Symbol('secret')] = 'secret'; assert.throws(() => normalizeTripStops([symbol]));
});

test('labels, identifiers, coordinates, phone numbers and public sources retain strict safe bounds', () => {
  for (const name of ['', 'x'.repeat(241), '48.8566, 2.3522', '48,8566;2,3522', 'Hotel\u0000Name', '\u202eSpoof']) assert.throws(() => normalizeTripStops([stop('a', { point: { label: name, coordinates: [4, 47] } })]));
  for (const id of ['', ' '.repeat(4), 'x'.repeat(101), 'id\n']) assert.throws(() => normalizeTripStops([stop(id)]));
  for (const coordinates of [[181, 47], [4, -91], ['4', 47], [NaN, 47], [Infinity, 47], [4], [4, 47, 0]]) assert.throws(() => normalizeTripStops([stop('a', { point: { label: 'Hotel', coordinates } })]));
  const sparseCoordinates = [, 47]; sparseCoordinates.secret = 'hidden'; assert.throws(() => normalizeTripStops([stop('a', { point: { label: 'Hotel', coordinates: sparseCoordinates } })]));
  for (const phone of ['0380123456', '+0123456789', '+33 380123456', 'tel:+33380123456', '+1234567890123456']) assert.throws(() => normalizeTripStops([stop('a', { phone })]));
  for (const sourceUrl of ['http://hotel.example', 'javascript:alert(1)', 'https://user:secret@hotel.example', 'https://hotel.example/?access_token=secret', 'https://hotel.example/?offer_id=secret']) assert.throws(() => normalizeTripStops([stop('a', { sourceUrl })]));
  assert.equal(normalizeTripStops([stop('a', { phone: null, sourceUrl: null, party: null })])[0].party, null);
});

test('date and party validation requires complete real dates and bounded integers', () => {
  for (const dates of [{ checkin: '2026-10-01', checkout: null }, { checkin: null, checkout: '2026-10-02' }, { checkin: '2026-02-30', checkout: '2026-03-02' }, { checkin: '2026-10-02', checkout: '2026-10-02' }, { checkin: '2026-10-03', checkout: '2026-10-02' }, { checkin: '2026-1-1', checkout: '2026-01-02' }]) assert.throws(() => normalizeTripStops([stop('a', dates)]));
  assert.equal(normalizeTripStops([stop('a', { checkin: '2028-02-29', checkout: '2028-03-01' })])[0].checkin, '2028-02-29');
  for (const party of [{ adults: 0, children: 0, rooms: 1 }, { adults: 7, children: 0, rooms: 1 }, { adults: 2, children: -1, rooms: 1 }, { adults: 2, children: 5, rooms: 1 }, { adults: 2, children: 0, rooms: 0 }, { adults: 2, children: 0, rooms: 4 }, { adults: '2', children: 0, rooms: 1 }, { adults: 2.5, children: 0, rooms: 1 }]) assert.throws(() => normalizeTripStops([stop('a', { party })]));
});

test('ordered add, remove and move are pure, retain stable IDs, and reject duplicate/full trips', () => {
  const original = [stop('a')]; const added = addTripStop(original, stop('b', { kind: 'break' }));
  assert.deepEqual(original.map(value => value.id), ['a']); assert.deepEqual(added.map(value => value.id), ['a', 'b']);
  const moved = moveTripStop(added, 'b', -1); assert.deepEqual(moved.map(value => value.id), ['b', 'a']); assert.deepEqual(added.map(value => value.id), ['a', 'b']);
  assert.deepEqual(moveTripStop(moved, 'b', -1).map(value => value.id), ['b', 'a']);
  assert.deepEqual(moveTripStop(moved, 'b', 1).map(value => value.id), ['a', 'b']);
  assert.deepEqual(removeTripStop(added, 'a').map(value => value.id), ['b']);
  assert.throws(() => addTripStop(original, stop('a'))); assert.throws(() => normalizeTripStops([stop('a'), stop('a')]));
  const full = Array.from({ length: MAX_TRIP_STOPS }, (_, index) => stop(`stop-${index}`)); assert.equal(normalizeTripStops(full).length, 8);
  assert.throws(() => addTripStop(full, stop('overflow'))); assert.throws(() => normalizeTripStops([...full, stop('overflow')]));
  assert.throws(() => removeTripStop(original, 'missing')); assert.throws(() => moveTripStop(original, 'missing', 1)); assert.throws(() => moveTripStop(original, 'a', 0));
});

test('routing points and fingerprints depend on exact ordered points, not contacts or reservation state', () => {
  const input = [stop('a'), stop('b', { point: { label: 'Aire du Soleil', coordinates: [4.81, 46.8] }, kind: 'break' })];
  const points = tripWaypointPoints(input); assert.deepEqual(Object.keys(points[0]).sort(), ['coordinates', 'label']); points[0].coordinates[0] = 0; assert.equal(input[0].point.coordinates[0], 4.84);
  const identity = tripStopsFingerprint(input);
  const changed = input.map(value => ({ ...value, reservation: 'confirmed', checkin: '2026-10-01', checkout: '2026-10-02', phone: null, sourceUrl: null, party: { adults: 3, children: 0, rooms: 2 } }));
  assert.equal(tripStopsFingerprint(changed), identity);
  assert.notEqual(tripStopsFingerprint(moveTripStop(input, 'b', -1)), identity);
  assert.notEqual(tripStopsFingerprint([stop('a', { point: { label: 'Other address', coordinates: [4.84, 47.02] } }), input[1]]), identity);
  assert.notEqual(tripStopsFingerprint([stop('a', { point: { label: input[0].point.label, coordinates: [4.85, 47.02] } }), input[1]]), identity);
});

test('driving estimates group consecutive legs across breaks and split only at overnight stays', async () => {
  const { assessTripDrivingDays } = await import('../public/trip-stops.mjs');
  const stops = [stop('break', { kind: 'break' }), stop('stay', { checkin: '2026-10-01', checkout: '2026-10-03' })];
  const route = { legs: [{ distanceMeters: 100000, durationSeconds: 7200 }, { distanceMeters: 200000, durationSeconds: 10800 }, { distanceMeters: 150000, durationSeconds: 9000 }] };
  const result = assessTripDrivingDays(route, stops, { maxDailyDrivingHours: 4, departureDate: '2026-10-01' });
  assert.equal(result.status, 'estimated'); assert.deepEqual(result.days, [
    { day: '2026-10-01', distanceMeters: 300000, durationSeconds: 18000, overnightStopId: 'stay', withinDailyLimit: false },
    { day: '2026-10-03', distanceMeters: 150000, durationSeconds: 9000, overnightStopId: null, withinDailyLimit: true },
  ]);
  assert.deepEqual(result.warnings, ['driving-limit']);
  assert.equal(route.legs[0].durationSeconds, 7200);
});

test('missing or malformed leg metrics stay unknown and are never assigned synthetic trip days', async () => {
  const { assessTripDrivingDays } = await import('../public/trip-stops.mjs');
  for (const route of [null, {}, { legs: [] }, { legs: [{ distanceMeters: 100, durationSeconds: -1 }, { distanceMeters: 100, durationSeconds: 1 }] }, { legs: [{ distanceMeters: NaN, durationSeconds: 1 }, { distanceMeters: 100, durationSeconds: 1 }] }, { legs: [{ distanceMeters: 100 }, { distanceMeters: 100, durationSeconds: 1 }] }]) {
    assert.deepEqual(assessTripDrivingDays(route, [stop()]), { status: 'unknown', days: [], warnings: [] });
  }
  assert.equal(assessTripDrivingDays({ legs: [{ distanceMeters: 100, durationSeconds: 1 }] }, [], { maxDailyDrivingHours: 0 }).status, 'unknown');
});

test('date conflicts and changed confirmed reservation parties remain warnings without relaxing driving limits', async () => {
  const { assessTripDrivingDays } = await import('../public/trip-stops.mjs');
  const stays = [stop('confirmed', { reservation: 'confirmed', checkin: '2026-10-02', checkout: '2026-10-04' })];
  const route = { legs: [{ distanceMeters: 300000, durationSeconds: 25200 }, { distanceMeters: 150000, durationSeconds: 7200 }] };
  const result = assessTripDrivingDays(route, stays, { departureDate: '2026-10-01', maxDailyDrivingHours: 6, party: { adults: 3, children: 1, rooms: 1 } });
  assert.deepEqual(result.warnings, ['driving-limit', 'date-conflict', 'reservation-party-conflict']);
  assert.equal(result.days[0].withinDailyLimit, false); assert.equal(result.days[0].day, '2026-10-01'); assert.equal(result.days[1].day, '2026-10-04');
  const undated = assessTripDrivingDays(route, [stop()], { departureDate: '2026-10-01' }); assert.ok(undated.warnings.includes('schedule-unconfirmed')); assert.equal(undated.days[1].day, null);
});
