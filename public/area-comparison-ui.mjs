import {normalizeMealIntent} from './trip-meals.mjs';
import {createStayComparison,stayCandidate,stayAddressQuery,normalizeBreakMealIntent} from './stay-comparison-ui.mjs';

/** Exact planned breaks carry public contacts, never hotel dates, guests or offers. */
export function areaCandidate(value){
 const candidate=stayCandidate(value);if(!candidate)return null;
 const timedMeal=timedIntent(value?.timedMeal);
 const mealIntent=normalizeBreakMealIntent(value?.mealIntent);return {point:candidate.point,phone:mealIntent?null:candidate.phone,sourceUrl:candidate.sourceUrl,listedDirection:stayAddressQuery(value?.listedDirection),...(mealIntent?{mealIntent}:{}),...(timedMeal?{timedMeal}:{})};
}
/** Reuse the bounded road comparison controller with separate break semantics. */
export function createAreaComparison({container,getLanguage,getSnapshot,onAddBreak,onFeedback=message=>{}}){
 const comparison=createStayComparison({container,getLanguage,getSnapshot,onAddStay:onAddBreak,onFeedback,kind:'break'});
 return {prepareBreak:value=>comparison.prepareStay({comparisonContext:value?.comparisonContext,name:value?.name,query:value?.query,address:value?.address,point:value?.point,phone:value?.phone,sourceUrl:value?.sourceUrl,listedDirection:value?.listedDirection,mealIntent:normalizeBreakMealIntent(value?.mealIntent),timedMeal:timedIntent(value?.timedMeal)}),render:comparison.render,sync:comparison.sync,syncAfterInput:comparison.syncAfterInput,revokeContext:comparison.revokeContext,destroy:comparison.destroy};
}

function timedIntent(value){try{return normalizeMealIntent(value);}catch{return null;}}
