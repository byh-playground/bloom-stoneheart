// Controlled CPU-only fixture, not native gameplay evidence.
// Run with the portable current test suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
import { rockPoint } from '../../src/rock-motion-columns.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// Actual XYZ through native row identity. Other tested metadata fields remain unchanged.
const val = (w, r, key) =>
    w.rockMotion?.[key] instanceof Float64Array ||
    w.rockMotion?.[key] instanceof Int32Array ||
    w.rockMotion?.[key] instanceof Uint8Array
        ? w.rockMotion[key][r.id]
        : r[key];
const point = (w, r) => rockPoint(w, r);
const move = (w, x, y) => w.command({ type: 'move', x, y });
const inventory = (a) => Array.from(a.ids);
function field() {
    // Existing actor-contact fixture pattern: same deterministic, unobstructed dry geometry,
    // actual bodies, passive (ordinary cooldown) rival, no loose stock/veins.
    const w = new Valley(79, { form: 1 });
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
        form: 1,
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
        bodyX: 1,
        bodyY: 0,
        faceX: 1,
        faceY: 0,
        yaw: 0,
        bodyYaw: 0,
    });
    initOwnerIds(a);
    w.give(a, 24, 0);
    const b = w.actor(1580, 1090, 2, 16);
    Object.assign(b, {
        form: 0,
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
    w.give(b, 24, 0);
    for (let i = 0; i < 20; i++) w.tick();
    assert.equal(a.ids.length, 24);
    assert.equal(b.ids.length, 24);
    assert.equal(w.rocks.length, 48);
    return { w, a, b };
}
function spheres(w, a) {
    return [
        { p: heartPose(a), r: coreRadius(a) },
        ...Array.from(a.ids, (id, j) => ({
            p: point(w, w.rocks[id]),
            r: (w.rockMotion.pieceSize[id] || partSize(a, id, j)) * 0.48,
        })),
    ];
}
function audit(w, a, b, proof) {
    assert.ok(a.life && b.life, 'both real actors alive');
    const owned = new Set();
    for (const q of [a, b])
        for (const [j, id] of Array.from(q.ids).entries()) {
            const r = w.rocks[id];
            assert.ok(r && !owned.has(id));
            owned.add(id);
            assert.equal(val(w, r, 'owner'), q.id, 'reverse owner');
            assert.equal(val(w, r, 'slot'), j, 'reverse ordinal');
            assert.equal(r.serial, proof.serials[id], 'same physical serial');
            assert.ok(Object.values(point(w, r)).every(Number.isFinite), 'finite real center');
        }
    for (const r of w.rocks) {
        assert.equal(owned.has(r.id), val(w, r, 'owner') >= 0, 'authority has no orphan owner');
        assert.equal(r.serial, proof.serials[r.id], 'no replacement rock');
    }
    for (const p of spheres(w, a))
        for (const q of spheres(w, b)) proof.depth = Math.max(proof.depth, p.r + q.r - D(p.p, q.p));
    // Count real owned plotted limb rows, not merely contactCount. The existing
    // solver's planted semantics can differ from exact sphere-floor tangency;
    // retain floor gap separately rather than asserting a false contact.
    let landed = 0;
    for (const [i, id] of Array.from(a.footIds ?? []).entries()) {
        if (id < 0) continue;
        const r = w.rocks[id],
            f = a.rig?.legs?.[i];
        assert.equal(val(w, r, 'owner'), a.id);
        if (val(w, r, 'planted') && f?.id === id && f.planted && !a.air && !a.roll && !a.rollAngle) {
            landed++;
            const center = point(w, r),
                radius = w.rockMotion.pieceSize[id] * 0.48;
            proof.floorGaps.push(center.z - (w.groundSupportAt(center.x, center.y, center.z).z + radius));
        }
    }
    proof.maxSupport = Math.max(proof.maxSupport, landed);
    if (landed > 0 && a.contactCount > 0) proof.supportTicks++;
}
function makeProof(w) {
    return {
        serials: w.rocks.map((r) => r.serial),
        depth: 0,
        maxSupport: 0,
        supportTicks: 0,
        floorGaps: [],
        events: [],
    };
}
function advance(w, a, b, n, proof) {
    for (let i = 0; i < n; i++) {
        w.tick();
        proof.events.push(...w.events.filter((e) => e.tick === w.t));
        w.events = [];
        audit(w, a, b, proof);
    }
}
function assertPhysical(proof) {
    assert.ok(proof.depth <= 1e-6, 'foreign sphere penetration: ' + proof.depth);
    assert.ok(proof.maxSupport > 0 && proof.supportTicks > 0, 'real owned planted limb witnesses');
    assert.ok(proof.floorGaps.length > 0 && proof.floorGaps.every(Number.isFinite), 'actual support-center audit');
    assert.ok(!proof.events.some((e) => e.type === 'death'), 'no death');
}
test('healthy real quad: contact, then relative west retreat and south tangent with same owned IDs', () => {
    const { w, a, b } = field(),
        ids = inventory(a),
        bids = inventory(b),
        proof = makeProof(w);
    move(w, 1, 0);
    advance(w, a, b, 70, proof);
    assert.ok(w.qaActorContact.length > 0, 'approach reached real foreign contact');
    const x = a.x,
        westSupport = proof.supportTicks;
    move(w, -1, 0);
    advance(w, a, b, 35, proof);
    const west = x - a.x;
    assert.ok(west > 100, 'relative west retreat: ' + west);
    assert.ok(proof.supportTicks > westSupport, 'real planted support during west retreat');
    const y = a.y,
        southSupport = proof.supportTicks;
    move(w, 0, 1);
    advance(w, a, b, 35, proof);
    const south = a.y - y;
    assert.ok(south > 100, 'relative south tangent: ' + south);
    assert.ok(proof.supportTicks > southSupport, 'real planted support during south travel');
    assert.deepEqual(inventory(a), ids);
    assert.deepEqual(inventory(b), bids);
    assert.ok(
        !proof.events.some((e) => ['chip', 'shatter', 'attach'].includes(e.type)),
        'healthy fixture has no changing topology',
    );
    assertPhysical(proof);
    console.log(
        JSON.stringify({
            scenario: 'healthy',
            west,
            south,
            depth: proof.depth,
            supportTicks: proof.supportTicks,
            floorGapMin: Math.min(...proof.floorGaps),
            floorGapMax: Math.max(...proof.floorGaps),
        }),
    );
});
test('post-hit real quad: authority chip, actual retained IDs and paid returns, then renewed west/south response', () => {
    const { w, a, b } = field(),
        before = inventory(a),
        proof = makeProof(w);
    // Isolate response to one authoritative hit, not AI timing or a synthetic
    // post-hit body: hurt() is the same scatter/repair/recoil transition invoked
    // by real projectile impact(). This is a unit fixture, NOT a projectile-hit claim.
    // Choose the actual nearest owned sphere to the rival, not a protected role.
    const h = heartPose(b),
        hit = before.reduce((best, id) => (D(point(w, w.rocks[id]), h) < D(point(w, w.rocks[best]), h) ? id : best));
    const lost = w.hurt(a, -1, 0, 1.1, b.id, hit);
    assert.ok(Array.isArray(lost) && lost.length > 0 && lost.length < before.length, 'actual partial chip');
    const survivors = before.filter((id) => !lost.includes(id));
    assert.deepEqual(inventory(a), survivors);
    assert.equal(a.repair, 0);
    assert.ok(a.hit > 0);
    assert.ok(w.events.some((e) => e.type === 'chip' && e.who === a.id && e.what === lost.length));
    for (const id of lost) assert.equal(val(w, w.rocks[id], 'owner'), -1);
    w.events = [];
    const x = a.x;
    move(w, -1, 0);
    advance(w, a, b, 40, proof);
    assert.equal(a.hit, 0, 'actual hit state ages out at normal ticks');
    assert.equal(a.recover, 0, 'actual recovery state does not stall');
    const west = x - a.x;
    assert.ok(west > 50, 'relative west response after actual chip: ' + west);
    const y = a.y,
        southSupport = proof.supportTicks;
    move(w, 0, 1);
    advance(w, a, b, 35, proof);
    const south = a.y - y;
    assert.ok(south > 50, 'relative south response after actual chip: ' + south);
    assert.ok(proof.supportTicks > southSupport, 'renewed actual owned support');
    assert.ok(
        survivors.every((id) => a.ids.includes(id)),
        'retained real survivors remain owned',
    );
    const returned = inventory(a).filter((id) => !survivors.includes(id));
    assert.ok(
        returned.every((id) => lost.includes(id)),
        'no free stock or synthetic body',
    );
    for (const id of returned) {
        const paid = proof.events.filter(
            (e) => e.type === 'attach' && e.who === a.id && e.serial === proof.serials[id],
        );
        assert.equal(paid.length, 1, 'same returned serial paid once');
        assert.equal(paid[0].repairBefore - paid[0].repairAfter, 1, 'actual one repair paid');
    }
    assert.ok(
        !proof.events.some((e) => ['chip', 'shatter', 'shot', 'impact'].includes(e.type)),
        'no second combat outcome confound',
    );
    assert.equal(w.rocks.length, 48);
    assertPhysical(proof);
    console.log(
        JSON.stringify({
            scenario: 'post-hit',
            hit,
            lost,
            returned,
            west,
            south,
            depth: proof.depth,
            supportTicks: proof.supportTicks,
            floorGapMin: Math.min(...proof.floorGaps),
            floorGapMax: Math.max(...proof.floorGaps),
        }),
    );
});
