import { rockPoint } from '../../src/rock-motion-columns.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
import { actorSphereSweep } from '../../src/actor-contact.js';
const P = (x, y = 0, z = 0) => ({ x, y, z });
test('exact continuously swept real sphere contact: grazing/old overlap recovery and true collision', () => {
    assert.equal(actorSphereSweep(P(-5, 2), P(5, 2), 1, 1, P(0), P(0), 1, 1), null);
    assert.ok(actorSphereSweep(P(-5, 1), P(5, 1), 1, 1, P(0), P(0), 1, 1));
    assert.equal(actorSphereSweep(P(1), P(4), 1, 1, P(0), P(0), 1, 1), null);
    assert.ok(actorSphereSweep(P(1), P(-4), 1, 1, P(0), P(0), 1, 1));
    assert.equal(actorSphereSweep(P(5, 0, 6), P(-5, 0, 6), 1, 1, P(0), P(0), 1, 1), null);
    assert.ok(actorSphereSweep(P(-5), P(5), 1, 1, P(5), P(-5), 1, 1));
    assert.equal(actorSphereSweep(P(3), P(3), 1, 1, P(0), P(0), 1, 1), null);
    assert.ok(actorSphereSweep(P(3), P(3), 1, 2.1, P(0), P(0), 1, 1));
});
const depth = (w, a, b) => {
    const rows = (a) => [
        { p: heartPose(a), r: coreRadius(a) },
        ...Array.from(a.ids, (id, j) => ({ p: rockPoint(w, w.rocks[id]), r: partSize(a, id, j) * 0.48 })),
    ];
    let max = 0;
    for (const p of rows(a))
        for (const q of rows(b))
            max = Math.max(max, p.r + q.r - Math.hypot(p.p.x - q.p.x, p.p.y - q.p.y, p.p.z - q.p.z));
    return max;
};
function field(f, g, n = 16) {
    const w = new Valley(79);
    Object.assign(w, {
        phase: 1,
        surface: true,
        rocks: [],
        veins: [],
        barriers: [],
        fault: null,
        faultSites: [],
        reef: false,
        water: null,
        actors: [w.p],
        qaActorContact: [],
    });
    const a = w.p;
    Object.assign(a, {
        form: f,
        x: 1400,
        y: 1090,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        mass: 0,
        ids: [],
        grounded: true,
        groundZ: 0,
        corePower: 0,
        cool: 999,
        repair: 12,
        fx: 1,
        fy: 0,
    });
    initOwnerIds(a);
    w.give(a, n, 0);
    const b = w.actor(1580, 1090, 2, 16);
    Object.assign(b, {
        form: g,
        territorial: true,
        territory: 55,
        cool: 999,
        repair: 12,
        fx: -1,
        fy: 0,
        bodyYaw: Math.PI,
        bodyX: -1,
        bodyY: 0,
    });
    w.give(b, n, 0);
    for (let i = 0; i < 20; i++) w.tick();
    return { w, a, b };
}
test('actual four ordinary forms approach physical bodies, retain IDs, reverse and tangent without body penetration', () => {
    for (const [f, g] of [
        [0, 2],
        [2, 0],
        [1, 2],
        [3, 0],
        [0, 0],
    ]) {
        const { w, a, b } = field(f, g),
            ids = a.ids.slice(),
            bids = b.ids.slice();
        let max = 0;
        w.command({ type: 'move', x: 1, y: 0 });
        for (let i = 0; i < 70; i++) {
            w.tick();
            max = Math.max(max, depth(w, a, b));
        }
        assert.ok(w.qaActorContact.length > 0, `actual contact ${f}/${g}`);
        const x = a.x;
        w.command({ type: 'move', x: -1, y: 0 });
        for (let i = 0; i < 35; i++) {
            w.tick();
            max = Math.max(max, depth(w, a, b));
        }
        assert.ok(x - a.x > 100, `retreat ${f}/${g}`);
        const y = a.y;
        w.command({ type: 'move', x: 0, y: 1 });
        for (let i = 0; i < 35; i++) {
            w.tick();
            max = Math.max(max, depth(w, a, b));
        }
        assert.ok(a.y - y > 100, `tangent ${f}/${g}`);
        assert.ok(max < 1e-5, `true sphere depth ${f}/${g} ${max}`);
        assert.deepEqual(a.ids, ids);
        assert.deepEqual(b.ids, bids);
        assert.ok(a.life && b.life);
    }
});
