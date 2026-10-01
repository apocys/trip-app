/** Provider maneuvers and device fixes only. Matching and arrival are estimates, never lane or speed-limit claims. */
const EARTH = 6371008.8;
const RAD = Math.PI / 180;
const MAX_POINTS = 20000;
const MAX_STEPS = 2000;
const TYPES = new Set(['depart', 'arrive', 'turn', 'new name', 'continue', 'merge', 'ramp', 'use lane', 'on ramp', 'off ramp', 'fork', 'end of road', 'roundabout', 'rotary', 'roundabout turn', 'notification', 'exit roundabout', 'exit rotary']);
const LANE_INDICATIONS = new Set(['none', 'straight', 'slight right', 'right', 'sharp right', 'uturn', 'sharp left', 'left', 'slight left']);
const MODIFIERS = new Set(['uturn', 'sharp right', 'right', 'slight right', 'straight', 'slight left', 'left', 'sharp left']);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const coordinate = value => Array.isArray(value) && value.length === 2 && finite(value[0]) && finite(value[1]) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 85;
const distance = (a, b) => {
  const p = (b[1] - a[1]) * RAD, q = (b[0] - a[0]) * RAD;
  return EARTH * 2 * Math.asin(Math.min(1, Math.sqrt(Math.sin(p / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(q / 2) ** 2)));
};
const heading = (a, b) => {
  const p = a[1] * RAD, q = b[1] * RAD, d = (b[0] - a[0]) * RAD;
  return (Math.atan2(Math.sin(d) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d)) / RAD + 360) % 360;
};
const angleDifference = (a, b) => Math.abs((a - b + 540) % 360 - 180);
const text = value => typeof value === 'string' && value.length <= 500 && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value);

