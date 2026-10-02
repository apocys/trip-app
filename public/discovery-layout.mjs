const MAX_MARKERS=20;
const compareIds=(a,b)=>a<b?-1:a>b?1:0;

function validBox(box) {
  return box&&[box.left,box.right,box.top,box.bottom].every(Number.isFinite)
    &&box.left<box.right&&box.top<box.bottom;
}

function markerBox(marker,padding=0) {
  return {left:marker.point[0]-marker.width/2-padding,right:marker.point[0]+marker.width/2+padding,
    top:marker.point[1]-marker.height/2-padding,bottom:marker.point[1]+marker.height/2+padding};
}

function intersects(a,b) {
  return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
}

function fits(marker,bounds,obstacles) {
  const box=markerBox(marker);
  return box.left>=bounds.left&&box.right<=bounds.right&&box.top>=bounds.top&&box.bottom<=bounds.bottom
    &&!obstacles.some(obstacle=>intersects(box,obstacle));
}

function summarize(members,inputIds) {
  const ids=members.map(member=>member.id).sort(compareIds);
  if(members.length===1){
    const member=members[0];
    return {id:member.id,ids,point:[...member.point],width:member.width,height:member.height,cluster:false,kind:member.kind};
  }
  // Sum the original points in stable order, not intermediate cluster centers.
  const ordered=[...members].sort((a,b)=>compareIds(a.id,b.id));
  const point=ordered.reduce((center,member)=>[center[0]+member.point[0]/members.length,center[1]+member.point[1]/members.length],[0,0]);
  let id=`cluster:${JSON.stringify(ids)}`;
  while(inputIds.has(id))id=`cluster:${id}`;
  const kind=ordered.every(member=>member.kind===ordered[0].kind)?ordered[0].kind:'mixed';
  return {id,ids,point,width:60,height:44,cluster:true,kind};
}

/**
 * Screen-only grouping: cluster centers represent groups, never place locations.
 * @param {*} markers
 * @param {{bounds?:{left:number,right:number,top:number,bottom:number},obstacles?:Array<{left:number,right:number,top:number,bottom:number}>,gap?:number}} options
 */
export function groupDiscoveryMarkers(markers,options={}) {
  if(!options||typeof options!=='object'||Array.isArray(options))return [];
  const {bounds=null,obstacles=[],gap=6}=options;
  if(!Array.isArray(markers)||markers.length>MAX_MARKERS||!validBox(bounds)
    ||!Array.isArray(obstacles)||!obstacles.every(validBox)||!Number.isFinite(gap)||gap<0)return [];
  const counts=new Map();
  for(const marker of markers)if(typeof marker?.id==='string')counts.set(marker.id,(counts.get(marker.id)??0)+1);
  const valid=markers.filter(marker=>marker&&typeof marker.id==='string'&&marker.id.length>0&&marker.id.length<=200
    &&marker.id===marker.id.trim()&&!/[\u0000-\u001f\u007f]/.test(marker.id)&&counts.get(marker.id)===1
    &&['fuel','charging','food'].includes(marker.kind)&&Array.isArray(marker.point)&&marker.point.length===2&&marker.point.every(Number.isFinite)
    &&Number.isFinite(marker.width)&&marker.width>=44&&Number.isFinite(marker.height)&&marker.height>=44
    &&fits({...marker,width:44,height:44},bounds,obstacles)).sort((a,b)=>compareIds(a.id,b.id));
  const inputIds=new Set(valid.map(marker=>marker.id));
  let groups=valid.map(marker=>({members:[marker],summary:summarize([marker],inputIds)}));
  // Each merge decreases the group count, so this terminates within twenty rounds.
  for(let round=0;round<MAX_MARKERS&&groups.length>1;round++){
    const remaining=new Set(groups.map((_,index)=>index)),next=[];
    let merged=false;
    while(remaining.size){
      const first=remaining.values().next().value;
      remaining.delete(first);
      const component=[first];
      for(let cursor=0;cursor<component.length;cursor++){
        const box=markerBox(groups[component[cursor]].summary,gap/2);
        for(const index of remaining)if(intersects(box,markerBox(groups[index].summary,gap/2))){remaining.delete(index);component.push(index);}
      }
      const members=component.flatMap(index=>groups[index].members);
      merged ||= component.length>1;
      next.push({members,summary:summarize(members,inputIds)});
    }
    groups=next;
    if(!merged)break;
  }
  return groups.map(group=>group.summary).filter(group=>fits(group,bounds,obstacles))
    .sort((a,b)=>compareIds(a.ids[0],b.ids[0]));
}
