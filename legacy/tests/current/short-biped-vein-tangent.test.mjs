import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley, radius, heartPose, coreRadius, partSize } from '../../src/world.js';
import { initOwnerIds } from '../../src/owner-id-table.js';
import { actorSphereSweep, createActorContactScene } from '../../src/actor-contact.js';
import { barrierPartSweep } from '../../src/biped-barrier-contact.js';
import { WalkingContactTangent } from '../../src/walking-contact-tangent.js';
import { FAULT_SITE, GALLERY_SITE } from '../../src/fault-site.js';

// Controlled fixture reproduces the actual public route's one-stone pose at
// t1239 (same authored vein, true initial socket, real movement velocities).
// Only fixture setup selects the pose; all following movement is native w.tick.
const input = { type: 'move', x: -0.7813826109233656, y: 0.5403153268914473 };
function fixture(kind = 'open') {
    const w = new Valley(79, { form: 0, gallery: true, reef: true }),
        a = w.p,
        vein = { ...w.veins[36], id: 0 };
    Object.assign(w, {
        phase: 1,
        surface: true,
        actors: [a],
        rocks: [],
        veins: [vein],
        barriers: [],
        fault: null,
        faultSites: [],
        water: null,
        reef: false,
    });
    const yaw = 2.5366035024250007;
    Object.assign(a, {
        x: 1498.1996616405888,
        y: 1304.8118888969148,
        z: 5.15,
        form: 0,
        ids: [],
        mass: 0,
        corePower: 98.5,
        repair: 24,
        vx: -16.07404166672479,
        vy: 45.416790155922094,
        vz: -48,
        grounded: 0,
        groundZ: 0,
        groundId: -1,
        faultMotion: false,
        air: 0,
        roll: 0,
        rollAngle: 0,
        hit: 0,
        evade: 0,
        recover: 0,
        grit: 0,
        bodyYaw: yaw,
        bodyX: Math.cos(yaw),
        bodyY: Math.sin(yaw),
        poseReady: false,
        gait: null,
        rig: null,
        footIds: null,
    });
    initOwnerIds(a);
    w.give(a, 1, 0);
    Object.assign(a, { poseReady: true, poseCenterX: a.x, poseCenterY: a.y, prevX: a.x, prevY: a.y });
    if (kind === 'vein') w.veins.push({ ...vein, id: 1, x: a.x, y: a.y + vein.size + radius(a) });
    if (kind === 'barrier')
        w.barriers.push({ id: 0, x: a.x, y: a.y + 15 + radius(a), r: 15, kind: 0, broken: 0, need: 0 });
    return { w, a, vein };
}
function rows(w, a) {
    return [
        { ...heartPose(a), r: coreRadius(a) },
        ...Array.from(a.ids, (id) => ({
            x: w.rockMotion.x[id],
            y: w.rockMotion.y[id],
            z: w.rockMotion.z[id],
            r: w.rockMotion.pieceSize[id] * 0.48,
        })),
    ];
}
function checkTerrain(w, old, next) {
    for (let j = 0; j < old.length; j++) {
        assert.equal(
            w.veinPartSweep(old[j], next[j], next[j].r, true),
            null,
            'native actual retained/heart vein sweep',
        );
        assert.equal(barrierPartSweep(old[j], next[j], old[j].r, next[j].r, w.barriers), null, 'native barrier sweep');
    }
}
function checkOwner(w, a, id, serial) {
    assert.deepEqual(Array.from(a.ids), [id]);
    assert.equal(w.rocks[id].serial, serial);
    assert.equal(w.rockMotion.owner[id], a.id);
    assert.equal(w.rockMotion.slot[id], 0);
    assert.equal(a.repair, 24);
    assert.equal(a.mass, 1);
    assert.equal(a.corePower, 98.5);
}

test('one real retained biped stone clears a tall vein by a lawful final tangent, then stops without losing ownership', () => {
    const { w, a } = fixture(),
        id = a.ids[0],
        serial = w.rocks[id].serial;
    const x = a.x,
        y = a.y;
    assert.ok(Math.abs(w.rockMotion.x[id] - 1492.2561911913656) < 1e-9);
    assert.ok(Math.abs(w.rockMotion.y[id] - 1296.2166774964192) < 1e-9);
    w.command(input);
    for (let i = 0; i < 20; i++) {
        const old = rows(w, a),
            prior = { x: a.x, y: a.y };
        w.tick();
        checkTerrain(w, old, rows(w, a));
        checkOwner(w, a, id, serial);
        const dx = a.x - prior.x,
            dy = a.y - prior.y;
        assert.ok(dx * input.x + dy * input.y >= -1e-6);
    }
    assert.ok(Math.hypot(a.x - x, a.y - y) > 35, 'real contact escape');
    w.command({ type: 'move', x: 0, y: 0 });
    for (let i = 0; i < 8; i++) {
        const old = rows(w, a);
        w.tick();
        checkTerrain(w, old, rows(w, a));
    }
    assert.equal(a.vx, 0);
    assert.equal(a.vy, 0);
    checkOwner(w, a, id, serial);
});

