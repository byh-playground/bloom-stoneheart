import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActorFaceReadout } from '../../src/render/actor-face-readout.js';
import { headSurfaceHosts } from '../../src/head-look.js';
import { canonicalFaceHost } from '../../src/sculpted-face-look.js';

function actor(id, form = 0) {
    return {
        id,
        form,
        n: 2,
        life: 1,
        x: id * 100,
        y: 0,
        coreX: id * 100,
        coreY: 0,
        hz: 10,
        coreScale: 1,
        bodyX: 1,
        bodyY: 0,
        faceX: 0,
        faceY: 1,
    };
}
function rock(id, a, offset = 0) {
    return {
        id,
        serial: id + 100,
        generation: 0,
        owner: a.id,
        special: 0,
        k: 0,
        slot: id,
        region: 9,
        segment: a.form === 3 ? 0 : -1,
        pieceSize: 12,
        x: a.x,
        y: offset,
        z: 10,
    };
}
function countPieces(pieces) {
    const reads = [];
    const observed = new Proxy(pieces, {
        get(target, key, receiver) {
            if (/^\d+$/.test(String(key))) reads.push(Number(key));
            return Reflect.get(target, key, receiver);
        },
    });
    return { observed, reads };
}

test('only actual requested actor faces are computed, once per draw, for all physical forms', () => {
    const actors = [actor(0), actor(1, 1), actor(2, 2), actor(3, 3)];
    const pieces = actors.map((a) => [rock(a.id * 2, a, -2), rock(a.id * 2 + 1, a, 2)]);
    const { observed, reads } = countPieces(pieces);
    const lazy = new ActorFaceReadout(actors, observed);
    assert.deepEqual(reads, []);
    for (const i of [1, 3, 0, 2]) {
        const expected = headSurfaceHosts(actors[i], pieces[i]);
        const actual = lazy.headHosts.get(i);
        assert.deepEqual(actual, expected);
        assert.strictEqual(lazy.sculptedMain.get(i), canonicalFaceHost(actors[i], pieces[i], expected));
        assert.strictEqual(lazy.headHosts.get(i), actual);
    }
    assert.deepEqual(reads, [1, 3, 0, 2]);
    assert.equal(lazy.headHosts.get(34), undefined);
    assert.equal(lazy.sculptedMain.get(34), undefined);
    assert.deepEqual(reads, [1, 3, 0, 2]);
});

test('next draw observes same row objects rebound to actual new serial, owner and head geometry', () => {
    const a = actor(0),
        b = actor(1),
        r = rock(0, a),
        other = rock(1, b, 4);
    const pieces = [[r], [other]];
    const first = new ActorFaceReadout([a, b], pieces);
    assert.strictEqual(first.sculptedMain.get(0), r);
    const old = first.headHosts.get(0);
    assert.deepEqual(old.hosts, [0]);
    r.owner = 1;
    r.serial += 4;
    r.generation++;
    r.x = b.x;
    r.y = 0;
    r.z = 10;
    r.slot = 0;
    pieces[0].length = 0;
    pieces[1].push(r);
    a.n = 0;
    a.life = 0;
    const next = new ActorFaceReadout([a, b], pieces);
    assert.deepEqual(next.headHosts.get(0).hosts, []);
    assert.equal(next.sculptedMain.get(0), null);
    assert.strictEqual(next.sculptedMain.get(1), r);
    // Prior result is never reused by the next draw; movement changes the new real host.
    r.z += 100;
    const later = new ActorFaceReadout([a, b], pieces);
    assert.strictEqual(later.sculptedMain.get(1), other);
    assert.deepEqual(later.headHosts.get(1).hosts, [other.id]);
});
