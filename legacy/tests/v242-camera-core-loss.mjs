import {test} from 'node:test';import assert from 'node:assert/strict';
import {cameraDepth,cameraScreenY,PROJECTION_Y,overlapGroups,orderCrowdPaint} from '../src/camera-depth.js';
import {Valley,heartPose,coreRadius} from '../src/world.js';
import {bipedHeartHeight} from '../src/rig.js';
import {attachmentActorContact,createActorContactScene} from '../src/actor-contact.js';
import {partSize} from '../src/world.js';
const geometry={heartPose,coreRadius,partSize};
test('physical camera depth uses the exact same projection coefficient and chooses closer same-pixel points',()=>{
 const a={y:10,z:0},b={y:60,z:50*PROJECTION_Y};assert.ok(Math.abs(cameraScreenY(a.y,a.z)-cameraScreenY(b.y,b.z))<1e-12);assert.ok(cameraDepth(b.y,b.z)>cameraDepth(a.y,a.z));
 const A={i:1,l:0,r:10,t:0,b:10},B={i:4,l:6,r:16,t:6,b:16},C={i:7,l:14,r:24,t:14,b:24},D={i:8,l:60,r:70,t:60,b:70};assert.deepEqual(overlapGroups([A,B]),[[1,4]]);assert.deepEqual(overlapGroups([A,B,C,D]),[[1,7]]);assert.deepEqual(overlapGroups([A,D]),[]);
});
const fixture=()=>{const w=new Valley(79),a=w.p;Object.assign(w,{phase:1,surface:true,rocks:[],veins:[],barriers:[],fault:null,faultSites:[],reef:false,water:null,actors:[a]});Object.assign(a,{form:0,x:1400,y:1090,z:0,vx:0,vy:0,vz:0,mass:0,ids:[],grounded:true,groundZ:0,corePower:0,cool:999,repair:12,fx:1,fy:0});w.give(a,6,0);const b=w.actor(1700,1090,2,16);Object.assign(b,{form:2,territorial:true,territory:55,cool:999,repair:12,fx:-1,fy:0,bodyYaw:Math.PI,bodyX:-1,bodyY:0});w.give(b,16,0);for(let i=0;i<20;i++)w.tick();return {w,a,b};};
test('unobstructed actual biped loss retains nominal count geometry and identity semantics',()=>{const {w,a}=fixture(),id=a.ids.at(-1),n=a.ids.length;const part=w.detach(a,id);assert.equal(a.ids.length,n-1);assert.equal(part.id,id);assert.equal(part.owner,-1);assert.equal(a.bipedContactHeartHeight,undefined);assert.equal(heartPose(a).z,bipedHeartHeight(a)+a.z);});



test('crowd entering/leaving cannot reorder physical outer depth or expose own internal joint over armor',()=>{
 const q=(id,depth,ordinal,layer='surface',kind=2)=>({id,depth,ordinal,layer,kind});const a=[q(0,20,1),q(0,31,2),q(0,40,0,'joint'),q(9,25,1),q(9,18,0,'joint')],c=q(4,21,0);
 const order=rows=>orderCrowdPaint(rows),outer=rows=>order(rows).filter(r=>r.layer==='surface'&&r.id!==4).map(r=>[r.id,r.depth,r.ordinal]);assert.deepEqual(outer(a),[[0,20,1],[9,25,1],[0,31,2]]);assert.deepEqual(outer([...a,c]),outer(a));
 const actual=order([...a,c]);for(const id of [0,9])assert.ok(actual.findLastIndex(r=>r.id===id&&r.layer==='joint')<actual.findIndex(r=>r.id===id&&r.layer==='surface'));
 const tie=order([q(9,20,1),q(0,20,1),q(0,20,0)]);assert.deepEqual(tie.map(r=>[r.id,r.ordinal]),[[0,0],[0,1],[9,1]]);
});

test('controlled actual mineral body loss defers only blocked elevated heart geometry, not removed ID or eventual reflow',()=>{
 const {w,a,b}=fixture(),before=heartPose(a),low=heartPose({...a,ids:a.ids.slice(0,-1)}),h=heartPose(b),dx=before.x+18-h.x,dy=before.y-h.y;
 // Initial controlled relative placement of the complete real body. No
 // movement/physics override after detach; the live native sweep decides.
 b.x+=dx;b.y+=dy;for(const id of b.ids){w.rocks[id].x+=dx;w.rocks[id].y+=dy;}
 const other=heartPose(b),r=coreRadius(a),rr=coreRadius(b),dist=q=>Math.hypot(q.x-other.x,q.y-other.y,q.z-other.z);
 assert.ok(dist(before)>r+rr);assert.ok(dist(low)<r+rr);
 assert.ok(attachmentActorContact(w,a,[{id:-1,start:before,end:low,r0:r,r1:r}],geometry));const id=a.ids.at(-1),n=a.ids.length,rock=w.detach(a,id);
 assert.equal(rock.owner,-1);assert.equal(rock.id,id);assert.equal(a.ids.length,n-1);assert.equal(heartPose(a).z,before.z);assert.ok(Number.isFinite(a.bipedContactHeartHeight));
 // A recovery-state caller may have no native relative scene. A real
 // current same-body sweep still forbids releasing the blocked geometry.
 const snapshot=w.walkingPoseSnapshot(a,null);assert.ok(snapshot);w.coherentWalkingPose(a,snapshot,0,0,{x:0,y:0},null);assert.equal(heartPose(a).z,before.z);assert.ok(Number.isFinite(a.bipedContactHeartHeight));
 // Remove the controlled blocker by moving it away in this unit fixture;
 // native actual replay separately proves live same-ID return and release.
 b.x-=dx;b.y-=dy;for(const id of b.ids){w.rocks[id].x-=dx;w.rocks[id].y-=dy;}
 for(let i=0;i<4;i++)w.tick();assert.equal(a.bipedContactHeartHeight,undefined);assert.equal(heartPose(a).z,bipedHeartHeight(a)+a.z);
});
