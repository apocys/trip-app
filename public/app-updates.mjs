/** Observe waiting PWA updates without activating them or changing the trip.
 * Registration failures can pass null; unsupported environments stay inert.
 * @param {any} registration
 * @param {{serviceWorker?:any,onChange?:(status:{pending:boolean})=>void}} options
 */
export function observeAppUpdates(registration,{serviceWorker=globalThis.navigator?.serviceWorker,onChange=()=>{}}={}){
 let pending=false,destroyed=false;
 const tracked=new Map();
 const supported=target=>target&&typeof target.addEventListener==='function'&&typeof target.removeEventListener==='function';
 const observer=Object.freeze({get pending(){return pending;},destroy(){
  if(destroyed)return;destroyed=true;
  if(!supported(registration)||!supported(serviceWorker))return;
  registration.removeEventListener('updatefound',updateFound);serviceWorker.removeEventListener('controllerchange',controllerChanged);
  for(const [worker,record]of tracked)worker.removeEventListener('statechange',record.listener);tracked.clear();
 }});
 if(!supported(registration)||!supported(serviceWorker)||typeof onChange!=='function')return observer;
 function existing(worker){return Boolean(registration.active&&registration.active!==worker||serviceWorker.controller&&serviceWorker.controller!==worker);}
 function notify(value){if(destroyed||pending===value)return;pending=value;onChange(Object.freeze({pending:value}));}
 function sync(){
  if(destroyed)return;
  const waiting=registration.waiting,record=tracked.get(waiting);
  notify(Boolean(waiting&&waiting.state==='installed'&&(record?record.existing:existing(waiting))));
 }
 function track(worker){
  if(!supported(worker)||tracked.has(worker))return;
  const record={existing:existing(worker),listener:()=>{sync();}};
  tracked.set(worker,record);worker.addEventListener('statechange',record.listener);
 }
 function updateFound(){if(destroyed)return;track(registration.installing);track(registration.waiting);sync();}
 function controllerChanged(){if(destroyed)return;track(registration.installing);sync();}
 registration.addEventListener('updatefound',updateFound);serviceWorker.addEventListener('controllerchange',controllerChanged);
 track(registration.installing);track(registration.waiting);sync();return observer;
}
