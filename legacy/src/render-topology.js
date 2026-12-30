// Pure presentation topology. Store only references to the *display* rows;
// never capture interpolated coordinates or the Worker authoritative frame.
// A base snapshot can change identity, ownership, roles, life, or deposits;
// refresh after its discrete fields have been installed, before paint.
const index=new WeakMap();
const EMPTY=Object.freeze([]);
function build(f){
 const pieces=Array.from({length:f.actors.length},()=>[]),stones=[];
 for(const r of f.rocks){if(r.owner<0)stones.push(r);else pieces[r.owner].push(r);}
 const veins=(f.veins||[]).filter(v=>v.state===1&&!v.support);
 // Preserve original insertion order for stable sort ties on every draw.
 const entities=[...veins.map(a=>({kind:3,a})),...f.barriers.filter(b=>!b.broken).map(a=>({kind:0,a})),...stones.map(a=>({kind:1,a})),...f.actors.filter(a=>a.life).map(a=>({kind:2,a}))];
 const parts=pieces.map(arr=>{
   const slots=new Map(),parents=new Map(),regions=new Map(),chain=[];
   let lastSegment=-1,anatomical=false;
   for(const r of arr){
     slots.set(r.slot,r); // original Map constructor: last wins
     if(!r.special){
       if(!Number.isNaN(r.slot)&&!parents.has(r.slot))parents.set(r.slot,r); // original find: first eligible wins, ===
       if(!regions.has(r.region))regions.set(r.region,[]);
       regions.get(r.region).push(r);
       if(r.segment>=0)chain.push(r);
     }
     lastSegment=Math.max(lastSegment,r.segment);
     if(r.region>=0)anatomical=true;
   }
   chain.sort((a,b)=>a.segment-b.segment||a.slot-b.slot);
   for(const rows of regions.values())Object.freeze(rows);
   return Object.freeze({slot:key=>slots.get(key),parent:key=>parents.get(key),region:key=>regions.get(key)??EMPTY,chain:Object.freeze(chain),lastSegment,anatomical});
 });
 return Object.freeze({pieces:Object.freeze(pieces.map(Object.freeze)),stones:Object.freeze(stones),veins:Object.freeze(veins),entityOrder:Object.freeze(entities),parts:Object.freeze(parts)});
}
export function refreshRenderTopology(f){const t=build(f);index.set(f,t);return t;}
export function forgetRenderTopology(f){index.delete(f);}
export function getRenderTopology(f){return index.get(f)??build(f);}
