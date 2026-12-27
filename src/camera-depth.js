// Same orthogonal 2.5D camera axes as screen projection. Increasing either
// world Y or physical elevation can bring a point nearer along view depth.
export const PROJECTION_Y=.62;
export const cameraScreenY=(y,z)=>PROJECTION_Y*y-z;
export const cameraDepth=(y,z)=>y+PROJECTION_Y*z;
export function overlapGroups(bounds){
 const ranges=[];for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length;j++){
  const a=bounds[i],b=bounds[j];if(a.l>b.r||a.r<b.l||a.t>b.b||a.b<b.t)continue;ranges.push([a.i,b.i]);
 }
 ranges.sort((a,b)=>a[0]-b[0]);const groups=[];
 for(const q of ranges){const last=groups.at(-1);if(last&&q[0]<=last[1])last[1]=Math.max(last[1],q[1]);else groups.push(q);}
 return groups;
}

// Opaque mineral armor is the outside of a body. Its represented inner
// joint hulls are underpaint, not separate exposed stones. Preserve actual
// depth order of every outer surface (also across owners), and paint any
// remaining own inner joints immediately before that owner's first outer
// surface. This is an explicit anatomy layer dependency, not an invented
// depth coefficient or an owner-wide foreground override.
export function orderCrowdPaint(rows){
 const sorted=rows.slice().sort((a,b)=>a.depth-b.depth||a.kind-b.kind||a.id-b.id||a.ordinal-b.ordinal);
 const joints=new Map();for(const q of sorted)if(q.layer==='joint'){let own=joints.get(q.id);if(!own)joints.set(q.id,own=[]);own.push(q);}
 const out=[],painted=new Set();for(const q of sorted){
  if(painted.has(q))continue;
  if(q.layer==='surface'&&q.kind===2&&joints.has(q.id)){for(const v of joints.get(q.id))if(!painted.has(v)){out.push(v);painted.add(v);}joints.delete(q.id);}
  out.push(q);painted.add(q);
 }return out;
}
