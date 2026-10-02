/** TEST ONLY ordered public-landmark dispatch. No providers, GPS or map downloads. */
import {buildNavigationHandoffs} from '../../../public/navigation.mjs';

export function organicFixturePage(session,scenario) {
  if(!['organic-absent','organic-return'].includes(scenario))throw new Error('Unknown TEST ONLY Organic Maps scenario');
  const handoff=buildNavigationHandoffs({origin:{label:'Tour Eiffel, Paris',coordinates:[2.2945,48.8584]},stops:[{label:'Arc de Triomphe, Paris',coordinates:[2.295,48.8738]}],destination:{label:'Musée du Louvre, Paris',coordinates:[2.3364,48.8606]}});
  const legs=handoff.legs.map(leg=>({url:leg.organicUrl,origin:{label:leg.origin.label},destination:{label:leg.destination.label}}));
  if(legs.length!==2||legs.some(leg=>!leg.url))throw new Error('Invalid TEST ONLY Organic Maps legs');
  const setup=JSON.stringify({session,scenario,legs}).replace(/</g,'\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TEST ONLY Organic Maps handoff</title><style>body{margin:20px;background:#f5f5ec;color:#214537;font:16px system-ui}h1{font-size:22px}button{display:block;width:100%;min-height:52px;margin:14px 0;border:0;border-radius:14px;background:#355947;color:#fff;font:600 16px system-ui}.result{padding:12px;background:white;border-radius:14px;font-size:14px}[hidden]{display:none!important}</style><h1>TEST ONLY map handoff</h1><p>Public landmarks · app launch only</p><button id="organic-first" type="button">Tour Eiffel → Arc de Triomphe</button><button id="organic-second" type="button">Arc de Triomphe → Musée du Louvre</button><button id="organic-haptic" type="button">Check native return</button><p id="result" class="result" aria-live="polite">Waiting for native bridge.</p><pre id="status" hidden></pre><script>
const setup=${setup};
const actionState=()=>({calls:0,result:null,error:null});
const positive={testOnly:true,scenario:setup.scenario,marker:'TEST ONLY',readyCount:0,legs:setup.legs,first:actionState(),second:actionState(),haptic:actionState()};
let revision=0;
function post(){document.getElementById('status').textContent=JSON.stringify(positive);const checked=positive.haptic.result!==null&&positive.haptic.error===null;document.getElementById('result').textContent=positive.first.result?.opened===false?(checked?'Map app missing · Native return checked':'Map app missing'):positive.second.result?.opened===true?(checked&&positive.haptic.calls===2?'Both map legs opened · Native return checked':'Both map legs opened'):positive.first.result?.opened===true?'First map leg opened':positive.readyCount>0?'TEST ONLY · Native bridge ready':'Waiting for native bridge.';const body=JSON.stringify({testOnly:true,fixture:'android-organic-v1',session:setup.session,revision:++revision,nativeReady:positive.readyCount>0,positive});void fetch('/report',{method:'POST',headers:{'content-type':'application/json'},body}).catch(()=>{});}
function action(name,url){const entry=positive[name];entry.calls++;entry.result=null;entry.error=null;let pending;try{pending=name==='haptic'?window.MilorouteNative.haptic():window.MilorouteNative.openExternal({url});}catch(error){entry.error=String(error?.message??'Unavailable').slice(0,200);post();return;}post();Promise.resolve(pending).then(result=>{entry.result=result;post();},error=>{entry.error=String(error?.message??'Unavailable').slice(0,200);post();});}
document.getElementById('organic-first').onclick=()=>action('first',setup.legs[0].url);
document.getElementById('organic-second').onclick=()=>action('second',setup.legs[1].url);
document.getElementById('organic-haptic').onclick=()=>action('haptic');
window.addEventListener('miloroute-native-ready',()=>{positive.readyCount++;post();});post();
</script></html>`;
}
