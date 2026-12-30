import test from 'node:test';
import assert from 'node:assert/strict';
import { Valley } from '../../src/world.js';
import { publish, SIZE } from '../../src/frame.js';
import { SnakeLossContactPolicy } from '../../src/snake-loss-contact-policy.js';
import { GALLERY_SITE } from '../../src/fault-site.js';

const native = () => {
    const w = new Valley(79, { gallery: true, reef: true });
    w.tick();
    const a = w.actors.find((q) => q.form === 3 && q.rig?.authoredPhysical && q.physicalFlat);
    assert.ok(a);
    assert.ok(SnakeLossContactPolicy.accepts(w, a, a.ids[0]));
    return { w, a };
};

test('only actual native committed authored primary can enter new damage hold', () => {
    const { w, a } = native();
    assert.equal(SnakeLossContactPolicy.accepts(w, a, a.ids[12]), false);
    assert.equal(SnakeLossContactPolicy.accepts(w, a, -1), false);
    const prior = w.groundSupportAt;
    w.groundSupportAt = (...args) => prior.apply(w, args);
    assert.equal(SnakeLossContactPolicy.accepts(w, a, a.ids[0]), false);
    w.groundSupportAt = prior;
    const tunnel = w.tunnel;
    w.tunnel = (...args) => tunnel.apply(w, args);
    assert.equal(SnakeLossContactPolicy.accepts(w, a, a.ids[0]), false);
    w.tunnel = tunnel;
    const partRadius = w.ownedPartRadius;
    w.ownedPartRadius = (...args) => partRadius.apply(w, args);
    assert.equal(SnakeLossContactPolicy.accepts(w, a, a.ids[0]), false);
    w.ownedPartRadius = partRadius;
    assert.ok(SnakeLossContactPolicy.accepts(w, a, a.ids[0]));
});

test('stale flat marker, nonfinite, foreign, lifted and forced native body fall back', () => {
    const { w, a } = native();
    const id = a.ids[0],
        m = w.rockMotion,
        oldX = a.x,
        oldY = a.y;
    a.x = (GALLERY_SITE.x0 + GALLERY_SITE.x1) / 2;
    a.y = (GALLERY_SITE.y0 + GALLERY_SITE.y1) / 2;
    assert.equal(a.physicalFlat, true);
    assert.equal(SnakeLossContactPolicy.accepts(w, a, id), false);
    a.x = oldX;
    a.y = oldY;
    const size = m.pieceSize[id];
    m.pieceSize[id] = NaN;
    assert.equal(SnakeLossContactPolicy.accepts(w, a, id), false);
    m.pieceSize[id] = size;
    const owner = m.owner[id];
    m.owner[id] = -1;
    assert.equal(SnakeLossContactPolicy.accepts(w, a, id), false);
    m.owner[id] = owner;
    const z = m.z[id];
    m.z[id] = z + 0.25;
    assert.equal(SnakeLossContactPolicy.accepts(w, a, id), false);
    m.z[id] = z;
    a.recover = 1;
    assert.equal(SnakeLossContactPolicy.accepts(w, a, id), false);
    a.recover = 0;
    assert.ok(SnakeLossContactPolicy.accepts(w, a, id));
    // The previous ordinary guard remains unchanged even with a custom callback.
    a.rig.authoredPhysical = false;
    w.groundSupportAt = () => ({ z: 123 });
    assert.equal(SnakeLossContactPolicy.accepts(w, a, id), true);
});

