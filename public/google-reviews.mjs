/** External search only: no Google place match, rating import, credentials or requests. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
const text = value => typeof value === 'string' && !CONTROL.test(value) && value.length <= 300
  ? value.normalize('NFC').trim().replace(/\s+/g, ' ') : '';

export const googleReviewSearchMessages = Object.freeze({
  en: Object.freeze({label:'Find reviews on Google Maps',note:'External search · check the exact venue. Ratings are not imported.'}),
  fr: Object.freeze({label:'Chercher des avis sur Google Maps',note:'Recherche externe · vérifiez le lieu exact. Les notes ne sont pas importées.'}),
});

/** @param {{name?:unknown,address?:unknown,locality?:unknown,coords?:unknown}} [place] */
export function googleReviewSearchLink(place = {}) {
  if (!place || typeof place !== 'object' || Array.isArray(place)) return null;
  const name = text(place.name), address = text(place.address), locality = text(place.locality);
  if (!name) return null;
  const coords = place.coords;
  const location = address || locality || (Array.isArray(coords) && coords.length === 2
    && coords.every(value => typeof value === 'number' && Number.isFinite(value))
    && Math.abs(coords[0]) <= 180 && Math.abs(coords[1]) <= 90 ? `${coords[1]},${coords[0]}` : '');
  if (!location) return null;
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api','1');
  url.searchParams.set('query',`${name}, ${location}`);
  return url.href;
}
