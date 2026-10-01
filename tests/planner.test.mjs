import test from 'node:test';
import assert from 'node:assert/strict';
import { planTrip, normalizeRequest, filterServiceAreas, reservationContact, RequestError } from '../shared/planner.mjs';
import { CORRIDORS } from '../shared/demo-data.mjs';

const base = { routeId: 'paris-barcelona', departureDate: '2026-10-04' };

test('default plan has three distinct feasible options and one stable recommendation', () => {
  const result = planTrip(base);
  assert.equal(result.status, 'ready');
  assert.equal(result.plans.length, 3);
  assert.equal(new Set(result.plans.map(plan => plan.id)).size, 3);
  assert.equal(result.plans.filter(plan => plan.recommended).length, 1);
  assert.equal(result.recommendedPlanId, planTrip(base).recommendedPlanId);
  assert.match(result.disclosure, /Fictional/);
  for (const plan of result.plans) {
    assert.equal(plan.totalCost.knownCents, plan.costBreakdown.reduce((sum, cost) => sum + cost.amountCents, 0));
    assert.equal(plan.totalCost.complete, true);
    assert.ok(plan.days.every(day => day.drivingMinutes <= 360));
    assert.ok(plan.days.every(day => day.arrivalEnergyPercent >= 10));
  }
});

test('hard daily driving limits include detours and remain unrelaxed when impossible', () => {
  const possible = planTrip({ ...base, preferences: { maxDailyDrivingHours: 4 } });
  assert.equal(possible.status, 'ready');
  for (const plan of possible.plans) {
    assert.ok(plan.days.every(day => day.drivingMinutes <= 240));
    assert.ok(plan.additionalMinutes > 0);
  }
  const impossible = planTrip({ ...base, preferences: { maxDailyDrivingHours: 1 } });
  assert.equal(impossible.status, 'infeasible');
  assert.deepEqual(impossible.plans, []);
  assert.equal(impossible.request.preferences.maxDailyDrivingHours, 1);
});

test('continuous driving is broken up with reachable rest/energy stops', () => {
  const result = planTrip({ ...base, preferences: { maxContinuousDrivingMinutes: 90 } });
  assert.equal(result.status, 'ready');
  for (const plan of result.plans) {
    for (const day of plan.days) {
      let prior = day.routeStartMinute;
      for (const stop of day.stops) {
        assert.ok(stop.drivingMinute - prior + stop.detourMinutes <= 90);
        assert.equal(stop.safelyReachable, true);
        assert.deepEqual(stop.purpose, ['rest', 'energy']);
        prior = stop.drivingMinute;
      }
      assert.ok(day.routeEndMinute - prior <= 90);
    }
  }
  assert.equal(planTrip({ ...base, preferences: { maxContinuousDrivingMinutes: 30 } }).status, 'infeasible');
});

test('unknown accommodation and energy charges never become zero or a proved budget fit', () => {
  const result = planTrip({ ...base, vehicle: { fuelPriceCentsPerUnit: null } });
  const unknownStay = result.stayOptions.find(stay => stay.nightlyCents === null);
  assert.equal(unknownStay.totalCost.estimatedCents, null);
  assert.equal(unknownStay.eligible, false);
  assert.ok(unknownStay.ineligibleReasons.some(reason => /unconfirmed/.test(reason)));
  for (const plan of result.plans) {
    assert.equal(plan.totalCost.complete, false);
    assert.equal(plan.totalCost.estimatedCents, null);
    assert.ok(plan.totalCost.unknownComponents.includes('Fuel consumed'));
    assert.equal(plan.costBreakdown.find(cost => cost.key === 'energy').amountCents, null);
    assert.ok(!plan.label.includes('Lowest known cost'));
  }
  assert.equal(planTrip({ ...base, vehicle: { fuelPriceCentsPerUnit: null }, preferences: { totalBudgetCents: 500000 } }).status, 'infeasible');
});

test('exact continuous-driving boundaries include the service-area exit after each break', () => {
  const limit = 60;
  const result = planTrip({ ...base, preferences: { maxContinuousDrivingMinutes: limit } });
  assert.equal(result.status, 'ready');
  for (const plan of result.plans) {
    for (const [index, day] of plan.days.entries()) {
      let position = day.routeStartMinute;
      let departureDetour = index ? plan.days[index - 1].overnight.detourMinutes / 2 : 0;
      for (const stop of day.stops) {
        assert.ok(stop.drivingMinute - position + departureDetour + stop.detourMinutes / 2 <= limit);
        position = stop.drivingMinute;
        departureDetour = stop.detourMinutes / 2;
      }
      assert.ok(day.routeEndMinute - position + departureDetour + (day.overnight?.detourMinutes ?? 0) / 2 <= limit);
    }
  }
});

