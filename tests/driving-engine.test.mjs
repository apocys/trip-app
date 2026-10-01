import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrivingSession, createRouteReplay } from '../public/driving-engine.mjs';
const point = metres => [2 + metres / 73000, 49];
const line = (...metres) => ({ type: 'LineString', coordinates: metres.map(point) });
const step = (legIndex, stepIndex, type, metres, durationSeconds = 10) => ({ legIndex, stepIndex, name: type === 'turn' ? 'Rue du Test' : '', ref: '', destinations: '', distanceMeters: Math.max(...metres) - Math.min(...metres), durationSeconds, geometry: line(...metres), maneuver: { type, modifier: type === 'turn' ? 'right' : null, location: point(metres[0]), bearingBefore: null, bearingAfter: null, exit: null }, lanes: [] });
const route = (waypoint = false) => ({ geometry: line(0, 100, 200, 300), distanceMeters: 300, durationSeconds: 30, guidance: { status: 'ready', steps: waypoint ? [step(0, 0, 'depart', [0, 100]), step(0, 1, 'arrive', [100], 0), step(1, 0, 'depart', [100, 200]), step(1, 1, 'turn', [200, 300]), step(1, 2, 'arrive', [300], 0)] : [step(0, 0, 'depart', [0, 100]), step(0, 1, 'turn', [100, 200]), step(0, 2, 'continue', [200, 300]), step(0, 3, 'arrive', [300], 0)] } });
const fix = (metres, timestamp = 100000, changes = {}) => ({ coordinates: point(metres), accuracyMeters: 3, timestamp, headingDegrees: 90, speedMetersPerSecond: 10, ...changes });
const advance = (session, metres, timestamp, changes) => session.update(fix(metres, timestamp, changes), { now: timestamp });

test('requires provider maneuvers, bounded actual geometry and complete per-leg arrival', () => {
  for (const value of [null, {}, { ...route(), guidance: { status: 'unavailable', steps: [] } }, { ...route(), geometry: line(500, 900) }]) assert.throws(() => createDrivingSession(value));
  for (const change of [value => value.guidance.steps[1].maneuver.type = 'invented', value => value.guidance.steps[1].maneuver.location = point(500), value => value.guidance.steps.pop(), value => value.guidance.steps[1].stepIndex = 2, value => value.guidance.steps[1].maneuver.exit = -1, value => value.guidance.steps[1].lanes = [{ valid: true, indications: ['invented'] }], value => value.guidance.steps[0].geometry.coordinates = Array(100001).fill(point(0))]) { const value = route(); change(value); assert.throws(() => createDrivingSession(value)); }
  assert.throws(() => createDrivingSession(route(), { waypointLabels: ['\u202eSpoof'] }));
  const value = route(true); value.guidance.steps[1].maneuver.type = 'turn'; assert.throws(() => createDrivingSession(value));
});

test('progress follows real geometry, car bearing and actual upcoming instruction without mutating route', () => {
  const value = route(), original = structuredClone(value), session = createDrivingSession(value);
  assert.equal(session.snapshot().status, 'waiting');
  const state = advance(session, 20, 100000);
  assert.equal(state.status, 'driving'); assert.equal(state.fixStatus, 'matched'); assert.equal(state.currentStep.maneuver.type, 'depart'); assert.equal(state.nextStep.name, 'Rue du Test'); assert.ok(state.maneuverDistanceMeters > 70 && state.maneuverDistanceMeters < 90);
  assert.ok(state.progressMeters > 15 && state.progressMeters < 25); assert.ok(state.remainingDistanceMeters < 300); assert.ok(state.remainingDurationSeconds < 30); assert.ok(Math.abs(state.car.headingDegrees - 90) < 1); assert.equal(state.car.matched, true); assert.equal(state.estimates, true); assert.deepEqual(value, original);
  state.car.coordinates[0] = 0; state.currentStep.name = 'altered'; assert.notEqual(session.snapshot().car.coordinates[0], 0); assert.notEqual(session.snapshot().currentStep.name, 'altered');
  const backward = advance(session, 10, 101000); assert.equal(backward.progressMeters, session.snapshot().progressMeters); assert.ok(backward.progressMeters >= 15);
});

