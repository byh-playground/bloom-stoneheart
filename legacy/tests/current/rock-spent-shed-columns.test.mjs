import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, limbRole, partSize } from '../../src/world.js';
import { stoneRegion } from '../../src/rig.js';
import {
    RockMotionColumns,
    nativeRock,
    rockGeometry,
    assignRockPose,
    rockSpentAt,
    rockSpentBy,
    rockSpentSlot,
    rockSpentSize,
    rockSpentForm,
    rockSpentLimb,
    rockSpentRegion,
    rockShedSize,
    rockShedRegion,
    setRockSpentAt,
    setRockSpentSize,
    setRockShedSize,
    setRockShedRegion,
    setRockSpentBy,
    setRockSpentSlot,
    setRockSpentForm,
    setRockSpentLimb,
    setRockSpentRegion,
    setRockShot,
    setRockFrom,
} from '../../src/rock-motion-columns.js';
const keys = [
    'spentBy',
    'spentSlot',
    'spentSize',
    'spentForm',
    'spentLimb',
    'spentRegion',
    'spentAt',
    'shedSize',
    'shedRegion',
];
const value = (w, r) => [
    rockSpentBy(w, r),
    rockSpentSlot(w, r),
    rockSpentSize(w, r),
    rockSpentForm(w, r),
    rockSpentLimb(w, r),
    rockSpentRegion(w, r),
    rockSpentAt(w, r),
    rockShedSize(w, r),
    rockShedRegion(w, r),
];
test('native spent/shed columns have exact optional presence, strict numbers, detached values and recycled defaults', () => {
    const m = new RockMotionColumns(),
        r = { id: 0, generation: 0, serial: 12 },
        w = { rockMotion: m, rocks: [r] };
    m.allocate(0, 0, 3);
    m.setPosition(0, 1, 2, 3);
    assert.ok(nativeRock(w, r));
    assert.deepEqual(value(w, r), [-1, -1, 0, 0, -1, -1, undefined, undefined, undefined]);
    const fresh = rockGeometry(w, r);
    for (const k of ['spentAt', 'shedSize', 'shedRegion']) assert.equal(Object.hasOwn(fresh, k), false);
    setRockSpentAt(w, r, 0);
    setRockSpentSize(w, r, -0);
    setRockShedSize(w, r, -0);
    setRockShedRegion(w, r, -1);
    assert.deepEqual(value(w, r), [-1, -1, -0, 0, -1, -1, 0, -0, -1]);
    const present = rockGeometry(w, r);
    assert.equal(Object.hasOwn(present, 'spentAt'), true);
    assert.equal(Object.hasOwn(present, 'shedSize'), true);
    assert.ok(Object.is(present.shedSize, -0));
    for (const set of [setRockSpentSize, setRockShedSize])
        for (const v of [undefined, null, true, false, -1, NaN, Infinity]) assert.throws(() => set(w, r, v));
    for (const set of [setRockSpentBy, setRockSpentSlot, setRockSpentLimb, setRockSpentRegion, setRockShedRegion])
        for (const v of [undefined, null, true, false, -2, 1.5, -0, 2147483648]) assert.throws(() => set(w, r, v));
    for (const v of [-1, 4, true, null, undefined, 1.5, -0]) assert.throws(() => setRockSpentForm(w, r, v));
    for (const v of [-1, 1.5, -0, true, undefined, null, Number.MAX_SAFE_INTEGER + 1])
        assert.throws(() => setRockSpentAt(w, r, v));
    assert.ok(!nativeRock(w, present));
    assignRockPose(w, present, { shedSize: null, shedRegion: undefined, spentAt: false });
    assert.deepEqual(value(w, present), [-1, -1, -0, 0, -1, -1, false, null, undefined]);
    assert.deepEqual(value(w, r), [-1, -1, -0, 0, -1, -1, 0, -0, -1]);
    m.allocate(64, 0, 0);
    assert.deepEqual(value(w, r), [-1, -1, -0, 0, -1, -1, 0, -0, -1]);
    for (const k of keys) assert.equal(Object.hasOwn(r, k), false, k);
    const replacement = { id: 0, generation: 1, serial: 13 };
    m.allocate(0, 1, 0);
    w.rocks[0] = replacement;
    assert.ok(!nativeRock(w, r));
    assert.ok(nativeRock(w, replacement));
    assert.deepEqual(value(w, replacement), [-1, -1, 0, 0, -1, -1, undefined, undefined, undefined]);
    for (const k of keys) assert.equal(Object.hasOwn(replacement, k), false, k);
});
function flat(form) {
    const w = new Valley(79);
    Object.assign(w, {
        phase: 1,
        surface: true,
        veins: [],
        barriers: [],
        actors: [w.p],
        fault: null,
        faultSites: [],
        water: null,
        reef: false,
    });
    Object.assign(w.p, {
        form,
        x: 1700,
        y: 1200,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        groundZ: 0,
        ids: [],
        mass: 0,
        fx: 1,
        fy: 0,
        bodyX: 1,
        bodyY: 0,
        faceX: 1,
        faceY: 0,
    });
    w.give(w.p, 16, 0);
    return w;
}
test('controlled native four-form sacrifice preserves pre-release shape, real ordinary serials and unique unspent relic', () => {
    for (const form of [0, 1, 2, 3]) {
        const w = flat(form),
            a = w.p;
        assert.equal(w.attach(w.wedge, a, true), true);
        assert.equal(a.ids.length, 17);
        const ids = Array.from(a.ids);
        const shape = ids.map((id, slot) => ({
            id,
            slot,
            size: partSize(a, id, slot, ids.length),
            limb: limbRole(a, id, slot),
            region: stoneRegion(a, slot, !!w.rockMotion.special[id]),
            serial: w.rocks[id].serial,
        }));
        const before = a.corePower;
        assert.equal(w.leap(a), true);
        assert.equal(a.ids.length, 0);
        assert.equal(a.corePower - before, 16);
        const events = w.events.filter((e) => e.type === 'spend');
        assert.equal(events.length, 16);
        for (const q of shape) {
            const r = w.rocks[q.id];
            if (q.id === w.wedge.id) {
                assert.equal(w.rockMotion.spent[q.id], 0);
                assert.equal(rockSpentAt(w, r), undefined);
                continue;
            }
            assert.equal(w.rockMotion.spent[q.id], 1);
            assert.equal(w.rockMotion.owner[q.id], -1);
            assert.deepEqual(value(w, r).slice(0, 7), [a.id, q.slot, q.size, form, q.limb, q.region, w.t]);
            const e = events.find((e) => e.stone === q.id);
            assert.equal(e.serial, q.serial);
            assert.deepEqual([e.slot, e.size, e.form, e.limb, e.region], [q.slot, q.size, form, q.limb, q.region]);
        }
        assert.equal(w.rockMotion.owner[w.wedge.id], -1);
    }
});
test('controlled native iron impact writes real shed radius/region and preserves shared single-credit identity', () => {
    const w = flat(0),
        a = w.p,
        old = Array.from(a.ids);
    const shapes = new Map(
        old.map((id, i) => [id, { size: w.ownedPartRadius(a, id, i) / 0.48, region: w.rockMotion.region[id] }]),
    );
    const r = w.rock(1680, 1200, 1);
    r.power = 2.8;
    setRockFrom(w, r, 1);
    setRockShot(w, r, 32);
    const id = a.ids.at(-1),
        hit = { x: w.rockMotion.x[id], y: w.rockMotion.y[id], z: w.rockMotion.z[id] };
    w.impact(r, a, id, hit, 1, 0, 0.5);
    assert.ok(a.life && a.ids.length > 0 && a.ids.length < old.length);
    let count = 0,
        credit = null;
    for (const id of old.filter((id) => !a.ids.includes(id))) {
        const q = w.rocks[id],
            token = q.debrisImpact,
            shape = shapes.get(id);
        assert.ok(token);
        assert.equal(w.validIronDebris(q, token), true);
        assert.equal(w.validIronDebris(q, { ...token }), false);
        if (credit) assert.equal(token.credit, credit);
        credit = token.credit;
        assert.equal(rockShedSize(w, q), shape.size);
        assert.equal(rockShedRegion(w, q), shape.region);
        assert.equal(w.rockMotion.owner[id], -1);
        assert.equal(w.rockMotion.spent[id], 0);
        count++;
    }
    assert.ok(count > 1);
    assert.equal(credit.used, false);
});
