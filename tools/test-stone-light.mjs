import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeStoneLight } from '../src/render/stone-light.js';

function cut() {
    const data = new Uint8ClampedArray(16 * 16 * 4);
    for (let i = 0; i < data.length; i += 4) {
        const x = (i / 4) % 16;
        data.set([110, 90, 85, Math.min(255, 85 * x)], i);
    }
    data.set([254, 156, 4, 255], 4 * 85);
    return { width: 16, height: 16, data };
}

test('stone shading retains cut coverage, transparent texels and luminous eyes', () => {
    for (const name of [
        'native-rock-0-block',
        'native-face-0-quarter-amber',
        'bulk-rock-chest-slate',
        'spent-native-rock-1-chunk',
        'spent-bulk-rock-thigh-slate',
    ]) {
        const image = cut(),
            before = image.data.slice();
        bakeStoneLight(name, image);
        assert.notDeepEqual(image.data, before);
        for (let i = 0; i < before.length; i++) {
            if (i % 4 === 3 || !before[i - (i % 4) + 3]) assert.equal(image.data[i], before[i]);
        }
        if (name.startsWith('native-face-')) assert.deepEqual(image.data.slice(340, 344), before.slice(340, 344));
    }
});

test('terrain, vein, core and UI pixels stay byte-identical', () => {
    for (const name of ['land0_0', 'vein-ore', 'core', 'story-relic-jade', 'material-ore']) {
        const image = cut();
        bakeStoneLight(name, image);
        assert.deepEqual(image, cut());
    }
});

test('bright mineral grain survives the light ramp', () => {
    const image = cut();
    image.data.set([224, 224, 224, 255], 4 * 134);
    image.data.set([243, 243, 243, 255], 4 * 135);
    bakeStoneLight('native-rock-1-chunk', image);
    assert.ok(image.data[4 * 134] < image.data[4 * 135]);
    assert.ok(image.data[4 * 135] < 255);
});
