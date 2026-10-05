import test from 'node:test';
import assert from 'node:assert/strict';
import {GUEST_COUNTRY_CODES,guestCountries,validGuestCountry} from '../public/guest-countries.mjs';

test('complete assigned country set presents local names with stable provider ISO2 values',()=>{
 assert.equal(GUEST_COUNTRY_CODES.length,249);assert.equal(new Set(GUEST_COUNTRY_CODES).size,249);
 for(const language of ['en','fr']){
  const options=guestCountries(language);assert.equal(options.length,249);assert.deepEqual(options.map(row=>row.code).sort(),[...GUEST_COUNTRY_CODES]);
  assert.ok(options.every(row=>validGuestCountry(row.code)&&typeof row.name==='string'&&row.name.length>2&&row.name!==row.code));
  const collator=new Intl.Collator(language);assert.ok(options.every((row,index)=>index===0||collator.compare(options[index-1].name,row.name)<=0));
 }
 assert.equal(guestCountries('en').find(row=>row.code==='DE').name,'Germany');assert.equal(guestCountries('fr').find(row=>row.code==='DE').name,'Allemagne');
 assert.equal(guestCountries('fr').find(row=>row.code==='GB').name,'Royaume-Uni');
});
test('unknown, deprecated, reserved and malformed declarations cannot silently obtain a new nationality',()=>{
 for(const raw of ['',undefined,null,'fr',' FR','FR ','France','ZZ','UK','SU','XK','CQ','AC','001',{},42])assert.equal(validGuestCountry(raw),false,String(raw));
 assert.equal(validGuestCountry('FR'),true);assert.equal(validGuestCountry('US'),true);assert.equal(validGuestCountry('AQ'),true);
 const first=guestCountries('en');first[0].code='ZZ';assert.equal(validGuestCountry('ZZ'),false);assert.ok(!guestCountries('fr').some(row=>row.code==='ZZ'));
});