test('one-stone ordinary outward reversal and subsequent turn remain real swept movement', () => {
    const { w, a } = fixture(),
        id = a.ids[0],
        serial = w.rocks[id].serial;
    const x = a.x;
    for (const direction of [
        { type: 'move', x: 1, y: 0 },
        { type: 'move', x: 0, y: 1 },
    ]) {
        w.command(direction);
        for (let i = 0; i < 15; i++) {
            const old = rows(w, a);
            w.tick();
            checkTerrain(w, old, rows(w, a));
            checkOwner(w, a, id, serial);
        }
    }
    assert.ok(a.x - x > 25);
});

test('short vein fallback cannot tunnel through a true competing vein or barrier corner', () => {
    for (const kind of ['vein', 'barrier']) {
        const { w, a } = fixture(kind),
            x = a.x,
            y = a.y,
            id = a.ids[0],
            serial = w.rocks[id].serial;
        w.command(input);
        for (let i = 0; i < 20; i++) {
            const old = rows(w, a);
            w.tick();
            const next = rows(w, a);
            checkTerrain(w, old, next);
            checkOwner(w, a, id, serial);
        }
        assert.ok(Math.hypot(a.x - x, a.y - y) < 1e-6, kind + ' cannot pass blocked competing contact');
    }
});

test('final tangent proposal cannot cross a real foreign core even when the original vein trial was clear of it', () => {
    const { w, a } = fixture(),
        id = a.ids[0],
        serial = w.rocks[id].serial;
    const oldHeart = heartPose(a),
        root = { x: a.x, y: a.y },
        cr = coreRadius(a);
    const trialHeart = { x: a.x - 0.37017722710624557, y: a.y + 2.2608716179769077, z: 2.75 + cr };
    const originalHeart = { x: a.x - 0.930275, y: a.y + 2.374631, z: trialHeart.z };
    const b = w.actor(trialHeart.x + (cr + 10 - 0.1) * 0.8, trialHeart.y + (cr + 10 - 0.1) * 0.6, 2, 16);
    b.z = trialHeart.z - coreRadius(b);
    b.grounded = 0;
    const bh = heartPose(b),
        br = coreRadius(b);
    assert.equal(actorSphereSweep(oldHeart, originalHeart, cr, cr, bh, bh, br, br), null);
    assert.ok(actorSphereSweep(oldHeart, trialHeart, cr, cr, bh, bh, br, br)?.depth > 0);
    const scene = createActorContactScene(w, { heartPose, coreRadius, partSize }),
        context = scene.context(a);
    const old = w.walkingPoseSnapshot(a, context);
    assert.ok(context && old);
    Object.assign(a, { x: originalHeart.x, y: originalHeart.y, z: 2.75 });
    const native = WalkingContactTangent.shortVein;
    let proposals = 0;
    WalkingContactTangent.shortVein = function (...args) {
        const q = native.apply(this, args);
        if (q) proposals++;
        return q;
    };
    try {
        w.coherentWalkingPose(a, old, input.x, input.y, { x: -1.7002284437544404, y: 2.043099557248979 }, context);
    } finally {
        WalkingContactTangent.shortVein = native;
    }
    assert.equal(proposals, 1, 'real contact tangent was tried, not blindly blocked');
    assert.deepEqual({ x: a.x, y: a.y }, root);
    assert.equal(actorSphereSweep(oldHeart, heartPose(a), cr, cr, bh, bh, br, br), null);
    checkOwner(w, a, id, serial);
});

