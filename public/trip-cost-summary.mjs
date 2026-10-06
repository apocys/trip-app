import {icon} from './icons.mjs';

const SOURCE='https://tollguru.com/toll-api-docs';
const messages={
 en:{title:'Tolls',unknown:'Price unknown',estimate:'Provider estimate',disabled:'Provider not connected',budget:'Provider search limit reached',busy:'Provider busy',unmatched:'Route or vehicle not matched',unavailable:'Provider unavailable',expired:'Estimate expired · check again',vehicle:'Two-axle passenger car',cash:'Card / cash',tag:'Toll tag',scope:'Tariffs, vehicle height/weight and payment eligibility need confirmation. Not a guaranteed charge.',checked:'Checked',currentTariff:'Current tariff estimate · prices may change before departure.',noZero:'Unknown is not €0.'},
 fr:{title:'Péages',unknown:'Prix inconnu',estimate:'Estimation fournisseur',disabled:'Fournisseur non connecté',budget:'Quota fournisseur atteint',busy:'Fournisseur occupé',unmatched:'Route ou véhicule sans correspondance',unavailable:'Fournisseur indisponible',expired:'Estimation expirée · revérifier',vehicle:'Voiture à deux essieux',cash:'Carte / espèces',tag:'Télépéage',scope:'Tarifs, hauteur/poids du véhicule et moyen de paiement à confirmer. Montant non garanti.',checked:'Vérifié',currentTariff:'Estimation aux tarifs actuels · les prix peuvent changer avant le départ.',noZero:'Inconnu ne signifie pas 0 €.'}
};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stamp=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value?Date.parse(value):NaN;
const amount=value=>Number.isSafeInteger(value)&&value>=0&&value<=1000000000;

/** Read-only presentation of an already road-bound provider response. This does
 * not fetch tolls or authenticate the route: callers must retain the original
 * road identity/deadline, and supply current=false after any edit or expiry.
 * Both direct estimates and validated itinerary evidence retain source age.
 */
export function tollCostSummary(quote,{language='en',now=Date.now(),current=false,expiry=Infinity}={}){
 const lang=language==='fr'?'fr':'en',t=messages[lang];
 const status=quote?.status;
 let state=({'disabled':'disabled','not-configured':'disabled','budget-exhausted':'budget','busy':'busy','unmatched-route':'unmatched','unmatched-vehicle':'unmatched','unavailable':'unavailable'})[status]??'unknown';
 const source=quote?.sourceUrl??quote?.source?.url;
 const direct=quote?.sourceUrl===SOURCE&&quote?.provider==='tollguru'&&quote?.quoteKind==='provider-estimate'&&quote?.vehicleType==='2AxlesAuto';
 const evidence=quote?.source?.url===SOURCE&&quote?.timingScope==='initial-departure-whole-polyline-estimate';
 const fetched=stamp(direct?quote?.observedAt:quote?.fetchedAt),issued=quote?.quoteExpiresAt===undefined?Infinity:stamp(quote.quoteExpiresAt);
 const until=Math.min(fetched+900000,issued,expiry);
 const valid=Boolean(current&&(direct||evidence)&&status==='ready'&&quote.currency==='EUR'&&amount(quote.tollCents)&&['cash','tag'].includes(quote.paymentMethod)&&!(quote.hasTolls===false&&quote.tollCents>0)&&Number.isFinite(fetched)&&fetched<=now&&until>now);
 if(status==='ready')state=valid?'estimate':Number.isFinite(fetched)&&fetched<=now&&until<=now?'expired':'unavailable';
 if(!current&&status==='ready')state='expired';
 return Object.freeze({state,cents:valid?quote.tollCents:null,price:valid?new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-GB',{style:'currency',currency:'EUR'}).format(quote.tollCents/100):t.unknown,label:t.title,statusLabel:t[state],sourceUrl:source===SOURCE?SOURCE:null,sourceName:source===SOURCE?'TollGuru':null,observedAt:valid?new Date(fetched).toISOString():null,expiresAt:valid?new Date(until).toISOString():null,vehicleLabel:valid?t.vehicle:null,paymentLabel:valid?t[quote.paymentMethod]:null,scope:valid?t.scope:t.noZero});
}

/** No fabricated stars, zero-price fallbacks or subtotal-as-total labels. */
export function tollCostSummaryMarkup(summary,{language='en',compact=false}={}){
 const t=messages[language==='fr'?'fr':'en'];
 return `<section class="trip-toll-summary" data-trip-toll-state="${escape(summary.state)}" aria-label="${escape(t.title)}"><div class="trip-toll-line">${icon('route')}<span>${escape(t.title)}</span><strong>${escape(summary.price)}</strong></div><p class="trip-toll-state">${escape(summary.statusLabel)}</p>${summary.vehicleLabel?`<p class="trip-toll-scope">${escape(summary.vehicleLabel)} · ${escape(summary.paymentLabel)}</p>`:''}${!compact||summary.cents!==null?`<p class="trip-toll-scope">${escape(compact?t.currentTariff:summary.scope)}</p>`:''}${summary.sourceUrl&&summary.observedAt?`<a class="trip-toll-source" href="${SOURCE}" target="_blank" rel="noopener noreferrer">TollGuru · ${escape(t.checked)} ${escape(new Intl.DateTimeFormat(language==='fr'?'fr-FR':'en-GB',{dateStyle:'short',timeStyle:'short'}).format(new Date(summary.observedAt)))} ↗</a>`:''}</section>`;
}
