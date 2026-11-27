// OSRM v5.24 RouteStep / StepManeuver. Instructions are provider data, never
// guessed from the overview geometry. An incomplete instruction set cannot drive.
const TYPES = new Set(['turn','new name','depart','arrive','merge','ramp','on ramp','off ramp','fork','end of road','use lane','continue','roundabout','rotary','roundabout turn','notification','exit roundabout','exit rotary']);
const MODIFIERS = new Set(['uturn','sharp right','right','slight right','straight','slight left','left','sharp left']);
const INDICATIONS = new Set(['none',...MODIFIERS]);
const unavailable = () => ({status:'unavailable',steps:[]});
const number = (value,maximum) => typeof value==='number' && Number.isFinite(value) && value>=0 && value<=maximum;
const coordinate = value => Array.isArray(value) && value.length===2 && Object.keys(value).length===2 && value.every(n=>typeof n==='number'&&Number.isFinite(n)) && Math.abs(value[0])<=180 && Math.abs(value[1])<=90;
const text = value => {
  if(value===undefined)return '';
  if(typeof value!=='string'||value.length>240||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value))throw new Error('guidance-text');
  return value.normalize('NFC').trim();
};
const near = (a,b) => {
  if(!coordinate(a)||!coordinate(b))return false;
  const radians=Math.PI/180;
  const north=(a[1]-b[1])*radians, east=(a[0]-b[0])*radians*Math.cos((a[1]+b[1])*radians/2);
  return Math.hypot(north,east)*6371000<=5;
};
const consistent = (a,b) => Math.abs(a-b)<=Math.max(5,b*.01);

/** Keep valid preview routes usable when their provider cannot supply guidance. */
export function normalizeOsrmGuidance(candidate,expectedLegs) {
  return normalizeRoadGuidance(candidate, expectedLegs, true);
}

