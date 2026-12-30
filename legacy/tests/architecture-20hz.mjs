import test from "node:test";import assert from "node:assert/strict";
import {createTickInput} from "../src/tick-input.js";
import {createStonePresentation} from "../src/stone-presentation.js";
import {AK,RK,VK,BK,SIZE,read} from "../src/frame-read.js";
import {STEP,TPS} from "../src/time.js";
import fs from "node:fs";
function row(keys,values={}){return Object.assign(Object.fromEntries(keys.map(k=>[k,0])),values);}
function frame(tick,{serial=10,generation=0,x=0,owner=0,limb=0,valid=true}={}){
 const a=row(AK,{id:0,x,y:100,z:0,life:1,form:1,n:1,faceX:1,bodyX:1,coreX:x,coreY:100,hz:20});
 const r=row(RK,{id:0,serial,generation,x:x+2,y:100,z:6,owner,limb,pieceSize:10,hipX:x+2,hipY:100,hipZ:16,kneeX:x+2,kneeY:104,kneeZ:10});
 if(!valid){r.hipX=r.kneeX=r.x;r.hipY=r.kneeY=r.y;r.hipZ=r.kneeZ=r.z;}
 return{tick,phase:1,surface:1,best:1,reclaimed:0,giantFelled:0,waterSurface:null,waterSiteId:-1,actors:[a],rocks:[r],veins:[row(VK,{id:0,state:1})],barriers:[row(BK)]};
}
test("ordered real-time submit, each applied once on fixed tick, pause clears pending",()=>{
 const seen=[],q=createTickInput((c,r)=>seen.push({c,...r}));
 q.enqueue({type:"move",x:1,y:0},2,100);q.enqueue({type:"leap"},2,101);q.enqueue({type:"move",x:0,y:0},2,102);
 assert.equal(seen.length,0);assert.equal(q.drain(2),3);assert.deepEqual(seen.map(x=>x.c.type),["move","leap","move"]);assert.deepEqual(seen.map(x=>x.receivedTick),[2,2,2]);assert.equal(q.drain(3),0);
 q.enqueue({type:"roll"},3,150);q.clear();assert.equal(q.drain(4),0);
 assert.equal(TPS,20);assert.equal(STEP,50);
});
test("GameKit display timeline interpolates independent of authority and preserves real serial/leg/reset",()=>{
 const v=createStonePresentation(),a=frame(0,{x:0}),b=frame(1,{x:20});
 v.accept(a,100);v.accept(b,150);
 const q=v.sample(175);assert.ok(q&&q.actors[0]);assert.ok(q.actors[0].x>=0&&q.actors[0].x<=20);assert.equal(a.actors[0].x,0);assert.equal(b.actors[0].x,20);
 const end=v.sample(225);assert.equal(end.actors[0].x,20);assert.equal(end.rocks[0].serial,10);
 const c=frame(2,{x:80,serial:11,generation:1,owner:-1,limb:-1,valid:false});
 v.accept(c,250);const mid=v.sample(275);
 assert.ok(mid.rocks[0].serial===10||mid.rocks[0].serial===11);
 if(mid.rocks[0].serial===11){assert.equal(mid.rocks[0].x,82);assert.equal(mid.rocks[0].jointValid,false);}
 const newPart=v.sample(325);assert.equal(newPart.rocks[0].serial,11);assert.equal(newPart.rocks[0].x,82);assert.equal(newPart.rocks[0].jointValid,false);
 v.reset();v.accept(frame(0,{x:3}),350);const again=v.sample(350);assert.equal(again.tick,0);assert.equal(again.actors[0].x,3);
});
test("decoder is standalone layout only",()=>{
 const path=new URL("../src/frame-read.js",import.meta.url);assert.ok(!fs.readFileSync(path,"utf8").includes("./world.js"));
 const bytes=new Uint8Array(SIZE),q=read(bytes);assert.equal(q.tick,0);assert.deepEqual(q.actors,[]);
});
