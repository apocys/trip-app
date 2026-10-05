/** One bounded live public-reference road preview. No paid provider, GPS, booking or production activation. */
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createApp} from '../../server/app.mjs';
import {createGeographyProvider} from '../../server/geography.mjs';
import {showWholeItinerary} from '../../scripts/browser-navigation.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const out='work/map-policy-next/live-road';await mkdir(out,{recursive:true});
const files=['public/map.mjs','public/app.js','public/driving-ui.mjs','public/location-i18n.mjs','server/geography.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async p=>[p,createHash('sha256').update(await readFile(p)).digest('hex')])));
const before=await hashes(),upstream=[],tiles=[],errors=[];
const geographyProvider=createGeographyProvider({env:{},enabled:true,fetchImpl:async(url,options)=>{const name=new URL(url);const row={host:name.host,pathname:name.pathname,startedAt:new Date().toISOString()};upstream.push(row);try{const response=await fetch(url,options);row.status=response.status;return response;}catch(error){row.error=error.message;throw error;}}});
const server=createApp({env:{},apiLimit:1000,geographyProvider});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,executablePath:process.env.QA_CHROMIUM_EXECUTABLE_PATH});
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});const page=await context.newPage();page.setDefaultTimeout(18000);
let receipt={status:'running',scope:'One actual development-only public OSRM/FOSSGIS road and IGN map preview between public Paris landmarks; replay car is simulated. No hotel/energy/toll pricing, booking, physical GPS, signed phone, account rights or production acceptance.',sourceHashes:before,upstream,tiles,errors,productionReady:false,productionDeployed:false};
try{
 page.on('pageerror',error=>errors.push(error.message));page.on('response',response=>{const url=new URL(response.url());if(url.host==='data.geopf.fr'&&url.pathname==='/wmts')tiles.push({status:response.status(),contentType:response.headers()['content-type']});});
 await context.route('**/*',route=>{const url=new URL(route.request().url());return url.origin===base||url.host==='data.geopf.fr'?route.continue():route.abort();});
 await context.addInitScript(()=>{window.testOnlyLiveGPS={current:0,watch:0};Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){window.testOnlyLiveGPS.current++;throw Error('GPS is outside this public-landmark check');},watchPosition(){window.testOnlyLiveGPS.watch++;throw Error('GPS is outside this replay check');},clearWatch(){}}});});
 await page.goto(base);await page.locator('#traveller-profile-button svg').waitFor();if(await page.locator('html').getAttribute('lang')!=='en')await page.click('#language-switch');await page.click('[data-trip-interface-mode="customize"]');
 for(const [which,query]of [['origin','5 avenue Anatole France, Paris'],['destination','128 avenue des Champs-Élysées, Paris']]){await page.fill(`#location-${which}`,query);await page.click(`[data-lookup-point="${which}"]`);await page.locator(`#${which}-matches .location-match`).first().click();await page.waitForTimeout(125);}
 const reply=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/route');await page.click('.plan-submit');const road=await(await reply).json();receipt.road={status:road.status,source:road.source,dataMode:road.dataMode,fetchedAt:road.fetchedAt,routeCount:road.routes?.length};assert.equal(road.status,'ready',JSON.stringify(receipt.road));await page.locator('[data-road-id]').first().waitFor();
 const selected=road.routes[0];Object.assign(receipt.road,{distanceMeters:selected.distanceMeters,durationSeconds:selected.durationSeconds,geometryPoints:selected.geometry.coordinates.length,guidanceStatus:selected.guidance?.status});assert.ok(selected.geometry.coordinates.length>2,'Actual road geometry must have road bends');
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.route-map__tiles img')).filter(image=>image.complete&&image.naturalWidth>0).length>=4);
 await page.locator('#sheet-toggle').evaluate(node=>{if(node.getAttribute('aria-expanded')==='true')node.click();});await page.locator('#toast').waitFor({state:'hidden'});await page.screenshot({path:out+'/real-road-en-390.png'});
 await page.locator('#sheet-toggle').evaluate(node=>{if(node.getAttribute('aria-expanded')==='false')node.click();});await page.click('#navigate-route');await showWholeItinerary(page);const disclosure=page.locator('[data-driving-preview]').locator('xpath=ancestor::details[1]');await disclosure.locator('summary').click();await page.click('[data-driving-preview]');await page.locator('.route-map__car').waitFor();await page.click('[data-drive-pause]');await page.click('[data-drive-follow]');await page.waitForTimeout(700);await page.screenshot({path:out+'/real-road-replay-car-en-390.png'});
 assert.match(await page.locator('.drive-top').innerText(),/REPLAY/i);assert.equal(await page.locator('[data-map-route-fix]').getAttribute('href'),'https://www.openstreetmap.org/fixthemap');assert.deepEqual(await page.evaluate(()=>window.testOnlyLiveGPS),{current:0,watch:0});
 receipt.renderedTiles=await page.locator('.route-map__tiles img').evaluateAll(images=>images.filter(image=>image.complete&&image.naturalWidth>0).length);assert.ok(receipt.renderedTiles>0);assert.ok(tiles.some(tile=>tile.status===200&&tile.contentType?.includes('image/png')));assert.deepEqual(errors,[]);receipt.status='pass';receipt.gps={current:0,watch:0};receipt.screenshots=['real-road-en-390.png','real-road-replay-car-en-390.png'];assert.deepEqual(await hashes(),before);
}catch(error){receipt.status='fail';receipt.error=error.message;receipt.stack=error.stack;await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(error.message);process.exitCode=1;}
finally{receipt.sourceHashesAfter=await hashes();receipt.finishedAt=new Date().toISOString();await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2)+'\n');await context.close();await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
console.log(JSON.stringify({status:receipt.status,upstreamCalls:upstream.length,road:receipt.road,tiles:tiles.length,error:receipt.error,gps:receipt.gps},null,2));
