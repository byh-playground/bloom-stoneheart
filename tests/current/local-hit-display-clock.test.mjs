import test from 'node:test';
import assert from 'node:assert/strict';
import { createCombatVfx } from '../../src/combat-vfx.js';
import { beginRenderSurface } from '../../src/render/frame-primitives.js';

// Actual local prequel shatter receipt (ordinary native title run, tick108).
const localShatter = { type: 'shatter', who: 0, what: 4, tick: 108, rock: 4 };
const actualDisplayMs = [5333.8, 5350.6, 5367.2, 5383.8, 5400.4, 5417.1, 5433.8, 5450.5];
function rig() {
    const ledger = createCombatVfx(),
        order = [];
    const canvas = { width: 488, height: 1055 };
    const ctx = { beginFrame: () => true, setTransform: () => order.push('transform') };
    const fx = {
        feel: { addTrauma: (amount) => order.push(amount) },
        beginScene: () => (order.push('scene'), [1, 0, 0, 1, 0, 0]),
    };
    return { ledger, order, canvas, ctx, fx };
}
function frame(r, time, events, phase = 1) {
    r.order.length = 0;
    r.ledger.update({ tick: Math.floor(time / 50), phase, rocks: [] }, events, time);
    beginRenderSurface(r.canvas, r.ctx, r.fx, 16.7, r.ledger);
    return [...r.order];
}

test('local damage arrives ahead of the displayed contact and pulses once on the actual display crossing', () => {
    for (let delay = 0; delay < 4; delay++) {
        const r = rig();
        const result = actualDisplayMs.map((time, index) => frame(r, time, index >= delay ? [localShatter] : [], 0));
        assert.deepEqual(result[4], [0.16, 'scene', 'transform']);
        assert.ok(result.every((row, i) => i === 4 || row.length === 2));
    }
});

test('current display ledger ignores nonlocal damage and stale catch-up, keeps same-tick strongest local pulse', () => {
    const r = rig();
    const chip = { ...localShatter, type: 'chip', what: 1, rock: 6 };
    const enemy = { ...localShatter, who: 1 };
    assert.deepEqual(frame(r, 5399, [chip, localShatter, enemy]), ['scene', 'transform']);
    assert.deepEqual(frame(r, 5401, [chip, localShatter, chip, enemy]), [0.16, 'scene', 'transform']);
    assert.deepEqual(frame(r, 5401, [chip, localShatter]), ['scene', 'transform']);
    assert.deepEqual(frame(r, 5417, [chip, localShatter]), ['scene', 'transform']);
    r.ledger.reset();
    assert.deepEqual(frame(r, 5401, [enemy]), ['scene', 'transform']);
    r.ledger.reset();
    assert.deepEqual(frame(r, 5510, [localShatter]), ['scene', 'transform']);
});

test('restart clears prior display damage identity, new actual local hit can pulse and held frames never duplicate', () => {
    const r = rig();
    const chip = { ...localShatter, type: 'chip' };
    assert.deepEqual(frame(r, 5401, [chip]), [0.1, 'scene', 'transform']);
    assert.deepEqual(frame(r, 5417, [chip]), ['scene', 'transform']);
    // Runtime restart clears the old received event list; camera resets the same ledger.
    r.ledger.reset();
    assert.deepEqual(frame(r, 0, [], 0), ['scene', 'transform']);
    assert.deepEqual(frame(r, 5401, [chip]), [0.1, 'scene', 'transform']);
    assert.deepEqual(frame(r, 5401, [chip]), ['scene', 'transform']);
});
