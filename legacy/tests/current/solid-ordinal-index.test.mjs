import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SolidOrdinalIndex } from '../../src/solid-ordinal-index.js';
import { Valley } from '../../src/world.js';
import { contactEnvironment, sphereSurfaceDepths } from '../../src/gallery-articulated-contact.js';
import { SeededPRNG } from '../../src/gamekit/deterministic.js';

const possible = (p, r, v) =>
    !(Math.abs(p.x - v.x) > v.size + r || Math.abs(p.y - v.y) > v.size + r || p.z - r > v.top || p.z + r < v.base);
function checkOrdered(index, solids, p, r) {
    const q = index.select(p, r);
    assert.ok(q);
    const got = Array.from(q.ordinals.subarray(q.start, q.end));
    assert.deepEqual(
        got,
        [...new Set(got)].sort((a, b) => a - b),
    );
    assert.deepEqual(
        got.filter((i) => possible(p, r, solids[i])),
        solids.map((v, i) => i).filter((i) => possible(p, r, solids[i])),
    );
}
test('solid ordinal CSR conservatively includes the exact original candidate order, even at negative and cell boundaries', () => {
    const rng = new SeededPRNG(12345),
        rnd = () => rng.nextUint32() / 4294967296;
    const solids = Array.from({ length: 80 }, () => ({
        x: rnd() * 4300 - 100,
        y: rnd() * 2600 - 100,
        size: rnd() * 100,
        base: -60,
        top: rnd() * 200,
    }));
    solids.push(
        { x: -128, y: 128, size: 0, base: 0, top: 0 },
        { x: 128, y: 128, size: 0, base: 0, top: 0 },
        { x: 128, y: 128, size: 128, base: -1, top: 1 },
    );
    const index = new SolidOrdinalIndex(solids);
    for (let i = 0; i < 4000; i++)
        checkOrdered(index, solids, { x: rnd() * 4500 - 200, y: rnd() * 2800 - 200, z: rnd() * 260 - 80 }, rnd() * 140);
    for (const x of [-128, -0, 0, 128, 128 + 1e-10, 128 - 1e-10, 256])
        for (const y of [-128, 0, 128, 256])
            for (const r of [0, 1e-10, 32, 128]) checkOrdered(index, solids, { x, y, z: 0 }, r);
    assert.equal(index.select({ x: Infinity, y: 0 }, 0), null);
    assert.equal(index.select({ x: 1e16, y: 0 }, 0), null);
    assert.equal(index.select({ x: 0, y: 0 }, -1), null);
    assert.equal(new SolidOrdinalIndex([{ x: 1e18, y: 0, size: 0 }]).select({ x: 0, y: 0 }, 0), null);
    assert.equal(new SolidOrdinalIndex([]).select({ x: 0, y: 0 }, 1), null);
    assert.equal(new SolidOrdinalIndex([{ x: 0, y: 0, size: 100000 }]).select({ x: 0, y: 0 }, 1), null);
});
function mapPoints(w) {
    const out = [];
    for (const v of w.veins)
        for (const dx of [-1, 0, 1])
            for (const z of [v.base - 1, v.base, v.height, v.height + 1])
                for (const r of [0, 7.2, 25]) out.push([{ x: v.x + dx * (v.size + r), y: v.y, z }, r]);
    for (const x of [-128, 0, 32, 800, 1060, 4096, 4200])
        for (const y of [-1, 24, 1200, 2400])
            for (const z of [-80, -66, -18, 0, 1]) for (const r of [0, 10, 129]) out.push([{ x, y, z }, r]);
    return out;
}
function compareSurfaces(w, opts, points) {
    const original = contactEnvironment(w, opts),
        indexed = contactEnvironment(w, { ...opts, solidIndex: true });
    for (const [p, r] of points)
        assert.deepEqual([...sphereSurfaceDepths(original, p, r)], [...sphereSurfaceDepths(indexed, p, r)]);
    return { original, indexed };
}
test('actual dry fault wet and slab sphere surfaces preserve exact ordered depth maps in every environment path', () => {
    const w = new Valley(79, { form: 0, gallery: true, reef: true }),
        pts = mapPoints(w);
    for (const opts of [{ memo: true }, { solidOnly: true, memo: true }, { memo: false }])
        compareSurfaces(w, opts, pts);
});
test('native solid snapshot is immutable and fresh per solve, custom callbacks retain the original scan', () => {
    const w = new Valley(79, { form: 0, gallery: true, reef: true }),
        pts = mapPoints(w);
    const { original, indexed } = compareSurfaces(w, { memo: true }, pts.slice(0, 30));
    assert.ok(Object.isFrozen(indexed.solids));
    assert.ok(indexed.solids.every(Object.isFrozen));
    const v = w.veins[0];
    v.state = 0;
    v.x += 48;
    compareSurfaces(w, { memo: true }, pts.slice(0, 40));
    assert.deepEqual(indexed.solids, original.solids);
    const floor = w.groundSupportAt.bind(w);
    w.groundSupportAt = (...q) => floor(...q);
    const { indexed: custom } = compareSurfaces(w, { memo: true }, pts.slice(0, 100));
    assert.equal(Object.isFrozen(custom.solids), false);
});