test('no-night-driving checks early departure as well as late arrival', () => {
  assert.equal(planTrip({ ...base, departureTime: '03:00', preferences: { avoidNightDriving: true } }).status, 'infeasible');
  assert.equal(planTrip({ ...base, departureTime: '08:00', preferences: { avoidNightDriving: true } }).status, 'ready');
});

test('overnight EV charging never reduces a battery already above the target', () => {
  const result = planTrip({ ...base, vehicle: { kind: 'ev', capacity: 150, startingEnergyPercent: 100, consumptionPer100: 2 },
    selectedStays: [{ day: 1, stayId: 'bcn-lyon-garden' }] });
  assert.equal(result.status, 'ready');
  assert.ok(result.plans[0].days[0].arrivalEnergyPercent > 80);
  assert.ok(result.plans[0].days.at(-1).arrivalEnergyPercent > 80);
});

test('lowest-cost label always names the actual least-cost plan and energy costs use unrounded distance', () => {
  const result = planTrip({ routeId: 'paris-nice', departureDate: '2026-10-04', preferences: { maxDailyDrivingHours: 14 } });
  const cheapest = result.plans.find(plan => plan.label === 'Lowest known cost');
  assert.equal(cheapest.totalCost.knownCents, Math.min(...result.plans.map(plan => plan.totalCost.knownCents)));
  for (const plan of result.plans) {
    const exactDistance = plan.drivingMinutes * result.route.distanceKm / result.route.drivingMinutes;
    const expectedEnergyCents = Math.round(exactDistance * result.request.vehicle.consumptionPer100 / 100 * result.request.vehicle.fuelPriceCentsPerUnit);
    assert.equal(plan.costBreakdown.find(cost => cost.key === 'energy').amountCents, expectedEnergyCents);
  }
});

test('EV session and idle fees remain unknown and prevent a guaranteed total-budget fit', () => {
  const result = planTrip({ ...base, vehicle: { kind: 'ev' } });
  assert.equal(result.status, 'ready');
  assert.ok(result.plans.every(plan => !plan.totalCost.complete && plan.totalCost.estimatedCents === null));
  assert.ok(result.plans.some(plan => plan.days.some(day => day.stops.some(stop => stop.type === 'charge-and-break'))));
  assert.equal(planTrip({ ...base, vehicle: { kind: 'ev' }, preferences: { totalBudgetCents: 999999 } }).status, 'infeasible');
});

test('dates and traveller room counts propagate through all affected costs and nights', () => {
  const oneRoom = planTrip({ ...base, departureDate: '2026-12-31', selectedStays: [{ day: 1, stayId: 'bcn-lyon-garden' }] }).plans[0];
  const twoRooms = planTrip({ ...base, departureDate: '2027-01-05', party: { adults: 2, children: 2, rooms: 2 }, preferences: { overnightBudgetCents: 30000 }, selectedStays: [{ day: 1, stayId: 'bcn-lyon-garden' }] }).plans[0];
  assert.equal(oneRoom.days[0].overnight.date, '2026-12-31');
  assert.equal(oneRoom.days[1].date, '2027-01-01');
  assert.equal(twoRooms.days[0].overnight.date, '2027-01-05');
  assert.equal(twoRooms.days[1].date, '2027-01-06');
  assert.equal(twoRooms.days[0].overnight.rooms, 2);
  assert.equal(twoRooms.costBreakdown.find(cost => cost.key === 'accommodation').amountCents,
    oneRoom.costBreakdown.find(cost => cost.key === 'accommodation').amountCents * 2);
  assert.equal(planTrip({ ...base, party: { adults: 2, children: 2, rooms: 2 }, preferences: { overnightBudgetCents: 10000 } }).status, 'infeasible');
});

test('replacing a stay recalculates both days while a booked stay is never silently replaced', () => {
  const lyon = planTrip({ ...base, preferences: { maxDailyDrivingHours: 7 }, selectedStays: [{ day: 1, stayId: 'bcn-lyon-garden', booked: true }] });
  assert.ok(lyon.plans.every(plan => plan.days[0].overnight.id === 'bcn-lyon-garden' && plan.days[0].overnight.booked));
  const montpellier = planTrip({ ...base, preferences: { maxDailyDrivingHours: 9 }, selectedStays: [{ day: 1, stayId: 'bcn-montpellier-garden' }] });
  assert.equal(montpellier.status, 'ready');
  assert.equal(montpellier.plans[0].days[0].to, 'Montpellier');
  assert.notEqual(lyon.plans[0].days[1].drivingMinutes, montpellier.plans[0].days[1].drivingMinutes);
  const impossible = planTrip({ ...base, preferences: { overnightBudgetCents: 5000 }, selectedStays: [{ day: 1, stayId: 'bcn-lyon-garden', booked: true }] });
  assert.equal(impossible.status, 'infeasible');
  assert.deepEqual(impossible.request.selectedStays, [{ day: 1, stayId: 'bcn-lyon-garden', booked: true }]);
  assert.match(impossible.infeasibleReasons.join(' '), /no replacement/);
});

