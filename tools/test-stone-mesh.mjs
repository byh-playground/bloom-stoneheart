import test from 'node:test';
import assert from 'node:assert/strict';
import { stoneGeometry, fitStone } from '../src/render/stone-geometry.js';
import { stonePose, StoneMeshes } from '../src/render/stone-mesh.js';

function cut() {
    const data = new Uint8ClampedArray(64 * 64 * 4);
    for (let y = 10; y < 55; y++)
        for (let x = 4 + Math.abs(y - 32); x < 60; x++) data.set([180, 170, 100, 255], 4 * (x + y * 64));
    return { width: 64, height: 64, data };
}
test('closed mineral solid, consistent normals, original front UVs and rear surfaces', () => {
    const source = cut(),
        v = stoneGeometry(source).vertices;
    assert.deepEqual(source, cut());
    const edges = new Map();
    let front = 0,
        rear = 0;
    for (let i = 0; i < v.length; i += 24) {
        const row = [];
        for (let j = i; j < i + 24; j += 8) {
            row.push(v.slice(j, j + 3).join(','));
            const normal = v.slice(j + 4, j + 7);
            assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-6);
            if (normal[2] > 0) {
                front++;
                assert.ok(Math.abs(v[j] + 0.5 - v[j + 3]) < 1e-6);
                assert.ok(Math.abs(v[j + 1] + 0.5 - v[j + 7]) < 1e-6);
            } else {
                rear++;
                assert.ok(v[j + 2] <= 0);
            }
        }
        for (let k = 0; k < 3; k++) {
            const key = [row[k], row[(k + 1) % 3]].sort().join('|');
            edges.set(key, (edges.get(key) || 0) + 1);
        }
    }
    assert.ok(front > 0 && front === rear);
    for (const count of edges.values()) assert.equal(count, 2);
});
test('rotation preserves the original width, height and centre including edge-on views', () => {
    const mesh = stoneGeometry(cut()),
        pose = new Float32Array(9),
        fit = new Float32Array(4);
    for (let k = 0; k <= 72; k++) {
        stonePose(pose, (k * Math.PI) / 36, 0.35 * Math.sin((k * Math.PI) / 9));
        fitStone(mesh, pose, fit);
        const xs = [],
            ys = [],
            v = mesh.vertices;
        for (let i = 0; i < v.length; i += 8) {
            xs.push(fit[2] + fit[0] * (pose[0] * v[i] + pose[3] * v[i + 1] + pose[6] * v[i + 2]));
            ys.push(fit[3] + fit[1] * (pose[1] * v[i] + pose[4] * v[i + 1] + pose[7] * v[i + 2]));
        }
        for (const [actual, expected] of [
            [Math.min(...xs), 4],
            [Math.max(...xs), 60],
            [Math.min(...ys), 10],
            [Math.max(...ys), 55],
        ])
            assert.ok(Math.abs(actual + 0.5 - expected / 64) < 1e-6);
    }
});
test('stone batch covers loose, equipped, spent, face and relic geometry, leaves backgrounds and HUD alone', () => {
    const batch = new StoneMeshes({});
    for (const name of [
        'native-rock-0-block',
        'bulk-rock-chest-slate',
        'spent-native-rock-1-chunk',
        'spent-bulk-rock-thigh-slate',
        'story-relic-jade',
        'native-face-0-quarter-amber',
        'land0_0',
        'heart-0',
        'vein-ore',
    ])
        batch.add(name, name, cut());
    assert.equal(batch.shapes.size, 6);
    assert.equal(batch.shapes.get('native-face-0-quarter-amber').head, true);
    assert.equal(batch.plain, 'native-rock-0-block');
});
