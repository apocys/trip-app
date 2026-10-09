import {icon} from './icons.mjs';
import {setMiloState,resetMilo} from './motion.mjs';

/** One owner for visible notice semantics, expiry, and mascot cancellation. */
export function createMiloToast({box,text,image,setState=setMiloState,reset=resetMilo}){
 let timer=null,generation=0;
 function hide(){generation++;clearTimeout(timer);timer=null;reset(image);box.hidden=true;}
 /** @param {string} message @param {string|boolean} kind */
 function show(message,kind='info'){
  clearTimeout(timer);const token=++generation;
  const semantic=kind===true?'success':typeof kind==='string'&&['success','warning','error'].includes(kind)?kind:'info';
  text.textContent=message;box.dataset.kind=semantic;box.hidden=false;
  const prop=box.querySelector?.('.milo-prop');if(prop)prop.innerHTML=icon(semantic==='success'?'check':semantic==='warning'?'info':semantic==='error'?'close':'bell');
  setState(image,semantic==='success'?'celebrate':semantic==='warning'?'warning':semantic==='error'?'error':'notice');
  timer=setTimeout(()=>{if(token===generation)hide();},3800);
 }
 return {show,hide};
}
