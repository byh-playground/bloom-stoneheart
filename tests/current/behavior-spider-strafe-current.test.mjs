// Candidate current-behavior variant; original current fixture remains immutable and red where observed.
import { rockPoint, rockX, rockY, rockZ, rockOwner, rockLimb, rockPlanted } from '../../src/rock-motion-columns.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../../src/time.js';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
const U = 0.9473684210526315,
    D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
    move = (x, y) => ({ type: 'move', x, y });
function make(two, projectileCombat) {
    const w = new Valley(79, { form: 2, gallery: true, reef: true }),
        a = w.p;
    w.projectileCombat = projectileCombat;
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
function run(two, schedule, end, projectileCombat = true) {
    const { w, a } = make(two, projectileCombat);
    let events = [],
        rows = [],
        depth = 0,
        slide = 0,
        nominalTouchdowns = [],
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
    const supportAudit = {
        planned: 0,
        trueContact: 0,
        truePlanted: 0,
        falsePlanted: 0,
        noTrueFootTicks: 0,
        actualSupportFrames: 0,
        maxTrueSlide: 0,
        sustainedTruePairs: 0,
    };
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
                .map((r) => {
                    const x = rockX(w, r),
                        y = rockY(w, r),
                        z = rockZ(w, r),
                        radius = w.rockMotion.pieceSize[r.id] * 0.48,
                        support = w.groundSupportAt(x, y, z - radius + 0.03);
                    // The recorded fixture remains on the static bank. Do not
                    // silently treat an unknown/ramp surface as horizontal.
                    assert.deepEqual(support, { z: 0, id: -1, kind: 'bank' });
                    const gap = z - support.z - radius;
                    return {
                        id: r.id,
                        serial: r.serial,
                        limb: rockLimb(w, r),
                        planted: rockPlanted(w, r),
                        x,
                        y,
                        z,
                        owner: rockOwner(w, r),
                        gap,
                        radius,
                        support: { ...support, normal: [0, 0, 1] },
                        trueContact: Math.abs(gap) <= 1e-6,
                    };
                });
        if (!feet.some((p) => p.trueContact)) supportAudit.noTrueFootTicks++;
        for (const p of feet) {
            if (p.planted) supportAudit.planned++;
            if (p.trueContact) supportAudit.trueContact++;
            if (p.planted && p.trueContact) supportAudit.truePlanted++;
            if (p.planted && !p.trueContact) supportAudit.falsePlanted++;
            supportAudit.actualSupportFrames++;
            const prior = previous.get(p.serial);
            if (prior?.trueContact && p.trueContact && prior.support.id === p.support.id) {
                supportAudit.sustainedTruePairs++;
                supportAudit.maxTrueSlide = Math.max(
                    supportAudit.maxTrueSlide,
                    Math.hypot(p.x - prior.x, p.y - prior.y),
                );
            }
        }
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
    return { rows, events, depth, slide, nominalTouchdowns, aimAudit, supportAudit, alive: a.life };
}
let aimedScenario;
function aimedFixture() {
    return (aimedScenario ??= run(
        true,
        [
            [13, move(0, -U)],
            [43, move(0, U)],
            [73, move(-U, 0)],
            [113, move(0, 0)],
        ],
        140,
    ));
}
function strafeMetrics(q) {
    let side = [],
        err = [],
        distanceByPhase = [0, 0],
        timeByPhase = [0, 0],
        validAimTime = [0, 0],
        actualAimTime = [0, 0],
        sideDistance = 0,
        aimDuration = 0;
    for (let i = 13; i < 73; i++) {
        const x = q.rows[i],
            p = q.rows[i - 1],
            dx = x.x - p.x,
            dy = x.y - p.y,
            l = Math.hypot(dx, dy);
        const phase = i < 43 ? 0 : 1;
        if (q.aimAudit.some((audit) => audit.tick === x.t && audit.valid.length)) validAimTime[phase] += DT;
        if (x.enemy) actualAimTime[phase] += DT;
        if (x.enemy && l > 0.1) {
            const tangent = Math.abs(dx * x.bodyY - dy * x.bodyX);
            distanceByPhase[phase] += tangent;
            timeByPhase[phase] += DT;
            sideDistance += tangent;
            aimDuration += DT;
            side.push(Math.abs(dx * x.bodyY - dy * x.bodyX) / l);
            const t = Math.atan2(x.enemy.y - x.y, x.enemy.x - x.x) - x.bodyYaw;
            err.push(Math.abs(Math.atan2(Math.sin(t), Math.cos(t))));
        }
    }
    return { side, err, distanceByPhase, timeByPhase, validAimTime, actualAimTime, sideDistance, aimDuration };
}
test('actual eight-foot spider preserves aim hysteresis in available target intervals and real commanded reverse/exit', () => {
    const q = aimedFixture(),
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
    const { side, err, distanceByPhase, timeByPhase, validAimTime, actualAimTime, sideDistance, aimDuration } =
        strafeMetrics(q);
    // A fixed raw sample count conflates actual movement duration and tick rate.
    // Available target intervals must cover a real core diameter while aimed; separate
    // fixture coverage test below retains the unmet second-direction requirement.
    const coreDiameter = 2 * coreRadius({ corePower: 0 });
    console.log(
        JSON.stringify({
            behavior: 'aimed-side',
            distanceByPhase,
            timeByPhase,
            validAimTime,
            actualAimTime,
            sideDistance,
            aimDuration,
            samples: side.length,
            supportAudit: q.supportAudit,
        }),
    );
    assert.ok(side.reduce((a, b) => a + b * DT, 0) / aimDuration > 0.7);
    assert.ok(err.reduce((a, b) => a + b * DT, 0) / aimDuration < 0.5);
    assert.ok(q.supportAudit.maxTrueSlide <= 1e-6);
    assert.ok(
        validAimTime.some((t) => t > 0),
        'real available target interval required',
    );
    assert.ok(
        distanceByPhase.every((v, i) => validAimTime[i] === 0 || v >= coreDiameter),
        'actual meaningful lateral movement during available target intervals',
    );
});
test('actual spider has meaningful aimed movement in both commanded lateral directions before targets leave range', () => {
    // Identical initial actual body and rival setup; reverse while an actual
    // eligible opponent is still available. No actor, AI or game rule edits.
    const q = run(
        true,
        [
            [13, move(0, -U)],
            [30, move(0, U)],
            [60, move(-U, 0)],
            [100, move(0, 0)],
        ],
        130,
    );
    const r = (t) => q.rows[t - 1],
        coreDiameter = 2 * coreRadius({ corePower: 0 });
    const phases = Array.from({ length: 2 }, () => ({
        validTime: 0,
        aimTime: 0,
        sideDistance: 0,
        signedTravel: 0,
        moveTime: 0,
        dot: 0,
        error: 0,
    }));
    for (let i = 13; i < 60; i++) {
        const x = q.rows[i],
            prior = q.rows[i - 1],
            dx = x.x - prior.x,
            dy = x.y - prior.y,
            d = Math.hypot(dx, dy);
        const phase = i < 30 ? 0 : 1,
            dir = phase === 0 ? -1 : 1,
            measure = phases[phase];
        if (q.aimAudit.some((audit) => audit.tick === x.t && audit.valid.length)) measure.validTime += DT;
        if (x.enemy) measure.aimTime += DT;
        // Do not count reverse-command inertia as successful reverse travel.
        if (!x.enemy || d <= 0.1 || dir * dy <= 0) continue;
        const tangent = Math.abs(dx * x.bodyY - dy * x.bodyX);
        const yawError = Math.atan2(x.enemy.y - x.y, x.enemy.x - x.x) - x.bodyYaw;
        measure.sideDistance += tangent;
        measure.signedTravel += dir * dy;
        measure.moveTime += DT;
        measure.dot += (tangent / d) * DT;
        measure.error += Math.abs(Math.atan2(Math.sin(yawError), Math.cos(yawError))) * DT;
    }
    for (const m of phases) {
        assert.ok(m.validTime > 0 && m.aimTime > 0 && m.moveTime > 0);
        assert.ok(m.sideDistance >= coreDiameter && m.signedTravel >= coreDiameter);
        assert.ok(m.dot / m.moveTime > 0.7);
        assert.ok(m.error / m.moveTime < 0.5);
    }
    assert.ok(q.alive && q.depth <= 1e-6 && q.slide <= 1e-6);
    assert.ok(q.supportAudit.maxTrueSlide <= 1e-6);
    assert.ok(r(30).y - r(13).y < -coreDiameter && r(60).y - r(30).y > coreDiameter);
    assert.ok(r(100).x - r(60).x < -100 && r(130).aim === -1);
    const serials = r(13).feet.map((foot) => foot.serial);
    assert.ok(
        q.rows.every(
            (row) =>
                row.n === 32 &&
                row.feet.length === 8 &&
                row.feet.every((foot) => foot.owner === 0 && serials.includes(foot.serial)),
        ),
    );
    console.log(
        JSON.stringify({
            behavior: 'actual-aimed-reversal-coverage',
            phases,
            supportAudit: q.supportAudit,
            depth: q.depth,
            slide: q.slide,
        }),
    );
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
    // The original t98/serial453 witness remains in tests/current. Here validate
    // every real same-serial nominal-to-contact transition, not a timed identity.
    assert.ok(
        q.nominalTouchdowns.every(
            (w) =>
                w.old.serial === w.p.serial &&
                w.old.id === w.p.id &&
                w.old.limb === w.p.limb &&
                w.old.owner === w.p.owner &&
                w.p.owner === 0,
        ),
    );
    console.log(
        JSON.stringify({
            behavior: 'nominal-to-engine-contact-window',
            witnesses: q.nominalTouchdowns,
            supportAudit: q.supportAudit,
        }),
    );
    assert.ok(q.supportAudit.maxTrueSlide <= 1e-6);
});

test('body combat spider tracks both strafe directions, lifts before striking, then exits', () => {
    const q = run(
        true,
        [
            [13, move(0, -U)],
            [43, move(0, U)],
            [73, move(-U, 0)],
            [113, move(0, 0)],
        ],
        140,
        false,
    );
    const r = (t) => q.rows[t - 1];
    const { side, err, aimDuration, actualAimTime, distanceByPhase } = strafeMetrics(q);
    assert.ok(q.alive && q.depth <= 1e-6 && q.slide <= 1e-6);
    assert.ok(q.supportAudit.sustainedTruePairs > 0 && q.supportAudit.maxTrueSlide <= 1e-6);
    assert.ok(q.events.some((e) => e.type === 'strike' && e.who === 0));
    assert.ok(!q.events.some((e) => e.type === 'shot' && e.who === 0));
    assert.ok(r(43).y - r(13).y < -100 && r(73).y - r(43).y > 50);
    assert.ok(r(113).x - r(73).x < -100 && r(140).aim === -1);
    assert.ok(actualAimTime.every((t) => t >= 1.49));
    assert.ok(distanceByPhase.every((d) => d >= 2 * coreRadius({ corePower: 0 })));
    assert.ok(side.reduce((sum, x) => sum + x * DT, 0) / aimDuration > 0.7);
    assert.ok(err.reduce((sum, x) => sum + x * DT, 0) / aimDuration < 0.5);
});
