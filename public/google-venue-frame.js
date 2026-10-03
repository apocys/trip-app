/* Provider-owned details stay inside an opaque frame. Never inspect or persist
   Place/rating/review/media content, and never use it for trip assessment. */
(()=>{
 'use strict';
 const doc=document,language=()=>config?.language==='fr'?'fr':'en';
 const messages={en:{loading:'Loading Google venue details…',unknown:'Google details are unavailable. Check the exact venue on Google Maps.',ready:'Details provided by Google',fallback:'Search on Google Maps'},fr:{loading:'Chargement des détails du lieu sur Google…',unknown:'Les détails Google sont indisponibles. Vérifiez le lieu exact sur Google Maps.',ready:'Détails fournis par Google',fallback:'Chercher sur Google Maps'}};
 let config=null,finished=false,initializing=false,widget=null,timer=null;
 try{config=JSON.parse(doc.getElementById('google-venue-config')?.textContent??'');}catch{/* Unknown configuration retains the external fallback. */}
 const t=key=>messages[language()][key],shell=doc.createElement('main'),status=doc.getElementById('google-venue-frame-status')??doc.createElement('p'),host=doc.getElementById('google-venue-widget')??doc.createElement('div'),fallback=/** @type {HTMLAnchorElement} */(doc.getElementById('google-venue-frame-fallback')??doc.createElement('a'));
 doc.documentElement.classList.add('google-venue-provider-frame');shell.className='google-venue-provider-shell';status.className='google-venue-provider-status';status.setAttribute('role','status');fallback.className='google-venue-provider-fallback';fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.textContent=t('fallback');
 const clean=(value,max)=>typeof value==='string'&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value)&&value.length<=max?value.trim():'';
 const name=clean(config?.venue?.name,200),address=clean(config?.venue?.address,500),search=new URL('https://www.google.com/maps/search/');search.searchParams.set('api','1');search.searchParams.set('query',[name,address].filter(Boolean).join(', '));fallback.href=name?search.href:'https://www.google.com/maps/';
 if(!status.isConnected)shell.append(status);if(!host.isConnected)shell.append(host);if(!fallback.isConnected)shell.append(fallback);if(shell.children.length)doc.body.append(shell);
 function unavailable(){if(finished)return;finished=true;clearTimeout(timer);widget?.remove();widget=null;status.textContent=t('unknown');}
 if(!config||!['en','fr'].includes(config.language)||typeof config.browserKey!=='string'||!/^[A-Za-z0-9_-]{20,200}$/.test(config.browserKey)||typeof config.placeId!=='string'||!/^[A-Za-z0-9_-]{1,256}$/.test(config.placeId)||!name){unavailable();return;}
 status.textContent=t('loading');timer=setTimeout(unavailable,20000);
 /** @type {Window & typeof globalThis & {milorouteGoogleVenueLoaded?:()=>Promise<void>,gm_authFailure?:()=>void,google?:{maps?:{importLibrary?:(library:string)=>Promise<unknown>}}}} */
 const frameWindow=window;
 frameWindow.gm_authFailure=unavailable;
 frameWindow.milorouteGoogleVenueLoaded=async()=>{
  if(finished||initializing||widget)return;initializing=true;
  try{
   if(typeof frameWindow.google?.maps?.importLibrary!=='function')throw new Error('unavailable');
   await frameWindow.google.maps.importLibrary('places');if(finished)return;
   widget=doc.createElement('gmp-place-details');const place=doc.createElement('gmp-place-details-place-request');place.setAttribute('place',config.placeId);
   const content=doc.createElement('gmp-place-content-config');
   for(const tag of ['gmp-place-address','gmp-place-rating','gmp-place-media','gmp-place-attribution','gmp-place-opening-hours','gmp-place-phone-number','gmp-place-website','gmp-place-reviews'])content.append(doc.createElement(tag));
   widget.append(place,content);
   widget.addEventListener('gmp-load',()=>{if(finished)return;clearTimeout(timer);status.textContent=t('ready');},{once:true});
   widget.addEventListener('gmp-error',unavailable,{once:true});host.append(widget);
  }catch{unavailable();}
 };
 const loader=doc.createElement('script'),url=new URL('https://maps.googleapis.com/maps/api/js');
 for(const [key,value]of Object.entries({key:config.browserKey,v:'weekly',libraries:'places',loading:'async',language:config.language,callback:'milorouteGoogleVenueLoaded'}))url.searchParams.set(key,value);
 loader.src=url.href;loader.async=true;loader.nonce=/** @type {HTMLScriptElement|null} */(doc.currentScript)?.nonce??doc.querySelector('script[nonce]')?.getAttribute('nonce')??'';loader.addEventListener('error',unavailable,{once:true});doc.head.append(loader);
 window.addEventListener('pagehide',()=>{finished=true;clearTimeout(timer);widget=null;delete frameWindow.milorouteGoogleVenueLoaded;delete frameWindow.gm_authFailure;},{once:true});
})();
