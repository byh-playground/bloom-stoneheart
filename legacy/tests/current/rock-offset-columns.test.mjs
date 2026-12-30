import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as legacyExports from '../../src/rock-motion-columns.js';
import * as offsetExports from '../../src/rock-offset-columns.js';
import {
    RockMotionColumns,
    rockGeometry,
    assignRockPose,
    rockOffset,
    hasRockOffset,
    rockOffsetComponent,
    rockOffsetMagnitude,
    setRockOffsetXYZ,
    setRockOffset,
    clearRockOffset,
    addRockOffset,
} from '../../src/rock-motion-columns.js';
test('actual offset lanes retain absent/null/vector/own undefined, signed zero, generation and detached identity', () => {
    const m = new RockMotionColumns(),
        w = { rockMotion: m, rocks: [] },
        r = { id: 2, generation: 0 };
    m.allocate(2, 0, 0);
    w.rocks[2] = r;
    const check = (state, expected, present) => {
        assert.equal(m.offsetState[2], state);
        assert.equal(Object.hasOwn(rockGeometry(w, r), 'offset'), present);
        assert.deepStrictEqual(rockOffset(w, r), expected);
        assert.equal(hasRockOffset(w, r), state === 2);
        assert.equal(Object.hasOwn(r, 'offset'), false);
    };
    check(0, undefined, false);
    setRockOffset(w, r, null);
    check(1, null, true);
    setRockOffsetXYZ(w, r, -0, +0, -0);
    check(2, { x: -0, y: +0, z: -0 }, true);
    assert.equal(rockOffsetMagnitude(w, r), 0);
    assert.ok(Object.is(rockOffsetComponent(w, r, 'x'), -0));
    assert.deepStrictEqual(addAndRead({ x: -0, y: -0, z: -0 }), { x: -0, y: +0, z: -0 });
    function addAndRead(p) {
        addRockOffset(w, r, p);
        return p;
    }
    const old = rockGeometry(w, r),
        proposal = { x: 7, y: -2, z: 5 };
    assignRockPose(w, r, { offset: proposal });
    check(2, { x: 7, y: -2, z: 5 }, true);
    proposal.x = 99;
    check(2, { x: 7, y: -2, z: 5 }, true);
    old.offset.y = 99;
    check(2, { x: 7, y: -2, z: 5 }, true);
    const sameId = { id: 2, generation: 0, offset: { x: -3, y: 4, z: 5 } };
    assert.deepStrictEqual(rockOffset(w, sameId), { x: -3, y: 4, z: 5 });
    setRockOffset(w, sameId, null);
    assert.equal(sameId.offset, null);
    check(2, { x: 7, y: -2, z: 5 }, true);
    m.allocate(50, 0, 1);
    check(2, { x: 7, y: -2, z: 5 }, true);
    assignRockPose(w, r, { offset: undefined });
    check(3, undefined, true);
    clearRockOffset(w, r);
    check(0, undefined, false);
    setRockOffsetXYZ(w, r, 1, 2, 3);
    m.allocate(2, 1, 0);
    w.rocks[2] = { id: 2, generation: 1 };
    assert.equal(m.offsetState[2], 0);
    assert.ok(Number.isNaN(m.offsetX[2]));
    assert.equal(Object.hasOwn(rockGeometry(w, w.rocks[2]), 'offset'), false);
    setRockOffsetXYZ(w, r, 8, 9, 10);
    assert.deepStrictEqual(r.offset, { x: 8, y: 9, z: 10 });
    assert.equal(m.offsetState[2], 0, 'stale generation belongs to detached fallback, not recycled native');
});

test('offset module re-exports exact implementation and preserves nonfinite numeric values, invalid writes, and detached own keys', () => {
    for (const name of [
        'hasRockOffset',
        'rockOffset',
        'rockOffsetComponent',
        'rockOffsetMagnitude',
        'setRockOffsetXYZ',
        'setRockOffset',
        'clearRockOffset',
        'addRockOffset',
    ])
        assert.equal(legacyExports[name], offsetExports[name]);
    assert.equal(Object.hasOwn(legacyExports, 'resetRockOffset'), false);
    const m = new RockMotionColumns();
    const r = { id: 1, generation: 2 },
        w = { rockMotion: m, rocks: [null, r] };
    m.allocate(1, 2, 0);
    setRockOffsetXYZ(w, r, NaN, Infinity, -Infinity);
    assert.deepStrictEqual(rockOffset(w, r), { x: NaN, y: Infinity, z: -Infinity });
    assert.equal(rockOffsetMagnitude(w, r), Infinity);
    const v = { x: 1, y: 2, z: 3 };
    addRockOffset(w, r, v);
    assert.deepStrictEqual(v, { x: NaN, y: Infinity, z: -Infinity });
    for (const bad of [undefined, null, false, '4', {}]) {
        assert.throws(() => setRockOffsetXYZ(w, r, 7, bad, 8), TypeError);
        assert.deepStrictEqual(rockOffset(w, r), { x: NaN, y: Infinity, z: -Infinity });
        assert.equal(m.offsetState[1], 2);
    }
    // All absence states reset hot coordinates, and the native registry row never gains a mirror.
    for (const value of [null, undefined]) {
        setRockOffset(w, r, value);
        assert.equal(m.offsetState[1], value === null ? 1 : 3);
        assert.ok(Object.hasOwn(rockGeometry(w, r), 'offset'));
        assert.equal(rockOffset(w, r), value);
        for (const k of ['offsetX', 'offsetY', 'offsetZ']) assert.ok(Number.isNaN(m[k][1]));
        assert.equal(Object.hasOwn(r, 'offset'), false);
    }
    clearRockOffset(w, r);
    assert.equal(m.offsetState[1], 0);
    assert.equal(Object.hasOwn(rockGeometry(w, r), 'offset'), false);
    const detached = { id: 1, generation: 2, offset: { x: -0, y: 4, z: 9 } };
    const q = rockOffset(w, detached);
    assert.equal(q, detached.offset);
    setRockOffset(w, detached, undefined);
    assert.ok(Object.hasOwn(detached, 'offset'));
    clearRockOffset(w, detached);
    assert.equal(Object.hasOwn(detached, 'offset'), false);
    assert.equal(m.offsetState[1], 0);
});
