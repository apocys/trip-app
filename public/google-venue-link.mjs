import {icon} from './icons.mjs';
const namespaces=new Set(['hotel-directory','hotel-liteapi','restaurant-osm','charging-irve']);
const control=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Source identity only; a button is not a Google place match or rating. */
export function googleVenueButton({namespace,id,name,address,coordinates},language='en'){
 if(!namespaces.has(namespace)||typeof id!=='string'||!/^[A-Za-z0-9_.:-]{1,200}$/.test(id)||typeof name!=='string'||!name.trim()||name.length>200||control.test(name)||typeof address!=='string'||!address.trim()||address.length>500||control.test(address)||!Array.isArray(coordinates)||coordinates.length!==2||Reflect.ownKeys(coordinates).length!==3||!coordinates.every(Number.isFinite)||Math.abs(coordinates[0])>180||Math.abs(coordinates[1])>90)return '';
 const descriptor={namespace,id,name:name.normalize('NFC').trim().replace(/\s+/g,' '),address:address.normalize('NFC').trim().replace(/\s+/g,' '),coordinates};
 return `<button type="button" class="secondary-button google-venue-open" data-google-venue="${escape(JSON.stringify(descriptor))}">${icon('star')}${language==='fr'?'Infos Google':'Google details'}</button>`;
}