function normalizeRoadGuidance(candidate, expectedLegs, requireBearings) {
  try {
    if(!Number.isInteger(expectedLegs)||expectedLegs<1||expectedLegs>9||!Array.isArray(candidate?.legs)||candidate.legs.length!==expectedLegs)return unavailable();
    const steps=[]; const uniqueCoordinates=new Set(); let totalCoordinates=0, totalDistance=0,totalDuration=0, previousEnd=null;
    for(const [legIndex,leg] of candidate.legs.entries()) {
      if(!number(leg?.distance,50000000)||!number(leg?.duration,10000000)||!Array.isArray(leg.steps)||leg.steps.length<2||leg.steps.length>2000)return unavailable();
      let legDistance=0,legDuration=0;
      for(const [stepIndex,step] of leg.steps.entries()) {
        const maneuver=step?.maneuver, points=step?.geometry?.coordinates;
        if(!number(step?.distance,50000000)||!number(step?.duration,10000000)||step?.geometry?.type!=='LineString'||!Array.isArray(points)||points.length<2||points.length>20000||!points.every(coordinate))return unavailable();
        totalCoordinates+=points.length;
        for(const point of points)uniqueCoordinates.add(`${point[0]},${point[1]}`);
        if(totalCoordinates>100000||uniqueCoordinates.size>20000||steps.length>=2000||!maneuver||!coordinate(maneuver.location)||typeof maneuver.type!=='string'||!maneuver.type||maneuver.type.length>64||!/^[a-z ]+$/.test(maneuver.type))return unavailable();
        const modifier=maneuver.modifier===undefined?null:maneuver.modifier;
        if(modifier!==null&&!MODIFIERS.has(modifier))return unavailable();
        const type=TYPES.has(maneuver.type)?maneuver.type:'turn';
        if(!['depart','arrive'].includes(type)&&modifier===null)return unavailable();
        if(stepIndex===0&&type!=='depart'||stepIndex===leg.steps.length-1&&type!=='arrive'||stepIndex>0&&type==='depart'||stepIndex<leg.steps.length-1&&type==='arrive')return unavailable();
        if ([maneuver.bearing_before, maneuver.bearing_after].some(value =>
          (requireBearings || value != null) && (!number(value, 359) || !Number.isInteger(value)))) return unavailable();
        const exit=maneuver.exit===undefined?null:maneuver.exit;
        if(exit!==null&&(!Number.isInteger(exit)||exit<1||exit>99||!['roundabout','rotary','exit roundabout','exit rotary'].includes(type)))return unavailable();
        if(!near(points[0],maneuver.location)||previousEnd&&!near(previousEnd,points[0]))return unavailable();
        previousEnd=points.at(-1);
        const lanes=[];
        // Only the first intersection belongs to this maneuver. Later lanes are
        // for later intersections and must not be shown as the current instruction.
        if(step.intersections!==undefined) {
          if(!Array.isArray(step.intersections)||step.intersections.length>5000)return unavailable();
          const first=step.intersections[0];
          if(first?.lanes!==undefined) {
            if(!near(first.location,maneuver.location)||!Array.isArray(first.lanes)||first.lanes.length>16)return unavailable();
            for(const lane of first.lanes) {
              if(typeof lane?.valid!=='boolean'||!Array.isArray(lane.indications)||!lane.indications.length||lane.indications.length>9||!lane.indications.every(indication=>INDICATIONS.has(indication))||new Set(lane.indications).size!==lane.indications.length)return unavailable();
              lanes.push({indications:lane.indications.slice(),valid:lane.valid});
            }
          }
        }
        steps.push({legIndex,stepIndex,name:text(step.name),ref:text(step.ref),destinations:text(step.destinations),distanceMeters:step.distance,durationSeconds:step.duration,
          geometry:{type:'LineString',coordinates:points.map(point=>point.slice())},maneuver:{type,modifier,location:maneuver.location.slice(),bearingBefore:maneuver.bearing_before??null,bearingAfter:maneuver.bearing_after??null,exit},lanes});
        legDistance+=step.distance; legDuration+=step.duration;
      }
      if(!consistent(legDistance,leg.distance)||!consistent(legDuration,leg.duration))return unavailable();
      totalDistance+=leg.distance;totalDuration+=leg.duration;
    }
    const overview=candidate.geometry?.coordinates;
    if(!number(candidate.distance,50000000)||!number(candidate.duration,10000000)||!consistent(totalDistance,candidate.distance)||!consistent(totalDuration,candidate.duration)||!Array.isArray(overview)||!near(overview[0],steps[0].geometry.coordinates[0])||!near(overview.at(-1),previousEnd))return unavailable();
    return {status:'ready',steps};
  } catch { return unavailable(); }
}

// IGN exposes coded instructions and per-step distance/time but omits bearings.
export function normalizeIgnGuidance(payload, shape) {
  const overview = payload.geometry.coordinates;
  const retained = shape.length < overview.length ? new Set(shape.map(point => point.join(','))) : null;
  let stepCount = 0, cursor = 0;
  const samePoint = (a, b) => a?.[0] === b[0] && a?.[1] === b[1];
  try {
    const legs = payload.portions.map(portion => {
      if (!Array.isArray(portion.steps) || portion.steps.length < 2 || (stepCount += portion.steps.length) > 2000) throw new Error('provider-steps');
      const steps = portion.steps.map(step => {
        const points = step.geometry?.coordinates;
        if (step.geometry?.type !== 'LineString' || !Array.isArray(points) || points.length < 2 ||
            !points.every(coordinate) || !TYPES.has(step.instruction?.type)) throw new Error('provider-step');
        // Step shapes and the overview must describe the same ordered path.
        for (const point of points) {
          if (cursor > 0 && samePoint(overview[cursor - 1], point)) continue;
          if (!samePoint(overview[cursor], point)) throw new Error('provider-step-shape');
          cursor++;
          while (cursor < overview.length && samePoint(overview[cursor], point)) cursor++;
        }
        const coordinates = retained ? points.filter((point, i) => i === 0 || i === points.length - 1 || retained.has(point.join(','))) : points;
        return { distance: step.distance, duration: step.duration, name: step.attributes?.name,
          geometry: {type:'LineString', coordinates}, maneuver: { ...step.instruction, location: points[0] } };
      });
      return {distance:portion.distance, duration:portion.duration, steps};
    });
    if (cursor !== overview.length) return unavailable();
    return normalizeRoadGuidance({distance:payload.distance, duration:payload.duration,
      geometry:{type:'LineString',coordinates:shape}, legs}, legs.length, false);
  } catch { return unavailable(); }
}