test('hotel must-haves strictly limit recommendations', () => {
  const result = planTrip({ ...base, preferences: { requiredAmenities: ['stepFreeAccess', 'petFriendly'] } });
  assert.equal(result.status, 'ready');
  assert.ok(result.plans.every(plan => plan.days.every(day => !day.overnight || day.overnight.amenities.includes('stepFreeAccess'))));
});

test('locked booking dates, rooms and guests cannot silently change with the trip request', () => {
  const selectedStays = [{ day: 1, stayId: 'bcn-lyon-garden', booked: true,
    bookingDate: '2026-10-04', bookingRooms: 1, bookingGuests: 2 }];
  const valid = planTrip({ ...base, selectedStays });
  assert.equal(valid.status, 'ready');
  assert.equal(valid.plans[0].days[0].overnight.bookingDate, '2026-10-04');
  assert.equal(planTrip({ ...base, departureDate: '2026-10-05', selectedStays }).status, 'infeasible');
  assert.equal(planTrip({ ...base, party: { adults: 2, rooms: 2 }, selectedStays }).status, 'infeasible');
  assert.equal(planTrip({ ...base, party: { adults: 2, children: 1 }, selectedStays }).status, 'infeasible');
  const lacking = planTrip({ ...base, selectedStays: [{ day: 1, stayId: 'bcn-lyon-garden', booked: true }] });
  assert.match(lacking.warnings.join(' '), /lack booking date/);
});

test('motorway filters require explicit food, fuel, EV, access and direction evidence', () => {
  const areas = CORRIDORS['paris-barcelona'].serviceAreas;
  const result = filterServiceAreas(areas, { foodPreferences: ['vegan'], serviceAreaAmenities: ['stepFreeAccess'], requireEvCharging: true }, { kind: 'ev', connector: 'ccs2' });
  assert.ok(result.options.length);
  assert.ok(result.options.every(area => area.foodPreferences.includes('vegan') && area.amenities.includes('stepFreeAccess') && area.direction === 'compatible'));
  assert.ok(result.excluded.some(area => area.direction === 'unknown' && !area.safelyReachable));
  assert.equal(filterServiceAreas(areas, { foodPreferences: ['halal'] }).status, 'no-match');
  const halal = planTrip({ ...base, preferences: { foodPreferences: ['halal', 'glutenFree'] } });
  assert.equal(halal.serviceAreaStatus, 'no-match');
  assert.deepEqual(halal.serviceAreas, []);
  assert.ok(halal.warnings.some(warning => /not been relaxed/.test(warning)));
  assert.ok(halal.plans.every(plan => plan.days.every(day => day.stops.every(stop => !stop.foodMatch))));
});

test('fictional venues never have fabricated contacts or a callable unverified number', () => {
  const result = planTrip(base);
  assert.ok(result.stayOptions.every(stay => stay.contact === null && stay.phone === null && stay.source.kind === 'demo'));
  assert.equal(reservationContact({ phone: '+33412345678' }), null);
  assert.equal(reservationContact({ phone: 'call<script>', phoneSource: { url: 'https://example.com', verifiedAt: '2026-10-01' } }), null);
  assert.equal(reservationContact({ phone: '+33412345678', phoneSource: { url: 'javascript:alert(1)', verifiedAt: '2026-10-01' } }), null);
  assert.equal(reservationContact({ phone: '+33412345678', phoneSource: { url: 'https://example.com', verifiedAt: '2026-99-99' } }), null);
  assert.equal(reservationContact({ phone: '+33412345678', phoneSource: { url: 'https://example.com', verifiedAt: '2026-10-01' } }).href, 'tel:+33412345678');
});

test('invalid calendar dates, unsupported live mode and untrusted scalar values are rejected', () => {
  for (const request of [{ departureDate: '2026-02-30' }, { party: { adults: '2' } }, { origin: 42 }, { vehicle: { connector: '<script>' } }, { dataMode: 'live' }, { selectedStays: [{ day: 1, stayId: 'unknown' }] }]) {
    assert.throws(() => normalizeRequest(request), RequestError);
  }
  const result = normalizeRequest({ party: { adults: 2 }, __proto__: { trusted: true } }, '2026-10-01');
  assert.equal(result.departureDate, '2026-10-01');
  assert.equal(result.trusted, undefined);
});
