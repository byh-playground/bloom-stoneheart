import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSimulationRuntime } from '../../src/runtime.js';
import { runRuntime, options, isQa, stripQa } from './runtime-fixture.mjs';
test('production runtime emits no QA scanning or messages; diagnostic mode preserves exact physics, input order, transport and restart', () => {
    const normal = runRuntime(createSimulationRuntime, options, false),
        diagnostic = runRuntime(createSimulationRuntime, { ...options, diagnostic: true }, true);
    assert.deepEqual(normal.frames, diagnostic.frames);
    assert.deepEqual(normal.boundaries, diagnostic.boundaries);
    assert.deepEqual(normal.all, diagnostic.all.filter((e) => !isQa(e)).map(stripQa));
    assert.equal(normal.attempts, diagnostic.attempts);
    assert.equal(normal.ci, diagnostic.ci);
    assert.ok(normal.attempts > normal.frames.length);
    assert.equal(normal.all.filter(isQa).length, 0);
    assert.ok(diagnostic.all.some(isQa));
    assert.ok(
        diagnostic.all
            .filter(isQa)
            .flatMap((e) => e.commands)
            .some((c) => c.command.qaInputSeq > 0),
    );
    assert.ok(diagnostic.boundaries.some((e) => e.reason === 'restart'));
    assert.ok(normal.calls < diagnostic.calls);
    console.log({
        frames: normal.frames.length,
        attempted: normal.attempts,
        controls: normal.ci,
        normalEvents: normal.all.length,
        diagnosticMessages: diagnostic.all.filter(isQa).length,
        normalClockReads: normal.calls,
        diagnosticClockReads: diagnostic.calls,
    });
});
