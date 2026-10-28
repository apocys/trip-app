/** Served-test action for full ordered export assertions after opening next-stop navigation.
 * Uses actual disclosures/buttons; never mutates app state or launches a receiving map. */
export async function showWholeItinerary(page){
 await page.locator('#navigation-dialog[open]').waitFor();
 const button=page.locator('#navigation-links [data-next-full]');
 if(await button.count()){
  const details=page.locator('#navigation-links .navigation-export');
  if(!await details.evaluate(node=>node.open))await details.locator('summary').click();
  await button.click();
 }
}
export async function showItineraryExport(page){
 const details=page.locator('#navigation-actions .navigation-export');
 if(!await details.evaluate(node=>node.open))await details.locator('summary').click();
}
/** User-visible stage navigation. Legacy checks must enter the setup/review
 * surface through the same buttons as travellers, never hidden-control clicks. */
export async function showTripStage(page,stage){
 if(!['trip','choose','ready'].includes(stage))throw new TypeError('trip-stage');
 const button=page.locator(`button[data-trip-stage="${stage}"]`);
 await button.click();
 await page.waitForFunction(value=>document.body.dataset.tripStage===value,stage);
}

/** Answer the optional questions through their visible controls after Show route.
 * @param {any} page
 * @param {{date?:string,time?:string,zone?:string,vehicle?:string}} [answers]
 */
export async function answerTripQuestions(page,{date,time='10:30',zone='Europe/Paris',vehicle}={}){
 await page.waitForFunction(()=>document.body.dataset.routeReady==='true');
 if(!await page.locator('#trip-questions').isVisible()){await showTripStage(page,'choose');await page.click('#revisit-trip-questions');}
 await page.locator('[data-question="time"]').waitFor();
 if(date!==undefined)await page.fill('[data-question="date"]',date);
 await page.fill('[data-question="time"]',time);
 const zoneDetails=page.locator('.question-zone');
 if(!await zoneDetails.evaluate(node=>node.open))await zoneDetails.locator('summary').click();
 await page.selectOption('[data-question="zone"]',zone);
 await page.click('[data-question-action="next"]');
 await page.click('[data-question-action="skip"]');
 if(vehicle!==undefined)await page.selectOption('[data-question="vehicle"]',vehicle);
 await page.click('[data-question-action="next"]');
 await page.locator('#question-find-stops').waitFor();
}

/** Advanced source/schedule scenarios deliberately expose the optional tools.
 * Unlike Find stops, this disclosure does not launch a new road request. */
export async function showStopTools(page){
 if(await page.locator('body').getAttribute('data-trip-interface')!=='easy')return;
 await showTripStage(page,'choose');
 const toggle=page.locator('#question-explore-stops');
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
}

/** Customize becomes available after the first useful road. Establish that road
 * with the scenario's declared addresses before opening the advanced controls. */
export async function showTripCustomization(page,{origin,destination}){
 const customize=page.locator('[data-trip-interface-mode="customize"]');
 if(!await customize.isVisible()){
  for(const [which,point] of [['origin',origin],['destination',destination]]){
   await page.fill(`#location-${which}`,point.label);
   await page.click(`[data-lookup-point="${which}"]`);
   await page.locator(`#${which}-matches .location-match`).first().click();
   // The real IGN adapter requires 100 ms between distinct address lookups.
   if(which==='origin')await page.waitForTimeout(125);
  }
  await page.click('.plan-submit');
  await page.waitForFunction(()=>document.body.dataset.routeReady==='true'&&document.body.dataset.tripStage==='choose');
 }
 await customize.click();
}