function prepare(route) {
  if (!route || route.guidance?.status !== 'ready' || !Array.isArray(route.guidance.steps) || !route.guidance.steps.length || route.guidance.steps.length > MAX_STEPS || !finite(route.distanceMeters) || route.distanceMeters <= 0 || !finite(route.durationSeconds) || route.durationSeconds <= 0 || route.geometry?.type !== 'LineString' || !Array.isArray(route.geometry.coordinates) || route.geometry.coordinates.length < 2 || route.geometry.coordinates.length > MAX_POINTS || !route.geometry.coordinates.every(coordinate)) throw new TypeError('Provider guidance is unavailable or invalid');
  const segments = [], steps = [], legs = [], uniquePoints = new Set();
  let progress = 0, count = 0, previous = null, previousLeg = -1;
  for (const raw of route.guidance.steps) {
    const points = raw.geometry?.coordinates, maneuver = raw.maneuver;
    if (!Number.isInteger(raw.legIndex) || raw.legIndex < 0 || raw.legIndex > 8 || raw.legIndex < previousLeg || raw.legIndex > previousLeg + 1 || !Number.isInteger(raw.stepIndex) || raw.stepIndex < 0 || raw.stepIndex !== (raw.legIndex === previousLeg ? steps.at(-1).stepIndex + 1 : 0) || raw.geometry?.type !== 'LineString' || !Array.isArray(points) || points.length < 1 || !points.every(coordinate) || !finite(raw.distanceMeters) || raw.distanceMeters < 0 || !finite(raw.durationSeconds) || raw.durationSeconds < 0 || !maneuver || !TYPES.has(maneuver.type) || (maneuver.modifier !== null && maneuver.modifier !== undefined && !MODIFIERS.has(maneuver.modifier)) || !coordinate(maneuver.location) || distance(maneuver.location, points[0]) > 50 || !['name', 'ref', 'destinations'].every(key => text(raw[key] ?? '')) || !Array.isArray(raw.lanes ?? []) || (raw.lanes ?? []).length > 16 || !(raw.lanes ?? []).every(lane => lane && typeof lane.valid === 'boolean' && Array.isArray(lane.indications) && lane.indications.length <= 9 && lane.indications.every(indication => LANE_INDICATIONS.has(indication))) || [maneuver.bearingBefore, maneuver.bearingAfter].some(value => value != null && (!finite(value) || value < 0 || value >= 360)) || (maneuver.exit != null && (!Number.isInteger(maneuver.exit) || maneuver.exit < 1 || maneuver.exit > 100))) throw new TypeError('Invalid provider maneuver');
    count += points.length;
    for (const point of points) uniquePoints.add(`${point[0]},${point[1]}`);
    if (count > 100000 || uniquePoints.size > MAX_POINTS || (previous && distance(previous, points[0]) > 50)) throw new TypeError('Guidance geometry is discontinuous or too large');
    if (raw.legIndex !== previousLeg) {
      if (previousLeg >= 0 && steps.at(-1).maneuver.type !== 'arrive') throw new TypeError('Missing provider waypoint arrival');
      legs.push({ legIndex: raw.legIndex, start: progress, end: progress, coordinates: [...points.at(-1)] });
    }
    const step = structuredClone(raw);
    step.startMeters = progress;
    for (let index = 1; index < points.length; index++) {
      const length = distance(points[index - 1], points[index]);
      if (length < 0.01) continue;
      segments.push({ a: [...points[index - 1]], b: [...points[index]], start: progress, length, bearing: heading(points[index - 1], points[index]), step: steps.length, legIndex: raw.legIndex });
      progress += length;
    }
    step.endMeters = progress;
    steps.push(step);
    legs.at(-1).end = progress;
    legs.at(-1).coordinates = [...points.at(-1)];
    previous = points.at(-1); previousLeg = raw.legIndex;
  }
  const suppliedDistance = steps.reduce((sum, step) => sum + step.distanceMeters, 0), suppliedDuration = steps.reduce((sum, step) => sum + step.durationSeconds, 0);
  if (Math.abs(suppliedDistance - route.distanceMeters) > Math.max(5, route.distanceMeters * 0.01) || Math.abs(suppliedDuration - route.durationSeconds) > Math.max(5, route.durationSeconds * 0.01)) throw new TypeError('Guidance metrics do not describe this route');
  if (!segments.length || legs.some(leg => leg.end <= leg.start) || steps.at(-1).maneuver.type !== 'arrive' || distance(route.geometry.coordinates[0], segments[0].a) > 50 || distance(route.geometry.coordinates.at(-1), segments.at(-1).b) > 50 || Math.abs(progress - route.distanceMeters) > Math.max(100, route.distanceMeters * 0.25)) throw new TypeError('Guidance does not describe this route');
  return { segments, steps, legs, total: progress, distanceMeters: route.distanceMeters, durationSeconds: route.durationSeconds };
}

function projection(point, segment) {
  const cosine = Math.cos(point[1] * RAD), scale = EARTH * RAD;
  const x = (segment.b[0] - segment.a[0]) * cosine * scale, y = (segment.b[1] - segment.a[1]) * scale;
  const px = (point[0] - segment.a[0]) * cosine * scale, py = (point[1] - segment.a[1]) * scale;
  const t = Math.max(0, Math.min(1, (px * x + py * y) / (x * x + y * y)));
  return { coordinates: [segment.a[0] + (segment.b[0] - segment.a[0]) * t, segment.a[1] + (segment.b[1] - segment.a[1]) * t], distance: Math.hypot(px - x * t, py - y * t), progress: segment.start + segment.length * t, segment };
}

