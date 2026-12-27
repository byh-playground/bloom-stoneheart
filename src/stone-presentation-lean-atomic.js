import {PresentationRuntime,RenderObject} from "./gamekit/interpolation.js";
import {STEP,tickTime} from "./time.js";
import {jointValid} from "./pose-interpolation.js";
const M=RenderObject,actorKeys=["x","y","z","hz","coreX","coreY","faceAngle","bodyAngle","rollAngle"],
 rockKeys=["x","y","z","hipX","hipY","hipZ","kneeX","kneeY","kneeZ","pieceSize"];
class ActorPose extends M{static renderSchema=Object.freeze(Object.fromEntries(actorKeys.map(k=>[k,k==="faceAngle"||k==="bodyAngle"||k==="rollAngle"?M.ANGLE:M.LINEAR])));}
class RockPose extends M{static renderSchema=Object.freeze(Object.fromEntries(rockKeys.map(k=>[k,M.LINEAR])));}
const options={stepMs:STEP,delayMs:STEP,clock:"bounded"};
function actorSource(a){return{x:a.x,y:a.y,z:a.z,hz:a.hz,coreX:a.coreX,coreY:a.coreY,faceAngle:Math.atan2(a.faceY??a.fy,a.faceX??a.fx),bodyAngle:Math.atan2(a.bodyY??a.fy,a.bodyX??a.fx),rollAngle:a.rollAngle};}
function rockEntity(r,previous,actor){
 const valid=jointValid(r),same=previous&&previous.serial===r.serial&&previous.generation===r.generation,
  sameLeg=same&&previous.owner===r.owner&&previous.limb===r.limb&&jointValid(previous)&&valid;
 const resetFields=[];
 if(valid&&!sameLeg)resetFields.push("x","y","z","hipX","hipY","hipZ","kneeX","kneeY","kneeZ","pieceSize");
 else if(!same||previous.owner!==r.owner||previous.limb!==r.limb||previous.pieceSize<=0||r.pieceSize<=0||!(actor?.form===1||actor?.form===2))resetFields.push("pieceSize");
 return{id:"r:"+r.serial,generation:r.generation,type:RockPose,source:r,...(resetFields.length?{resetFields}:{})};
}
/** Numeric-only GameKit models unlock its flatNumeric fast path. Actual
 * discrete rows come from the completed snapshot at the same GameKit
 * display time; the ring never estimates a second display clock. */
export function createStonePresentation(){
 let runtime=new PresentationRuntime(options),revision=0,sequence=0,last=null,history=[],discrete=null;
 const result={actors:[],rocks:[],veins:[],barriers:[],timeMs:0},actors=[],rocks=[],aModels=[],rModels=[];
 function reset(){runtime=new PresentationRuntime(options);revision++;sequence=0;last=null;history=[];discrete=null;actors.length=rocks.length=0;}
 function accept(w,now){
  if(last&&w.tick<=last.tick)return;
  const entities=[];
  for(const a of w.actors)entities.push({id:"a:"+a.id,generation:0,type:ActorPose,source:actorSource(a)});
  for(const r of w.rocks)entities.push(rockEntity(r,last?.rocks[r.id],w.actors[r.owner]));
  runtime.capture({revision,sequence:sequence++,timeMs:tickTime(w.tick),mode:last?"continuous":"reset",entities},now);
  history.push(w);while(history.length>8)history.shift();last=w;
 }
 function sample(now){
  if(!last)return null;
  const f=runtime.frame(now);let base=null;
  for(let i=history.length-1;i>=0;i--)if(tickTime(history[i].tick)<=f.timeMs+1e-7){base=history[i];break;}
  if(!base)return null;
  // Validate the currently displayed real identities before mutating reused
  // rows. A lost track never silently falls back to authoritative future pose.
  aModels.length=rModels.length=0;
  for(const a of base.actors){const m=f.sample("a:"+a.id,0);if(!m)return null;aModels.push(m);}
  for(const r of base.rocks){const m=f.sample("r:"+r.serial,r.generation);if(!m)return null;rModels.push(m);}
  if(discrete!==base){
   for(const k of ["tick","phase","surface","best","reclaimed","giantFelled","waterSurface","waterSiteId"])result[k]=base[k];
   result.veins=base.veins;result.barriers=base.barriers;
   result.actors.length=base.actors.length;result.rocks.length=base.rocks.length;
   for(const a of base.actors){const o=actors[a.id]??(actors[a.id]={});Object.assign(o,a);result.actors[a.id]=o;}
   for(const r of base.rocks){const o=rocks[r.id]??(rocks[r.id]={});Object.assign(o,r);o.jointValid=jointValid(r);result.rocks[r.id]=o;}
   discrete=base;
  }
  for(let i=0;i<aModels.length;i++){
   const m=aModels[i],a=result.actors[i];for(const k of ["x","y","z","hz","coreX","coreY","rollAngle"])a[k]=m[k];
   a.faceX=Math.cos(m.faceAngle);a.faceY=Math.sin(m.faceAngle);a.bodyX=Math.cos(m.bodyAngle);a.bodyY=Math.sin(m.bodyAngle);
  }
  for(let i=0;i<rModels.length;i++){
   const m=rModels[i],r=result.rocks[i];for(const k of rockKeys)r[k]=m[k];
   if(!r.jointValid&&r.limb>=0){r.hipX=r.kneeX=r.x;r.hipY=r.kneeY=r.y;r.hipZ=r.kneeZ=r.z;}
  }
  result.timeMs=f.timeMs;return result;
 }
 return{accept,reset,sample,get tick(){return last?.tick??-1;},setPlaying(playing,now){if(last)runtime.setRate(playing?1:0,now);}};
}

