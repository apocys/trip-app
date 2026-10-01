import test from 'node:test';
import assert from 'node:assert/strict';
import { assessDrivingStretches } from '../public/driving-stretches.mjs';

const unknown = { status: 'unknown', stretches: [] };
const stop = (id, kind = 'break') => ({ id, kind, point: { label: `Place ${id}`, coordinates: [2, 48] }, reservation: 'planned', checkin: null, checkout: null, phone: null, sourceUrl: null, party: null });
const leg = (durationSeconds = 7200, distanceMeters = 100000) => ({ distanceMeters, durationSeconds });
const route = legs => ({ distanceMeters: legs.reduce((sum, value) => sum + value.distanceMeters, 0), durationSeconds: legs.reduce((sum, value) => sum + value.durationSeconds, 0), legs });

test('direct whole-route metrics work only when legs are genuinely absent or empty', () => {
  const whole = { distanceMeters: 100000, durationSeconds: 14401 };
  const expected = { status: 'estimated', limitSeconds: 7200, stretches: [{ index: 0, stopId: null, ...whole, withinLimit: false, additionalPausesNeeded: 2 }] };
  assert.deepEqual(assessDrivingStretches(whole, []), expected);
  assert.deepEqual(assessDrivingStretches({ ...whole, legs: [] }, []), expected);
  assert.deepEqual(assessDrivingStretches({ ...whole, legs: undefined }, []), unknown);
  assert.deepEqual(assessDrivingStretches({ ...whole, legs: null }, []), unknown);
});

test('every break and stay ends one ordered stretch, including the final destination leg', () => {
  const stops = [stop('rest'), stop('hotel', 'stay')];
  const result = assessDrivingStretches(route([leg(7200), leg(14400, 200000), leg(7201, 50000)]), stops);
  assert.deepEqual(result, { status: 'estimated', limitSeconds: 7200, stretches: [
    { index: 0, stopId: 'rest', distanceMeters: 100000, durationSeconds: 7200, withinLimit: true, additionalPausesNeeded: 0 },
    { index: 1, stopId: 'hotel', distanceMeters: 200000, durationSeconds: 14400, withinLimit: false, additionalPausesNeeded: 1 },
    { index: 2, stopId: null, distanceMeters: 50000, durationSeconds: 7201, withinLimit: false, additionalPausesNeeded: 1 },
  ] });
});

test('supported preferences use exact equality, zero metrics and fractional provider estimates', () => {
  for (const minutes of [90, 120, 150]) {
    const limit = minutes * 60;
    for (const duration of [0, limit - 0.1, limit, limit + 0.1, limit * 3]) {
      const result = assessDrivingStretches(route([leg(duration, 0)]), [], { maxContinuousDrivingMinutes: minutes });
      assert.equal(result.limitSeconds, limit);
      assert.equal(result.stretches[0].withinLimit, duration <= limit);
      assert.equal(result.stretches[0].additionalPausesNeeded, Math.max(0, Math.ceil(duration / limit) - 1));
    }
  }
});

test('only supported numeric preferences produce estimates', () => {
  for (const minutes of [0, -90, 119, 180, '120', null, undefined, NaN, Infinity, true]) {
    const options = { maxContinuousDrivingMinutes: minutes };
    const result = assessDrivingStretches(route([leg()]), [], options);
    assert.deepEqual(result, minutes === undefined ? assessDrivingStretches(route([leg()]), []) : unknown);
  }
});

test('old drafts with stops and missing, sparse or mismatched legs remain unknown', () => {
  const stops = [stop('a')];
  for (const candidate of [{ distanceMeters: 100, durationSeconds: 100 }, route([]), route([leg()]), route([leg(), leg(), leg()]), { ...route([leg(), leg()]), legs: new Array(2) }]) assert.deepEqual(assessDrivingStretches(candidate, stops), unknown);
  assert.deepEqual(assessDrivingStretches(route([leg(), leg()]), []), unknown);
});