test('stale, future, repeated, inaccurate and invalid device fixes cannot advance or trigger rerouting', () => {
  const session = createDrivingSession(route()); const first = advance(session, 0, 100000);
  for (const [changes, now] of [[{ timestamp: 99999 }, 100000], [{ timestamp: 100000 }, 100000], [{ timestamp: 80000 }, 100000], [{ timestamp: 103000 }, 100000], [{ timestamp: 101000, accuracyMeters: 36 }, 101000], [{ timestamp: 101000, accuracyMeters: 0 }, 101000], [{ timestamp: 101000, headingDegrees: 360 }, 101000], [{ timestamp: 101000, simulated: true }, 101000], [{ timestamp: 101000, coordinates: [NaN, 49] }, 101000]]) {
    const state = session.update(fix(100, 101000, changes), { now }); assert.equal(state.fixStatus, 'unreliable'); assert.equal(state.progressMeters, first.progressMeters); assert.equal(state.rerouteRequested, false);
  }
});

test('teleports, far GPS and reverse course never snap forward; offroute needs consecutive reliable observations', () => {
  const session = createDrivingSession(route()); advance(session, 0, 100000);
  const jump = advance(session, 300, 100100); assert.equal(jump.fixStatus, 'jump'); assert.equal(jump.progressMeters, 0);
  const reverse = advance(session, 30, 101000, { headingDegrees: 270 }); assert.equal(reverse.fixStatus, 'off-route'); assert.equal(reverse.car.matched, false); assert.equal(reverse.progressMeters, 0);
  const displaced = { coordinates: [point(0)[0], 49.001] };
  const second = advance(session, 0, 102000, displaced); assert.equal(second.rerouteRequested, false); assert.equal(second.car.matched, false);
  const third = advance(session, 0, 104000, displaced); assert.equal(third.rerouteRequested, true); assert.deepEqual(third.car.coordinates, displaced.coordinates);
  const invalid = advance(session, 0, 105000, { ...displaced, accuracyMeters: 80 }); assert.equal(invalid.rerouteRequested, false);
  const reset = advance(session, 0, 106000); assert.equal(reset.offRoute, false); assert.equal(reset.rerouteRequested, false);
});

test('a loop crossing cannot skip distant future segments or planned stops', () => {
  const value = route(); value.geometry = line(0, 100, 0, 100, 200); value.distanceMeters = 400;
  value.guidance.steps = [{ ...step(0, 0, 'depart', [0, 100, 0, 100, 200], 30), distanceMeters: 400 }, step(0, 1, 'arrive', [200], 0)];
  const state = advance(createDrivingSession(value), 0, 100000); assert.ok(state.progressMeters < 1); assert.notEqual(state.status, 'arrived');
  const session = createDrivingSession(route(true), { waypointLabels: ['Aire des Voyageurs'] });
  advance(session, 0, 100000); advance(session, 50, 101000);
  const arrived = advance(session, 100, 102000); assert.equal(arrived.status, 'waypoint'); assert.equal(arrived.waypoint.label, 'Aire des Voyageurs');
  const waiting = advance(session, 200, 104000); assert.equal(waiting.status, 'waypoint'); assert.equal(waiting.progressMeters, arrived.progressMeters);
  session.continueWaypoint(); advance(session, 100, 105000); advance(session, 150, 106000); advance(session, 200, 107000); advance(session, 250, 108000);
  const final = advance(session, 300, 109000); assert.equal(final.status, 'arrived'); assert.equal(final.remainingDistanceMeters, 0); assert.equal(final.remainingDurationSeconds, 0);
  assert.equal(advance(session, 0, 110000).status, 'arrived');
});

test('voice thresholds are emitted once and a closer threshold supersedes missed earlier prompts', () => {
  const session = createDrivingSession(route());
  const first = advance(session, 0, 100000); assert.equal(first.voiceEvents.length, 1); assert.equal(first.voiceEvents[0].thresholdMeters, 100);
  assert.deepEqual(advance(session, 10, 101000).voiceEvents, []);
  const near = advance(session, 80, 102000); assert.equal(near.voiceEvents.length, 1); assert.equal(near.voiceEvents[0].thresholdMeters, 25);
  assert.deepEqual(advance(session, 81, 103000).voiceEvents, []);
  session.stop(); assert.equal(advance(session, 90, 104000).status, 'stopped');
});

