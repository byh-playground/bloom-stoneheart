// Controlled current authoritative behavior, not native player experience.
// Separate physical-floor debt tests deliberately remain nonpassing where the
// actual sphere or nominal planted contract is wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, socket, heartPose, coreRadius, partSize } from '../../src/world.js';
import { scale } from '../../src/world-display-shared.js';
import { rockPoint, rockOwner, rockSlot, rockLimb, rockPlanted } from '../../src/rock-motion-columns.js';
import { actualLegContactLinks } from '../../src/articulated-link-geometry.js';
import { TPS, DT } from '../../src/time.js';

const EPS = 1e-6; // numerical witness tolerance, not a physics policy change
const DIRECTIONS = [
    ['forward', 1, 0, 3 * TPS],
    ['reverse', -1, 0, 3 * TPS],
    ['turn', 0, -1, 3 * TPS],
    ['stop', 0, 0, 2 * TPS],
];
const CASES = [];
function flat(form, n) {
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
    w.give(w.p, n, 0);
    return w;
}
function observe(form, n) {
    const w = flat(form, n),
        a = w.p,
        ids = Array.from(a.ids),
        serials = ids.map((id) => w.rocks[id].serial);
    let maxSocket = 0,
        minFloor = Infinity,
        minCore = Infinity,
        minWitness,
        maxFalsePlant,
        maxPlanSlide = 0,
        maxTrueSlide = 0;
    let plantedSamples = 0,
        trueFootSamples = 0,
        truePlantedSamples = 0,
        falsePlantSamples = 0,
        noTrueFootTicks = 0;
    let logicalSupportTicks = 0,
        truePhysicalSupportTicks = 0,
        actualLinkSamples = 0,
        sustainedTruePairs = 0,
        previous = new Map();
    const segments = [];
    const diameter = 2 * coreRadius(a);
    // Ordinary full-drive speed/acceleration scale: actual world.js run/acc.
    // A response horizon allows one nominal max-speed braking interval plus
    // one existing velocity integration step and one 1/3s authored gait cycle.
    // It is a current UX acceptance bound for clear flat input, not solver math.
    const nominalV = 143 + Math.min(24, Math.sqrt(n) * 1.1);
    const nominalAcc = 520 / (1 + a.mass * 0.006);
    const responseTicks = Math.ceil(nominalV / nominalAcc / DT) + 1 + Math.ceil(TPS / 3);
    for (const [name, x, y, len] of DIRECTIONS) {
        w.command({ type: 'move', x, y });
        const rows = [],
            start = { x: a.x, y: a.y };
        for (let i = 0; i < len; i++) {
            const prior = { x: a.x, y: a.y };
            w.tick();
            const dx = a.x - prior.x,
                dy = a.y - prior.y;
            rows.push({ along: dx * x + dy * y, path: Math.hypot(dx, dy) });
            assert.ok(
                a.life &&
                    ids.length === a.ids.length &&
                    ids.every(
                        (id, j) =>
                            id === a.ids[j] &&
                            w.rocks[id].serial === serials[j] &&
                            rockOwner(w, w.rocks[id]) === 0 &&
                            rockSlot(w, w.rocks[id]) === j,
                    ),
                'same real inventory and reverse ownership',
            );
            assert.equal(w.rocks.length, ids.length, 'no newly invented physical pieces');
            const h = heartPose(a);
            assert.ok([h.x, h.y, h.z, a.x, a.y, a.z].every(Number.isFinite));
            minCore = Math.min(minCore, h.z - coreRadius(a));
            assert.deepEqual(w.groundSupportAt(h.x, h.y, Infinity), { z: 0, id: -1, kind: 'bank' });
            const next = new Map();
            let trueFeet = 0,
                truePhysical = 0;
            if (a.contactCount > 0) logicalSupportTicks++;
            for (let j = 0; j < ids.length; j++) {
                const id = ids[j],
                    r = w.rocks[id],
                    p = rockPoint(w, r),
                    q = socket(a, j),
                    rad = (w.rockMotion.pieceSize[id] || partSize(a, id, j)) * 0.48,
                    floor = w.groundSupportAt(p.x, p.y, Infinity),
                    planned = !!rockPlanted(w, r),
                    limb = rockLimb(w, r);
                // Fixture explicitly excludes all fault/support geometry. This
                // is the real fixed bank plane and thus exact normal +Z.
                assert.deepEqual(floor, { z: 0, id: -1, kind: 'bank' });
                assert.ok([p.x, p.y, p.z, q.x, q.y, q.z, rad].every(Number.isFinite) && rad > 0);
                assert.ok(w.rockMotion.pieceSize[id] > 0, 'real radius exists');
                const error = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z),
                    gap = p.z - floor.z - rad;
                maxSocket = Math.max(maxSocket, error);
                // Retain the historical same-geometry socket invariant at its
                // original n16, NOT impose a false nominal socket on n40.
                if (n === 16) assert.ok(error < 0.001, 'original n16 socket contract');
                if (gap < minFloor) {
                    minFloor = gap;
                    minWitness = {
                        tick: w.t,
                        name,
                        id,
                        serial: r.serial,
                        limb,
                        planned,
                        p,
                        rad,
                        gap,
                        support: { ...floor, normal: [0, 0, 1] },
                    };
                }
                if (Math.abs(gap) <= EPS) truePhysical++;
                const links = actualLegContactLinks(r, scale(n), w.rockMotion);
                for (const link of links) {
                    assert.ok(
                        [link.a.x, link.a.y, link.a.z, link.b.x, link.b.y, link.b.z, link.r].every(Number.isFinite) &&
                            link.r > 0,
                    );
                    actualLinkSamples++;
                }
                if (limb < 0) continue;
                const trueContact = Math.abs(gap) <= EPS;
                if (trueContact) {
                    trueFeet++;
                    trueFootSamples++;
                }
                if (planned) {
                    plantedSamples++;
                    if (trueContact) truePlantedSamples++;
                    else {
                        falsePlantSamples++;
                        if (!maxFalsePlant || Math.abs(gap) > Math.abs(maxFalsePlant.gap))
                            maxFalsePlant = {
                                tick: w.t,
                                name,
                                id,
                                serial: r.serial,
                                p,
                                rad,
                                gap,
                                support: { ...floor, normal: [0, 0, 1] },
                            };
                    }
                }
                const old = previous.get(r.serial);
                if (old?.planned && planned)
                    maxPlanSlide = Math.max(maxPlanSlide, Math.hypot(p.x - old.p.x, p.y - old.p.y));
                // Independent of either planned flag: true support geometry at
                // both endpoints on the same fixed plane is sustained contact.
                // A first arrival (including nominal-to-real) is not skating.
                if (old?.trueContact && trueContact) {
                    sustainedTruePairs++;
                    maxTrueSlide = Math.max(maxTrueSlide, Math.hypot(p.x - old.p.x, p.y - old.p.y));
                }
                next.set(r.serial, { p, planned, trueContact });
            }
            previous = next;
            if (form !== 3 && trueFeet === 0) noTrueFootTicks++;
            if (truePhysical > 0 || Math.abs(h.z - coreRadius(a)) <= EPS) truePhysicalSupportTicks++;
        }
        const progress = rows.reduce((s, r) => s + r.along, 0),
            path = rows.reduce((s, r) => s + r.path, 0);
        const firstPositive = rows.findIndex((r) => r.along > EPS) + 1;
        const late = rows.slice(responseTicks);
        const windows = [];
        // Every successive 1-second window after the response horizon
        // must advance at least one physical core diameter. Distances aren't
        // copied from observed traces or version-specific targets.
        for (let i = 0; i + TPS <= late.length; i++)
            windows.push(late.slice(i, i + TPS).reduce((s, r) => s + r.along, 0));
        let maxIdle = 0,
            idle = 0;
        for (const r of late) {
            if (r.along > EPS) idle = 0;
            else maxIdle = Math.max(maxIdle, ++idle);
        }
        segments.push({
            name,
            progress,
            path,
            firstPositive,
            responseTicks,
            maxIdle,
            windows,
            tailPath: late.reduce((s, r) => s + r.path, 0),
            dx: a.x - start.x,
            dy: a.y - start.y,
            finalVelocity: Math.hypot(a.vx, a.vy),
        });
    }
    return {
        form,
        n,
        diameter,
        maxSocket,
        minFloor,
        minCore,
        minWitness,
        maxFalsePlant,
        maxPlanSlide,
        maxTrueSlide,
        plantedSamples,
        trueFootSamples,
        truePlantedSamples,
        falsePlantSamples,
        noTrueFootTicks,
        logicalSupportTicks,
        truePhysicalSupportTicks,
        actualLinkSamples,
        sustainedTruePairs,
        segments,
    };
}
function cases() {
    if (!CASES.length) for (const form of [0, 1, 2, 3]) for (const n of [16, 40]) CASES.push(observe(form, n));
    return CASES;
}
for (const form of [0, 1, 2, 3])
    for (const n of [16, 40]) {
        test('dry same-serial actual forward/reverse/turn/stop clears behavior bounds form ' + form + ' n' + n, () => {
            const o = cases().find((q) => q.form === form && q.n === n);
            console.log(
                JSON.stringify({
                    ...o,
                    segments: o.segments.map(({ windows, ...s }) => ({ ...s, minWindow: Math.min(...windows) })),
                }),
            );
            assert.ok(
                o.logicalSupportTicks > 0,
                'existing logical support was present; actual ground truth tested separately',
            );
            if (form === 1 || form === 2) assert.ok(o.actualLinkSamples > 0, 'real articulated finite links observed');
            assert.ok(o.maxPlanSlide <= EPS, 'consecutive same planned serial anchor drift');
            assert.ok(o.maxTrueSlide <= EPS, 'same real plane sustained contact tangent drift');
            for (const s of o.segments) {
                if (s.name === 'stop') {
                    assert.ok(s.tailPath <= EPS && s.finalVelocity <= EPS, 'no runaway after nominal stop horizon');
                } else {
                    assert.ok(
                        s.firstPositive > 0 && s.firstPositive <= s.responseTicks,
                        'actual directional response within nominal braking and gait horizon',
                    );
                    assert.ok(s.progress >= o.diameter, 'meaningful net directed travel');
                    assert.ok(
                        s.windows.length && s.windows.every((v) => v >= o.diameter),
                        'actual progress per one-second late window',
                    );
                    assert.ok(s.maxIdle < Math.ceil(TPS / 2), 'no half-second unexplained hold on clear late path');
                }
            }
        });
    }
