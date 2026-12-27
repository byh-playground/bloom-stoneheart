import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    RockMotionColumns,
    nativeRock,
    rockGeometry,
    assignRockPose,
    rockLimb,
    rockSegment,
    rockParent,
    rockRegion,
    rockPlanted,
    setRockLimb,
    setRockSegment,
    setRockParent,
    setRockRegion,
    setRockPlanted,
} from '../../src/rock-motion-columns.js';
const fields = ['limb', 'segment', 'parent', 'region', 'planted'];
const view = (w, r) => [rockLimb(w, r), rockSegment(w, r), rockParent(w, r), rockRegion(w, r), rockPlanted(w, r)];
test('native anatomy columns preserve pending segment, parent ordinal, numeric planted, detached values and recycled defaults', () => {
    const m = new RockMotionColumns(),
        r = { id: 0, generation: 0, serial: 12 },
        w = { rockMotion: m, rocks: [r] };
    m.allocate(0, 0, 3);
    m.setPosition(0, -0, 1, 2);
    assert.ok(nativeRock(w, r));
    assert.deepEqual(view(w, r), [-1, -1, -1, -1, 0]);
    // Pending snake segment is a real -2 sentinel. Parent is an ordinal,
    // not a stable rock serial or nullable pending solver graph parent.
    setRockSegment(w, r, -2);
    setRockParent(w, r, 11);
    setRockRegion(w, r, 12);
    setRockPlanted(w, r, 1);
    assert.deepEqual(view(w, r), [-1, -2, 11, 12, 1]);
    for (const value of [undefined, null, true, false, -2, 1.5, 2147483648]) {
        assert.throws(() => setRockLimb(w, r, value));
        assert.throws(() => setRockParent(w, r, value));
        assert.throws(() => setRockRegion(w, r, value));
    }
    for (const value of [undefined, null, true, false, -3, 1.5, 2147483648])
        assert.throws(() => setRockSegment(w, r, value));
    for (const value of [undefined, null, true, false, -1, -2, 2, 0.5])
        assert.throws(() => setRockPlanted(w, r, value));
    const detached = rockGeometry(w, r);
    assert.ok(Object.is(detached.x, -0));
    assert.ok(!nativeRock(w, detached));
    assert.deepEqual(view(w, detached), [-1, -2, 11, 12, 1]);
    assignRockPose(w, detached, { parent: null, segment: undefined, planted: false });
    assert.equal(rockParent(w, detached), null);
    assert.equal(rockSegment(w, detached), undefined);
    assert.equal(rockPlanted(w, detached), false);
    assert.deepEqual(view(w, r), [-1, -2, 11, 12, 1]);
    m.allocate(64, 0, 4);
    assert.deepEqual(view(w, r), [-1, -2, 11, 12, 1]);
    for (const k of fields) assert.equal(Object.hasOwn(r, k), false, k);
    const replacement = { id: 0, generation: 1, serial: 13 };
    m.allocate(0, 1, 0);
    w.rocks[0] = replacement;
    assert.ok(!nativeRock(w, r));
    assert.ok(nativeRock(w, replacement));
    assert.deepEqual(view(w, r), [undefined, undefined, undefined, undefined, undefined]);
    assert.deepEqual(view(w, replacement), [-1, -1, -1, -1, 0]);
    for (const k of fields) assert.equal(Object.hasOwn(replacement, k), false, k);
});
