import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { SIMULATION_VERSION } from '../../src/simulation-contract.js';
import { SIZE, AK, RK, BK, VK } from '../../src/frame-layout.js';
const controls = JSON.parse(
    fs.readFileSync(new URL('./attachment-input-fixture.json', import.meta.url), 'utf8'),
).commands;
const cmds = [
    { tick: 0, type: 'form', form: 1 },
    { tick: 0, type: 'resume' },
    ...controls,
    { tick: 410, type: 'leap' },
    { tick: 420, type: 'move', x: -1, y: 0 },
].sort((a, b) => a.tick - b.tick);
const orig = {
    performance: globalThis.performance,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
};
export function runRuntime(runtime, init, tagCommands) {
    let now = 0,
        timer = null,
        sequence = 0,
        calls = 0,
        tick = 0,
        attempts = 0,
        ci = 0;
    let all = [],
        frames = [],
        boundaries = [];
    globalThis.performance = {
        timeOrigin: 10000,
        now() {
            calls++;
            return now;
        },
    };
    globalThis.setTimeout = (f, ms) => {
        assert.equal(timer, null);
        timer = { f, due: now + ms, id: ++sequence };
        return sequence;
    };
    globalThis.clearTimeout = (id) => {
        if (timer?.id === id) timer = null;
    };
    const api = runtime(
        {
            emit(e) {
                all.push(structuredClone(e));
            },
            emitFrameBoundary(e) {
                boundaries.push(structuredClone(e));
            },
            publish(write) {
                if (++attempts % 17 === 0) return false;
                const bytes = new Uint8Array(SIZE * 2);
                write(bytes);
                const hash = createHash('sha256');
                for (const off of [0, SIZE]) {
                    const row = new Float32Array(bytes.buffer, off, 12);
                    const end =
                        4 * (12 + row[6] * AK.length + row[7] * RK.length + row[8] * BK.length + row[9] * VK.length);
                    hash.update(bytes.subarray(off, off + end));
                }
                frames.push(hash.digest('hex'));
                return true;
            },
        },
        { ...init, simulationVersion: SIMULATION_VERSION },
    );
    const step = () => {
        assert.ok(timer);
        const task = timer;
        timer = null;
        now = task.due;
        task.f();
    };
    try {
        for (; tick < 500; tick++) {
            while (ci < cmds.length && cmds[ci].tick === tick) {
                const { tick: _, ...c } = cmds[ci++];
                if (tagCommands && ['move', 'roll', 'leap'].includes(c.type)) {
                    c.qaInputSeq = ci;
                    c.qaIngressWall = 10000 + now;
                }
                api.command(c);
            }
            step();
        }
        api.command({ type: 'move', x: 1, y: 0 });
        api.command({ type: 'pause' });
        assert.equal(timer, null);
        api.command({ type: 'roll' });
        api.command({ type: 'restart' });
        api.command({ type: 'form', form: 3 });
        api.command({ type: 'skip' });
        api.command({ type: 'resume' });
        api.command({ type: 'move', x: 0, y: 1 });
        step();
        step();
        api.close();
        assert.equal(timer, null);
        return { frames, boundaries, all, calls, attempts, ci };
    } finally {
        Object.assign(globalThis, orig);
    }
}
export const options = { seed: 79, form: 0, gallery: true, reef: true };
export const isQa = (e) => e.type === 'qaControl' || e.type === 'qaPerf';
export const stripQa = (e) => {
    const q = { ...e };
    delete q.qaInputSeq;
    delete q.qaIngressWall;
    delete q.authorityCommitWall;
    delete q.appliedTick;
    return q;
};
