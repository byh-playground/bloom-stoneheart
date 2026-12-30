import {
    rockPoint,
    rockX,
    rockY,
    setRockPoint,
    setLinearMotion,
    rockOwner,
    rockSpent,
    setRockGrace,
    setRockShot,
    rockGrace,
    rockShot,
} from '../../src/rock-motion-columns.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    TPS,
    DT,
    STEP,
    REF_TICK,
    gameTime,
    tickTime,
    tickSeconds,
    referenceTick,
    tickDeadline,
    crossedReferenceTick,
    advanceReference,
    timeRetain,
} from '../../src/time.js';
import { Valley, forecastLeap, coreStage, socket } from '../../src/world.js';

function flat(form = 0, n = 0) {
    const w = new Valley(79);
    w.phase = 1;
    w.surface = true;
    w.rocks = [];
    w.veins = [];
    w.barriers = [];
    w.actors = [w.p];
    w.fault = null;
    w.faultSites = [];
    w.water = null;
    w.reef = false;
    Object.assign(w.p, {
        form,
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
    });
    if (n) w.give(w.p, n, 0);
    return w;
}
const FORMS = [0, 1, 2, 3];

test('one GameKit simulation clock, elapsed cues cross exactly once, duration and damping preserve authored reference time', () => {
    assert.equal(TPS, 20);
    assert.equal(DT, 0.05);
    assert.equal(STEP, 50);
    assert.equal(gameTime.tickRate, TPS);
    assert.equal(tickTime(20), 1000);
    assert.equal(tickSeconds(40), 2);
    assert.equal(referenceTick(20), 30);
    assert.equal(REF_TICK, 1.5);
    for (const event of [41, 75, 137, 181, 201, 275]) {
        const seen = [];
        for (let tick = 1; tick <= 200; tick++) if (crossedReferenceTick(tick, event)) seen.push(tick);
        assert.equal(seen.length, 1);
        assert.ok(tickTime(seen[0]) >= (event * 1000) / 30 - 1e-8);
        assert.ok(tickTime(seen[0]) - (event * 1000) / 30 < STEP + 1e-8);
    }
    for (const duration of [5, 11, 12, 18, 20, 32, 41, 48, 70, 150, 300]) {
        let remaining = duration,
            ticks = 0;
        while (remaining) {
            remaining = advanceReference(remaining);
            ticks++;
        }
        assert.equal(ticks, tickDeadline(0, duration));
        assert.ok(ticks * STEP >= (duration * 1000) / 30 - 1e-8);
        assert.ok(ticks * STEP - (duration * 1000) / 30 < STEP + 1e-8);
    }
    assert.ok(Math.abs(timeRetain(0.79) ** 20 - 0.79 ** 30) < 1e-10);
});
test('real prequel reaches first control around original 9.17 seconds and preserves authored causal ownership', () => {
    const w = new Valley(79);
    while (w.phase === 0 && w.t < 200) w.tick();
    assert.equal(w.phase, 1);
    assert.equal(w.t, tickDeadline(0, 275));
    assert.equal(rockOwner(w, w.wedge), 1);
    assert.deepEqual(
        w.log.filter((e) => e.type === 'attach' && e.what === w.wedge.id).map((e) => e.who),
        [0, 1],
    );
    assert.ok(w.log.some((e) => e.type === 'shot' && e.who === 1));
    assert.equal(w.p.life, 1);
});
test('actual world cooldown, hit/recovery, evade, grace and projectile clocks expire within one simulation step', () => {
    const w = flat(),
        a = w.p;
    Object.assign(a, { cool: 41, rollCd: 41, leapCd: 48, hit: 9, recover: 12, grit: 22, gritResist: 20 });
    const r = w.rock(2100, 1200, 0);
    setRockGrace(w, r, 14);
    setRockShot(w, r, 32);
    setRockPoint(w, r, rockX(w, r), rockY(w, r), 900);
    setLinearMotion(w, r, 0, 0, 0);
    const keys = ['cool', 'rollCd', 'leapCd', 'hit', 'recover', 'grit', 'gritResist'],
        dur = Object.fromEntries(keys.map((k) => [k, a[k]]));
    const ended = {};
    for (let tick = 1; tick <= 35; tick++) {
        w.tick();
        for (const k of keys) if (!a[k] && !ended[k]) ended[k] = tick;
        if (!rockGrace(w, r) && !ended.grace) ended.grace = tick;
        if (!rockShot(w, r) && !ended.shot) ended.shot = tick;
    }
    for (const k of keys) assert.equal(ended[k], tickDeadline(0, dur[k]), k);
    assert.equal(ended.grace, tickDeadline(0, 14));
    assert.equal(ended.shot, tickDeadline(0, 32));
});
test('all forms actual same-ID normal travel over three seconds uses real finite sockets and supports', () => {
    for (const form of FORMS) {
        const w = flat(form, 16),
            a = w.p,
            ids = a.ids.slice(),
            x = a.x;
        w.command({ type: 'move', x: 1, y: 0 });
        let support = 0;
        for (let i = 0; i < TPS * 3; i++) {
            w.tick();
            support = Math.max(support, a.contactCount || 0);
            for (let j = 0; j < a.ids.length; j++) {
                const r = rockPoint(w, w.rocks[a.ids[j]]),
                    q = socket(a, j);
                assert.ok([r.x, r.y, r.z, q.x, q.y, q.z].every(Number.isFinite));
                assert.ok(Math.hypot(r.x - q.x, r.y - q.y, r.z - q.z) < 0.001, `form ${form} actual socket ${j}`);
            }
        }
        assert.deepEqual(a.ids, ids, `form ${form}`);
        const legacyTravel = [289.584, 402.0492944038988, 402.0492944038988, 421.70262773723243][form];
        assert.ok(Math.abs(a.x - x - legacyTravel) < legacyTravel * 0.02, `form ${form} travel ${a.x - x}`);
        assert.ok(support > 0, `form ${form} support`);
    }
});
test('actual voluntary leap forecast uses the same20Hz physical world, finite consumed IDs and gravity landing', () => {
    const w = flat(0, 16),
        a = w.p,
        ids = a.ids.slice();
    const forecast = forecastLeap(w, a);
    assert.equal(w.leap(a), true);
    assert.equal(a.ids.length, 0);
    assert.ok(ids.every((id) => rockSpent(w, w.rocks[id]) && rockOwner(w, w.rocks[id]) < 0));
    let peak = a.z,
        steps = 0;
    while (a.air && steps < 120) {
        w.tick();
        steps++;
        peak = Math.max(peak, a.z);
    }
    assert.equal(a.air, 0);
    assert.ok(peak > 30);
    assert.equal(steps, forecast.ticks);
    assert.ok(Math.hypot(a.x - forecast.x, a.y - forecast.y, a.z - forecast.z) < 1e-6);
    assert.ok(coreStage(a) > 0);
});

test('actual mining uses authored duration and finite physical source; respawn and unavailable retry use real seconds', () => {
    const w = flat(0, 4),
        a = w.p,
        v = w.vein(a.x + 50, a.y, 0, 6);
    let first = 0;
    for (let i = 1; i <= 40 && v.state; i++) {
        w.t++;
        w.mineTick(a);
        if (!first && w.log.some((e) => e.type === 'mine')) first = i;
    }
    assert.equal(first, 1 + tickDeadline(0, 11));
    assert.equal(v.hp, 0);
    const serials = w.log.filter((e) => e.type === 'mine').flatMap((e) => e.rockSerials);
    assert.equal(serials.length, 6);
    assert.equal(new Set(serials).size, 6);
    const wait = (v.respawnAt - w.t) * STEP;
    assert.ok(wait >= 5000 && wait <= 10050);
    const check = v.respawnAt;
    w.t = check - 1;
    w.respawnVeins();
    assert.equal(v.state, 0);
    w.t = check;
    const valid = w.validVein;
    w.validVein = () => false;
    w.respawnVeins();
    assert.equal(v.state, 0);
    assert.equal(v.respawnAt, check + 2 * TPS);
    w.validVein = valid;
});
