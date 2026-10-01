import test from 'node:test';
import assert from 'node:assert/strict';
import {drivingMessages,drivingInstruction} from '../public/driving-i18n.mjs';
const t=language=>key=>drivingMessages[language][key]??key;
test('spoken turn guidance names the actual provider road in both languages',()=>{const step={name:'Rue de Rivoli',maneuver:{type:'turn',modifier:'left'}};assert.match(drivingInstruction(step,t('en')),/left.*Rue de Rivoli/);assert.match(drivingInstruction(step,t('fr')),/à gauche.*Rue de Rivoli/);});
test('roundabout guidance never invents an exit number',()=>{assert.equal(drivingInstruction({maneuver:{type:'roundabout'}},t('en')),'Follow the roundabout');assert.match(drivingInstruction({maneuver:{type:'roundabout',exit:3}},t('fr')),/sortie 3/);});
test('numeric and embedded coordinates do not reach a spoken or visible street label',()=>{assert.equal(drivingInstruction({name:'48.858, 2.294',maneuver:{type:'depart'}},t('en')),'Head along the road');assert.equal(drivingInstruction({name:'Reported street (48.858, 2.294)',maneuver:{type:'depart'}},t('en')),'Head along Reported street');});