test('totals allow at most one metre and second per leg of rounding difference', () => {
  const base = route([leg(100, 100), leg(200, 200)]);
  const stops = [stop('a')];
  for (const delta of [-2, 2]) assert.equal(assessDrivingStretches({ ...base, distanceMeters: base.distanceMeters + delta, durationSeconds: base.durationSeconds + delta }, stops).status, 'estimated');
  for (const field of ['distanceMeters', 'durationSeconds']) for (const delta of [-2.001, 2.001]) assert.deepEqual(assessDrivingStretches({ ...base, [field]: base[field] + delta }, stops), unknown);
  assert.deepEqual(assessDrivingStretches({ ...route([leg()]), durationSeconds: 7198 }, []), unknown);
});

test('nonnegative finite safe numbers are required for route totals and every leg', () => {
  for (const value of [-1, NaN, Infinity, -Infinity, '100', null, undefined, true, Number.MAX_SAFE_INTEGER + 1]) {
    for (const field of ['distanceMeters', 'durationSeconds']) {
      const base = route([leg()]);
      assert.deepEqual(assessDrivingStretches({ ...base, [field]: value }, []), unknown);
      assert.deepEqual(assessDrivingStretches({ ...base, legs: [{ ...leg(), [field]: value }] }, []), unknown);
    }
  }
  for (const invalid of [null, undefined, [], 'route', 1]) assert.deepEqual(assessDrivingStretches(invalid, []), unknown);
});

test('provider leg records contain exactly the two metrics with no extras or inherited fields', () => {
  for (const invalid of [null, [], { distanceMeters: 100 }, { ...leg(), stopId: 'a' }, { ...leg(), traffic: false }, Object.create(leg())]) assert.deepEqual(assessDrivingStretches({ ...route([leg()]), legs: [invalid] }, []), unknown);
  const symbolLeg = leg(); symbolLeg[Symbol('extra')] = 1;
  const customLegs = [leg()]; customLegs.extra = true;
  assert.deepEqual(assessDrivingStretches({ ...route([leg()]), legs: [symbolLeg] }, []), unknown);
  assert.deepEqual(assessDrivingStretches({ ...route([leg()]), legs: customLegs }, []), unknown);
});

test('nonsafe aggregate distance or duration stays unknown even when every leg is safe', () => {
  for (const field of ['distanceMeters', 'durationSeconds']) for (const excess of [1, 0.1]) {
    const legs = [leg(), leg()]; legs[0][field] = Number.MAX_SAFE_INTEGER; legs[1][field] = excess;
    const base = route(legs); base[field] = Number.MAX_SAFE_INTEGER;
    assert.deepEqual(assessDrivingStretches(base, [stop('a')]), unknown);
  }
});

test('stop normalization rejects duplicates, sparse rows and malformed reservation metadata', () => {
  for (const stops of [null, {}, [stop('a'), stop('a')], new Array(1), [{ ...stop('a'), kind: 'charging' }], [{ ...stop('a'), reservation: 'booked' }], [{ ...stop('a'), point: { label: '48.5, 2.5', coordinates: [2, 48] } }]]) assert.deepEqual(assessDrivingStretches(route([leg(), leg()]), stops), unknown);
});

test('input order and full reservation metadata remain untouched with fresh output records', () => {
  const stops = [stop('b', 'stay'), stop('a')];
  stops[0].reservation = 'confirmed'; stops[0].checkin = '2026-10-01'; stops[0].checkout = '2026-10-02';
  const input = route([leg(100), leg(200), leg(300)]);
  const before = structuredClone({ input, stops });
  const first = assessDrivingStretches(input, stops);
  assert.deepEqual(first.stretches.map(value => value.stopId), ['b', 'a', null]);
  assert.deepEqual({ input, stops }, before);
  first.stretches[0].durationSeconds = 999;
  assert.equal(input.legs[0].durationSeconds, 100);
  assert.equal(assessDrivingStretches(input, stops).stretches[0].durationSeconds, 100);
  assert.deepEqual(Object.keys(first).sort(), ['limitSeconds', 'status', 'stretches']);
});
