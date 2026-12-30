import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    RockMotionColumns, nativeRock, rockGeometry, assignRockPose,
    rockShot, rockGrace, rockFrom, setRockShot, setRockGrace, setRockFrom,
} from '../../src/rock-motion-columns.js';
const fields=['shot','grace','from'];
const view=(w,r)=>[rockShot(w,r),rockGrace(w,r),rockFrom(w,r)];
test('native projectile timing/source columns preserve fractional ticks, strict values, detached fixtures and recycling',()=>{
    const m=new RockMotionColumns(),r={id:0,generation:0,serial:12},w={rockMotion:m,rocks:[r]};
    m.allocate(0,0,3);
    m.setPosition(0,1,2,3);
    assert.ok(nativeRock(w,r));
    assert.deepEqual(view(w,r),[0,0,-1]);
    setRockShot(w,r,32);setRockGrace(w,r,40);setRockFrom(w,r,11);
    for(let i=0;i<7;i++){
        setRockShot(w,r,Math.max(0,rockShot(w,r)-1.5));
        setRockGrace(w,r,Math.max(0,rockGrace(w,r)-1.5));
    }
    assert.deepEqual(view(w,r),[21.5,29.5,11]);
    for(const v of [undefined,null,true,false,-1,NaN,Infinity,-Infinity]){
        assert.throws(()=>setRockShot(w,r,v));assert.throws(()=>setRockGrace(w,r,v));
    }
    for(const v of [undefined,null,true,false,-2,0.5,NaN,Infinity,2147483648])
        assert.throws(()=>setRockFrom(w,r,v));
    setRockShot(w,r,-0);
    assert.ok(Object.is(rockShot(w,r),-0));
    const s=rockGeometry(w,r);
    assert.ok(!nativeRock(w,s));
    assert.ok(Object.is(rockShot(w,s),-0));
    assert.deepEqual(view(w,s),[-0,29.5,11]);
    assignRockPose(w,s,{shot:true,grace:undefined,from:null});
    assert.deepEqual(view(w,s),[true,undefined,null]);
    assert.deepEqual(view(w,r),[-0,29.5,11]);
    m.allocate(64,0,0);
    assert.deepEqual(view(w,r),[-0,29.5,11]);
    for(const k of fields)assert.equal(Object.hasOwn(r,k),false,k);
    const replacement={id:0,generation:1,serial:13};
    m.allocate(0,1,0);w.rocks[0]=replacement;
    assert.ok(!nativeRock(w,r));assert.ok(nativeRock(w,replacement));
    assert.deepEqual(view(w,r),[undefined,undefined,undefined]);
    assert.deepEqual(view(w,replacement),[0,0,-1]);
    for(const k of fields)assert.equal(Object.hasOwn(replacement,k),false,k);
});
