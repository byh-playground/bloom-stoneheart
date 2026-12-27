import { rockPoint, rockOwner } from '../../src/rock-motion-columns.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
import {
    REGION,
    articulatedSlotRole,
    articulatedHeadLocal,
    articulatedCoreLocal,
    articulatedGeometryScale,
    rigSocket,
    stoneRegion,
    bodyOrdinal,
    syncArticulatedSlots,
    releaseArticulatedSlot,
    assignFootTopology,
    legArmorParent,
} from '../../src/rig.js';
const D = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
function actor(form, n) {
    const feet = form === 1 ? 4 : 8,
        ids = Array.from({ length: n }, (_, i) => i + 100),
        a = {
            form,
            ids,
            footIds: ids.slice(0, feet),
            x: 1400,
            y: 450,
            z: 0,
            bodyX: 0.6,
            bodyY: 0.8,
            corePower: 12,
            rig: { legs: [] },
        };
    syncArticulatedSlots(a);
    return a;
}
test('stable actual head slot vacancy after loss, no retained remap; full recurring limb armour frequencies retained', () => {
    for (const [form, n, feet] of [
        [1, 26, 4],
        [2, 36, 8],
    ]) {
        const a = actor(form, n),
            head = a.ids.find((id, j) => stoneRegion(a, j) === REGION.HEAD),
            ordinal = a.articulatedSlots[head],
            old = { ...a.articulatedSlots };
        delete old[head];
        releaseArticulatedSlot(a, head);
        a.ids.splice(a.ids.indexOf(head), 1);
        syncArticulatedSlots(a);
        assert.deepEqual(a.articulatedSlots, old);
        const rocks = Object.fromEntries(a.ids.map((id) => [id, { special: false }]));
        assignFootTopology(a, 999, false, rocks);
        a.ids.push(999);
        syncArticulatedSlots(a);
        assert.equal(a.articulatedSlots[999], ordinal);
        assert.equal(stoneRegion(a, a.ids.indexOf(999)), REGION.HEAD);
        for (const [id, slot] of Object.entries(old)) assert.equal(a.articulatedSlots[id], slot);
        for (const role of [6, 7]) {
            const limbs = a.ids
                .map((id, j) => ({ j, role: stoneRegion(a, j) }))
                .filter((q) => q.role === role)
                .map((q) => a.footIds.indexOf(a.ids[legArmorParent(a, q.j)]))
                .sort((a, b) => a - b);
            assert.deepEqual(
                limbs,
                Array.from({ length: feet }, (_, i) => i),
            );
        }
    }
});
// Controlled empty-floor fixture, not normal gameplay proof. Actual owned
// initial stone IDs and exact solver motion/loss; no teleport or fake plate.
function fixture(form, n) {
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
    initOwnerIds(a);
    w.give(a, n, 0);
    return { w, a };
}
test('actual controlled body has real owned head positions and same stable survivors through movement and detachment', () => {
    for (const form of [1, 2]) {
        const { w, a } = fixture(form, 17);
        const heads = Array.from(a.ids).filter((id, j) => stoneRegion(a, j) === REGION.HEAD);
        assert.ok(heads.length >= 2);
        for (let i = 0; i < 10; i++) {
            w.tick();
            w.events = [];
        }
        const ids = a.ids.slice(),
            h = heartPose(a);
        for (const id of heads) {
            const r = w.rocks[id];
            assert.equal(rockOwner(w, r), a.id);
            assert.ok(D(h, rockPoint(w, r)) < coreRadius(a) + w.ownedPartRadius(a, id, a.ids.indexOf(id)) + 0.2);
        }
        const before = { ...a.articulatedSlots };
        w.command({ type: 'move', x: 0.9473684210526315, y: 0 });
        for (let i = 0; i < 10; i++) {
            w.tick();
            w.events = [];
        }
        assert.ok(a.x > 1400);
        const removed = heads[0],
            ordinal = before[removed];
        w.detach(a, removed);
        assert.equal(rockOwner(w, w.rocks[removed]), -1);
        assert.ok(!a.ids.includes(removed));
        assert.equal(a.ids.length, ids.length - 1);
        for (const id of a.ids) if (Number.isInteger(before[id])) assert.equal(a.articulatedSlots[id], before[id]);
        assert.ok(!Object.values(a.articulatedSlots).includes(ordinal));
    }
});
