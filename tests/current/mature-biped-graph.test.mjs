import { rockGeometry } from '../../src/rock-motion-columns.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
import { stoneRegion } from '../../src/rig.js';
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function fixture(n) {
    const w = new Valley(79);
    Object.assign(w, {
        phase: 1,
        surface: true,
        rocks: [],
        veins: [],
        barriers: [],
        actors: [w.p],
        fault: null,
        faultSites: [],
        water: null,
        reef: false,
    });
    Object.assign(w.p, {
        form: 0,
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
        cool: 999,
        repair: 12,
    });
    initOwnerIds(w.p);
    w.give(w.p, n, 0);
    return w;
}
test('real paid roles add symmetric gauntlet and thigh masses at slots20–23; all retained actual spheres stay connected during real ordinary turns', () => {
    for (const n of [24, 40, 64]) {
        const w = fixture(n),
            a = w.p,
            ids = a.ids.slice();
        assert.deepEqual(
            [20, 21, 22, 23].map((i) => stoneRegion(a, i)),
            [5, 5, 6, 6],
        );
        for (let i = 0; i < 100; i++) {
            if (i === 10) w.command({ type: 'move', x: 1, y: 0 });
            if (i === 70) w.command({ type: 'move', x: 0, y: 1 });
            if (i === 85) w.command({ type: 'move', x: -1, y: 0 });
            w.tick();
            w.events = [];
            assert.deepEqual(a.ids, ids);
            const H = heartPose(a),
                core = { id: -1, p: H, r: coreRadius(a) },
                points = [
                    core,
                    ...Array.from(ids, (id, j) => ({
                        id,
                        p: rockGeometry(w, w.rocks[id]),
                        r: partSize(a, id, j) * 0.48,
                    })),
                ],
                seen = new Set([-1]);
            for (let t = 0; t < points.length; t++)
                for (const p of points)
                    if (!seen.has(p.id) && points.some((q) => seen.has(q.id) && d(p.p, q.p) <= p.r + q.r + 0.05))
                        seen.add(p.id);
            if (i >= 10) assert.equal(seen.size, points.length);
            for (const q of points.slice(1)) assert.equal(q.p.owner, a.id);
            for (const q of points.filter((q) => q.id >= 0 && q.p.region === 9))
                assert.ok(d(q.p, H) <= q.r + core.r + 0.001);
        }
    }
});
