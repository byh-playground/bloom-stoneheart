import test from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, partSize, coreRadius, socket, radius } from '../../src/world.js';
import { updateRig } from '../../src/rig.js';
import { RuntimeSession } from '../../src/runtime-session.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { OrdinarySnakeFlatHandoff as Handoff } from '../../src/ordinary-snake-flat-handoff.js';
import { createActorContactScene } from '../../src/actor-contact.js';
import { finalizeOwnedPose } from '../../src/owned-pose-commit.js';
import { deterministicMath as D } from '../../src/gamekit/deterministic.js';
import { flatSphereSweep, authoredFlatSolids } from '../../src/authored-flat-transaction.js';

// Exact local shape/terrain extracted from a recorded ordinary (not authored)
// n12 stress handoff, instantiated as a controlled current-source fixture.
// Original stress route itself is separately verified without state injection.
const from = { x: 2451.212240968157, y: 2104.2518893356873, z: 0 },
    to = { x: 2445.122276539102, y: 2102.461841299093, z: 0 },
    k = 1.3688972745734183,
    L = 19.164561844027855,
    low = { x: 2455.0822453573346, y: 2170.6650223815814, size: 24, base: 0, top: 32.4 },
    points = [
        [2454.4589713263344, 2123.139429478725],
        [2443.4838976303186, 2138.8501961067604],
        [2424.6325103297804, 2142.3006493405665],
        [2408.804171141266, 2131.495830544913],
        [2405.150397215074, 2112.682793395908],
        [2415.783701705656, 2096.73872659085],
        [2434.138475991769, 2091.226676919503],
        [2450.2564403320725, 2080.8588586244964],
        [2462.3377220132156, 2065.9819280400498],
        [2472.8816176628557, 2049.9785941622895],
        [2481.3670888554875, 2032.7949621447972],
        [2488.5902531960883, 2015.0437276079476],
    ].map(([x, y]) => ({ x, y, z: 12.320075471160765 }));
const d = (a, b) => D.hypot(a.x - b.x, a.y - b.y);

function fixture(foreign = false) {
    const w = new Valley(79, { gallery: true, reef: true }),
        a = w.p,
        b = w.actors[1];
    Object.assign(w, {
        phase: 1,
        surface: true,
        rocks: [],
        actors: foreign ? [a, b] : [a],
        veins: [{ ...low, height: low.top, state: 1 }],
        barriers: [],
        fault: null,
        faultSites: [],
        water: null,
        reef: true,
    });
    Object.assign(a, {
        ...from,
        form: 3,
        life: 1,
        grounded: 1,
        groundZ: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        air: 0,
        roll: 0,
        rollAngle: 0,
        evade: 0,
        hit: 0,
        wind: 0,
        recover: 0,
        faultMotion: false,
        waterborne: 0,
        repair: 2,
        mass: 0,
        rig: null,
        gait: null,
        snakeLoss: null,
        snakeWrap: undefined,
        physicalFlat: true,
        unifiedLocal: false,
        poseReady: true,
        poseCenterX: from.x,
        poseCenterY: from.y,
        prevX: from.x,
        prevY: from.y,
        corePower: 8 * ((13.521718330588065 / 10 - 1) / 0.11) ** 2,
    });
    initOwnerIds(a);
    w.give(a, 12, 0);
    a.rig = {
        segments: points.map((p) => ({ ...p })),
        contactScale: k,
        spacing: L,
        heightAware: false,
        validContacts: Array(12).fill(true),
        bodyZ: 0,
        phase: 0,
    };
    for (const [j, id] of Array.from(a.ids).entries()) {
        const p = points[j];
        w.rockMotion.setPosition(id, p.x, p.y, p.z);
        w.rockMotion.pieceSize[id] = partSize(a, id, j);
    }
    if (foreign) {
        initOwnerIds(b);
        Object.assign(b, { form: 0, life: 1, x: 2427, y: 2098, z: 0, air: 0, roll: 0, rollAngle: 0, recover: 0 });
    }
    const bodyContact = foreign ? createActorContactScene(w, { heartPose, coreRadius, partSize }).context(a) : null;
    Object.assign(a, to);
    const out = {
        priorY: from.y,
        priorZ: 0,
        requestedStep: { x: to.x - from.x, y: to.y - from.y },
        bodyContact,
    };
    return { w, a, out };
}

const snapshot = (w, a) => ({
    rig: structuredClone(a.rig),
    ids: Array.from(a.ids),
    rows: Array.from(a.ids, (id) => [
        w.rockMotion.x[id],
        w.rockMotion.y[id],
        w.rockMotion.z[id],
        w.rockMotion.pieceSize[id],
    ]),
    contact: a.contactCount,
    traction: a.traction,
    repair: a.repair,
});

test('only true inherited finite-side overlap can exit monotonically; no deeper, still-penetrating, new or vertical corner path', () => {
    const { x, y, z } = points[1],
        p = { x, y, z },
        q = { x: 2437.4946505467738, y: 2136.894347750506, z: 10.513131068723851 },
        r = 10.513131068723851;
    assert.ok(Handoff.monotoneSideExit(p, q, r, low));
    assert.equal(Handoff.monotoneSideExit(p, p, r, low), false);
    assert.equal(Handoff.monotoneSideExit(p, { ...p, x: p.x - 0.01 }, r, low), false);
    assert.equal(Handoff.monotoneSideExit(p, { ...p, x: p.x + 3 }, r, low), false);
    assert.equal(Handoff.monotoneSideExit(p, { ...q, z: low.top + 1 }, r, low), false);
    assert.equal(Handoff.monotoneSideExit(q, p, r, low), false);
    assert.equal(Handoff.monotoneSideExit(p, { ...q, x: Infinity }, r, low), false);
});

