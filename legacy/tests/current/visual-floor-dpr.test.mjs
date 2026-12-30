import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CameraFeel } from '../../src/gamekit/camera-feel.js';
import { composeCssScene } from '../../src/visual-floor.js';

const still = { rotation: 0, zoomScale: 1, shakeX: 0, shakeY: 0 };
const feel = new CameraFeel({ seed: 7 });
const apply = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
const toClip = (x, y, w, h) => [(2 / w) * x - 1, (-2 / h) * y + 1];
const project = (v, x, y) => [v[0] * x + v[3] * y + v[6], v[1] * x + v[4] * y + v[7]];
const near = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, JSON.stringify({ a, b }));
const compare = (a, b) => a.forEach((v, i) => near(v, b[i]));
function scene(cssW, cssH, dpr, state = still, transform = new Array(6), view = new Float32Array(9)) {
    const w = Math.round(cssW * dpr),
        h = Math.round(cssH * dpr),
        base = [w / cssW, 0, 0, h / cssH, 0, 0];
    assert.equal(composeCssScene(feel, state, base, transform, view, w, h, dpr), transform);
    return { transform, view, w, h };
}
test('CSS viewport touches all backing edges at actual rounded DPRs', () => {
    for (const [cw, ch, dpr] of [
        [390, 844, 1],
        [390, 844, 1.25],
        [391, 843, 1.25],
        [844, 390, 2],
    ]) {
        const { transform, view, w, h } = scene(cw, ch, dpr);
        for (const [x, y, px, py] of [
            [0, 0, 0, 0],
            [cw, 0, w, 0],
            [0, ch, 0, h],
            [cw, ch, w, h],
        ]) {
            compare(apply(transform, x, y), [px, py]);
            compare(project(view, x, y), toClip(px, py, w, h));
        }
    }
});
test('projected terrain edge survives CSS culling during moving camera at DPR 1.25', () => {
    const { transform, w } = scene(390, 844, 1.25);
    const tileWorld = 508 / 0.75,
        zoom = 1.41282;
    // Positive camera motion sweeps the next actual tile edge across the
    // CSS clip. Every edge outside that clip must also be outside backing.
    let witnessedOldGap = 0;
    for (let cameraX = 450; cameraX <= 660; cameraX++) {
        const left = 195 + (-650 + 2 * tileWorld - cameraX) * zoom;
        if (left <= 391) continue;
        if (left + 0.12 < w) {
            // At identity scale the preceding tile stops inside the physical
            // viewport, while the following tile is culled in CSS space.
            witnessedOldGap = Math.max(witnessedOldGap, w - left - 0.12);
        }
        // Correct scale makes that same culled tile genuinely invisible.
        assert.ok(apply(transform, left - 0.12, 0)[0] > w);
    }
    assert.ok(witnessedOldGap > 80, 'the old unscaled map leaves a substantial real edge gap');
});
test('shared vector and particle/shadow clip views agree under actual camera effects and resize', () => {
    const transform = new Array(6),
        view = new Float32Array(9);
    const effect = { rotation: 0.08, zoomScale: 1.06, shakeX: 7, shakeY: -4 };
    for (const [cw, ch, dpr] of [
        [390, 844, 1.25],
        [844, 390, 1.25],
        [391, 843, 1.25],
        [390, 844, 1],
    ]) {
        const s = scene(cw, ch, dpr, effect, transform, view);
        for (const [x, y] of [
            [0, 0],
            [cw, ch],
            [cw * 0.43, ch * 0.5],
            [cw, 0],
            [0, ch],
        ]) {
            compare(project(view, x, y), toClip(...apply(transform, x, y), s.w, s.h));
        }
    }
});
test('DPR one preserves existing GameKit display and shadow view', () => {
    const effect = { rotation: 0.08, zoomScale: 1.06, shakeX: 7, shakeY: -4 };
    const { transform, view, w, h } = scene(390, 844, 1, effect);
    const old = feel.displayTransformInto([1, 0, 0, 1, 0, 0], new Array(6), {
        centerX: w / 2,
        centerY: h / 2,
        pixelRatio: 1,
        feelOut: effect,
    });
    assert.deepEqual(transform, old);
    assert.deepEqual(view, feel.displayScreenViewInto(w, h, new Float32Array(9), { feelOut: effect }));
});
