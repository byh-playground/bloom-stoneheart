import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Valley, attractionRange, heartPose, coreRadius } from '../../src/world.js';
import { unreachableSnakeLossParts } from '../../src/snake-loss-reflow.js';
import { initOwnerIds, appendOwnerId } from '../../src/owner-id-table.js';
import {
    rockPoint,
    setRockPoint,
    rockKind,
    rockOwner,
    rockSlot,
    rockClaim,
    rockSpent,
    setRockOwner,
    setRockSlot,
    setRockClaim,
    setRockSpecial,
    setRockSpent,
    setRockRegion,
    setRockSegment,
    setRockParent,
    setRockPlanted,
    setRockLimb,
    setRockShot,
    setRockGrace,
    setRockFrom,
    rockShot,
    rockGrace,
    rockFrom,
    setRockShedSize,
    setRockShedRegion,
    rockShedSize,
    rockShedRegion,
} from '../../src/rock-motion-columns.js';
import { faultAt, canAttractWorld } from '../../src/fault-site.js';

const data = JSON.parse(fs.readFileSync(new URL('./retained-layer-fixture.json', import.meta.url), 'utf8'));
const api = { attractionRange, heartPose, coreRadius };
function fixture(t = 827) {
    const row = data.rows.find((q) => q.tick === t);
    const w = new Valley(79, { form: 3, gallery: true, reef: true });
    const a = w.p;
    Object.assign(a, structuredClone(row.actor), { id: 0, form: 3 });
    initOwnerIds(a);
    for (const id of row.actor.ids) appendOwnerId(a, id);
    w.actors = [a];
    w.rocks = [];
    w.t = t;
    w.phase = 1;
    w.events = [];
    for (const r of row.owners) {
        const q = { ...r };
        // This archival fixture records retained pending snake parts, not
        // ordinary feet or a fabricated detached body. Its omitted limb and
        // planted values are determined by applySnakeLossMetadata: -1 and 0.
        const pending = a.snakeLoss.parts[r.id];
        assert.ok(pending && a.ids.includes(r.id));
        assert.equal(r.segment, -2);
        assert.equal(r.parent, pending.parent != null ? a.ids.indexOf(pending.parent) : -1);
        assert.equal(r.region, pending.region);
        assert.equal(Object.hasOwn(r, 'limb'), false);
        assert.equal(Object.hasOwn(r, 'planted'), false);
        for (const k of [
            'x',
            'y',
            'z',
            'vx',
            'vy',
            'vz',
            'poseVX',
            'poseVY',
            'poseVZ',
            'pieceSize',
            'owner',
            'slot',
            'claim',
            'k',
            'special',
            'spent',
            'region',
            'segment',
            'parent',
            'limb',
            'planted',
            'shot',
            'grace',
            'from',
            'shedSize',
            'shedRegion',
        ])
            delete q[k];
        w.rockMotion.allocate(q.id, q.generation, r.k);
        w.rockMotion.setPosition(q.id, r.x, r.y, r.z);
        w.rockMotion.setLinear(q.id, r.vx, r.vy, r.vz);
        w.rockMotion.setPose(q.id, r.poseVX, r.poseVY, r.poseVZ);
        w.rockMotion.pieceSize[q.id] = r.pieceSize;
        w.rocks[q.id] = q;
        setRockOwner(w, q, r.owner);
        setRockSlot(w, q, r.slot);
        setRockClaim(w, q, r.claim);
        setRockSpecial(w, q, r.special);
        setRockSpent(w, q, r.spent);
        setRockRegion(w, q, r.region);
        setRockSegment(w, q, r.segment);
        setRockParent(w, q, r.parent);
        setRockLimb(w, q, -1);
        setRockPlanted(w, q, 0);
        setRockShot(w, q, r.shot);
        setRockGrace(w, q, r.grace);
        setRockFrom(w, q, r.from);
        // The actual pending record was already attached, hence shed metadata
        // is present with normal reset values, not a fabricated fresh row.
        assert.equal(r.shedSize, 0);
        assert.equal(r.shedRegion, -1);
        setRockShedSize(w, q, r.shedSize);
        setRockShedRegion(w, q, r.shedRegion);
    }
    return { w, a };
}
test('retained already-paid unreachable layer releases same four real IDs without free growth, repair or teleport', () => {
    const { w, a } = fixture();
    const before = Array.from(a.ids, (id) => {
        const r = w.rocks[id],
            p = rockPoint(w, r);
        assert.equal(faultAt(w, p.x, p.y), null);
        assert.equal(canAttractWorld(w, a, r, w.groundSupportAt(p.x, p.y, p.z).z), false);
        assert.ok(Math.hypot(p.x - a.x, p.y - a.y) > attractionRange(a));
        return {
            id,
            serial: r.serial,
            generation: r.generation,
            k: rockKind(w, r),
            ...p,
            size: a.snakeLoss.parts[id].size,
            region: a.snakeLoss.parts[id].region,
            vx: w.rockMotion.poseVX[id],
            vy: w.rockMotion.poseVY[id],
            vz: w.rockMotion.poseVZ[id],
        };
    });
    const repair = a.repair,
        core = a.corePower;
    const result = w.releaseUnreachableSnakeLoss(a);
    assert.deepEqual(
        result.map((q) => q.id),
        before.map((q) => q.id),
    );
    assert.equal(a.ids.length, 0);
    assert.equal(a.mass, 0);
    assert.equal(a.repair, repair);
    assert.equal(a.corePower, core);
    const ev = w.events.filter((e) => e.type === 'reflowRelease');
    assert.equal(ev.length, 4);
    for (const q of before) {
        const r = w.rocks[q.id],
            p = rockPoint(w, r);
        assert.deepEqual(
            [
                r.serial,
                r.generation,
                rockKind(w, r),
                p.x,
                p.y,
                p.z,
                rockShedSize(w, r),
                rockShedRegion(w, r),
                w.rockMotion.vx[q.id],
                w.rockMotion.vy[q.id],
                w.rockMotion.vz[q.id],
            ],
            [q.serial, q.generation, q.k, q.x, q.y, q.z, q.size, q.region, q.vx, q.vy, q.vz],
        );
        assert.equal(rockOwner(w, r), -1);
        assert.equal(rockSlot(w, r), -1);
        assert.equal(rockClaim(w, r), -1);
        assert.equal(rockShot(w, r), 0);
        assert.equal(rockSpent(w, r), false);
        assert.equal(rockFrom(w, r), 0);
        assert.ok(rockGrace(w, r) > 0);
    }
    assert.equal(w.events.filter((e) => ['attach', 'chip', 'shatter'].includes(e.type)).length, 0);
    assert.equal(w.releaseUnreachableSnakeLoss(a), null);
    assert.equal(w.events.filter((e) => e.type === 'reflowRelease').length, 4);
});
test('reachable, connected, same-layer, wet and other forms never use unreachable paid release', () => {
    const cases = [
        [825, () => {}],
        [826, () => {}],
        [827, (_, a) => (a.faultMotion = false)],
        [
            827,
            (_, a) => {
                a.snakeLoss.parts[a.ids[0]].parent = a.ids[1];
                a.snakeLoss.parts[a.ids[0]].length = 20;
            },
        ],
        [827, (w, a) => setRockPoint(w, w.rocks[a.ids[0]], a.x + 5, a.y, a.z + 10)],
        [827, (_, a) => (a.groundZ = 0)],
        [827, (w, a) => setRockPoint(w, w.rocks[a.ids[0]], a.x + 30, a.y + 40, -40)],
        [827, (_, a) => Object.assign(a, { x: 2600, y: 1200, z: -66, groundZ: -66 })],
        [827, (_, a) => (a.air = 1)],
        [827, (_, a) => (a.hit = 2)],
        [827, (_, a) => (a.evade = 2)],
        [827, (w, a) => setRockSpecial(w, w.rocks[a.ids[0]], true)],
        [827, (w, a) => setRockOwner(w, w.rocks[a.ids[0]], -1)],
        ...[0, 1, 2].map((form) => [827, (_, a) => (a.form = form)]),
        [
            827,
            (_, a) => {
                a.snakeLoss = null;
                a.rig = { authoredPhysical: true };
            },
        ],
    ];
    for (const [tick, mutate] of cases) {
        const { w, a } = fixture(tick);
        mutate(w, a);
        const ids = Array.from(a.ids),
            repair = a.repair;
        assert.equal(unreachableSnakeLossParts(w, a, api), null);
        assert.equal(w.releaseUnreachableSnakeLoss(a), null);
        assert.deepEqual(Array.from(a.ids), ids);
        assert.equal(a.repair, repair);
        assert.deepEqual(w.events, []);
    }
});