/** Call update with a fresh device fix; use now=timestamp only for explicitly simulated replay. */
export function createDrivingSession(route, { simulated = false, waypointLabels = [] } = {}) {
  const model = prepare(route);
  if (typeof simulated !== 'boolean' || !Array.isArray(waypointLabels) || waypointLabels.length > 8 || !waypointLabels.every(text)) throw new TypeError('Invalid driving options');
  let status = 'waiting', fixStatus = 'waiting', progress = 0, legIndex = 0, car = null, lastFix = null, rejectedCount = 0, rejectedSince = null, offRoute = false, rerouteRequested = false, voiceEvents = [];
  const spoken = new Set();
  const snapshot = () => {
    const leg = model.legs[legIndex], index = model.steps.findIndex(step => step.legIndex === legIndex && step.endMeters > progress + 0.5);
    const current = index >= 0 ? model.steps[index] : model.steps.filter(step => step.legIndex === legIndex).at(-1);
    const next = current ? model.steps.find(step => step.legIndex === legIndex && step.stepIndex === current.stepIndex + 1) ?? null : null;
    const ratio = Math.min(1, Math.max(0, progress / model.total));
    const stepSeconds = model.steps.reduce((sum, step) => sum + (step.endMeters <= progress ? 0 : step.durationSeconds * (step.endMeters > step.startMeters ? Math.min(1, (step.endMeters - progress) / (step.endMeters - step.startMeters)) : 1)), 0);
    const suppliedSeconds = model.steps.reduce((sum, step) => sum + step.durationSeconds, 0);
    return structuredClone({ status, fixStatus, simulated, car, progressMeters: progress, remainingDistanceMeters: model.distanceMeters * (1 - ratio), remainingDurationSeconds: suppliedSeconds > 0 ? stepSeconds * model.durationSeconds / suppliedSeconds : model.durationSeconds * (1 - ratio), estimates: true, currentStep: current ?? null, nextStep: next, maneuverDistanceMeters: next ? Math.max(0, next.startMeters - progress) : Math.max(0, leg.end - progress), waypoint: status === 'waypoint' ? { legIndex, label: waypointLabels[legIndex] ?? '' } : null, offRoute, rerouteRequested, voiceEvents });
  };
  const update = (fix, { now = Date.now() } = {}) => {
    voiceEvents = [];
    if (status === 'stopped' || status === 'arrived') return snapshot();
    if (!fix || !coordinate(fix.coordinates) || !finite(fix.timestamp) || !finite(now) || !finite(fix.accuracyMeters) || fix.accuracyMeters <= 0 || fix.accuracyMeters > 35 || fix.timestamp > now + 2000 || now - fix.timestamp > 15000 || (lastFix && fix.timestamp <= lastFix.timestamp) || (simulated ? fix.simulated !== true : fix.simulated !== undefined && fix.simulated !== false) || (fix.headingDegrees != null && (!finite(fix.headingDegrees) || fix.headingDegrees < 0 || fix.headingDegrees >= 360)) || (fix.speedMetersPerSecond != null && (!finite(fix.speedMetersPerSecond) || fix.speedMetersPerSecond < 0 || fix.speedMetersPerSecond > 70))) {
      fixStatus = 'unreliable'; rerouteRequested = false; rejectedCount = 0; rejectedSince = null; return snapshot();
    }
    const delta = lastFix ? Math.max(0, (fix.timestamp - lastFix.timestamp) / 1000) : 0;
    if (lastFix && distance(lastFix.coordinates, fix.coordinates) > 80 + Math.min(delta, 30) * 55) {
      fixStatus = 'jump'; rerouteRequested = false; rejectedCount = 0; rejectedSince = null; return snapshot();
    }
    if (status === 'waypoint') { lastFix = structuredClone(fix); fixStatus = 'waypoint'; return snapshot(); }
    const leg = model.legs[legIndex];
    const forward = lastFix ? 45 + Math.min(delta, 15) * 55 : 250;
    const tolerance = Math.min(30, Math.max(15, fix.accuracyMeters));
    const candidates = model.segments.filter(segment => segment.legIndex === legIndex && segment.start + segment.length >= progress - 20 && segment.start <= Math.min(leg.end, progress + forward)).map(segment => projection(fix.coordinates, segment)).filter(candidate => candidate.progress >= progress - 20 && candidate.progress <= progress + forward && candidate.distance <= tolerance && !(fix.headingDegrees != null && (fix.speedMetersPerSecond ?? 0) >= 2 && angleDifference(fix.headingDegrees, candidate.segment.bearing) > 100));
    candidates.sort((a, b) => a.distance - b.distance || a.progress - b.progress);
    const best = candidates[0];
    const ambiguous = best && candidates.some(candidate => Math.abs(candidate.progress - best.progress) > 60 && candidate.distance <= best.distance + 5 && angleDifference(candidate.segment.bearing, best.segment.bearing) < 60);
    lastFix = structuredClone(fix);
    if (!best || ambiguous) {
      fixStatus = ambiguous ? 'ambiguous' : 'off-route';
      car = { coordinates: [...fix.coordinates], headingDegrees: fix.headingDegrees ?? car?.headingDegrees ?? null, matched: false };
      if (ambiguous) { rejectedCount = 0; rejectedSince = null; } else { rejectedCount++; rejectedSince ??= fix.timestamp; }
      offRoute = !ambiguous;
      rerouteRequested = rejectedCount >= 3 && fix.timestamp - rejectedSince >= 3000;
      return snapshot();
    }
    fixStatus = 'matched'; status = 'driving'; rejectedCount = 0; rejectedSince = null; offRoute = false; rerouteRequested = false;
    progress = Math.max(progress, best.progress);
    car = { coordinates: [...best.coordinates], headingDegrees: best.segment.bearing, matched: true };
    if (leg.end - progress <= 20 && distance(fix.coordinates, leg.coordinates) <= Math.min(25, Math.max(12, fix.accuracyMeters))) {
      progress = leg.end;
      status = legIndex < model.legs.length - 1 ? 'waypoint' : 'arrived';
      voiceEvents.push({ id: `arrival:${legIndex}`, step: structuredClone(model.steps.filter(step => step.legIndex === legIndex).at(-1)), thresholdMeters: 0 });
    } else {
      const next = model.steps.find(step => step.legIndex === legIndex && step.startMeters > progress + 1 && step.maneuver.type !== 'depart' && step.maneuver.type !== 'notification');
      if (next) for (const thresholdMeters of [500, 100, 25]) {
        const id = `${next.legIndex}:${next.stepIndex}:${thresholdMeters}`;
        if (next.startMeters - progress <= thresholdMeters && !spoken.has(id)) {
          // Emit only the closest new threshold; crossing a threshold does not create a queue of outdated prompts.
          voiceEvents = [{ id, step: structuredClone(next), thresholdMeters }];
          spoken.add(id);
        }
      }
    }
    return snapshot();
  };
  return { update, snapshot, continueWaypoint() {
    voiceEvents = [];
    if (status !== 'waypoint') return snapshot();
    legIndex++; progress = model.legs[legIndex].start; status = 'waiting'; lastFix = null; fixStatus = 'waiting'; car = null; return snapshot();
  }, stop() { status = 'stopped'; voiceEvents = []; return snapshot(); } };
}

