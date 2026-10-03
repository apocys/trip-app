/** Observe waiting PWA updates without activating them or changing the trip.
 * Registration failures can pass null; unsupported environments stay inert.
 * @param {any} registration
 * @param {{serviceWorker?:any,page?:any,document?:any,onChange?:(status:{pending:boolean})=>void}} options
 */
export function observeAppUpdates(registration,{serviceWorker=globalThis.navigator?.serviceWorker,page=globalThis.window,document=globalThis.document,onChange=()=>{}}={}){
 let pending=false,destroyed=false,listening=false;
 const tracked=new Map();
 const supported=target=>target&&typeof target.addEventListener==='function'&&typeof target.removeEventListener==='function';
 function detach(){
  if(listening){registration.removeEventListener('updatefound',updateFound);serviceWorker.removeEventListener('controllerchange',controllerChanged);listening=false;}
  for(const [worker,record]of tracked)worker.removeEventListener('statechange',record.listener);tracked.clear();
 }
 const observer=Object.freeze({get pending(){return pending;},destroy(){
  if(destroyed)return;destroyed=true;detach();
  if(supported(page)){page.removeEventListener('pagehide',pageHidden);page.removeEventListener('pageshow',resume);}
  if(supported(document)){document.removeEventListener('visibilitychange',visibilityChanged);document.removeEventListener('resume',resume);}
 }});
 if(!supported(registration)||!supported(serviceWorker)||typeof onChange!=='function')return observer;
 function pageHidden(event){if(event.persisted)detach();else observer.destroy();}
 function visibilityChanged(){if(!document.hidden)resume();}
 function resume(){
  if(destroyed)return;
  if(!listening){registration.addEventListener('updatefound',updateFound);serviceWorker.addEventListener('controllerchange',controllerChanged);listening=true;}
  track(registration.installing);track(registration.waiting);sync();
 }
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
 if(supported(page)){page.addEventListener('pagehide',pageHidden);page.addEventListener('pageshow',resume);}
 if(supported(document)){document.addEventListener('visibilitychange',visibilityChanged);document.addEventListener('resume',resume);}
 resume();return observer;
}
