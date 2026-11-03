import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {shellMessages} from '../public/shell-i18n.mjs';
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
test('existing search sources disclose both underlying datasets and licence through safe metadata links',()=>{
 const sources=html.match(/<details\b[^>]*class="[^"]*\blocation-source\b[^"]*"[^>]*>([\s\S]*?)<\/details>/)?.[1];assert.ok(sources,'Reuse the existing search sources disclosure.');
 for(const url of ['https://www.data.gouv.fr/datasets/base-adresse-nationale','https://www.data.gouv.fr/datasets/bd-topo-r','https://www.data.gouv.fr/pages/legal/licences/etalab-2-0']){
  const tag=[...sources.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].find(match=>match[1].includes(`href="${url}"`));assert.ok(tag,`Missing official source link: ${url}`);assert.match(tag[1],/target="_blank"/);assert.match(tag[1],/rel="noopener noreferrer"/);assert.ok(tag[2].trim());
 }
 assert.match(sources,/data-i18n="locationDataSources"/);assert.match(sources,/data-i18n="locationDataAge"/);
});
test('EN/FR attribution separates source update information from lookup timestamps without invented editions',()=>{
 for(const locale of ['en','fr'])for(const key of ['locationDataSources','locationDataAge']){assert.equal(typeof shellMessages[locale][key],'string',`${locale}:${key}`);assert.ok(shellMessages[locale][key].trim());assert.doesNotMatch(shellMessages[locale][key],/\b20\d{2}-\d{2}-\d{2}\b/);}
 assert.match(shellMessages.en.locationDataSources,/metadata.*updates.*licen/i);assert.match(shellMessages.fr.locationDataSources,/métadonnées.*mises à jour.*licen/i);
 assert.match(shellMessages.en.locationDataAge,/lookup.*not.*dataset/i);assert.match(shellMessages.fr.locationDataAge,/recherche.*pas.*données/i);
 assert.match(html,/data-i18n="locationPrivacy"/,'Preserve the existing transmission and device-storage disclosure.');
});
