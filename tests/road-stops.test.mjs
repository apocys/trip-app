import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestedRoadStops} from '../shared/road-stops.mjs';
const route={durationSeconds:11*3600,geometry:{type:'LineString',coordinates:[[2,48],[3,46],[4,44]]}};
test('road anchors split reported driving days, preserve destination and advance overnight dates',()=>{
  const anchors=suggestedRoadStops(route,{maxDailyDrivingHours:6,departureDate:'2026-12-31'});
  assert.equal(anchors.length,2);assert.equal(anchors[0].kind,'overnight-anchor');assert.equal(anchors[0].checkin,'2026-12-31');assert.equal(anchors[0].checkout,'2027-01-01');assert.equal(anchors[1].checkin,'2027-01-01');assert.deepEqual(anchors[1].coordinates,[4,44]);assert.equal(anchors[0].detourStatus,'unverified');assert.equal(anchors[0].planningBasis,'distance-only');assert.ok(anchors.every(anchor=>anchor.estimatedDrivingSeconds===null));assert.ok(anchors[0].coordinates[1]>44&&anchors[0].coordinates[1]<48);
});
test('road anchor validation prevents excessive searches and impossible dates',()=>{
  for(const input of [{maxDailyDrivingHours:0,departureDate:'2026-01-01'},{maxDailyDrivingHours:6,departureDate:'2026-02-30'}])assert.throws(()=>suggestedRoadStops(route,input));
  assert.throws(()=>suggestedRoadStops({...route,durationSeconds:1000000},{maxDailyDrivingHours:2,departureDate:'2026-01-01'}));
  const one=suggestedRoadStops({...route,durationSeconds:3600},{maxDailyDrivingHours:6,departureDate:'2026-01-01'});assert.equal(one.length,1);assert.equal(one[0].kind,'destination');assert.equal(one[0].planningBasis,'route-total');assert.equal(one[0].estimatedDrivingSeconds,3600);
});
