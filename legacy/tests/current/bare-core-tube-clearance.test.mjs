import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley } from '../../src/world.js';
import { DT } from '../../src/time.js';
import { bareCoreBoundaryChordClear } from '../../src/bare-core-clearance.js';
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
test('native tunnel chord checks finite mouth, width kink and real world walls', () => {
    const p = (x, y) => ({ x, y });
    assert.ok(bareCoreBoundaryChordClear(p(700, 1288), p(700, 1289), 10));
    assert.ok(!bareCoreBoundaryChordClear(p(700, 1288), p(900, 1333), 10));
    assert.ok(!bareCoreBoundaryChordClear(p(1070, 1450), p(1000, 1378), 10));
    assert.ok(bareCoreBoundaryChordClear(p(1100, 1450), p(1101, 1451), 10));
    assert.ok(!bareCoreBoundaryChordClear(p(40, 1200), p(45, 1200), 10));
    assert.ok(!bareCoreBoundaryChordClear(p(700, 1291), p(700, 1288), 10));
});
test('all four actual bare forms recover inherited tunnel-wall overlap without making live circle overlap worse', () => {
    for (const form of [0, 1, 2, 3]) {
        const w = fixture(form),
            a = w.p,
            r = 10 * (1 + 0.11 * Math.sqrt(10 / 8));
        w.barriers = [];
        w.veins = [{ ...vein, x: 650, y: 1260 }];
        const root = { x: 631.6472328247181, y: 1290.0718702339643, z: 0 };
        Object.assign(a, {
            ...root,
            corePower: 10,
            prevX: root.x,
            prevY: root.y,
            poseCenterX: root.x,
            poseCenterY: root.y,
            vx: 49.27753139727243,
            vy: 91.10926253261617,
        });
        const wall = (p) => 100 - Math.abs(p.y - 1200) - r;
        w.command({ type: 'move', x: -1, y: -0.7 });
        let clear = false;
        for (let i = 0; i < 30; i++) {
            const prev = { x: a.x, y: a.y, z: a.z };
            w.tick();
            assert.ok(!a.ids.length && a.life);
            assert.ok(wall(a) >= Math.min(0, wall(prev)) - 1e-6, 'wall monotone form ' + form);
            assert.ok(
                sweptMin(prev, a, w.veins[0], r) >= Math.min(0, g(prev, w.veins[0], r)) - 1e-6,
                'circle monotone form ' + form,
            );
            if (wall(prev) < -1e-5) {
                assert.ok(Math.abs(a.vx - (a.x - prev.x) / DT) < 1e-8);
                assert.ok(Math.abs(a.vy - (a.y - prev.y) / DT) < 1e-8);
            }
            if (wall(a) >= -1e-5) {
                clear = true;
                break;
            }
        }
        assert.ok(clear, 'actual recovery form ' + form);
    }
});
test('actual airborne boundary fallback accepts only prior legal real vertical chord, no arbitrary correction', () => {
    const w = fixture(2),
        a = w.p;
    w.barriers = [];
    w.veins = [{ ...vein, x: 650, y: 1260 }];
    const prev = { x: 623.642, y: 1288.7701626123751, z: 11.275 };
    Object.assign(a, {
        x: 631.6472328247181,
        y: 1290.0718702339643,
        z: 0,
        corePower: 10,
        prevX: prev.x,
        air: 0,
        vx: 49.27,
        vy: 91.1,
    });
    const out = { priorY: prev.y, priorZ: prev.z, landed: true, bodyContact: null };
    assert.ok(w.guardBareFlightBoundary(a, out));
    assert.equal(a.x, prev.x);
    assert.equal(a.y, prev.y);
    assert.equal(a.vx, 0);
    assert.equal(a.vy, 0);
    Object.assign(a, { x: 631.6472328247181, y: 1290.0718702339643, prevX: 631.6472328247181, vx: 2, vy: 3 });
    assert.equal(w.guardBareFlightBoundary(a, { ...out, priorY: 1290.0718702339643 }), false);
    assert.equal(a.x, 631.6472328247181);
    assert.equal(a.y, 1290.0718702339643);
});
