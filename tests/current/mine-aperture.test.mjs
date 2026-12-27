import test from 'node:test';
import assert from 'node:assert/strict';
import { tunnelWidth } from '../../src/world.js';
import { mineProjectedBounds, railY } from '../../src/landscape.js';
test('offline mine collision aperture exactly matches actual world width for all x including flare', () => {
    for (let x = -650; x <= 1060; x += 0.75) {
        const q = mineProjectedBounds(x),
            r = tunnelWidth(x);
        assert.equal(q.upper, (1200 - r) * 0.62);
        assert.equal(q.lower, (1200 + r) * 0.62);
        assert.equal(q.exit, 1060);
    }
    assert.equal(mineProjectedBounds(800).lower - mineProjectedBounds(800).upper, 124);
    for (let x = 0; x <= 925; x += 5) {
        const q = mineProjectedBounds(x),
            y = railY(x);
        assert.ok(y - 15 > q.upper && y + 15 < q.lower);
    }
});
