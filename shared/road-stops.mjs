// Anchors divide the reported road by distance, not a promised arrival time.
// Search results still need a separate, verified detour and opening-hours check.
const radians = value => value * Math.PI / 180;
function distance(a, b) {
  const lat = radians(b[1] - a[1]), lon = radians(b[0] - a[0]);
  const h = Math.sin(lat / 2) ** 2 + Math.cos(radians(a[1])) * Math.cos(radians(b[1])) * Math.sin(lon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
export function suggestedRoadStops(route, {maxDailyDrivingHours = 6, departureDate = ''} = {}) {
  const points = route?.geometry?.coordinates;
  if (route?.geometry?.type !== 'LineString' || !Array.isArray(points) || points.length < 2 || points.length > 20000 || points.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)) throw new Error('Invalid road geometry.');
  if (!Number.isFinite(route.durationSeconds) || route.durationSeconds < 0 || !Number.isFinite(maxDailyDrivingHours) || maxDailyDrivingHours < 2 || maxDailyDrivingHours > 10) throw new Error('Invalid driving duration.');
  const date = new Date(`${departureDate}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate ?? '') || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== departureDate) throw new Error('Invalid departure date.');
  const days = Math.max(1, Math.ceil(route.durationSeconds / (maxDailyDrivingHours * 3600)));
  if (days > 14) throw new Error('Trip exceeds fourteen driving days.');
  const lengths = points.slice(1).map((point, i) => distance(points[i], point));
  const total = lengths.reduce((sum, value) => sum + value, 0);
  const anchors = [];
  for (let day = 1; day <= days; day++) {
    let remaining = total * day / days, coordinates = [...points.at(-1)];
    for (let i = 0; day < days && i < lengths.length; i++) {
      if (remaining <= lengths[i] && lengths[i] > 0) {
        const ratio = remaining / lengths[i];
        const lonDelta = ((points[i + 1][0] - points[i][0] + 540) % 360) - 180;
        coordinates = [((points[i][0] + lonDelta * ratio + 540) % 360) - 180, points[i][1] + (points[i + 1][1] - points[i][1]) * ratio]; break;
      }
      remaining -= lengths[i];
    }
    const checkin = new Date(date); checkin.setUTCDate(checkin.getUTCDate() + day - 1);
    const checkout = new Date(checkin); checkout.setUTCDate(checkout.getUTCDate() + 1);
    anchors.push({day,kind: day === days ? 'destination' : 'overnight-anchor',coordinates,checkin:checkin.toISOString().slice(0,10),checkout:checkout.toISOString().slice(0,10),estimatedDrivingSeconds:Math.round(route.durationSeconds / days),detourStatus:'unverified',approximate:true});
  }
  return anchors;
}
