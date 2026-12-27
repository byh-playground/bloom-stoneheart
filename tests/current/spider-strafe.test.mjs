import { rockPoint, rockX, rockY, rockZ, rockOwner, rockLimb, rockPlanted } from '../../src/rock-motion-columns.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
const U = 0.9473684210526315,
    D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
    move = (x, y) => ({ type: 'move', x, y });
function make(two) {
    const w = new Valley(79, { form: 2, gallery: true, reef: true }),
        a = w.p;
    w.phase = 1;
    w.surface = true;
    w.rocks = [];
    w.actors = [a, w.rival];
    Object.assign(w.rival, { life: 0, ids: [], mass: 0 });
    Object.assign(a, {
        form: 2,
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
        cool: two ? 60 : 36,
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
    w.give(a, 32, 0);
    const b = w.actor(two ? 1535 : 1580, 450, 2, 16);
    Object.assign(b, {
        form: 1,
        hx: b.x,
        hy: b.y,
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
    if (two) {
        const c = w.actor(1525, 385, 2, 16);
        Object.assign(c, {
            form: 0,
            hx: c.x,
            hy: c.y,
            territorial: true,
            territory: 280,
            cool: 75,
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
        w.give(c, 20, 0);
    } else
        for (let j = 0; j < 14; j++)
            w.rock(1320 + Math.cos(j * 2.39996) * (22 + j * 4), 470 + Math.sin(j * 2.39996) * (22 + j * 4), 0);
    return { w, a };
}
function run(two, schedule, end) {
    const { w, a } = make(two);
    let events = [],
        rows = [],
        depth = 0,
        slide = 0,
        nominalTouchdowns = [],
        held = 0,
        aimAudit = [];
    const orig = w.targetFor;
    w.targetFor = function (q) {
        if (q !== a) return orig.call(this, q);
        const prior = q.aim,
            valid = this.actors
                .filter((b) => b !== q && b.life && this.engageIntent(q, b) && this.plan(q, b))
                .map((b) => ({
                    id: b.id,
                    d: Math.hypot(q.x - b.x, q.y - b.y),
                    score: Math.hypot(q.x - b.x, q.y - b.y) - (b.id === prior ? 20 : 0),
                }));
        const selected = orig.call(this, q);
        aimAudit.push({ tick: w.t, prior, valid, selected });
        return selected;
    };
    const spheres = (q) => [
        { p: heartPose(q), r: coreRadius(q) },
        ...Array.from(q.ids, (id, j) => ({
            p: rockPoint(w, w.rocks[id]),
            r: (w.rockMotion.pieceSize[id] || partSize(q, id, j)) * 0.48,
        })),
    ];
    let previous = new Map();
    for (let i = 0; i < end; i++) {
        const c = schedule.find((q) => q[0] === w.t);
        if (c) {
            w.command(c[1]);
            events.push(...w.events);
            w.events = [];
        }
        w.tick();
        events.push(...w.events);
        w.events = [];
        const targets = w.actors.filter((b) => b !== a && b.life),
            enemy = targets.find((b) => b.id === a.aim),
            feet = Array.from(a.ids, (id) => w.rocks[id])
                .filter((r) => rockLimb(w, r) >= 0)
                .map((r) => ({
                    id: r.id,
                    serial: r.serial,
                    limb: rockLimb(w, r),
                    planted: rockPlanted(w, r),
                    x: rockX(w, r),
                    y: rockY(w, r),
                    z: rockZ(w, r),
                    owner: rockOwner(w, r),
                    gap:
                        rockZ(w, r) -
                        w.groundSupportAt(
                            rockX(w, r),
                            rockY(w, r),
                            rockZ(w, r) - w.rockMotion.pieceSize[r.id] * 0.48 + 0.03,
                        ).z -
                        w.rockMotion.pieceSize[r.id] * 0.48,
                }));
        for (const p of feet) {
            const old = previous.get(p.serial);
            if (old?.planted && p.planted) {
                const d = Math.hypot(p.x - old.x, p.y - old.y);
                // The legacy nominal sole may be above the actual sphere contact plane.
                // Never count that unsupported-to-contact transition as continuous
                // ground anchoring. Retain the exact witness separately; no physical
                // contact tolerance is changed (native recomputeGalleryPlant uses .2).
                if (d > 1e-6 && old.gap > 0.2 && Math.abs(p.gap) <= 0.2)
                    nominalTouchdowns.push({ t: w.t, d, old, p, aim: a.aim });
                else slide = Math.max(slide, d);
            }
        }
        previous = new Map(feet.map((p) => [p.serial, p]));
        for (const b of targets)
            for (const p of spheres(a)) for (const q of spheres(b)) depth = Math.max(depth, p.r + q.r - D(p.p, q.p));
        rows.push({
            t: w.t,
            x: a.x,
            y: a.y,
            n: a.ids.length,
            aim: a.aim,
            bodyYaw: a.bodyYaw,
            bodyX: a.bodyX,
            bodyY: a.bodyY,
            wind: a.wind,
            contact: a.contactCount,
            support: a.supportCount,
            feet,
            enemy: enemy && { x: enemy.x, y: enemy.y },
        });
    }
    return { rows, events, depth, slide, nominalTouchdowns, aimAudit, alive: a.life };
}
test('actual eight-foot spider keeps the same existing aim hysteresis while independent native input strafes, reverses and exits', () => {
    const q = run(
            true,
            [
                [13, move(0, -U)],
                [43, move(0, U)],
                [73, move(-U, 0)],
                [113, move(0, 0)],
            ],
            140,
        ),
        r = (t) => q.rows[t - 1];
    assert.ok(q.alive);
    assert.ok(q.depth <= 1e-6);
    assert.ok(q.slide <= 1e-6);
    assert.ok(
        q.nominalTouchdowns.every(
            (w) => w.aim === -1 && w.old.owner === w.p.owner && w.old.gap > 0.2 && Math.abs(w.p.gap) <= 0.2,
        ),
    );
    assert.ok(r(43).y - r(13).y < -100);
    assert.ok(r(73).y - r(43).y > 50);
    assert.ok(r(113).x - r(73).x < -100);
    const hold = q.aimAudit.filter((x) => {
        const old = x.valid.find((z) => z.id === x.prior),
            near = x.valid.slice().sort((a, b) => a.d - b.d)[0];
        return old && near && old.id !== near.id && old.d - near.d > 0 && old.d - near.d < 20;
    });
    assert.ok(hold.length > 0);
    assert.ok(hold.every((x) => x.selected === x.prior));
    assert.ok(
        q.aimAudit.every(
            (x) => !x.valid.length || x.selected === x.valid.slice().sort((a, b) => a.score - b.score)[0].id,
        ),
    );
    assert.ok(q.rows.some((r) => r.aim === 2) && q.rows.some((r) => r.aim === 3) && r(140).aim === -1);
    let side = [],
        err = [];
    for (let i = 13; i < 73; i++) {
        const x = q.rows[i],
            p = q.rows[i - 1],
            dx = x.x - p.x,
            dy = x.y - p.y,
            l = Math.hypot(dx, dy);
        if (x.enemy && l > 0.1) {
            side.push(Math.abs(dx * x.bodyY - dy * x.bodyX) / l);
            const t = Math.atan2(x.enemy.y - x.y, x.enemy.x - x.x) - x.bodyYaw;
            err.push(Math.abs(Math.atan2(Math.sin(t), Math.cos(t))));
        }
    }
    assert.ok(side.length > 20);
    assert.ok(side.reduce((a, b) => a + b, 0) / side.length > 0.7);
    assert.ok(err.reduce((a, b) => a + b, 0) / err.length < 0.5);
});
test('actual close spider lifts its real attacking limb, shoots matching owned armor, replants same anchor and lateral-evades without body penetration', () => {
    const q = run(
        false,
        [
            [18, move(U, 0)],
            [28, move(0, U)],
            [59, { type: 'roll' }],
            [68, move(0, 0)],
            [88, move(-U, 0)],
            [131, move(0, -U)],
        ],
        160,
    );
    assert.ok(q.alive && q.depth <= 1e-6);
    const s = q.events.find((e) => e.type === 'shot' && e.who === 0 && e.form === 2);
    assert.ok(s);
    assert.ok(q.events.some((e) => e.type === 'impact' && e.who === 0 && e.serial === s.serial));
    const wind = q.events.find((e) => e.type === 'wind' && e.who === 0 && e.serial === s.serial);
    assert.ok(wind);
    const a = q.rows.find((r) => r.t === wind.tick - 1),
        f = a.feet.find((r) => r.limb === s.limb);
    assert.ok(f.planted);
    const prep = q.rows
        .filter((r) => r.t >= wind.tick && r.t < s.tick)
        .map((r) => r.feet.find((p) => p.serial === f.serial));
    assert.ok(prep.every((r) => r && !r.planted && r.owner === 0));
    assert.ok(Math.max(...prep.map((r) => r.z)) - f.z > 10);
    assert.ok(
        q.rows.some(
            (r) =>
                r.t > s.tick &&
                r.t <= s.tick + 6 &&
                r.feet.some((p) => p.serial === f.serial && p.planted && p.owner === 0),
        ),
    );
    assert.ok(q.events.some((e) => e.type === 'evade' && e.who === 0));
    assert.ok(q.rows[58].y - q.rows[27].y > 50);
});

test('alternate earlier actual input retains strict anchor contact and exposes nominal-to-real floor touchdown separately', () => {
    const q = run(
        true,
        [
            [8, move(0, -U)],
            [35, move(0, U)],
            [62, move(-U, 0)],
            [100, move(0, 0)],
        ],
        115,
    );
    assert.ok(q.alive && q.depth <= 1e-6 && q.slide <= 1e-6);
    assert.ok(q.nominalTouchdowns.length > 0);
    assert.ok(
        q.nominalTouchdowns.every(
            (w) => w.aim === -1 && w.old.owner === w.p.owner && w.old.gap > 0.2 && Math.abs(w.p.gap) <= 0.2,
        ),
    );
    const w = q.nominalTouchdowns.find((w) => w.t === 98 && w.p.serial === 453);
    assert.ok(w && w.old.gap > 2 && w.d < 0.2); // recorded existing floor handoff, not a continuous actual anchor
});
