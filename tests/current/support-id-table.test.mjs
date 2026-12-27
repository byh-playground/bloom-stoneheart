import test from 'node:test';
import assert from 'node:assert/strict';
import { Valley } from '../../src/world.js';
import { rockOwner } from '../../src/rock-motion-columns.js';
import { createSupportIds, countSupportIds } from '../../src/owner-id-table.js';
import { assignFootTopology } from '../../src/rig.js';

test('native actual articulated support slots are fixed Int32 owned IDs, with isolated preview and release', () => {
    for (const [form, slots] of [
        [1, 4],
        [2, 8],
    ]) {
        const w = new Valley(79, { form });
        w.phase = 1;
        w.surface = true;
        w.actors = [w.p];
        const a = w.p;
        a.form = form;
        w.give(a, 24, 0);
        assert.ok(a.footIds instanceof Int32Array);
        assert.equal(a.footIds.length, slots);
        assert.equal(countSupportIds(a.footIds), slots);
        assert.equal(new Set(a.footIds).size, slots);
        for (const id of a.footIds) {
            assert.ok(a.ids.includes(id));
            assert.equal(rockOwner(w, w.rocks[id]), a.id);
        }
        const saved = a.footIds.slice(),
            removed = a.footIds[0];
        w.detach(a, removed);
        assert.equal(a.footIds[0], -1);
        assert.equal(saved[0], removed);
        assert.equal(countSupportIds(a.footIds), slots - 1);
        const preview = { ...a, footIds: a.footIds.slice(), ids: a.ids.slice() };
        assignFootTopology(preview, removed, false, w.rocks, w.rockMotion);
        assert.equal(preview.footIds[0], removed);
        assert.equal(a.footIds[0], -1);
        assert.equal(rockOwner(w, w.rocks[removed]), -1);
        assert.deepEqual(Array.from(a.footIds.slice(1)), Array.from(saved.slice(1)));
    }
    const x = createSupportIds(8);
    assert.equal(countSupportIds(x), 0);
    x[3] = 77;
    assert.equal(countSupportIds(x), 1);
    const generic = { form: 1, ids: [0, 1, 2], footIds: null };
    assignFootTopology(generic, 3, false, [
        { special: false },
        { special: false },
        { special: false },
        { special: false },
    ]);
    assert.ok(Array.isArray(generic.footIds));
    assert.equal(generic.footIds[0], 3);
});
