import test from 'node:test';
import assert from 'node:assert/strict';
import { rawRegion, regionMargin, createRegionReadout } from '../../src/region-readout.js';
import { quarryMaterialWeight, quarryMaterialBounds } from '../../src/quarry-material.js';
import { barrierSprites, barrierOcclusion } from '../../src/barrier-look.js';
import { Valley } from '../../src/world.js';
test('quarry feather derives from the unchanged region margin, no hard material edge', () => {
    const now = createRegionReadout();
    let tick = 0;
    for (let y = -50; y <= 2450; y += 31)
        for (let x = 0; x <= 4200; x += 37) {
            const p = { x, y };
            const region = rawRegion(p),
                readout = now.update(p, ++tick);
            assert.ok(region >= 0 && region <= 4);
            assert.ok(readout.region >= 0 && readout.region <= 4);
            const m = regionMargin(p, 3, null),
                w = quarryMaterialWeight(x, y);
            assert.ok(w >= 0 && w <= 0.96 + 1e-12);
            if (m < -84) assert.equal(w, 0);
            if (m > 180) assert.ok(w > 0.86);
            if (m !== 0) assert.equal(m > 0, rawRegion(p) === 3);
        }
    // Pixel feather is continuous at optical region boundary; no abrupt band.
    let max = 0;
    for (let x = 1020; x < 3010; x += 21)
        for (let y = 780; y < 990; y++)
            max = Math.max(max, Math.abs(quarryMaterialWeight(x, y + 1) - quarryMaterialWeight(x, y)));
    assert.ok(max < 0.015, max.toString());
    assert.equal(quarryMaterialWeight(quarryMaterialBounds.left, 580), 0);
});
test('new ridge art applies only to the actual two existing quarry solids; same occlusion dimensions and breakable talus', () => {
    const w = new Valley(79, { gallery: true, reef: true });
    w.command({ type: 'skip' });
    const changed = w.barriers.filter((a) => barrierSprites(a)[0].name.startsWith('barrier-quarry-'));
    assert.deepEqual(
        changed.map((r) => r.id),
        [5, 6],
    );
    assert.deepEqual(w.barriers[7], { id: 7, x: 2207, y: 700, r: 39, need: 34, kind: 1, broken: 0 });
    for (const a of changed) {
        const [before] = barrierSprites({ ...a, x: a.x + 1 }),
            [after] = barrierSprites(a);
        for (const k of ['x', 'y', 'w', 'h']) assert.equal(before[k], after[k]);
        assert.ok(after.name.startsWith('barrier-quarry-'));
        for (const p of [
            { x: a.x, y: a.y - 50, hz: 20, life: 1 },
            { x: a.x + a.r + 40, y: a.y - 12, hz: 0, life: 1 },
            { x: a.x, y: a.y + 20, hz: 50, life: 1 },
        ])
            assert.equal(barrierOcclusion(a, p, []), barrierOcclusion(a, p, [], 0.62, [before]));
        assert.ok(!barrierSprites({ ...a, x: a.x + 1 })[0].name.startsWith('barrier-quarry-'));
    }
    assert.ok(barrierSprites(w.barriers[7]).every((sp) => sp.name === 'material-ore'));
});
