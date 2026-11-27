import {createMotorwayAreasProvider} from '../server/motorway-areas.mjs';
import {createGoogleVenues} from '../server/google-venues.mjs';
import {createGoogleVenueAdmissions} from '../server/google-venue-admissions.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createGeographyProvider} from '../server/geography.mjs';
import {createEvVehicleCatalog} from '../server/ev-vehicles.mjs';
const services=createLiveTripServices();
const budget=await services.budget.status();
const geography=createGeographyProvider({budget:services.budget});
const capabilities=services.capabilities();
const motorwayAreas=createMotorwayAreasProvider({budget:services.budget}).capabilities();
const googleAdmissions=createGoogleVenueAdmissions();
const googleViews=await googleAdmissions.preflight();
const googleVenues=createGoogleVenues();
const googleConfiguration=googleVenues.capabilities();
const catalog=await createEvVehicleCatalog().query();
console.log(JSON.stringify({check:'configuration-only',upstreamHealth:'not-probed',productionReady:false,motorwayAreas,routing:geography.capabilities(),providers:capabilities,googleVenues:{configuration:googleConfiguration,admissions:googleViews},vehicleCatalog:{status:catalog.status,count:catalog.vehicles.length},budget},null,2));
const selected=[['hotels',process.env.TRIP_HOTELS_ENABLED==='true',capabilities.hotels.configured],['tolls',process.env.TRIP_TOLLS_ENABLED==='true',capabilities.tolls.configured],['ev',process.env.TRIP_EV_PRICES_ENABLED==='true',capabilities.evTariffs.configured],['routing',process.env.TRIP_ROUTING_PROVIDER==='tomtom',geography.capabilities().routing==='configured']];
if(selected.some(([name,enabled,configured])=>enabled&&(!configured||!budget.providers[String(name)]?.enabled)))process.exitCode=1;
if(process.env.TRIP_ROUTING_PROVIDER==='ign' && geography.capabilities().routing!=='configured')process.exitCode=1;
if(process.env.TRIP_EV_PRICES_ENABLED==='true'&&catalog.status!=='ready')process.exitCode=1;

if(process.env.TRIP_RESTAURANTS_ENABLED==='true'&&(!capabilities.restaurants.enabled||process.env.NODE_ENV==='production'&&!budget.providers.restaurants?.enabled))process.exitCode=1;

if(process.env.TRIP_MOTORWAY_AREAS_ENABLED==='true'&&(!motorwayAreas.enabled||process.env.NODE_ENV==='production'&&!budget.providers.restaurants?.enabled))process.exitCode=1;

if(process.env.TRIP_GOOGLE_VENUES_ENABLED==='true'&&(!googleConfiguration.configured||!googleViews.ready))process.exitCode=1;
await Promise.all([googleAdmissions.close(),googleVenues.close(),services.budget.close()]);