const TOMTOM_MANEUVERS = new Map([
  ['DEPART',['depart',null]],['ARRIVE',['arrive',null]],['ARRIVE_LEFT',['arrive','left']],['ARRIVE_RIGHT',['arrive','right']],
  ['WAYPOINT_REACHED',['arrive',null]],['WAYPOINT_LEFT',['arrive','left']],['WAYPOINT_RIGHT',['arrive','right']],
  ['STRAIGHT',['continue','straight']],['FOLLOW',['continue','straight']],
  ['KEEP_RIGHT',['fork','right']],['KEEP_LEFT',['fork','left']],['BEAR_RIGHT',['turn','slight right']],['BEAR_LEFT',['turn','slight left']],
  ['TURN_RIGHT',['turn','right']],['TURN_LEFT',['turn','left']],['SHARP_RIGHT',['turn','sharp right']],['SHARP_LEFT',['turn','sharp left']],
  ['MAKE_UTURN',['turn','uturn']],['TRY_MAKE_UTURN',['turn','uturn']],
  ['ENTER_MOTORWAY',['on ramp',null]],['ENTER_FREEWAY',['on ramp',null]],['ENTER_HIGHWAY',['on ramp',null]],['ENTRANCE_RAMP',['on ramp',null]],
  ['TAKE_EXIT',['off ramp',null]],['MOTORWAY_EXIT_LEFT',['off ramp','left']],['MOTORWAY_EXIT_RIGHT',['off ramp','right']],
  ['ROUNDABOUT_CROSS',['roundabout','straight']],['ROUNDABOUT_RIGHT',['roundabout','right']],['ROUNDABOUT_LEFT',['roundabout','left']],['ROUNDABOUT_BACK',['roundabout','uturn']],
]);
const tomtomPoint = value => [value?.longitude,value?.latitude];
const same = (a,b) => a[0]===b[0]&&a[1]===b[1];
// Instruction points may fall between polyline vertices. Validate that the
// reported point is on the provider's indexed segment before splitting it.
const onSegment = (point,a,b) => {
  if(near(point,a)||near(point,b))return true;
  const scale=Math.cos(point[1]*Math.PI/180),x=(b[0]-a[0])*scale,y=b[1]-a[1];
  const denominator=x*x+y*y;
  if(!denominator)return false;
  const fraction=((point[0]-a[0])*scale*x+(point[1]-a[1])*y)/denominator;
  return fraction>=0&&fraction<=1&&near(point,[a[0]+(b[0]-a[0])*fraction,a[1]+(b[1]-a[1])*fraction]);
};

