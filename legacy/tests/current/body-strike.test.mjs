import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley } from '../../src/world.js';
import { initOwnerIds } from '../../src/owner-id-table.js';

// Explicit isolated controlled terrain: real native motion and ordered contacts,
// not synthetic terminal placement or fake paid events.
function fixture(form, dist, n = 16) {
    const w = new Valley(79, { form: 0, gallery: true, reef: true }),
        a = w.p;
    Object.assign(w, {
        phase: 1,
        surface: true,
        rocks: [],
        veins: [],
        barriers: [],
        actors: [a],
        fault: null,
        faultSites: [],
        water: null,
        reef: true,
    });
    Object.assign(a, {
        form,
        x: 1580 - dist,
        y: 1090,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        groundZ: 0,
        mass: 0,
        fx: 1,
        fy: 0,
        bodyX: 1,
        bodyY: 0,
        faceX: 1,
        faceY: 0,
        bodyYaw: 0,
        yaw: 0,
        rig: null,
        gait: null,
        footIds: undefined,
        poseReady: false,
        physicalFlat: false,
        unifiedLocal: false,
        snakeLoss: null,
        snakeWrap: undefined,
        articulatedSlots: undefined,
        bipedSlots: undefined,
        life: 1,
    });
    initOwnerIds(a);
    w.give(a, n, 0);
    w.input = { x: 0, y: 0 };
    for (let i = 0; i < 3; i++) {
        w.tick();
        w.events = [];
    }
    const b = w.actor(1580, 1090, 2, 16);
    Object.assign(b, {
        form: 0,
        territorial: true,
        territory: 55,
        cool: 999,
        fx: -1,
        fy: 0,
        bodyYaw: Math.PI,
        bodyX: -1,
        bodyY: 0,
    });
    w.give(b, 12, 0);
    a.cool = 999;
    for (let i = 0; i < 3; i++) w.tick();
    a.cool = 0;
    w.events = [];
    return { w, a, b };
}
function duel(form, heavy, dist = 90) {
    const { w, a, b } = fixture(form, dist);
    const owned = new Map(Array.from(a.ids, (id) => [id, w.rocks[id].serial]));
    const foe = new Map(Array.from(b.ids, (id) => [id, w.rocks[id].serial]));
    const events = [];
    if (heavy) {
        w.command({ type: 'special' });
        const first = a.strike;
        assert.ok(first?.heavy);
        w.command({ type: 'special' });
        assert.equal(a.strike, first);
    }
    let peak = 0;
    for (let i = 0; i < 16; i++) {
        w.tick();
        peak = Math.max(peak, a.z);
        events.push(...w.events);
        for (const id of a.ids) {
            const m = w.rockMotion;
            assert.ok(Math.hypot(m.x[id] - a.x, m.y[id] - a.y) < (form === 3 ? 290 : 140));
        }
    }
    return { w, a, b, owned, foe, events, peak };
}
for (const form of [0, 1, 2, 3])
    for (const heavy of [false, true]) {
        test(
            'form ' + form + ' ' + (heavy ? 'manual special' : 'automatic attack') + ' uses owned minerals on contact',
            () => {
                const { w, a, b, owned, events, peak } = duel(form, heavy);
                assert.ok(events.some((e) => e.type === 'chip' && e.who === b.id && e.what > 0));
                if (!form && !heavy) {
                    const shot = events.find((e) => e.type === 'shot' && e.who === 0);
                    assert.equal(owned.get(shot.what), shot.serial);
                    assert.ok(events.some((e) => e.type === 'impact' && e.serial === shot.serial));
                    return;
                }
                const hits = events.filter((e) => e.type === 'ram' && e.who === 0);
                assert.equal(hits.length, 1);
                const hit = hits[0];
                assert.equal(hit.what, b.id);
                assert.equal(hit.heavy, heavy);
                assert.ok(hit.toi >= 0 && hit.toi <= 1);
                assert.equal(owned.get(hit.striker), w.rocks[hit.striker].serial);
                assert.equal(w.rockMotion.owner[hit.striker], a.id);
                assert.ok(!events.some((e) => e.type === 'shot' && e.who === 0));
                if (heavy) assert.equal(a.specialCd, 24);
                if (heavy && form === 2) {
                    assert.ok(peak > 20);
                    assert.equal(a.air, 0);
                }
            },
        );
    }
test('real hit sends the same enemy serials into the stationary attacker', () => {
    const { w, a, b, foe, events } = duel(0, true, 65);
    for (let i = 0; i < 16; i++) {
        w.tick();
        events.push(...w.events);
    }
    const stolen = events.filter((e) => e.type === 'attach' && e.who === a.id && foe.has(e.what));
    assert.equal(stolen.length, 10);
    const fired = events.find((e) => e.type === 'shot' && e.who === 0);
    assert.ok(stolen.some((e) => e.serial === fired.serial));
    assert.equal(stolen.filter((e) => w.rockMotion.owner[e.what] === a.id).length, 9);
    for (const e of stolen) {
        assert.equal(e.serial, foe.get(e.what));
        assert.equal(e.seated, true);
        if (e.serial !== fired.serial) assert.equal(w.rockMotion.owner[e.what], a.id);
        assert.ok(!b.ids.includes(e.what));
    }
});
test('a missed special never hits by range or queues a repeat', () => {
    for (const form of [0, 1, 2, 3]) {
        const { events } = duel(form, true, 340);
        assert.ok(!events.some((e) => ['ram', 'chip', 'death'].includes(e.type)));
    }
});
