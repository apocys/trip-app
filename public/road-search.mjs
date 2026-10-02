/** Public search eligibility only; the server authenticates the registered road independently. */
export function roadSearchIdentity(snapshot,{now=Date.now(),online=true}={}) {
  const result=snapshot?.result,route=result?.routes?.find(item=>item.id===snapshot.selectedRouteId);
  const fetched=Date.parse(result?.fetchedAt??''),expiry=Date.parse(result?.quoteExpiresAt??'');
  if(!online||snapshot?.historical!==false||result?.status!=='ready'
    ||result.dataMode!=='provider-reference'||!['reference','configured'].includes(result.providerMode)
    ||!/^[A-Za-z0-9_-]{32}$/.test(result.quoteToken??'')||!route||typeof route.id!=='string'
    ||!Number.isFinite(fetched)||fetched>now||!Number.isFinite(expiry)||now>=Math.min(expiry,fetched+900000))return null;
  return {quoteToken:result.quoteToken,routeId:route.id};
}