/** TomTom v1 coded instructions: monotonic offsets and actual polyline slices. */
export function normalizeTomtomGuidance(candidate,expectedLegs) {
  try {
    const instructions=candidate?.guidance?.instructions;
    if(!Number.isInteger(expectedLegs)||expectedLegs<1||expectedLegs>9||!Array.isArray(candidate?.legs)||candidate.legs.length!==expectedLegs||!Array.isArray(instructions)||instructions.length<2||instructions.length>1992)return unavailable();
    const coordinates=[],legEnds=[];
    for(const leg of candidate.legs) {
      if(!Array.isArray(leg?.points)||leg.points.length<2||leg.points.length>20000)return unavailable();
      const first=tomtomPoint(leg.points[0]);
      if(coordinates.length&&!near(coordinates.at(-1),first))return unavailable();
      for(const value of leg.points) {
        const point=tomtomPoint(value);
        if(!coordinate(point))return unavailable();
        if(!coordinates.length||!same(coordinates.at(-1),point))coordinates.push(point);
        if(coordinates.length>20000)return unavailable();
      }
      legEnds.push(coordinates.length-1);
    }
    const summary=candidate.summary;
    if(!number(summary?.lengthInMeters,50000000)||!number(summary?.travelTimeInSeconds,10000000))return unavailable();
    const records=[];let previousOffset=-1,previousTime=-1,previousIndex=-1;
    for(const instruction of instructions) {
      const location=tomtomPoint(instruction?.point),index=instruction?.pointIndex,offset=instruction?.routeOffsetInMeters,time=instruction?.travelTimeInSeconds;
      const mapped=TOMTOM_MANEUVERS.get(instruction?.maneuver);
      if(!mapped||!coordinate(location)||!Number.isInteger(index)||index<0||index>=coordinates.length||index<previousIndex||!number(offset,summary.lengthInMeters)||offset<previousOffset||!number(time,summary.travelTimeInSeconds)||time<previousTime||!onSegment(location,coordinates[index],coordinates[index+1]??coordinates[index]))return unavailable();
      const [type,modifier]=mapped;
      const exit=instruction.roundaboutExitNumber===undefined?null:instruction.roundaboutExitNumber;
      if(exit!==null&&(!Number.isInteger(exit)||exit<1||exit>99||type!=='roundabout'))return unavailable();
      const roads=instruction.roadNumbers===undefined?[]:instruction.roadNumbers;
      if(!Array.isArray(roads)||roads.length>8)return unavailable();
      const ref=roads.map(text).join(' / '); if(ref.length>240)return unavailable();
      records.push({location,index,offset,time,type,modifier,exit,name:text(instruction.street),ref,destinations:text(instruction.signpostText),waypoint:instruction.maneuver.startsWith('WAYPOINT_')});
      previousOffset=offset;previousTime=time;previousIndex=index;
    }
    const first=records[0],last=records.at(-1);
    if(first.type!=='depart'||first.index!==0||!near(first.location,coordinates[0])||first.offset>5||first.time>5||last.type!=='arrive'||last.waypoint||last.index!==coordinates.length-1||!near(last.location,coordinates.at(-1))||!consistent(last.offset,summary.lengthInMeters)||!consistent(last.time,summary.travelTimeInSeconds))return unavailable();
    const steps=[],uniqueCoordinates=new Set();let legIndex=0,stepIndex=0,totalPoints=0;
    const emit=(record,next,type=record.type,modifier=record.modifier)=>{
      const points=[record.location];
      if(next) {
        for(let index=record.index+1;index<=next.index;index++)if(!same(points.at(-1),coordinates[index]))points.push(coordinates[index]);
        if(!same(points.at(-1),next.location))points.push(next.location);
      }
      if(points.length===1)points.push(points[0].slice());
      totalPoints+=points.length;
      for(const point of points)uniqueCoordinates.add(`${point[0]},${point[1]}`);
      if(totalPoints>100000||uniqueCoordinates.size>20000||steps.length>=2000)throw new Error('guidance-size');
      steps.push({legIndex,stepIndex:stepIndex++,name:record.name,ref:record.ref,destinations:record.destinations,distanceMeters:next?next.offset-record.offset:0,durationSeconds:next?next.time-record.time:0,
        geometry:{type:'LineString',coordinates:points.map(point=>point.slice())},maneuver:{type,modifier,location:record.location.slice(),bearingBefore:null,bearingAfter:null,exit:record.exit},lanes:[]});
    };
    for(let index=0;index<records.length;index++) {
      const record=records[index],next=records[index+1];
      if(record.waypoint) {
        if(legIndex>=expectedLegs-1||!near(record.location,coordinates[legEnds[legIndex]]))return unavailable();
        emit(record,null);legIndex++;stepIndex=0;
        // LOCATION_WAYPOINT closes one leg and starts the next at the same
        // supplied point. This structural departure contains no guessed turn.
        emit(record,next,'depart',null);
      } else {
        if(index>0&&record.type==='depart'||index<records.length-1&&record.type==='arrive')return unavailable();
        emit(record,next);
      }
    }
    if(legIndex!==expectedLegs-1)return unavailable();
    return {status:'ready',steps};
  } catch { return unavailable(); }
}
