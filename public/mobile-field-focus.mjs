/** Keep touch-device editing inside its own scrollable panel, without changing trip data.
 * @param {{window?:any,document?:any}} options
 */
export function createMobileFieldFocus({window=globalThis.window,document=globalThis.document}={}){
 let frame=null,destroyed=false,paused=false;
 const supported=target=>target&&typeof target.addEventListener==='function'&&typeof target.removeEventListener==='function';
 const available=supported(window)&&supported(document)&&typeof window.requestAnimationFrame==='function'&&typeof window.cancelAnimationFrame==='function'&&typeof window.matchMedia==='function'&&typeof window.getComputedStyle==='function';
 const inputTypes=new Set(['text','search','number','email','url','tel','password']);
 function editable(field){return field&&!field.disabled&&!field.readOnly&&(field.tagName==='TEXTAREA'||field.tagName==='INPUT'&&inputTypes.has(field.type));}
 function coarse(){return available&&window.matchMedia('(pointer: coarse)').matches;}
 function cancel(){if(frame!==null){window.cancelAnimationFrame(frame);frame=null;}}
 function align(){
  frame=null;if(destroyed||paused||!coarse())return;
  const field=document.activeElement;if(!editable(field))return;
  for(let parent=field.parentElement;parent&&parent!==document.body&&parent!==document.documentElement;parent=parent.parentElement){
   if(!['auto','scroll'].includes(window.getComputedStyle(parent).overflowY)||parent.scrollHeight<=parent.clientHeight)continue;
   const delta=field.getBoundingClientRect().top-parent.getBoundingClientRect().top-8;
   parent.scrollTop=Math.max(0,Math.min(parent.scrollHeight-parent.clientHeight,parent.scrollTop+delta));return;
  }
 }
 function reveal(){if(destroyed||paused||frame!==null||!coarse()||!editable(document.activeElement))return;frame=window.requestAnimationFrame(align);}
 function pageHidden(event){cancel();if(event.persisted)paused=true;else destroy();}
 function pageShown(){paused=false;reveal();}
 function submitted(event){
  if(destroyed||!coarse())return;
  const field=document.activeElement;if(!editable(field)||field.form!==event.target)return;
  cancel();field.blur();
 }
 function destroy(){
  if(destroyed)return;destroyed=true;cancel();if(!available)return;
  document.removeEventListener('focusin',reveal);document.removeEventListener('submit',submitted,true);
  window.removeEventListener('orientationchange',reveal);window.removeEventListener('pageshow',pageShown);window.removeEventListener('pagehide',pageHidden);
  if(supported(window.visualViewport))window.visualViewport.removeEventListener('resize',reveal);
 }
 if(available){
  document.addEventListener('focusin',reveal);document.addEventListener('submit',submitted,true);
  window.addEventListener('orientationchange',reveal);window.addEventListener('pageshow',pageShown);window.addEventListener('pagehide',pageHidden);
  if(supported(window.visualViewport))window.visualViewport.addEventListener('resize',reveal);
 }
 return Object.freeze({reveal,destroy});
}
