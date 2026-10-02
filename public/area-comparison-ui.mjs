import {createStayComparison,stayCandidate,stayAddressQuery} from './stay-comparison-ui.mjs';

/** Exact planned breaks carry public contacts, never hotel dates, guests or offers. */
export function areaCandidate(value){
 const candidate=stayCandidate(value);if(!candidate)return null;
 return {point:candidate.point,phone:candidate.phone,sourceUrl:candidate.sourceUrl,listedDirection:stayAddressQuery(value?.listedDirection)};
}
/** Reuse the bounded road comparison controller with separate break semantics. */
export function createAreaComparison({container,getLanguage,getSnapshot,onAddBreak,onFeedback=message=>{}}){
 const comparison=createStayComparison({container,getLanguage,getSnapshot,onAddStay:onAddBreak,onFeedback,kind:'break'});
 return {prepareBreak:value=>comparison.prepareStay({name:value?.name,query:value?.query,address:value?.address,point:value?.point,phone:value?.phone,sourceUrl:value?.sourceUrl,listedDirection:value?.listedDirection}),render:comparison.render,sync:comparison.sync,destroy:comparison.destroy};
}
