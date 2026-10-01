import test from 'node:test';
import assert from 'node:assert/strict';
import {pointReportIsFresh} from '../public/charging-status.mjs';
test('an on-screen occupancy report expires without another provider request',()=>{
 const now=Date.now(),point={availability:'available',availabilityFreshness:'fresh',availabilityObservedAt:new Date(now-1000).toISOString()};
 assert.equal(pointReportIsFresh(point,now),true);
 assert.equal(pointReportIsFresh(point,now+180000),false);
 assert.equal(pointReportIsFresh({...point,availabilityObservedAt:new Date(now+1000).toISOString()},now),false);
 assert.equal(pointReportIsFresh({...point,availabilityFreshness:'conflict'},now),false);
 assert.equal(pointReportIsFresh({...point,availability:'unknown'},now),false);
});
