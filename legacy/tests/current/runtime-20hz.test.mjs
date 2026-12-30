import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulationRuntime } from '../../src/runtime.js';
import { SIMULATION_VERSION } from '../../src/simulation-contract.js';
import { SIZE, read } from '../../src/frame-read.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
test('actual scheduler consumes command FIFO independent of rAF; pause/restart boundaries', async () => {
    const frames = [],
        events = [],
        boundary = [];
    const io = {
        publish(write) {
            const bytes = new Uint8Array(SIZE * 2);
            write(bytes);
            frames.push(read(bytes.subarray(SIZE)).tick);
            return true;
        },
        emit(e) {
            events.push(e);
        },
        emitFrameBoundary(e) {
            boundary.push(e);
        },
    };
    assert.throws(() => createSimulationRuntime(io, { seed: 79 }), /Incompatible StoneHeart simulation version/);
    assert.throws(
        () => createSimulationRuntime(io, { seed: 79, simulationVersion: 'stoneheart-legacy' }),
        /Incompatible StoneHeart simulation version/,
    );
    assert.deepEqual([frames, events, boundary], [[], [], []], 'incompatible init must not publish or emit');
    const runtime = createSimulationRuntime(io, { seed: 79, diagnostic: true, simulationVersion: SIMULATION_VERSION });
    try {
        assert.equal(frames.at(-1), 0);
        runtime.command({ type: 'resume' });
        runtime.command({ type: 'move', x: 1, y: 0 });
        runtime.command({ type: 'leap' });
        runtime.command({ type: 'move', x: 0, y: 0 });
        assert.equal(frames.at(-1), 0, 'device events do not independently publish physical ticks');
        const deadline = performance.now() + 2500;
        while (frames.at(-1) < 1 && performance.now() < deadline) await sleep(10);
        assert.ok(frames.at(-1) >= 1);
        runtime.command({ type: 'pause' });
        const stopped = frames.at(-1);
        await sleep(100);
        assert.equal(frames.at(-1), stopped);
        const rows = events
            .filter((e) => e.type === 'qaPerf')
            .flatMap((e) => e.commands)
            .filter((e) => e.inputSequence);
        assert.deepEqual(
            rows.map((r) => r.command.type),
            ['move', 'leap', 'move'],
        );
        assert.equal(new Set(rows.map((r) => r.inputSequence)).size, 3);
        assert.ok(rows.every((r) => r.receivedTick <= r.tick && r.tick === rows[0].tick));
        runtime.command({ type: 'restart' });
        assert.equal(frames.at(-1), 0);
        assert.equal(boundary.at(-1).reason, 'restart');
        await sleep(100);
        assert.equal(frames.at(-1), 0, 'restart waits for explicit resume');
    } finally {
        runtime.close();
    }
});
