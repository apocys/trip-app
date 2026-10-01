import {icon} from './icons.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const HOSTS=new Set(['static.wixstatic.com','www.hotel-les-negociants.com','www.hotel-montpellier-eurociel.fr','cdn.prod.website-files.com','totalenergies.com','www.autogrill.fr','www.shell.com']);
export function allowedVisualUrl(value) {try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&HOSTS.has(url.hostname)?url.href:null;}catch{return null;}}
export function propertyPhoto(registry,placeId,language,t) {
 const photo=registry?.photos?.find(item=>item.placeId===placeId&&allowedVisualUrl(item.url));
 if(!photo)return `<div class="property-photo no-photo">${icon('bed')}<span>${escape(t('photoUnavailable'))}</span></div>`;
 return `<figure class="property-photo"><span class="photo-fallback" aria-hidden="true">${icon('bed')}${escape(t('photoUnavailable'))}</span><img data-provider-image referrerpolicy="no-referrer" src="${escape(photo.url)}" alt="${escape(photo.alt?.[language]??photo.credit)}" width="${Number(photo.width)||416}" height="${Number(photo.height)||251}" loading="lazy" decoding="async"><figcaption><a href="${escape(photo.source)}" target="_blank" rel="noopener noreferrer">${escape(t('photoCredit'))} · ${escape(photo.credit)} ↗</a></figcaption></figure>`;
}
export function providerBrands(registry,placeId) {
 const logos=registry?.logos?.filter(logo=>logo.placeIds?.includes(placeId))??[];
 return logos.length?`<div class="provider-brands">${logos.map(logo=>`<a class="brand-chip" href="${escape(logo.source)}" target="_blank" rel="noopener noreferrer"><img data-provider-image referrerpolicy="no-referrer" src="${escape(allowedVisualUrl(logo.url)??'')}" alt="${escape(logo.name)}" width="${Number(logo.width)||60}" height="${Number(logo.height)||24}" loading="lazy" decoding="async"><span>${escape(logo.name)}</span></a>`).join('')}</div>`:'';
}
export function watchVisualFallbacks(root=document) {
 root.addEventListener('error',event=>{const target=event.target;if(target instanceof HTMLImageElement&&target.hasAttribute('data-provider-image')){target.hidden=true;target.parentElement?.classList.add('visual-unavailable');target.parentElement?.querySelector('.photo-fallback')?.removeAttribute('aria-hidden');}},{capture:true});
}
