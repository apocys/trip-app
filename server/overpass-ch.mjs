import {createHash} from 'node:crypto';

export const OVERPASS_CH_ENDPOINT='https://api.overpass.ch/v1/interpreter';

/** Private transport only. Never put a key in an endpoint, diagnostic or cache key. */
export function overpassChAuthentication(env,endpoint,format='overpass'){
 const key=env.TRIP_OVERPASS_CH_KEY,provided=key!==undefined&&key!=='';
 const host=new URL(endpoint).hostname;
 if(!provided&&host!=='api.overpass.ch')return {headers:{},scope:''};
 if(format!=='overpass'||endpoint!==OVERPASS_CH_ENDPOINT||typeof key!=='string'||!(/^[\x21-\x7e]{8,2048}$/.test(key)))throw new Error('Configure TRIP_OVERPASS_CH_KEY only with the fixed HTTPS Overpass.ch header endpoint.');
 // Partition private shared lanes across credential rotation without retaining
 // the credential itself in cache/pending identifiers or public capabilities.
 return {headers:{'X-API-Key':key},scope:createHash('sha256').update(key).digest('hex')};
}
