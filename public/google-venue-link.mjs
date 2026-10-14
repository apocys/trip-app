import {icon} from './icons.mjs';
const namespaces=new Set(['hotel-directory','hotel-liteapi','restaurant-osm','charging-irve','motorway-osm']);
const control=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Shared bounded source descriptor; no Google identity or rating is inferred. */
export function googleVenueDescriptor(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const {namespace,id,name,address,coordinates}=input;
 if(!namespaces.has(namespace)||typeof id!=='string'||!/^[A-Za-z0-9_.:-]{1,200}$/.test(id)||typeof name!=='string'||!name.trim()||name.length>200||control.test(name)||typeof address!=='string'||!address.trim()||address.length>500||control.test(address)||!Array.isArray(coordinates)||coordinates.length!==2||Reflect.ownKeys(coordinates).length!==3||!Object.hasOwn(coordinates,0)||!Object.hasOwn(coordinates,1)||!coordinates.every(Number.isFinite)||Math.abs(coordinates[0])>180||Math.abs(coordinates[1])>90)return null;
 return {namespace,id,name:name.normalize('NFC').trim().replace(/\s+/g,' '),address:address.normalize('NFC').trim().replace(/\s+/g,' '),coordinates:[...coordinates]};
}
/** Source identity only; a button is not a Google place match or rating. */
export function googleVenueButton(input,language='en'){
 const descriptor=googleVenueDescriptor(input);if(!descriptor)return '';
 return `<button type="button" class="secondary-button google-venue-open" data-google-venue="${escape(JSON.stringify(descriptor))}">${icon('star')}${escape(language==='fr'?'Note et avis Google':'Google rating & reviews')}</button>`;
}
