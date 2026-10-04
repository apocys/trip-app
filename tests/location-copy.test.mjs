import test from 'node:test';
import assert from 'node:assert/strict';
import {locationMessages} from '../public/location-i18n.mjs';
import {shellMessages} from '../public/shell-i18n.mjs';

const ordinaryKeys=['addressPlaceholder','locationHelp','locationMissing','locationNotFound','locationUnavailable','mapUnavailable','heroCtaNote'];
const coordinatePrompt=/\b(?:coordinates?|latitude|longitude|GPS)\b|coordonn[eé]es/i;

for(const language of ['en','fr']){
 test(`${language} default location guidance uses addresses and map pins rather than coordinate entry`,()=>{
  for(const messages of [locationMessages[language],{...locationMessages[language],...shellMessages[language]}]){
   for(const key of ordinaryKeys){
    assert.equal(typeof messages[key],'string',key);
    assert.doesNotMatch(messages[key],coordinatePrompt,key);
   }
   assert.match(messages.locationHelp,/IGN/);
   assert.match(messages.locationHelp,/France|French|française/);
   assert.match(messages.locationUnavailable,/pin|repère|épingle/i);
   assert.match(messages.locationNotFound,/address|adresse/i);
  }
 });
 test(`${language} base privacy notice still describes provider location disclosure`,()=>{
  assert.match(locationMessages[language].locationPrivacy,/IGN/);
  assert.match(locationMessages[language].locationPrivacy,/coordinates|coordonnées/);
  assert.match(locationMessages[language].locationPrivacy,/provider|fournisseur/);
 });
}
