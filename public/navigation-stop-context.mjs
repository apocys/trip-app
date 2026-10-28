import {normalizeTripStops} from './trip-stops.mjs';
import {navigationJourneyIdentity,projectNavigationJourney} from './navigation-progress.mjs';
import {projectTripTimeline} from './trip-timeline.mjs';
const pointKey=point=>JSON.stringify({label:point?.label,coordinates:point?.coordinates});
/** Context follows the exact planned next place. Reached declarations never rebase its
 * clock to now; public contacts and reservation notes carry no booking authority. */
export function projectNavigationStopContext(journey,timelineInput){
 try{
  if(!journey||journey.complete)return null;
  const {snapshot,departureDate}=journey,expected=projectNavigationJourney(snapshot,departureDate,journey.progress);
  if(expected.complete||expected.stopId!==journey.stopId||pointKey(expected.leg.destination)!==pointKey(journey.leg?.destination))return null;
  const stops=normalizeTripStops(snapshot.stops??[]),stop=expected.stopId?stops.find(row=>row.id===expected.stopId):null;
  const stay=stop?.kind==='stay'?{checkin:stop.checkin,checkout:stop.checkout,nights:stop.checkin&&stop.checkout?(Date.parse(stop.checkout)-Date.parse(stop.checkin))/86400000:null,reservation:stop.reservation}:null;
  const context={stopId:expected.stopId,label:expected.leg.destination.label,kind:stop?.kind??'destination',arrivalInstant:null,timeZone:null,expiresAt:null,stay,phone:stop?.phone??null,sourceUrl:stop?.sourceUrl??null};
  if(!timelineInput)return context;
  try{
   // Reject detached context even when its stop ID happens to match this journey.
   if(timelineInput.departureDate!==departureDate||navigationJourneyIdentity({...timelineInput.snapshot,stops:timelineInput.stops},timelineInput.departureDate)!==expected.itineraryKey||timelineInput.snapshot?.selectedRouteId!==snapshot.selectedRouteId||timelineInput.snapshot?.result!==snapshot.result&&JSON.stringify(timelineInput.snapshot?.result)!==JSON.stringify(snapshot.result)||timelineInput.origin&&pointKey(timelineInput.origin)!==pointKey(snapshot.origin)||timelineInput.destination&&pointKey(timelineInput.destination)!==pointKey(snapshot.destination))return context;
   const timeline=projectTripTimeline({...timelineInput,snapshot,departureDate}),row=timeline.days.flatMap(day=>day.rows).find(row=>expected.stopId?row.type==='stop'&&row.stopId===expected.stopId:row.type==='destination');
   if(timeline.source==='estimated'&&row?.instant){context.arrivalInstant=row.instant;context.timeZone=timeline.timeZone;context.expiresAt=timeline.expiresAt;}
  }catch{/* Unknown timing keeps useful, strictly validated public stop context. */}
  return context;
 }catch{return null;}
}
