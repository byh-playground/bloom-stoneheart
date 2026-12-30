import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    RockMotionColumns,
    nativeRock,
    rockGeometry,
    rockOwner,
    rockSlot,
    rockClaim,
    rockKind,
    rockSpecial,
    rockSpent,
    setRockOwner,
    setRockSlot,
    setRockClaim,
    setRockKind,
    setRockSpecial,
    setRockSpent,
    assignRockPose,
} from '../../src/rock-motion-columns.js';
import { Valley } from '../../src/world.js';
const fields = ['owner', 'slot', 'claim', 'k', 'special', 'spent'];
function assertNoMirror(r) {
    for (const k of fields) assert.equal(Object.hasOwn(r, k), false, k);
}
test('native ownership columns retain exact integer/boolean semantics through growth and generation recycling; same-ID value remains detached', () => {
    const m = new RockMotionColumns(),
        r = { id: 0, serial: 8, generation: 0 },
        w = { rockMotion: m, rocks: [r] };
    for (const k of [undefined, null, true, false, -1, 5, 1.5]) assert.throws(() => m.allocate(0, 0, k));
    m.allocate(0, 0, 3);
    m.setPosition(0, -0, 2, 3);
    assert.ok(nativeRock(w, r));
    assert.equal(rockKind(w, r), 3);
    assert.equal(rockSpecial(w, r), false);
    assert.equal(rockSpent(w, r), false);
    setRockOwner(w, r, 17);
    setRockSlot(w, r, 123);
    setRockClaim(w, r, -1);
    setRockSpecial(w, r, true);
    setRockSpent(w, r, true);
    for (const value of [undefined, null, 0, 1]) {
        assert.throws(() => setRockSpecial(w, r, value));
        assert.throws(() => setRockSpent(w, r, value));
    }
    for (const value of [undefined, null, true, 1.5, -2, 2147483648]) {
        assert.throws(() => setRockOwner(w, r, value));
        assert.throws(() => setRockSlot(w, r, value));
        assert.throws(() => setRockClaim(w, r, value));
    }
    for (const value of [undefined, null, true, 5, -1]) assert.throws(() => setRockKind(w, r, value));
    assert.deepEqual(
        [rockOwner(w, r), rockSlot(w, r), rockClaim(w, r), rockKind(w, r), rockSpecial(w, r), rockSpent(w, r)],
        [17, 123, -1, 3, true, true],
    );
    const detached = rockGeometry(w, r);
    assert.ok(Object.is(detached.x, -0));
    assert.ok(!nativeRock(w, detached));
    assignRockPose(w, detached, { owner: null, special: undefined, k: 1 });
    assert.equal(rockOwner(w, detached), null);
    assert.equal(rockSpecial(w, detached), undefined);
    assert.equal(rockKind(w, detached), 1);
    assert.equal(rockOwner(w, r), 17);
    assert.equal(rockSpecial(w, r), true);
    assert.equal(rockKind(w, r), 3);
    m.allocate(64, 0, 4);
    assert.equal(rockOwner(w, r), 17);
    assert.equal(rockSlot(w, r), 123);
    assertNoMirror(r);
    const replacement = { id: 0, generation: 1, serial: 9 };
    m.allocate(0, 1, 0);
    w.rocks[0] = replacement;
    assert.ok(!nativeRock(w, r));
    assert.ok(nativeRock(w, replacement));
    assert.equal(rockOwner(w, r), undefined);
    assert.deepEqual(
        [
            rockOwner(w, replacement),
            rockSlot(w, replacement),
            rockClaim(w, replacement),
            rockKind(w, replacement),
            rockSpecial(w, replacement),
            rockSpent(w, replacement),
        ],
        [-1, -1, -1, 0, false, false],
    );
    assertNoMirror(replacement);
});
test('real initial attachment and detachment keep stable serial and ordered reverse ownership with no native mirrors', () => {
    const w = new Valley(79, { form: 0 }),
        a = w.p;
    // Explicit mature test fixture: all five material stages are eligible.
    a.corePower = 80;
    const rocks = [0, 1, 2, 3, 4].map((k) => w.rock(a.x, a.y, k));
    // Initial attachment is an existing controlled fixture path, not a paid runtime claim.
    for (const r of rocks) {
        assert.equal(w.attach(r, a, true), true);
        assertNoMirror(r);
    }
    const ids = Array.from(a.ids),
        removed = rocks[2],
        serial = removed.serial;
    assert.equal(w.detach(a, removed.id), removed);
    assert.equal(removed.serial, serial);
    assert.deepEqual(
        Array.from(a.ids),
        ids.filter((id) => id !== removed.id),
    );
    assert.deepEqual([rockOwner(w, removed), rockSlot(w, removed), rockClaim(w, removed)], [-1, -1, -1]);
    for (let j = 0; j < a.ids.length; j++) {
        const r = w.rocks[a.ids[j]];
        assert.equal(rockOwner(w, r), a.id);
        assert.equal(rockSlot(w, r), j);
        assert.equal(rockClaim(w, r), -1);
        assertNoMirror(r);
    }
});
