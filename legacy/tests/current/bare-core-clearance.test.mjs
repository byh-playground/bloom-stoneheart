import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, coreRadius, forecastLeap } from '../../src/world.js';
import { DT } from '../../src/time.js';
import {
    bareCoreCirclesClear,
    prepareBareCoreRecovery,
    bareCoreRecoveryLegal,
    chooseBareCoreRecovery,
} from '../../src/bare-core-clearance.js';
const legacy = { x: 1491.1563732561394, y: 1175.9050905460715, z: 0 };
const bar = { id: 0, x: 1590, y: 1155, r: 96, kind: 0, broken: 0, need: 0 };
const vein = {
    id: 0,
    k: 0,
    x: 1456,
    y: 1183,
    size: 24,
    height: 32.4,
    hp: 10,
    maxHp: 10,
    state: 1,
    generation: 0,
    respawnAt: 0,
};
function fixture(form = 0) {
    const w = new Valley(79),
        a = w.p;
    Object.assign(w, {
        phase: 1,
        surface: true,
        actors: [a],
        rocks: [],
        veins: [{ ...vein }],
        barriers: [{ ...bar }],
        fault: null,
        faultSites: [],
        water: null,
        reef: false,
    });
    Object.assign(a, {
        ...legacy,
        form,
        ids: [],
        mass: 0,
        corePower: 23,
        repair: 16,
        grounded: 1,
        groundZ: 0,
        groundId: -1,
        faultMotion: false,
        prevX: legacy.x,
        prevY: legacy.y,
        poseReady: true,
        poseCenterX: legacy.x,
        poseCenterY: legacy.y,
        vx: 0,
        vy: 0,
        vz: 0,
        air: 0,
        roll: 0,
        rollAngle: 0,
        evade: 0,
        recover: 0,
        hit: 0,
    });
    return w;
}
const g = (p, o, r) => Math.hypot(p.x - o.x, p.y - o.y) - (o.r ?? o.size) - r;
const sweptMin = (a, b, o, r) => {
    const dx = b.x - a.x,
        dy = b.y - a.y,
        ll = dx * dx + dy * dy,
        t = ll ? Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.y - a.y) * dy) / ll)) : 0;
    return g({ x: a.x + dx * t, y: a.y + dy * t }, o, r);
};
test('existing active-circle predicate and monotone tangent reject wrong direction, new penetration and larger travel', () => {
    const w = fixture(),
        a = w.p,
        r = coreRadius(a),
        out = { priorY: a.y, priorZ: 0, requestedStep: { x: -0.5, y: 3.1 }, mx: -0.16, my: 0.93 };
    const c = prepareBareCoreRecovery(w, a, out, r);
    assert.ok(c);
    assert.equal(bareCoreCirclesClear(w, a, r), false);
    assert.equal(bareCoreRecoveryLegal(w, c, { x: a.x + 1, y: a.y, z: 0 }), false);
    assert.equal(bareCoreRecoveryLegal(w, c, { x: a.x - 1, y: a.y, z: 0 }), false);
    assert.equal(bareCoreRecoveryLegal(w, c, { x: a.x, y: a.y + 50, z: 0 }), false);
    const p = chooseBareCoreRecovery(w, c, () => true);
    assert.ok(p);
    assert.ok(bareCoreRecoveryLegal(w, c, p));
    assert.ok(g(p, bar, r) > g(a, bar, r));
    assert.ok(sweptMin(a, p, vein, r) >= -1e-6);
    assert.ok(Math.hypot(p.x - a.x, p.y - a.y) <= c.budget + 1e-8);
    assert.equal(
        chooseBareCoreRecovery(w, c, () => false),
        null,
    );
    for (const k of ['air', 'roll', 'rollAngle', 'evade', 'recover', 'hit', 'faultMotion', 'waterborne']) {
        a[k] = 1;
        assert.equal(prepareBareCoreRecovery(w, a, out, r), null, k);
        a[k] = 0;
    }
    a.ids = [1];
    assert.equal(prepareBareCoreRecovery(w, a, out, r), null);
    a.ids = [];
    w.barriers[0].broken = 1;
    assert.equal(bareCoreCirclesClear(w, a, r), true);
    assert.equal(prepareBareCoreRecovery(w, a, out, r), null);
});
test('controlled ordinary bare roots of all four forms escape actual prior overlap by requested movement with no new penetration', () => {
    for (const form of [0, 1, 2, 3]) {
        const w = fixture(form),
            a = w.p,
            r = coreRadius(a);
        w.command({ type: 'move', x: -0.16104296634071752, y: 0.933580900493421 });
        let clear = false,
            travel = 0;
        for (let i = 0; i < 30; i++) {
            const old = { x: a.x, y: a.y, z: a.z },
                prior = g(old, bar, r);
            w.tick();
            const step = Math.hypot(a.x - old.x, a.y - old.y);
            travel += step;
            assert.ok(a.life && !a.ids.length);
            assert.ok(
                sweptMin(old, a, vein, r) >= Math.min(0, g(old, vein, r)) - 1e-6,
                'no new vein penetration form ' + form,
            );
            assert.ok(sweptMin(old, a, bar, r) >= Math.min(0, prior) - 1e-6, 'no deeper barrier form ' + form);
            if (prior < -1e-5 && step > 1e-7) {
                assert.ok(g(a, bar, r) > prior + 1e-6);
                assert.ok(Math.abs(a.vx - (a.x - old.x) / DT) < 1e-8);
                assert.ok(Math.abs(a.vy - (a.y - old.y) / DT) < 1e-8);
            }
            if (bareCoreCirclesClear(w, a, r)) {
                clear = true;
                break;
            }
        }
        assert.ok(clear && travel > 6, 'escaped prior overlap form ' + form);
    }
});
test('controlled static launch authority rejects known invalid circle trajectory without any sacrifice; clear heading remains available', () => {
    const w = fixture(),
        a = w.p;
    Object.assign(a, {
        x: 1156.715688449927,
        y: 1259.2971639086704,
        z: 0,
        corePower: 0,
        fx: 0.9201154206928454,
        fy: -0.22559718081825658,
        poseReady: false,
        repair: 6.4660163097349725,
    });
    w.give(a, 23, 0);
    const ids = Array.from(a.ids),
        before = { repair: a.repair, mass: a.mass, power: a.corePower, cd: a.leapCd, air: a.air };
    assert.equal(forecastLeap(w, a).valid, false);
    const events = w.events.length;
    assert.equal(w.leap(a), false);
    assert.equal(w.events.length, events);
    assert.deepEqual(Array.from(a.ids), ids);
    assert.deepEqual({ repair: a.repair, mass: a.mass, power: a.corePower, cd: a.leapCd, air: a.air }, before);
    assert.ok(
        ids.every((id, i) => w.rockMotion.owner[id] === a.id && w.rockMotion.slot[id] === i && !w.rockMotion.spent[id]),
    );
    w.command({ type: 'move', x: 0, y: 1 });
    const next = forecastLeap(w, a);
    assert.equal(next.valid, true);
    assert.ok(next.ticks > 0);
    assert.equal(w.leap(a), true);
    assert.equal(a.ids.length, 0);
    assert.ok(ids.every((id) => w.rockMotion.spent[id]));
});
