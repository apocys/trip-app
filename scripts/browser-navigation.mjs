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