test('OPEN physical floor debt: actual all-owned spheres and core are nonpenetrating on exact dry bank plane', () => {
    const bad = cases().filter((o) => o.minFloor < -EPS || o.minCore < -EPS);
    console.log(
        JSON.stringify({
            nonpenetrationFailures: bad.map((o) => ({
                form: o.form,
                n: o.n,
                minFloor: o.minFloor,
                minCore: o.minCore,
                witness: o.minWitness,
            })),
        }),
    );
    assert.deepEqual(
        bad.map((o) => [o.form, o.n]),
        [],
        'actual sphere-floor penetration remains a physical defect',
    );
});
test('OPEN physical support debt: actual attached foot contact geometry agrees with planned support without flag-only improvement', () => {
    const bad = cases().filter(
        (o) =>
            o.form !== 3 &&
            (o.falsePlantSamples > 0 || o.trueFootSamples === 0 || o.truePlantedSamples === 0 || o.noTrueFootTicks > 0),
    );
    console.log(
        JSON.stringify({
            supportFailures: bad.map((o) => ({
                form: o.form,
                n: o.n,
                plantedSamples: o.plantedSamples,
                trueFootSamples: o.trueFootSamples,
                truePlantedSamples: o.truePlantedSamples,
                falsePlantSamples: o.falsePlantSamples,
                noTrueFootTicks: o.noTrueFootTicks,
                truePhysicalSupportTicks: o.truePhysicalSupportTicks,
                worst: o.maxFalsePlant,
            })),
        }),
    );
    assert.deepEqual(
        bad.map((o) => [o.form, o.n]),
        [],
        'logical planted cannot stand in for true sphere-floor contact; actual unsupported intervals retained',
    );
});
