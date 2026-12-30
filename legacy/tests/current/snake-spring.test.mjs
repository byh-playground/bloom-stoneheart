import { rockPoint } from '../../src/rock-motion-columns.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley } from '../../src/world.js';
import { snakeSpringPhase, SNAKE_SPRING_FRAMES } from '../../src/snake-spring.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
test('one existing timed spring: actual compression precedes bounded thrust; no idle boost', () => {
    assert.equal(SNAKE_SPRING_FRAMES, 18);
    assert.deepEqual(snakeSpringPhase(0), { phase: 1, compression: 0, boost: 1 });
    let maxC = 0,
        maxB = 0,
        tc = 0,
        tb = 0;
    for (let i = 0; i <= 60; i++) {
        const p = snakeSpringPhase(18 * (1 - i / 60));
        if (p.compression > maxC) {
            maxC = p.compression;
            tc = i;
        }
        if (p.boost > maxB) {
            maxB = p.boost;
            tb = i;
        }
    }
    assert.ok(maxC <= 0.1 && maxB <= 3 && tc < tb);
});
function run(n, action) {
    const w = new Valley(79, { form: 3, gallery: true, reef: true }),
        a = w.p;
    Object.assign(w, {
        phase: 1,
        surface: true,
        rocks: [],
        veins: [],
        barriers: [],
        fault: null,
        faultSites: [],
        water: null,
        actors: [a],
    });
    Object.assign(a, {
        form: 3,
        x: 1800,
        y: 450,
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
        bodyX: 1,
        bodyY: 0,
        faceX: 1,
        faceY: 0,
        yaw: 0,
        bodyYaw: 0,
    });
    initOwnerIds(a);
    w.give(a, n, 0);
    for (let i = 0; i < 10; i++) w.tick();
    w.command({ type: 'move', x: 1, y: 0 });
    for (let i = 0; i < 20; i++) w.tick();
    const ids = a.ids.slice(),
        x0 = a.x,
        rows = [];
    function snap(i) {
        const p = Array.from(a.ids.slice(0, 12), (id) => ({ id, ...rockPoint(w, w.rocks[id]) })),
            contour = p.slice(1).reduce((s, q, j) => s + D(p[j], q), 0),
            chord = D(p[0], p.at(-1)),
            link = Math.max(...p.slice(1).map((q, j) => Math.abs(D(p[j], q) - a.rig.spacing)));
        let nonAdjacent = 0;
        for (let j = 0; j < p.length; j++)
            for (let k = j + 2; k < p.length; k++)
                nonAdjacent = Math.max(
                    nonAdjacent,
                    (w.rockMotion.pieceSize[p[j].id] + w.rockMotion.pieceSize[p[k].id]) * 0.48 - D(p[j], p[k]),
                );
        rows.push({
            i,
            contour,
            chord,
            link,
            nonAdjacent,
            x: a.x - x0,
            vx: a.vx,
            evade: a.evade,
            contacts: a.contactCount,
        });
    }
    snap(0);
    if (action) w.command({ type: 'roll' });
    for (let i = 1; i <= 20; i++) {
        w.tick();
        snap(i);
    }
    assert.deepEqual(a.ids, ids);
    assert.ok(a.life);
    return rows;
}
test('actual linked 8/24/48-serial springs coil, compress, release and regain original geometry', () => {
    for (const n of [8, 24, 48]) {
        const a = run(n, true),
            normal = run(n, false),
            min = a.reduce((p, q) => (q.chord / q.contour < p.chord / p.contour ? q : p), a[0]),
            peak = a.reduce((p, q) => (q.vx > p.vx ? q : p), a[0]),
            end = a.at(-1);
        assert.ok(a.some((q) => q.evade > 0) && end.evade === 0);
        assert.ok(min.chord / min.contour < 0.96);
        assert.ok(min.i < peak.i);
        assert.ok(end.chord / end.contour > 0.99);
        assert.ok(Math.abs(end.contour - a[0].contour) < 1e-6);
        assert.ok(end.x > normal.at(-1).x * 1.15);
        assert.ok(Math.max(...a.map((q) => q.link)) < 1e-6);
        assert.ok(Math.min(...a.map((q) => q.contacts)) > 0);
        assert.ok(Math.max(...a.map((q) => q.nonAdjacent)) < 0.001, `nonadjacent actual primary spheres ${n}`);
    }
});
