import { rockOwner } from '../../src/rock-motion-columns.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, heartPose, coreRadius, partSize } from '../../src/world.js';
import { bipedHeartHeight } from '../../src/rig.js';
import { attachmentActorContact } from '../../src/actor-contact.js';
const geometry = { heartPose, coreRadius, partSize };
test('new lower actual core retains blocked shrink height, real loss paid identity, later native release', () => {
    const w = new Valley(79),
        a = w.p;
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
        actors: [a],
    });
    Object.assign(a, {
        form: 0,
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
    });
    w.give(a, 6, 0);
    const b = w.actor(1700, 1090, 2, 16);
    Object.assign(b, {
        form: 2,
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
    w.give(b, 8, 0);
    for (let i = 0; i < 20; i++) w.tick();
    const before = heartPose(a),
        low = heartPose({ ...a, ids: a.ids.slice(0, -1) }),
        h = heartPose(b),
        r = coreRadius(a),
        rr = coreRadius(b);
    // New geometry-specific lawful initial fixture, not a weaker contact
    // assertion: stable real blocker below the actual higher heart, chosen
    // offset has strict positive pre-gap and strict negative future gap.
    const dzBefore = Math.abs(before.z - h.z),
        dzLow = Math.abs(low.z - h.z);
    assert.ok(dzBefore > dzLow);
    const dz = (dzBefore + dzLow) / 2,
        sep = Math.sqrt((r + rr) ** 2 - dz ** 2),
        dx = before.x + sep - h.x,
        dy = before.y - h.y;
    b.x += dx;
    b.y += dy;
    for (const id of b.ids) {
        w.rockMotion.x[id] += dx;
        w.rockMotion.y[id] += dy;
    }
    const other = heartPose(b),
        dist = (q) => Math.hypot(q.x - other.x, q.y - other.y, q.z - other.z);
    assert.ok(dist(before) > r + rr);
    assert.ok(dist(low) < r + rr);
    assert.ok(attachmentActorContact(w, a, [{ id: -1, start: before, end: low, r0: r, r1: r }], geometry));
    const id = a.ids.at(-1),
        n = a.ids.length,
        rock = w.detach(a, id);
    assert.equal(rockOwner(w, rock), -1);
    assert.equal(rock.id, id);
    assert.equal(a.ids.length, n - 1);
    assert.equal(heartPose(a).z, before.z);
    assert.ok(Number.isFinite(a.bipedContactHeartHeight));
    const snapshot = w.walkingPoseSnapshot(a, null);
    assert.ok(snapshot);
    w.coherentWalkingPose(a, snapshot, 0, 0, { x: 0, y: 0 }, null);
    assert.equal(heartPose(a).z, before.z);
    b.x -= dx;
    b.y -= dy;
    for (const id of b.ids) {
        w.rockMotion.x[id] -= dx;
        w.rockMotion.y[id] -= dy;
    }
    for (let i = 0; i < 4; i++) w.tick();
    assert.equal(a.bipedContactHeartHeight, undefined);
    assert.equal(heartPose(a).z, bipedHeartHeight(a) + a.z);
});
