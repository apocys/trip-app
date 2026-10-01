/** A point report ages while the screen stays open. Never retain a green state indefinitely. */
export function reportTimestampIsFresh(point,now=Date.now()) {
  const observed=typeof point?.availabilityObservedAt==='string'?Date.parse(point.availabilityObservedAt):NaN;
  return point?.availabilityFreshness==='fresh' && Number.isFinite(observed) && observed<=now && now-observed<=180000;
}

export function pointReportIsFresh(point,now=Date.now()) {
 return reportTimestampIsFresh(point,now)&&['available','occupied','unavailable'].includes(point?.availability);
}
