import {test} from 'node:test';import assert from 'node:assert/strict';import {createMiningVfx,paintMiningFace,paintMinedFragment} from '../src/mining-vfx.js';
const V={id:26,generation:3,k:0,x:100,y:100,size:24,height:30,base:0,state:1,hp:10,maxHp:12};
const R={id:1,serial:501,generation:2,k:0,owner:-1,claim:-1,shot:0,spent:false,special:false,x:76,y:100,z:14};
const E={type:'mine',tick:10,what:26,generation:3,mat:0,who:0,hp:10,maxHp:12,pieces:1,rockIds:[1],rockSerials:[501],hitX:76,hitY:100,hitZ:18,cause:'mine'};
const floor=()=>0,F=(r=R,v=V)=>({phase:1,rocks:[null,r],veins:[v]}),attach=(r,who=0)=>({type:'attach',tick:15,what:r.id,who,serial:r.serial,generation:r.generation,repairBefore:2,repairAfter:1});
const callbacks=()=>{const rows=[];return {rows,poly:(...a)=>rows.push(['poly',...a]),stroke:(...a)=>rows.push(['stroke',...a]),ell:(...a)=>rows.push(['ell',...a]),vis:()=>true};};
const S=(x,y,z)=>[x,y*.62-z];
test('real authoritative mine creates one same-serial birth, never before its tick or for another vein generation',()=>{
 const v=createMiningVfx();v.update(F(),[E],499,floor);assert.equal(v.state().fragments,0);v.update(F(R,{...V,generation:4}),[E],500,floor);assert.equal(v.state().fragments,0);v.update(F(),[E],500,floor);assert.equal(v.state().fragments,1);assert.equal(v.strike(V,500).x,E.hitX);assert.equal(v.fragment(R).sourceGeneration,3);v.update(F(),[E],520,floor);assert.equal(v.state().fragments,1);assert.equal(v.fragment(R).points.length,1);assert.equal(v.fragment({...R,generation:9}),null);v.update(F({...R,serial:502}),[E],540,floor);assert.equal(v.state().fragments,0);
});
test('observed actual trajectory, actual descent-to-floor once, no missed contact fabrication or claimed landing',()=>{
 const v=createMiningVfx();v.update(F(),[E],500,floor);const a={...R,x:70,z:10};v.update(F(a),[],550,floor);assert.deepEqual(v.fragment(a).points.map(q=>[q.x,q.z]),[[76,14],[70,10]]);const b={...a,x:68,z:3};v.update(F(b),[],600,floor);let g=v.fragment(b).ground;assert.deepEqual(g,{x:68,y:100,z:0,at:600});v.update(F({...b,x:64}),[],650,floor);assert.equal(v.fragment(b).ground,g);
 const w=createMiningVfx(),on={...R,z:3};w.update(F(on),[E],500,floor);assert.equal(w.fragment(on).ground,null);w.update(F({...on,x:69}),[],550,floor);assert.equal(w.fragment(on).ground,null);
 const c=createMiningVfx();c.update(F(),[E],500,floor);c.update(F({...R,z:3,claim:0}),[],550,floor);c.update(F({...R,z:3,claim:-1}),[],600,floor);assert.equal(c.fragment(on).ground,null);
});
test('only current real paid same-ID owner is tracked, no unpaid owner/glint or reused ID',()=>{
 const v=createMiningVfx();v.update(F(),[E],500,floor);const a={...R,owner:0,z:24};v.update(F(a),[{...attach(a),repairAfter:2}],750,floor);assert.equal(v.paid(a),null);v.update(F(a),[attach(a,1)],750,floor);assert.equal(v.paid(a),null);v.update(F(a),[attach(a)],750,floor);assert.deepEqual(v.paid(a),{who:0,at:750});const c=callbacks();paintMinedFragment(v.fragment(a),a,760,S,1,c,true);assert.equal(c.rows.length,0);v.update(F({...a,owner:-1}),[],800,floor);assert.equal(v.fragment(a),null);
});
test('material face and final collapse are short local visual marks; actual same-ID flight and ground cues require observation',()=>{
 for(const k of [0,1,2]){const v=createMiningVfx(),a={...R,k},source={...V,k},e={...E,mat:k};v.update(F(a,source),[e],500,floor);const q=v.strike(source,500),c=callbacks();paintMiningFace(q,505,S,1,c);assert.ok(c.rows.length>=5);const n=c.rows.length;paintMiningFace(q,750,S,1,c);assert.equal(c.rows.length,n);const b={...a,x:68,z:20};v.update(F(b,source),[],550,floor);const d=callbacks();paintMinedFragment(v.fragment(b),b,550,S,1,d);assert.ok(d.rows.length>=2);const o=callbacks();paintMinedFragment(v.fragment(b),b,550,S,1,o,true);assert.equal(o.rows.length,2);const z=callbacks();paintMinedFragment(v.fragment(b),{...b,serial:9},550,S,1,z);assert.equal(z.rows.length,0);}
});

import {veinSprite} from '../src/mineral-look.js';
test('six mineral erosion bands retain identical basal footprint and remove/clip only top existing material',()=>{
 const assets={'material-stone':{},'material-ore':{},'material-crystal':{},'material-volcano':{},'material-sand':{}};
 const render=(k,s)=>{const rows=[],ctx={fillStyle:'',strokeStyle:'',lineWidth:0,beginPath(){},moveTo(x,y){rows.push(['M',x,y]);},lineTo(x,y){rows.push(['L',x,y]);},closePath(){rows.push(['Z']);},fill(){rows.push(['fill',this.fillStyle]);},stroke(){},save(){},restore(){},clip(){rows.push(['clip']);},drawImage(...q){rows.push(['draw',...q.slice(1)]);}};veinSprite((width,height)=>({width,height,getContext:()=>ctx}),k,s,assets);return rows;};
 for(let k=0;k<5;k++){const stages=[0,.5,1,1.5,2,2.5].map(s=>render(k,s)),basal=r=>{let n=0;return r.slice(0,r.findIndex(x=>x[0]==='fill'&&++n===2)+1);};for(const r of stages)assert.deepEqual(basal(r),basal(stages[0]));assert.deepEqual(stages.map(r=>r.filter(x=>x[0]==='draw').length),[4,4,3,3,2,2]);assert.deepEqual(stages.map(r=>r.filter(x=>x[0]==='clip').length),[0,1,0,1,0,2]);}
});
