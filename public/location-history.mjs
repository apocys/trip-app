/** Historical reported uncertainty only; never evidence of current position or an entrance. */
/** @typedef {{version:1,kind:'device-location'|'unconfirmed-location',accuracyMeters:number|null,approximate:boolean|null}} LocationHistory */
const fields=['version','kind','accuracyMeters','approximate'];
const accuracy=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1000000;
const consistent=(meters,approximate)=>accuracy(meters)&&typeof approximate==='boolean'&&approximate===(meters>100);
/** @returns {LocationHistory} */
const unknown=()=>({version:1,kind:'unconfirmed-location',accuracyMeters:null,approximate:null});
/** Project a bounded endpoint envelope; invalid/future optional evidence stays unconfirmed. */
/** @param {any} point @returns {LocationHistory|null} */
export function locationHistoryForStorage(point){
 if(!point||typeof point!=='object')return null;
 if(Object.hasOwn(point,'locationHistory')){
  const value=point.locationHistory;
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value))||Reflect.ownKeys(value).length!==fields.length||Reflect.ownKeys(value).some(key=>typeof key!=='string'||!fields.includes(key))||value.version!==1)return unknown();
  if(value.kind==='unconfirmed-location'&&value.accuracyMeters===null&&value.approximate===null)return unknown();
  return value.kind==='device-location'&&consistent(value.accuracyMeters,value.approximate)?{version:1,kind:'device-location',accuracyMeters:value.accuracyMeters,approximate:value.approximate}:unknown();
 }
 if(!Object.hasOwn(point,'accuracyMeters')&&!Object.hasOwn(point,'approximate'))return null;
 return consistent(point.accuracyMeters,point.approximate)?{version:1,kind:'device-location',accuracyMeters:point.accuracyMeters,approximate:point.approximate}:unknown();
}