test('deterministic replay is explicitly simulated and follows the actual geometry through waypoint gates', () => {
  const value = route(true), samples = createRouteReplay(value, { startTime: 100000, spacingMeters: 10, intervalMs: 1000 });
  assert.deepEqual(samples, createRouteReplay(value, { startTime: 100000, spacingMeters: 10, intervalMs: 1000 })); assert.ok(samples.every(sample => sample.simulated === true));
  assert.equal(createDrivingSession(value).update(samples[0], { now: samples[0].timestamp }).fixStatus, 'unreliable');
  assert.equal(createDrivingSession(value, { simulated: true }).update({ ...samples[0], simulated: 'true' }, { now: samples[0].timestamp }).fixStatus, 'unreliable');
  const session = createDrivingSession(value, { simulated: true });
  let gate = false;
  for (const sample of samples) { if (session.snapshot().status === 'waypoint') { gate = true; session.continueWaypoint(); } session.update(sample, { now: sample.timestamp }); }
  assert.equal(gate, true); assert.equal(session.snapshot().status, 'arrived');
  for (const options of [{ spacingMeters: 0 }, { intervalMs: 1 }, { spacingMeters: 100, intervalMs: 250 }, { startTime: NaN }]) assert.throws(() => createRouteReplay(value, options));
});


test('nearby parallel segments stay ambiguous and raw while distant route matches never advance', () => {
  const value = route(); const a = point(0), b = point(100), c = [b[0], b[1] + 0.00003], d = [a[0], a[1] + 0.00003];
  value.geometry = { type: 'LineString', coordinates: [a, b, c, d, c] }; value.distanceMeters = 304;
  value.guidance.steps = [{ ...step(0, 0, 'depart', [0, 100], 30), distanceMeters: 304, geometry: value.geometry }, { ...step(0, 1, 'arrive', [100], 0), geometry: { type: 'LineString', coordinates: [c] }, maneuver: { ...step(0, 1, 'arrive', [100], 0).maneuver, location: c } }];
  const result = advance(createDrivingSession(value), 0, 100000); assert.equal(result.fixStatus, 'ambiguous'); assert.equal(result.car.matched, false); assert.equal(result.progressMeters, 0); assert.equal(result.rerouteRequested, false);
  const longer = route(); longer.geometry = line(0, 1000); longer.distanceMeters = 1000; longer.guidance.steps = [step(0, 0, 'depart', [0, 1000], 30), step(0, 1, 'arrive', [1000], 0)];
  const tooFar = advance(createDrivingSession(longer), 800, 100000); assert.equal(tooFar.fixStatus, 'off-route'); assert.equal(tooFar.progressMeters, 0); assert.equal(tooFar.car.matched, false);
});


test('retains up to sixteen actual provider lanes and rejects malformed or excessive lanes', () => {
  const value = route(), lane = { valid: true, indications: ['right'] };
  value.guidance.steps[1].lanes = Array.from({ length: 16 }, () => structuredClone(lane));
  const state = advance(createDrivingSession(value), 0, 100000); assert.equal(state.nextStep.lanes.length, 16); assert.deepEqual(state.nextStep.lanes[0], lane);
  for (const lanes of [Array.from({ length: 17 }, () => lane), [{ valid: 'true', indications: ['right'] }], [{ valid: true, indications: Array(10).fill('right') }], [{ valid: false, indications: ['invented'] }]]) { value.guidance.steps[1].lanes = lanes; assert.throws(() => createDrivingSession(value)); }
});

test('remaining ETA follows provider step times and rejects mismatched summary metrics', () => {
  const value = route(); value.guidance.steps[0].durationSeconds = 5; value.guidance.steps[1].durationSeconds = 20; value.guidance.steps[2].durationSeconds = 5;
  const state = advance(createDrivingSession(value), 50, 100000); assert.ok(Math.abs(state.remainingDurationSeconds - 27.5) < 0.1);
  for (const change of [changed => changed.durationSeconds = 100, changed => changed.distanceMeters = 500, changed => changed.guidance.steps[1].durationSeconds = 200]) { const changed = structuredClone(value); change(changed); assert.throws(() => createDrivingSession(changed)); }
});
