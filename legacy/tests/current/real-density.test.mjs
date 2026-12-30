import { rockGeometry, rockOwner } from '../../src/rock-motion-columns.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
import { REGION, stoneRegion, legLength, articulatedGeometryScale } from '../../src/rig.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function make(form, n) {
    const w = new Valley(79, { form, gallery: true, reef: true }),
        a = w.p;
    w.phase = 1;
    w.surface = true;
    w.rocks = [];
    w.veins = [];
    w.barriers = [];
    w.actors = [a, w.rival];
    Object.assign(w.rival, { life: 0, ids: [], mass: 0 });
    Object.assign(a, {
        form,
        x: 1400,
        y: 450,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        ids: [],
        mass: 0,
        life: 1,
        groundZ: 0,
        grounded: 1,
        poseReady: false,
        cool: 36,
        repair: 12,
        fx: 1,
        fy: 0,
        bodyX: 1,
        bodyY: 0,
        faceX: 1,
        faceY: 0,
        yaw: 0,
        bodyYaw: 0,
        footIds: Array(form === 1 ? 4 : 8).fill(-1),
        articulatedSlots: undefined,
        articulatedPending: undefined,
        rig: null,
    });
    w.give(a, n, 0);
    return { w, a };
}
function audit(w, a) {
    const k = articulatedGeometryScale(a),
        points = [
            { id: -1, p: heartPose(a), r: coreRadius(a), role: 9 },
            ...Array.from(a.ids, (id, j) => ({
                id,
                p: rockGeometry(w, w.rocks[id]),
                r: w.ownedPartRadius(a, id, j),
                role: stoneRegion(a, j),
            })),
        ],
        central = points.filter((p) => p.id < 0 || [1, 2, 3, 8, 9, 10, 11, 12].includes(p.role)),
        connected = new Set([-1]);
    for (let pass = 0; pass < central.length; pass++)
        for (const p of central)
            if (!connected.has(p.id) && central.some((q) => connected.has(q.id) && D(q.p, p.p) <= q.r + p.r + 0.05))
                connected.add(p.id);
    const gaps = central
        .filter((p) => !connected.has(p.id))
        .map((p) => ({
            id: p.id,
            role: p.role,
            gap: Math.min(...central.filter((q) => connected.has(q.id)).map((q) => D(p.p, q.p) - p.r - q.r)),
        }));
    let floor = 0,
        linkError = 0,
        linkFloor = 0,
        planted = 0,
        actualPlanted = 0;
    for (const q of points) {
        floor = Math.max(floor, q.r - q.p.z);
        if (q.p.limb >= 0) {
            const r = q.p;
            if (r.planted) {
                planted++;
                if (Math.abs(r.z - q.r) <= 0.2) actualPlanted++;
            }
            const hip = { x: w.rockMotion.hipX[r.id], y: w.rockMotion.hipY[r.id], z: w.rockMotion.hipZ[r.id] },
                knee = { x: w.rockMotion.kneeX[r.id], y: w.rockMotion.kneeY[r.id], z: w.rockMotion.kneeZ[r.id] };
            if (Number.isFinite(hip.x) && Number.isFinite(knee.x)) {
                linkError = Math.max(
                    linkError,
                    Math.abs(D(hip, knee) - legLength(a)),
                    Math.abs(D(knee, r) - legLength(a)),
                );
                linkFloor = Math.max(linkFloor, 2 * k - Math.min(hip.z, knee.z, r.z));
            }
        }
    }
    return {
        t: w.t,
        n: a.ids.length,
        x: a.x,
        y: a.y,
        contact: a.contactCount,
        planted,
        actualPlanted,
        central: central.length,
        connected: connected.size,
        gaps,
        floor,
        linkError,
        linkFloor,
        L: legLength(a),
        span: a.rigSpan,
    };
}

test('mature mammal and spider central body is composed of contiguous real retained spheres during native solver travel and reversals', () => {
    for (const form of [1, 2])
        for (const n of [4, 8, 12, 17, 24, 36, 64]) {
            const { w, a } = make(form, n),
                ids = a.ids.slice(),
                rows = [];
            for (let i = 0; i < 45; i++) {
                if (i === 8) w.command({ type: 'move', x: 0.9473684210526315, y: 0 });
                if (i === 20) w.command({ type: 'move', x: 0, y: 0.9473684210526315 });
                if (i === 32) w.command({ type: 'move', x: -0.9473684210526315, y: 0 });
                w.tick();
                w.events = [];
                assert.deepEqual(a.ids, ids);
                for (const id of ids) assert.equal(rockOwner(w, w.rocks[id]), a.id);
                const q = audit(w, a);
                assert.ok(q.floor <= 0.12);
                assert.ok(q.linkFloor <= 0.12);
                assert.ok(q.linkError < 1e-8);
                if (i >= 7 && n >= 17) assert.equal(q.connected, q.central);
                rows.push(q);
            }
            assert.ok(rows[19].x > rows[7].x + 1);
            assert.ok(rows[31].y > rows[19].y + 1);
            assert.ok(rows.at(-1).x < rows[31].x - 1);
        }
});
