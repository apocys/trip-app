/** Additional payments for the whole party and trip. Zero is an explicit
 * declaration; null remains unknown. Selected fuel, stays, tolls and stop extras
 * must not be entered a second time. These declarations are not receipts. */
const fields=['version','currency','scope','mealsCents','parkingCents','otherCents'];
export function normalizeTripExpenses(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input))||Reflect.ownKeys(input).length!==fields.length||Reflect.ownKeys(input).some(key=>typeof key!=='string'||!fields.includes(key))||input.version!==1||input.currency!=='EUR'||input.scope!=='additional-trip-payments')throw new TypeError('Use exact additional trip expenses in EUR.');
 for(const field of fields.slice(3))if(input[field]!==null&&(!Number.isSafeInteger(input[field])||input[field]<0||input[field]>1000000000))throw new TypeError('Use whole cents or explicitly unknown trip expenses.');
 return {version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:input.mealsCents,parkingCents:input.parkingCents,otherCents:input.otherCents};
}
export function tripExpenseCosts(input){const value=normalizeTripExpenses(input);return ['meals','parking','other'].map(kind=>({id:'trip-expense-'+kind,cents:value[kind+'Cents']}));}
export function tripExpensesKnownSubtotal(input){return tripExpenseCosts(input).reduce((sum,cost)=>sum+(cost.cents??0),0);}