test('short final tangent authority requires the real owned retained vein witness, stationary original pose and native dry domain', () => {
    const { w, a, vein } = fixture(),
        id = a.ids[0];
    const old = { x: a.x, y: a.y, z: a.z },
        requested = { x: -1.7002284437544404, y: 2.043099557248979 };
    const center = rows(w, a)[1],
        to = { x: center.x - 0.930275, y: center.y + 2.374631, z: center.z - 2.4 };
    const hit = w.veinPartSweep(center, to, center.r, true);
    assert.equal(hit.v, vein);
    const first = { id, hit },
        pick = () =>
            WalkingContactTangent.shortVein(
                w,
                a,
                old,
                old,
                first,
                requested,
                input.x,
                input.y,
                Valley.prototype.veinPartSweep,
                radius,
            );
    const tangent = pick();
    assert.ok(tangent);
    assert.ok(Math.hypot(tangent.x, tangent.y) <= Math.hypot(requested.x, requested.y));
    assert.ok(tangent.x * input.x + tangent.y * input.y > 0);
    assert.equal(
        WalkingContactTangent.shortVein(
            w,
            a,
            old,
            { x: a.x + 0.1, y: a.y },
            first,
            requested,
            input.x,
            input.y,
            Valley.prototype.veinPartSweep,
            radius,
        ),
        null,
    );
    assert.equal(
        WalkingContactTangent.shortVein(
            w,
            a,
            old,
            old,
            { ...first, id: -1 },
            requested,
            input.x,
            input.y,
            Valley.prototype.veinPartSweep,
            radius,
        ),
        null,
    );
    assert.equal(
        WalkingContactTangent.shortVein(
            w,
            a,
            old,
            old,
            { ...first, hit: { ...hit, v: { ...vein } } },
            requested,
            input.x,
            input.y,
            Valley.prototype.veinPartSweep,
            radius,
        ),
        null,
    );
    assert.equal(
        WalkingContactTangent.shortVein(
            w,
            a,
            old,
            old,
            first,
            requested,
            -input.x,
            -input.y,
            Valley.prototype.veinPartSweep,
            radius,
        ),
        null,
    );
    for (const name of [
        'air',
        'roll',
        'rollAngle',
        'faultMotion',
        'waterborne',
        'galleryPitch',
        'hit',
        'evade',
        'recover',
        'grit',
    ]) {
        a[name] = 1;
        assert.equal(pick(), null, name);
        a[name] = 0;
    }
    for (const form of [1, 2, 3]) {
        a.form = form;
        assert.equal(pick(), null);
    }
    a.form = 0;
    w.rockMotion.special[id] = 1;
    assert.equal(pick(), null);
    w.rockMotion.special[id] = 0;
    w.rockMotion.owner[id] = -1;
    assert.equal(pick(), null);
    w.rockMotion.owner[id] = a.id;
    const real = w.veinPartSweep;
    w.veinPartSweep = (...args) => real.call(w, ...args);
    assert.equal(pick(), null, 'custom geometry cannot opt into native proof');
});

test('short vein tangent dry domain rejects actual fault and flooded-gallery envelope intersections even with stale dry flags', () => {
    const { w, a } = fixture(),
        id = a.ids[0],
        req = { x: -1.7002284437544404, y: 2.043099557248979 };
    w.fault = FAULT_SITE;
    w.faultSites = [FAULT_SITE, GALLERY_SITE];
    w.water = { surface: GALLERY_SITE.waterSurface, density: 1, siteId: GALLERY_SITE.id };
    const old = () => ({ x: a.x, y: a.y, z: a.z });
    const dry = () => WalkingContactTangent.drySweepDomain(w, a, old(), req, radius(a));
    assert.ok(dry(), 'original actual dry witness remains eligible');
    function translate(x, y) {
        const dx = x - a.x,
            dy = y - a.y;
        w.rockMotion.setPosition(id, w.rockMotion.x[id] + dx, w.rockMotion.y[id] + dy, w.rockMotion.z[id]);
        a.x = x;
        a.y = y;
    }
    translate(GALLERY_SITE.x0 - 23, 1280);
    assert.ok(a.x + radius(a) + Math.hypot(req.x, req.y) < GALLERY_SITE.x0, 'root-only bound is dry');
    assert.equal(dry(), false, 'retained sphere permitted sweep can enter real gallery');
    translate(FAULT_SITE.x0 + 55, 1400);
    assert.equal(a.faultMotion, false);
    assert.equal(a.waterborne ?? 0, 0);
    assert.equal(dry(), false, 'native fault outer rectangle');
    translate(2648, 1380);
    a.grounded = 1;
    assert.equal(dry(), false, 'grounded wading cannot use dry tangent');
    translate(1498.1996616405888, 1304.8118888969148);
    const previous = old();
    a.x = 2600;
    a.y = 1280;
    assert.equal(
        WalkingContactTangent.drySweepDomain(w, a, previous, req, radius(a)),
        false,
        'tentative current root within gallery',
    );
});