// Exact applied commands from the prior published ordinary play route, with
// transport timestamps omitted. This is a regression input, not a compatible
// replay of the former authority version.
test('real projectile impact preserves authored snake parts through first automatic pickup', () => {
    const w = new Valley(79, { gallery: true, reef: true });
    w.projectileCombat = true;
    const bytes = new Uint8Array(SIZE);
    const inputs = new Map([
        [193, { type: 'move', x: 0.9473684210526315, y: 0 }],
        [248, { type: 'move', x: -0.6578947368421053, y: 0.6578947368421053 }],
        [262, { type: 'move', x: 0, y: 0 }],
        [273, { type: 'move', x: -0.9473684210526315, y: 0 }],
        [311, { type: 'move', x: 0.9473684210526315, y: 0 }],
        [350, { type: 'move', x: 0, y: 0 }],
        [379, { type: 'leap' }],
        [413, { type: 'move', x: 0.9473684210526315, y: 0 }],
        [554, { type: 'move', x: 0, y: 0 }],
        [558, { type: 'move', x: -0.6578947368421053, y: 0.6578947368421053 }],
        [579, { type: 'move', x: 0, y: 0 }],
        [583, { type: 'move', x: -0.9473684210526315, y: 0 }],
        [664, { type: 'move', x: 0, y: 0 }],
        [668, { type: 'move', x: 0.9473684210526315, y: 0 }],
    ]);
    const m = w.rockMotion;
    const a = w.actors[4],
        paid = [];
    let retained;
    publish(w, bytes);
    while (w.t < 700) {
        if (inputs.has(w.t)) {
            w.command(inputs.get(w.t));
            w.events = [];
        }
        w.tick();
        publish(w, bytes);
        if (w.t === 677) {
            assert.equal(a.ids.length, 43);
            assert.equal(a.contactCount, 12);
            assert.ok(a.rig.authoredPhysical && a.physicalFlat);
        }
        if (w.t === 678) {
            const chip = w.events.find((e) => e.type === 'chip' && e.who === 4);
            assert.equal(chip.what, 7);
            assert.equal(chip.rock, 419);
            assert.equal(a.ids.length, 36);
            assert.equal(a.contactCount, 0);
            assert.equal(a.traction, 0);
            assert.ok(a.snakeLoss && a.rig.authoredPhysical);
            assert.equal(a.ids[0], 106);
            assert.ok(Math.abs(w.ownedPartRadius(a, 106, 0) - 11.393391485249396) < 1e-9);
            retained = new Map(Array.from(a.ids, (id) => [id, w.rocks[id].serial]));
        }
        if (w.t >= 678 && w.t <= 689) {
            assert.deepEqual(
                Array.from(a.ids, (id) => [id, w.rocks[id].serial]),
                [...retained],
            );
            for (const [j, id] of Array.from(a.ids).entries()) {
                const r = w.ownedPartRadius(a, id, j);
                assert.equal(m.owner[id], a.id);
                assert.ok(Math.abs(r - m.pieceSize[id] * 0.48) < 1e-9);
                assert.ok(m.z[id] >= r - 1e-6);
                if (a.snakeLoss) assert.equal(m.planted[id], 0);
            }
        }
        if (w.t > 678)
            for (const e of w.events.filter((e) => e.type === 'attach' && e.who === 4)) {
                assert.equal(e.seated, true);
                assert.equal(m.owner[e.what], 4);
                paid.push([e.tick, e.serial]);
            }
        w.events = [];
    }
    assert.deepEqual(paid, [[690, 105]]);
    assert.equal(a.ids.length, 37);
});

test('eight lost stones recover twelve physical contacts before two new attachments', () => {
    const { w, a } = native(),
        bytes = new Uint8Array(SIZE),
        m = w.rockMotion,
        paid = [];
    w.phase = 1;
    for (let i = 0; i < 27; i++) w.rock(a.x + 45 * Math.cos(i), a.y + 45 * Math.sin(i), 0);
    while (w.t < 151) {
        w.tick();
        publish(w, bytes);
        w.events = [];
    }
    assert.equal(a.ids.length, 25);
    assert.equal(a.contactCount, 12);
    assert.ok(a.rig.authoredPhysical && a.physicalFlat);
    w.hurt(a, 1, 0, 1.5, 0, a.ids[11]);
    assert.equal(w.events.find((e) => e.type === 'chip' && e.who === 4).what, 8);
    assert.equal(a.ids.length, 17);
    assert.ok(a.snakeLoss);
    assert.equal(a.traction, 0);
    assert.equal(a.contactCount, 0);
    const retained = new Map(Array.from(a.ids, (id) => [id, w.rocks[id].serial]));
    while (w.t < 185) {
        w.events = [];
        if (w.t === 165) {
            w.rock(a.x + 15, a.y, 0);
            w.rock(a.x - 15, a.y, 0);
        }
        w.tick();
        publish(w, bytes);
        if (w.t <= 165) {
            assert.deepEqual(
                Array.from(a.ids, (id) => [id, w.rocks[id].serial]),
                [...retained],
            );
            for (const [j, id] of Array.from(a.ids).entries()) {
                const r = w.ownedPartRadius(a, id, j);
                assert.equal(m.owner[id], a.id);
                assert.ok(Math.abs(r - m.pieceSize[id] * 0.48) < 1e-9);
                assert.ok(m.z[id] >= r - 1e-6);
                if (a.snakeLoss) assert.equal(m.planted[id], 0);
            }
        }
        if (w.t === 165) {
            assert.ok(!a.snakeLoss && a.rig.authoredPhysical);
            assert.equal(a.contactCount, 12);
            assert.equal(a.traction, 1);
            for (let j = 0; j < 12; j++) {
                const id = a.ids[j];
                assert.equal(m.planted[id], 1);
                assert.ok(Math.abs(m.z[id] - w.ownedPartRadius(a, id, j)) < 1e-6);
            }
        }
        if (w.t > 151)
            for (const e of w.events.filter((e) => e.type === 'attach' && e.who === 4)) {
                assert.equal(e.seated, true);
                assert.equal(m.owner[e.what], 4);
                paid.push([e.tick, e.serial]);
            }
        w.events = [];
    }
    assert.deepEqual(paid, [
        [173, 464],
        [182, 542],
    ]);
    assert.equal(a.ids.length, 19);
});
