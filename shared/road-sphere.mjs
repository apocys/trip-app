/** Pure spherical geometry shared by timed road searches and road areas. */
export const R=6371008.8;
const dot=(a,b)=>a.reduce((sum,value,index)=>sum+value*b[index],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const angle=(a,b)=>Math.atan2(Math.hypot(...cross(a,b)),Math.max(-1,Math.min(1,dot(a,b))));
export const vector=point=>{const x=point[0]*Math.PI/180,y=point[1]*Math.PI/180;return [Math.cos(y)*Math.cos(x),Math.cos(y)*Math.sin(x),Math.sin(y)];};