/** Development playback follows provider geometry. These fixes must never be represented as device GPS. */
export function createRouteReplay(route, { spacingMeters = 15, startTime = Date.now(), intervalMs = 1000 } = {}) {
  const model = prepare(route);
  if (spacingMeters * 1000 / intervalMs > 55 || !finite(spacingMeters) || spacingMeters < 5 || spacingMeters > 100 || !finite(startTime) || !finite(intervalMs) || intervalMs < 250 || intervalMs > 5000 || Math.ceil(model.total / spacingMeters) + model.legs.length > 20000) throw new TypeError('Replay is too large or invalid');
  const samples = []; let timestamp = startTime;
  for (const leg of model.legs) {
    const segments = model.segments.filter(segment => segment.legIndex === leg.legIndex);
    let segmentIndex = 0;
    for (let progress = leg.start; ; progress = Math.min(leg.end, progress + spacingMeters)) {
      while (segmentIndex < segments.length - 1 && segments[segmentIndex].start + segments[segmentIndex].length < progress) segmentIndex++;
      const segment = segments[segmentIndex], fraction = Math.min(1, Math.max(0, (progress - segment.start) / segment.length));
      samples.push({ coordinates: [segment.a[0] + (segment.b[0] - segment.a[0]) * fraction, segment.a[1] + (segment.b[1] - segment.a[1]) * fraction], accuracyMeters: 3, timestamp, headingDegrees: segment.bearing, speedMetersPerSecond: spacingMeters * 1000 / intervalMs, simulated: true, legIndex: leg.legIndex });
      timestamp += intervalMs;
      if (progress >= leg.end) break;
    }
  }
  return samples;
}
