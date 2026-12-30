// Candidate current-behavior variant; original current fixture remains immutable and red where observed.
import { rockPoint, rockX, rockY, rockZ, rockOwner, rockLimb, rockPlanted } from '../../src/rock-motion-columns.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
    U = 0.9473684210526315;
function fixture(distance = 205, stock = true) {
    const w = new Valley(79, { form: 1, gallery: true, reef: true }),
        a = w.p;
    w.projectileCombat = true;
    w.phase = 1;
    w.surface = true;
    w.rocks = [];
    w.actors = [a, w.rival];
    Object.assign(w.rival, { life: 0, ids: [], mass: 0 });
    Object.assign(a, {
        form: 1,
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
    });
    initOwnerIds(a);
    w.give(a, 24, 0);
    const b = w.actor(1400 + distance, 450, 2, 16);
    Object.assign(b, {
        form: 0,
        hx: 1400 + distance,
        hy: 450,
        territorial: true,
        territory: 280,
        cool: 60,
        repair: 12,
        fx: -1,
        fy: 0,
        bodyX: -1,
        bodyY: 0,
        faceX: -1,
        faceY: 0,
        yaw: Math.PI,
        bodyYaw: Math.PI,
    });
    w.give(b, 24, 0);
    if (stock)
        for (let j = 0; j < 14; j++)
            w.rock(1320 + Math.cos(j * 2.39996) * (22 + j * 4), 470 + Math.sin(j * 2.39996) * (22 + j * 4), 0);
    return { w, a, b };
}
function run(schedule) {
    const { w, a, b } = fixture(),
        events = [],
        rows = [];
    let depth = 0,
        upper = -Infinity,
        linkError = 0,
        load = 0;
    const spheres = (a) => [
        { p: heartPose(a), r: coreRadius(a) },
        ...Array.from(a.ids, (id, j) => ({
            p: rockPoint(w, w.rocks[id]),
            r: (w.rockMotion.pieceSize[id] || partSize(a, id, j)) * 0.48,
        })),
    ];
    for (let i = 0; i < 160; i++) {
        const c = schedule.find((c) => c[0] === w.t);
        if (c) w.command(c[1]);
        w.tick();
        events.push(...w.events.filter((e) => e.tick === w.t));
        w.events = [];
        const p = a.rig?.quadLoad;
        if (p) load = Math.max(load, Math.abs(p.z));
        for (const id of a.ids) {
            const r = w.rocks[id];
            if (rockLimb(w, r) >= 0) {
                upper = Math.max(upper, w.rockMotion.kneeZ[r.id] - w.rockMotion.hipZ[r.id]);
                linkError = Math.max(
                    linkError,
                    Math.abs(
                        Math.hypot(
                            w.rockMotion.hipX[r.id] - w.rockMotion.kneeX[r.id],
                            w.rockMotion.hipY[r.id] - w.rockMotion.kneeY[r.id],
                            w.rockMotion.hipZ[r.id] - w.rockMotion.kneeZ[r.id],
                        ) -
                            Math.hypot(
                                rockX(w, r) - w.rockMotion.kneeX[r.id],
                                rockY(w, r) - w.rockMotion.kneeY[r.id],
                                rockZ(w, r) - w.rockMotion.kneeZ[r.id],
                            ),
                    ),
                );
            }
        }
        for (const p of spheres(a)) for (const q of spheres(b)) depth = Math.max(depth, p.r + q.r - D(p.p, q.p));
        rows.push({ t: w.t, x: a.x, y: a.y, n: a.ids.length, z: p?.z ?? 0, wind: a.wind, support: a.contactCount });
    }
    return { a, b, rows, events, depth, upper, linkError, load };
}
const m = (x, y) => ({ type: 'move', x, y }),
    roll = { type: 'roll' };
test('real quad mixed combat retains actual forelimb load, same serial shot/impact, links and no foreign penetration', () => {
    const q = run([
        [16, m(U, 0)],
        [57, roll],
        [59, m(0, 0)],
        [79, m(-U, 0)],
        [123, m(0, U)],
        [155, m(0, 0)],
    ]);
    assert.ok(q.a.life);
    assert.ok(q.load > 4);
    assert.ok(q.rows.some((r) => r.wind > 0 && r.support === 3 && r.z < -4));
    assert.ok(q.rows.some((r) => r.wind === 0 && r.z === 0));
    assert.ok(q.upper < 1e-6);
    assert.ok(q.linkError < 0.001);
    assert.ok(q.depth <= 1e-6);
    const shots = q.events.filter((e) => e.type === 'shot' && e.who === 0 && e.limb >= 0);
    assert.ok(shots.some((s) => q.events.some((e) => e.type === 'impact' && e.who === 0 && e.serial === s.serial)));
    // Exact historical mixed-combat endpoint remains unsuppressed in tests/current; relative retreat is tested in current/quad-retreat-recovery.
});
test('opposed real chip shrink cannot lower committed heart into other body; same loss remains real', () => {
    const q = run([
        [27, m(U, 0)],
        [75, roll],
        [77, m(0, 0)],
        [86, m(-U, 0)],
        [131, m(0, U)],
    ]);
    assert.ok(q.a.life);
    assert.ok(q.events.some((e) => e.type === 'chip' && e.who === 0 && e.what > 0));
    assert.ok(q.depth <= 1e-6);
});

test('one real forefoot detaches, visibly elevates/retracts, accelerates forward, launches its real limb armor, and replants same anchor', () => {
    const { w, a } = fixture(180, false);
    let wind = -1,
        anchor = -1,
        shot = -1,
        serial = -1,
        impact = -1,
        plant = -1,
        rows = [];
    for (let i = 0; i < 50; i++) {
        w.tick();
        for (const e of w.events.filter((e) => e.tick === w.t && e.who === 0)) {
            if (e.type === 'wind' && wind < 0) {
                wind = w.t;
                anchor = a.footIds[e.limb];
                serial = e.serial;
            }
            if (e.type === 'shot' && e.serial === serial && shot < 0) shot = w.t;
            if (e.type === 'impact' && e.serial === serial && impact < 0) impact = w.t;
        }
        w.events = [];
        if (anchor >= 0) {
            const r = w.rocks[anchor];
            rows.push({
                t: w.t,
                x: rockX(w, r),
                y: rockY(w, r),
                z: rockZ(w, r),
                owner: rockOwner(w, r),
                planted: rockPlanted(w, r),
                contact: a.contactCount,
                load: a.rig?.quadLoad?.z ?? 0,
            });
            if (shot > 0 && rockPlanted(w, r) && plant < 0) plant = w.t;
        }
    }
    assert.ok(wind > 0 && shot > wind && impact >= shot && plant > shot && plant - shot <= 5);
    const prep = rows.filter((r) => r.t >= wind && r.t < shot),
        release = rows.find((r) => r.t === shot - 1),
        start = prep[0],
        raised = prep.reduce((p, q) => (p.z > q.z ? p : q));
    assert.ok(raised.z - start.z > 10 && raised.x < start.x - 10 && release.x > raised.x + 15);
    assert.ok(prep.every((r) => r.owner === 0 && !r.planted && r.contact === 3));
    assert.ok(prep.some((r) => r.load < -4));
    const returned = rows.find((r) => r.t === plant);
    assert.equal(returned.owner, 0);
    assert.equal(returned.planted, 1);
    assert.equal(returned.contact, 4);
    assert.ok(returned.z < raised.z - 10);
});
