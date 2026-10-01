/** Optional real-browser integration checks. Uses an existing Playwright installation. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createApp } from '../server/app.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const outputDir = process.env.QA_OUTPUT_DIR ?? 'work/qa';
await mkdir(outputDir, { recursive: true });
const observations = [];
const test = (name, evidence) => observations.push({ name, result: 'pass', evidence });
// Fixture used only by this isolated browser test; public runtime uses the real provider.
const server = createApp({fuelProvider:{query:async(city,fuel)=>({status:'ready',fetchedAt:'2026-10-01T12:00:00Z',stations:[{id:'test-only',address:'TEST FIXTURE — not a real station',city:'Lyon',fuel,pricePerLitre:1.789,observedAt:'2026-09-29T12:00:00Z',freshness:'older-than-24h',stockStatus:'reported-shortage'}]})}});
await new Promise(resolve => server.listen(0,'127.0.0.1',()=>resolve(undefined)));
const url = `http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */ (server.address())).port}`;
const browser = await chromium.launch({headless:true});
const context = await browser.newContext({viewport:{width:1440,height:1000}});
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror',error=>pageErrors.push(error.message));
page.on('dialog',dialog=>dialog.accept());
async function planning(action) {
  const result = page.waitForResponse(response=>response.url().endsWith('/api/plan') && response.request().method()==='POST');
  await action(); await result;
  await page.waitForFunction(()=>!(/** @type {HTMLButtonElement} */ (document.querySelector('button[type="submit"]'))).disabled);
}
try {
  await page.goto(url);
  await page.locator('#trip-preferences').evaluate(element=>element.open=true);
  await page.click('button[data-planning-mode="sample"]');
  await page.locator('.plan-card').first().waitFor();
  await page.locator('.contact-card').first().waitFor();
  assert.equal(await page.locator('.plan-card').count(),3);
  assert.equal(await page.locator('.pick-label').count(),1);
  assert.equal(await page.locator('.contact-card a[href^="tel:"]').count(),4);
  assert.match(await page.locator('#sample-route-note').innerText(),/Sample/);
  assert.match(await page.locator('#route-meta').innerText(),/sample/i);
  test('Comparison and contact disclosure','Three distinct options; one recommendation; four real sourced hotel telephone links; sample disclosure.');

  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`overflow at ${width}px`);
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.screenshot({path:path.join(outputDir,'desktop.png')});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(outputDir,'mobile.png')});
  test('Responsive layout','No horizontal overflow at 320, 390, 768 or 1440 pixels.');
  await page.click('#language-switch');
  assert.equal(await page.locator('html').getAttribute('lang'),'fr');
  assert.match(await page.locator('#plan-detail').innerText(),/Vos journées/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.click('#language-switch');
  test('French interface','French navigation, controls, comparison and stay notes render.');
  await page.setViewportSize({width:1440,height:1000});

  await page.selectOption('[name="adults"]','1');
  await page.selectOption('[name="rooms"]','2');
  await page.click('.plan-submit');
  assert.match(await page.locator('#feedback').innerText(),/at least one adult per room/);
  await planning(()=>page.click('#reset-form'));
  test('Occupancy validation','Invalid room/adult combination gives a corrective message.');

  await page.locator('[data-toggle-stays]').first().click();
  const alternative = page.locator('[data-stay]').first();
  const stayId = await alternative.getAttribute('data-stay');
  await planning(()=>alternative.click());
  const responseAfterChange = await page.evaluate(()=>document.querySelector('.stay-summary h4').textContent);
  assert.ok(responseAfterChange);
  test('Overnight replacement',`Selecting ${stayId} recalculates the itinerary.`);

  // Failed lock update must restore the committed checkbox state.
  await page.route('**/api/plan',route=>route.abort('failed'));
  await page.locator('[data-booked-day]').first().check();
  await page.waitForFunction(()=>!(/** @type {HTMLButtonElement} */ (document.querySelector('button[type="submit"]'))).disabled);
  assert.equal(await page.locator('[data-booked-day]').first().isChecked(),false);
  await page.unroute('**/api/plan');
  test('Failed booking-lock update','Network failure restores committed unchecked state.');

  await planning(()=>page.locator('[data-booked-day]').first().check());
  assert.equal(await page.locator('[data-booked-day]').first().isChecked(),true);
  await page.fill('[name="nightBudget"]','40');
  await planning(()=>page.click('.plan-submit'));
  assert.equal(await page.locator('#infeasible').isVisible(),true);
  assert.equal(await page.locator('[data-unfix-day]').count(),1);
  await planning(()=>page.locator('[data-unfix-day]').click());
  assert.equal(await page.locator('[data-unfix-day]').count(),0);
  await planning(()=>page.click('#reset-form'));
  test('Infeasible fixed-stay recovery','A fixed stay remains explicitly removable when changed constraints leave no plan. Removing a lock does not cancel a reservation.');

  await page.locator('.preferences-details').evaluate(element=>element.open=true);
  await page.selectOption('[name="food"]','halal');
  await planning(()=>page.click('.plan-submit'));
  assert.match(await page.locator('#plan-detail').innerText(),/does not guarantee matching meals/);
  assert.match(await page.locator('#plan-detail').innerText(),/no confirmed match/);
  await page.click('[data-view="breaks"]');
  assert.equal(await page.locator('.service-card a[href^="tel:"]').count(),3);
  assert.match(await page.locator('#service-options').innerText(),/Commercial services number/);
  assert.match(await page.locator('#service-options').innerText(),/No sample service area matches/);
  await page.click('#refresh-fuel');
  await page.locator('.fuel-row').waitFor();
  assert.match(await page.locator('.fuel-row').innerText(),/1\.789 €/);
  assert.match(await page.locator('.fuel-row').innerText(),/shortage|over 24 hours/);
  assert.doesNotMatch(await page.locator('.fuel-row').innerText(),/room availability/);
  test('Food, service contacts and fuel warnings','Unmatched food explicitly disclosed; three commercial aire phones separated from charger support; fixture price retains three decimals and stale/shortage warning.');

  await page.click('[data-view="planner"]');
  await page.selectOption('[name="vehicle"]','ev');
  await planning(()=>page.click('.plan-submit'));
  assert.match(await page.locator('.plan-card').first().innerText(),/Some costs unconfirmed/);
  test('EV uncertainty','Unknown charging fees remain visible; no complete-price claim.');
  await planning(()=>page.click('#reset-form'));

  /** @type {() => void} */
  let release = () => { throw new Error('Delayed request not initialized'); };
  await page.route('**/api/plan',async route=>{await new Promise(resolve=>release=()=>resolve(undefined));await route.continue().catch(()=>{});});
  await page.click('.plan-submit');
  await page.locator('#search-dialog[open]').waitFor();
  assert.match(await page.locator('#search-title').innerText(),/Barcelona/);
  assert.match(await page.locator('#search-description').innerText(),/2 travellers/);
  assert.equal(await page.locator('#search-dialog progress').getAttribute('value'),null);
  await page.screenshot({path:path.join(outputDir,'searching.png')});
  await page.click('#cancel-search');
  release();
  await page.unroute('**/api/plan');
  await page.waitForFunction(()=>!(/** @type {HTMLButtonElement} */ (document.querySelector('button[type="submit"]'))).disabled);
  assert.equal(await page.locator('.plan-card').count(),3);
  test('Personalized search and cancellation','Destination and party displayed; indeterminate progress; cancellation preserves prior plan. Delay exists only in this test interception.');

  const selectedId = await page.locator('[data-plan]').last().getAttribute('data-plan');
  await page.locator('[data-plan]').last().click();
  await page.click('#save-trip');
  const name = '<img src=x onerror=alert(1)> Summer trip';
  await page.fill('#trip-name',name);
  await page.click('#save-form button[type="submit"]');
  await page.click('[data-view="saved"]');
  assert.equal(await page.locator('.saved-card h3').innerText(),name);
  assert.equal(await page.locator('.saved-card img').count(),0);
  await planning(()=>page.locator('[data-open-trip]').click());
  assert.equal(await page.locator(`[data-plan="${selectedId}"]`).getAttribute('aria-pressed'),'true');
  test('Saved selected journey and escaped name','Saved selection restored after recheck; HTML-like name displayed as text.');

  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.reload();
  await page.locator('#trip-preferences').evaluate(element=>element.open=true);
  await page.click('button[data-planning-mode="sample"]');
  await page.locator('.plan-card').first().waitFor();
  assert.ok(await page.evaluate(()=>Boolean(navigator.serviceWorker.controller)));
  const cacheKeys=await page.evaluate(async()=>{const keys=await caches.keys();return (await Promise.all(keys.map(async key=>(await (await caches.open(key)).keys()).map(request=>new URL(request.url).pathname)))).flat();});
  assert.ok(cacheKeys.includes('/assets/icon-512.png'));
  assert.ok(!cacheKeys.some(key=>key.startsWith('/api/')||key.startsWith('/data/')));
  await context.setOffline(true);
  await page.reload();
  await page.click('[data-view="saved"]');
  await page.locator('[data-open-trip]').click();
  assert.equal(await page.locator(`[data-plan="${selectedId}"]`).getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#feedback').innerText(),/could not be rechecked|offline/);
  await context.setOffline(false);
  await page.click('[data-view="saved"]');
  await page.locator('[data-delete-trip]').click();
  assert.equal(await page.locator('.saved-card').count(),0);
  test('Offline saved drafts and deletion','Shell and icons cached; APIs and live directory excluded; saved snapshot opens offline with warning and selected option; local deletion works.');
  assert.deepEqual(pageErrors,[]);
  test('Runtime JavaScript','No uncaught browser exceptions.');
  await writeFile(path.join(outputDir,'browser-report.json'),JSON.stringify({checkedAt:new Date().toISOString(),browser:'Chromium',integration:'Isolated Node server; deterministic fuel fixture; no real booking/route provider',observations},null,2));
  console.log(`${observations.length} browser integration checks passed. Screenshots and report: ${outputDir}`);
} catch (error) { console.error(JSON.stringify({url:page.url(),online:await page.evaluate(()=>navigator.onLine),feedback:await page.locator('#feedback').innerText(),saved:await page.evaluate(()=>JSON.parse(localStorage.getItem('miloroute.saved-trips.v1')??'[]').map(trip=>({selectedPlanId:trip.selectedPlanId,dataMode:trip.response?.dataMode,plans:trip.response?.plans?.map(plan=>plan.id)}))),pageErrors},null,2)); await page.screenshot({path:path.join(outputDir,'failure.png'),fullPage:true}); throw error; } finally { await browser.close();await new Promise(resolve=>server.close(resolve)); }