test('controlled true current-source n12 transition keeps every real ID/radius, resolves inherited floor/side and commits 12 actual support contacts', () => {
    const { w, a, out } = fixture(),
        before = snapshot(w, a),
        neck = a.ids[1],
        old = points[1];
    assert.equal(flatSphereSweep(w, old, old, w.ownedPartRadius(a, neck, 1), authoredFlatSolids(w)), false);
    assert.ok(Handoff.propose(w, a, out, heartPose));
    assert.deepEqual(snapshot(w, a), before); // pure geometry proposal
    assert.ok(w.commitOrdinarySnakeFlatHandoff(a, out));
    assert.deepEqual(Array.from(a.ids), before.ids);
    assert.deepEqual(snapshot(w, a).rows, before.rows); // proposal isn't a teleport
    assert.ok(a.rig.trueDrySole && a.rig.physicalContact);
    finalizeOwnedPose.call(w, a, from.y, 0, null, false, null, null, null, { partSize, heartPose, socket, d, radius });
    let prior = { ...to, z: 9 * k };
    for (const [j, id] of Array.from(a.ids).entries()) {
        const p = { x: w.rockMotion.x[id], y: w.rockMotion.y[id], z: w.rockMotion.z[id] },
            r = w.ownedPartRadius(a, id, j);
        assert.ok(Math.abs(p.z - r) < 1e-9);
        assert.equal(w.rockMotion.planted[id], 1);
        assert.equal(w.rockMotion.owner[id], a.id);
        assert.equal(w.rockMotion.pieceSize[id], before.rows[j][3]);
        assert.ok(Math.abs(D.hypot(p.x - prior.x, p.y - prior.y, p.z - prior.z) - L) < 1e-9);
        assert.ok(flatSphereSweep(w, p, p, r, authoredFlatSolids(w)));
        prior = p;
    }
    assert.equal(a.contactCount, 12);
    assert.equal(a.traction, 1);
    assert.equal(a.repair, before.repair);
});

test('new finite cylinder, actual foreign sweep, insufficient requested movement and custom geometry deny without mutating the prior pose', () => {
    for (const kind of ['solid', 'foreign', 'budget', 'custom']) {
        const { w, a, out } = fixture(kind === 'foreign');
        if (kind === 'solid') w.veins.push({ x: 2434, y: 2118, size: 3, base: 0, height: 40, state: 1 });
        if (kind === 'budget') out.requestedStep = { x: 0, y: 0 };
        if (kind === 'custom') {
            const ground = w.groundSupportAt;
            w.groundSupportAt = (...args) => ground.apply(w, args);
        }
        const before = snapshot(w, a);
        assert.equal(Handoff.propose(w, a, out, heartPose), null, kind);
        assert.equal(w.commitOrdinarySnakeFlatHandoff(a, out), false, kind);
        assert.deepEqual(snapshot(w, a), before, kind);
    }
});

test('outer physical rollback restores the pre-handoff rig and true sole marker; accepted rig snapshots retain the marker', () => {
    const { w, a, out } = fixture();
    Object.assign(a, from);
    const old = w.walkingPoseSnapshot(a, null, true);
    const before = snapshot(w, a);
    Object.assign(a, to);
    assert.ok(w.commitOrdinarySnakeFlatHandoff(a, out));
    assert.equal(w.walkingPoseSnapshot(a, null, true).rig.trueDrySole, true);
    assert.equal(old.rig.trueDrySole, undefined);
    // A new actual foreign sphere overlapping the complete root path forces
    // the native outer whole-pose rejection; no replaced geometry callback.
    const b = new Valley(79).actors[1];
    initOwnerIds(b);
    Object.assign(b, { x: from.x, y: from.y, z: 0, form: 0, life: 1, air: 0, roll: 0, rollAngle: 0, recover: 0 });
    w.actors.push(b);
    const conflict = createActorContactScene(w, { heartPose, coreRadius, partSize }).context(a);
    assert.ok(w.coherentWalkingPose(a, old, -1, 0, out.requestedStep, conflict));
    assert.deepEqual(snapshot(w, a), before);
});

test('actual loss, empty-body rig invalidation and runtime restart cannot leave a stale true sole marker', () => {
    const { w, a, out } = fixture();
    assert.ok(w.commitOrdinarySnakeFlatHandoff(a, out));
    finalizeOwnedPose.call(w, a, from.y, 0, null, false, null, null, null, { partSize, heartPose, socket, d, radius });
    const ids = Array.from(a.ids);
    w.detach(a, ids[0]);
    assert.equal(w.rockMotion.owner[ids[0]], -1);
    assert.equal(w.rockMotion.planted[ids[0]], 0);
    assert.equal(a.rig.trueDrySole, true); // same retained physical geometry policy
    assert.equal(a.traction, 0);
    assert.ok(a.snakeLoss);
    for (const id of ids.slice(1)) w.detach(a, id);
    updateRig(w, a, 0, 0);
    assert.equal(a.rig, null);
    assert.equal(a.contactCount, 0);
    assert.equal(a.traction, 0);
    const session = new RuntimeSession(79, 3, true, true);
    session.w = w;
    session.restartWorld();
    assert.notEqual(session.w, w);
    assert.equal(session.w.p.rig?.trueDrySole, undefined);
});
