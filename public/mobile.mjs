const ALERT_KEY='miloroute.alerts.v1',ALERT_LIMIT=24;
const clean=(value,limit)=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,limit);
const shareText=value=>String(value??'').replace(/\r\n/g,'\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,12000);
function defaultEnvironment() {
  let storage=null;try{storage=globalThis.localStorage??null;}catch{}
  return {navigator:globalThis.navigator??{},get native(){return /** @type {any} */(globalThis).MilorouteNative??null;},secure:globalThis.isSecureContext===true,storage,notification:globalThis.Notification??null,now:()=>Date.now(),id:()=>globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`};
}
function validAlert(alert) {return alert && typeof alert.id==='string' && alert.id.length<=100 && typeof alert.title==='string' && alert.title.length<=80 && typeof alert.body==='string' && alert.body.length<=180 && ['info','success','warning'].includes(alert.kind) && typeof alert.read==='boolean' && Number.isFinite(Date.parse(alert.createdAt));}
/** No permissions are queried or requested while constructing the controller. Call actions directly from taps. */
export function createMobileController({reverseGeocode=null,onLocation=(target,point)=>{},onFeedback=message=>{},onNotifications=items=>{},onBusy=busy=>{},onReminderBusy=busy=>{},t=key=>key,environment=null}={}) {
  const env=environment??defaultEnvironment(),nav=env.navigator??{};
  let locationGeneration=0,locationController=null,pendingNativeLocation=null,destroyed=false,alerts=[],reminderBusy=false;
  const nativeHas=(feature,method)=>Array.isArray(env.native?.supports)&&env.native.supports.includes(feature)&&typeof env.native[method]==='function';
  try {const raw=env.storage?.getItem(ALERT_KEY);if(raw&&raw.length<=20000) {const parsed=JSON.parse(raw);if(Array.isArray(parsed))alerts=parsed.filter(validAlert).slice(0,ALERT_LIMIT).map(alert=>({...alert,title:clean(alert.title,80),body:clean(alert.body,180)}));}}catch{}
  function emitAlerts() {if(!destroyed)onNotifications(alerts.map(alert=>({...alert})));}
  function persist() {try {env.storage?.setItem(ALERT_KEY,JSON.stringify(alerts));}catch{}emitAlerts();}
  function feedback(key) {if(!destroyed)onFeedback(t(key));}
  function stopNativeLocation(request=pendingNativeLocation) {
    if(!request||request!==pendingNativeLocation)return;
    pendingNativeLocation=null;
    // Post cancellation synchronously before a retry; awaiting the reply would lose the tap's activation.
    // The native MainActor handler clears its location state before processing the next bridge message.
    if(nativeHas('location','cancelLocation'))try{Promise.resolve(env.native.cancelLocation()).catch(()=>{});}catch{}
  }
  function cancelLocation() {locationGeneration++;stopNativeLocation();locationController?.abort();locationController=null;if(!destroyed)onBusy(false);}
  function locate(target='origin') {
    if(destroyed)return Promise.resolve({status:'cancelled'});
    cancelLocation();
    if(!nativeHas('location','getLocation')&&(!env.secure||typeof nav.geolocation?.getCurrentPosition!=='function')){feedback('gpsUnsupported');return Promise.resolve({status:'unsupported'});}
    const generation=++locationGeneration,controller=new AbortController();locationController=controller;onBusy(true);feedback('gpsFinding');
    return new Promise(resolve=>{
      let settled=false,received=false,deadline=null,nativeRequest=null;
      const finish=result=>{if(settled)return;settled=true;clearTimeout(deadline);if(generation===locationGeneration){locationController=null;onBusy(false);}resolve(result);};
      controller.signal.addEventListener('abort',()=>{stopNativeLocation(nativeRequest);finish({status:'cancelled'});},{once:true});
      const fail=error=>{if(settled)return;if(generation!==locationGeneration||destroyed||error?.code==='cancelled'||/cancelled/i.test(error?.message??'')){finish({status:'cancelled'});return;}const disabled=error?.code==='disabled'||/location services disabled/i.test(error?.message??''),denied=error?.code===1||error?.code==='denied'||error?.name==='NotAllowedError'||/permission disabled/i.test(error?.message??''),timedOut=error?.code===3||error?.code==='timeout'||/timed out/i.test(error?.message??'');const key=disabled?'gpsDisabled':denied?'gpsDenied':timedOut?'gpsTimeout':'gpsUnavailable';feedback(key);finish({status:disabled?'disabled':denied?'denied':timedOut?'timeout':'unavailable'});};
      // Native app consent precedes acquisition; its bounded outer guard must allow both stages.
      const acquisitionLimit=nativeHas('location','getLocation')&&['android','ios'].includes(env.native.platform)?70000:20000;
      deadline=setTimeout(()=>{fail({code:3});controller.abort();},acquisitionLimit);
      const found=async position=>{
        if(settled||received)return;
        if(generation!==locationGeneration||destroyed){finish({status:'cancelled'});return;}
        const {longitude,latitude,accuracy}=position.coords??{};
        if(!Number.isFinite(longitude)||!Number.isFinite(latitude)||Math.abs(longitude)>180||Math.abs(latitude)>90||!Number.isFinite(accuracy)||accuracy<0){fail({code:2});return;}
        received=true;clearTimeout(deadline);
        /** @type {[number,number]} */ const coordinates=[longitude,latitude];
        // Large uncertainty must remain a selectable pin, not a falsely precise nearby street address.
        const approximate=accuracy>100;
        let address=null;
        if(reverseGeocode&&!approximate){
          const lookupController=new AbortController();let resolveLookup;
          const boundedLookup=new Promise(resolve=>{resolveLookup=resolve;});
          const abortLookup=()=>{lookupController.abort();resolveLookup(null);};
          controller.signal.addEventListener('abort',abortLookup,{once:true});
          const lookupDeadline=setTimeout(abortLookup,3000);
          try{address=await Promise.race([Promise.resolve(reverseGeocode(coordinates,{signal:lookupController.signal})).catch(()=>null),boundedLookup]);}catch{}
          finally{clearTimeout(lookupDeadline);controller.signal.removeEventListener('abort',abortLookup);lookupController.abort();}
        }
        if(generation!==locationGeneration||controller.signal.aborted||destroyed){finish({status:'cancelled'});return;}
        const label=typeof address?.label==='string'&&address.label.trim()?clean(address.label,240):t('currentLocation');
        const point={label,coordinates,accuracyMeters:accuracy,approximate,source:address?.source??{name:'Device location',url:'https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API'}};
        onLocation(target,point);feedback(approximate?'gpsImprecise':address?'gpsReady':'gpsAddressMissing');finish({status:'ready',point});
      };
      try {
        if(nativeHas('location','getLocation')) {
          nativeRequest={};pendingNativeLocation=nativeRequest;
          void Promise.resolve(env.native.getLocation()).then(position=>{if(pendingNativeLocation===nativeRequest)pendingNativeLocation=null;return found({coords:position});},error=>{if(pendingNativeLocation===nativeRequest)pendingNativeLocation=null;fail(error);}).catch(fail);
        }
        else nav.geolocation.getCurrentPosition(position=>{void found(position).catch(fail);},fail,{enableHighAccuracy:true,timeout:12000,maximumAge:0});
      }catch{if(pendingNativeLocation===nativeRequest)pendingNativeLocation=null;fail({code:2});}
    });
  }
  async function copy(value) {
    if(destroyed)return {status:'cancelled'};
    if(!env.secure||typeof nav.clipboard?.writeText!=='function'){feedback('shareUnavailable');return {status:'unsupported'};}
    try {await nav.clipboard.writeText(String(value).slice(0,12000));feedback('tripCopied');return {status:'copied'};}catch{feedback('copyFailed');return {status:'failed'};}
  }
  /** @param {{title?:string,text?:string,url?:string,copyText?:string}} [input] */
  async function share({title='',text='',url='',copyText}={}) {
    if(destroyed)return {status:'cancelled'};
    let safeUrl;try{const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw new Error('url');safeUrl=parsed.href;}catch{feedback('shareFailed');return {status:'invalid'};}
    const data={title:clean(title,80),text:shareText(text),url:safeUrl};
    const fallbackText=copyText===undefined?safeUrl:shareText(copyText);
    if(nativeHas('share','share'))try{const result=await env.native.share(data);if(result?.presented===true){feedback('sharePresented');return {status:'presented'};}if(result?.shared===false)return {status:'cancelled'};if(result?.shared!==true)throw new Error('Sharing result unavailable');feedback('tripShared');return {status:'shared'};}catch(error){if(error?.name==='AbortError'||error?.code==='cancelled')return {status:'cancelled'};feedback('shareFailed');return {status:'failed',copyText:fallbackText};}
    let canShare=true;try{if(typeof nav.canShare==='function')canShare=nav.canShare(data);}catch{canShare=false;}
    if(env.secure&&typeof nav.share==='function'&&canShare) {
      try{await nav.share(data);feedback('tripShared');return {status:'shared'};}catch(error){if(error?.name==='AbortError')return {status:'cancelled'};feedback('shareFailed');return {status:'failed',copyText:fallbackText};}
    }
    const result=await copy(fallbackText);
    return result.status==='copied'?result:{...result,copyText:fallbackText};
  }
  function vibrate() {if(destroyed)return false;if(nativeHas('haptics','haptic')){try{void env.native.haptic().catch(()=>{});return true;}catch{return false;}}if(typeof nav.vibrate!=='function')return false;try{return nav.vibrate(15);}catch{return false;}}
  function notify({title='',body='',kind='info'}={}) {
    if(destroyed||!clean(title,80))return null;
    const alert={id:env.id(),title:clean(title,80),body:clean(body,180),kind:['info','success','warning'].includes(kind)?kind:'info',createdAt:new Date(env.now()).toISOString(),read:false};
    alerts=[alert,...alerts].slice(0,ALERT_LIMIT);persist();return {...alert};
  }
  function markRead(id=null) {alerts=alerts.map(alert=>id===null||alert.id===id?{...alert,read:true}:alert);persist();}
  function clearNotifications() {alerts=[];try{env.storage?.removeItem(ALERT_KEY);}catch{}emitAlerts();}
  async function requestSystemNotifications() {
    if(destroyed)return {status:'cancelled'};
    if(nativeHas('notifications','notify')){feedback('notificationsNativeSchedule');return {status:'requires-schedule'};}
    if(!env.secure||!env.notification||!nav.serviceWorker){feedback('notificationsUnsupported');return {status:'unsupported'};}
    if(env.notification.permission==='denied'){feedback('notificationsDenied');return {status:'denied'};}
    try {const permission=env.notification.permission==='granted'?'granted':await env.notification.requestPermission();feedback(permission==='granted'?'notificationsGranted':permission==='denied'?'notificationsDenied':'notificationsPending');return {status:permission};}catch{feedback('notificationsUnsupported');return {status:'unsupported'};}
  }
  async function showSystemNotification({title='',body=''}={}) {
    if(destroyed)return {status:'cancelled'};
    if(nativeHas('notifications','notify'))return {status:'unsupported'};
    // Never request permission implicitly; no push subscription or background schedule exists.
    if(!env.secure||env.notification?.permission!=='granted'||!nav.serviceWorker)return {status:'unsupported'};
    try {const registration=await nav.serviceWorker.getRegistration();if(!registration)return {status:'unsupported'};await registration.showNotification(clean(title,80),{body:clean(body,180),icon:'/assets/icon-192.png',tag:'miloroute-foreground',data:{url:'/'}});return {status:'shown'};}catch{feedback('notificationFailed');return {status:'failed'};}
  }
  async function scheduleLocalNotification({title='',body='',delaySeconds=60}={}) {
    if(destroyed)return {status:'cancelled'};
    if(!nativeHas('notifications','notify')){feedback('notificationsUnsupported');return {status:'unsupported'};}
    if(!clean(title,80)||!Number.isFinite(delaySeconds)||delaySeconds<5||delaySeconds>86400)return {status:'invalid'};
    if(reminderBusy){feedback('reminderBusy');return {status:'busy'};}
    reminderBusy=true;onReminderBusy(true);
    try{const result=await env.native.notify({title:clean(title,80),body:clean(body,180),delaySeconds});if(!result?.scheduled)throw new Error('Not scheduled');feedback('reminderScheduled');return {status:'scheduled',id:result.id};}catch(error){if(error?.code==='cancelled'||/reminder cancelled/i.test(error?.message??''))return {status:'cancelled'};const denied=error?.code==='denied'||/notifications disabled|permission disabled/i.test(error?.message??'');feedback(denied?'notificationsDenied':'reminderFailed');return {status:denied?'denied':'failed'};}finally{reminderBusy=false;if(!destroyed)onReminderBusy(false);}
  }
  async function clearLocalReminder() {
    if(destroyed)return {status:'cancelled'};
    if(!nativeHas('notifications','cancelReminder')){feedback('notificationsUnsupported');return {status:'unsupported'};}
    if(reminderBusy){feedback('reminderBusy');return {status:'busy'};}
    reminderBusy=true;onReminderBusy(true);
    try{const result=await env.native.cancelReminder();if(result?.cleared!==true||result.id!=='miloroute.trip-reminder')throw new Error('Clear not confirmed');feedback('reminderCleared');return {status:'cleared',id:result.id};}catch{feedback('reminderClearFailed');return {status:'failed'};}finally{reminderBusy=false;if(!destroyed)onReminderBusy(false);}
  }
  return {locate,cancelLocation,share,copy,vibrate,notify,listNotifications:()=>alerts.map(alert=>({...alert})),markRead,clearNotifications,requestSystemNotifications,showSystemNotification,scheduleLocalNotification,clearLocalReminder,canScheduleReminder:()=>nativeHas('notifications','notify'),canClearReminder:()=>nativeHas('notifications','cancelReminder'),destroy(){cancelLocation();destroyed=true;}};
}
