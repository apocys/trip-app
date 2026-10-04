import {createStayDetourService,validateStayDetourInput} from './stay-detours.mjs';

// Breaks share the exact road/point contract, limits and freshness checks with stays.
export const validateBreakDetourInput=validateStayDetourInput;

/** Compares caller-confirmed break addresses without assigning services or entrance access. */
export function createBreakDetourService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null)}={}) {
  const roads=createStayDetourService({now,getRouteEntry});
  async function breakDetours(input,{route=/** @type {((input:any,options?:any)=>Promise<any>)|null} */(null),signal=/** @type {AbortSignal|null} */(null),check=/** @type {(()=>void)|null} */(null),...options}={}) {
    const result=await roads.stayDetours(input,{...options,route,signal,check});
    return {...result,results:result.results.map(row=>{
      if(row.status!=='ready')return row;
      const {drivingBeforeStaySeconds,drivingAfterStaySeconds,...rest}=row;
      return {...rest,drivingBeforeStopSeconds:drivingBeforeStaySeconds,drivingAfterStopSeconds:drivingAfterStaySeconds};
    }),comparison:{...result.comparison,scope:'selected-breaks-driving-only'},disclosure:'Road driving estimates to caller-confirmed break addresses only. Before and after driving totals include existing road legs, exclude breaks and rest, and do not establish daily or continuous-driving feasibility. Least added driving is scoped to complete selected evidence within the entered extra-time limit. Motorway direction, legal entrance access, service-area identity, food, amenities, fuel grades, charging compatibility, prices, availability, ratings, toll changes and arrival windows are unverified.'};
  }
  return {breakDetours};
}
