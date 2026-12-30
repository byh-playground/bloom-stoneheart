import {exactNativeTerrainKey} from "./native-terrain-memo.js";
import {BANK,groundSupportAt,inFault,terrainSites} from "./fault-site.js";
// Exact synchronous native solver broad phase. All finite support contact,
// tie-breaking and floor/ramp arithmetic remain in groundSupportAt.
// The original support scan must already be populated (or absent); never
// initialize it early or substitute a custom ground/tunnel callback.
const empty=Object.freeze([]);
function supportBox(v){
 // Conservative outward roundoff guard only excludes impossible support
 // candidates. It never changes physical radius, depth, or acceptance.
 const pad=Math.max(1,Math.abs(v.x),Math.abs(v.y),Math.abs(v.size))*64*Number.EPSILON+1e-9;
 return{v,minX:v.x-v.size-pad,maxX:v.x+v.size+pad,minY:v.y-v.size-pad,maxY:v.y+v.size+pad};
}
export function makeNativeFloorQuery(w){
 if(!exactNativeTerrainKey(w))return null;
 const scan=w.floorQueryScan,source=scan?scan.supports:w.veins.filter(v=>v.support),boxes=[];
 for(const v of source){
  if(!v.support||!v.state)continue;
  if(![v.x,v.y,v.size].every(Number.isFinite)||v.size<0)return null;
  boxes.push(supportBox(v));
 }
 const entries=terrainSites(w).map(site=>{
  const local=boxes.filter(b=>b.maxX>=site.x0&&b.minX<=site.x1&&b.maxY>=site.y0&&b.minY<=site.y1);
  return{site,supports:local.map(b=>b.v),minX:Math.min(Infinity,...local.map(b=>b.minX)),maxX:Math.max(-Infinity,...local.map(b=>b.maxX)),minY:Math.min(Infinity,...local.map(b=>b.minY)),maxY:Math.max(-Infinity,...local.map(b=>b.maxY))};
 });
 return function nativeFloor(x,y,zFrom=Infinity){
  // Preserve native ordered site selection, including exact finite knots.
  let entry=null;for(const candidate of entries)if(inFault(candidate.site,x,y)){entry=candidate;break;}
  if(!entry)return BANK;
  const site=entry.site,maySupport=zFrom>=(site.reef?.height??0)-.015&&x>=entry.minX&&x<=entry.maxX&&y>=entry.minY&&y<=entry.maxY;
  return groundSupportAt(site,maySupport?entry.supports:empty,x,y,zFrom,true,site.id===1,!!scan);
 };
}
