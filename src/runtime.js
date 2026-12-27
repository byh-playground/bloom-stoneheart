import { Valley } from './world.js';
import { SIZE, publish } from './frame.js';
import { STEP, TPS } from './time.js';
import { createDeadlineScheduler } from './gamekit/simloop.js';
import { createTickInput } from './tick-input.js';
export function drainEvents(w) {
    const e = w.events;
    w.events = [];
    return e;
}
export function createSimulationRuntime(
    io,
    { seed = 79, form = 0, gallery = false, reef = false, diagnostic = false } = {},
) {
    const qaEnabled = diagnostic === true;
    let selectedForm = Number.isInteger(form) && form >= 0 && form <= 3 ? form : 0;
    let w = new Valley(seed, { form: selectedForm, gallery, reef }),
        last = new Uint8Array(SIZE),
        now = new Uint8Array(SIZE);
    let lastUsed = publish(w, last),
        qaSeq = 0,
        qaBatch = qaEnabled ? [] : null,
        qaCommands = qaEnabled ? [] : null,
        previousEmitMs = 0,
        playing = false,
        epoch = 0,
        commandEvents = [];
    function emitQa(type, tick, data) {
        io.emit({ type, tick, serial: ++qaSeq, ...data });
    }
    function qaFlush() {
        if (!qaEnabled || (!qaBatch.length && !qaCommands.length)) return;
        const qaStart = performance.now();
        let owned = 0,
            loose = 0,
            spent = 0,
            shot = 0,
            active = 0;
        for (const r of w.rocks) {
            if (w.rockMotion.owner[r.id] >= 0) owned++;
            else loose++;
            if (w.rockMotion.spent[r.id]) spent++;
            if (w.rockMotion.shot[r.id]) shot++;
            if (w.rockMotion.owner[r.id] < 0 && !w.rockMotion.spent[r.id] && !w.rockMotion.shot[r.id]) active++;
        }
        let f1 = 2166136261,
            f2 = 0x9e3779b9;
        for (const v of new Uint32Array(last.buffer, last.byteOffset, lastUsed / 4)) {
            f1 = Math.imul(f1 ^ v, 16777619);
            f2 = Math.imul(f2 ^ v, 0x85ebca6b);
        }
        const witness = { bytes: lastUsed, first: f1 >>> 0, second: f2 >>> 0 };
        const body = w.actors.map((a) => ({
            id: a.id,
            life: a.life,
            form: a.form,
            n: a.ids.length,
            x: a.x,
            y: a.y,
            z: a.z,
        }));
        const qaWorkMs = performance.now() - qaStart,
            emitStart = performance.now();
        emitQa('qaPerf', w.t, {
            samples: qaBatch,
            commands: qaCommands,
            body,
            rocks: { extant: w.rocks.length, owned, loose, spent, shot, active },
            veins: w.veins.length,
            witness,
            qaWorkMs,
            previousEmitMs,
            workerWall: performance.timeOrigin + emitStart,
            init: { seed, form, gallery, reef, tps: TPS },
            epoch,
        });
        previousEmitMs = performance.now() - emitStart;
        qaBatch = [];
        qaCommands = [];
    }
    function flush(commandEvents = []) {
        const nowUsed = publish(w, now);
        io.publish((b) => {
            b.set(last.subarray(0, lastUsed), 0);
            b.set(now.subarray(0, nowUsed), SIZE);
        });
        [last, now] = [now, last];
        lastUsed = nowUsed;
        for (const e of commandEvents) io.emit(e);
        for (const e of drainEvents(w)) io.emit(e);
    }
    const inputs = createTickInput(
        (c, row) => {
            const before = w.t;
            w.command(c);
            const commitWall = qaEnabled ? performance.timeOrigin + performance.now() : null;
            const emitted = drainEvents(w);
            for (const e of emitted)
                commandEvents.push(
                    !qaEnabled || c.qaInputSeq == null
                        ? e
                        : {
                              ...e,
                              qaInputSeq: c.qaInputSeq,
                              qaIngressWall: c.qaIngressWall,
                              authorityCommitWall: commitWall,
                              appliedTick: before + 1,
                          },
                );
            if (qaEnabled)
                qaCommands.push({
                    tick: before,
                    after: w.t,
                    receivedTick: row.receivedTick,
                    receivedWall: row.receivedWall,
                    authorityCommitWall: commitWall,
                    appliedTick: before + 1,
                    inputSequence: row.serial,
                    serial: ++qaSeq,
                    command: c,
                });
        },
        { diagnostic: qaEnabled },
    );
    function boundary(reason) {
        epoch++;
        io.emitFrameBoundary({ type: 'frameBoundary', epoch, reason, tick: w.t });
        lastUsed = publish(w, last);
    }
    const clock = createDeadlineScheduler({
        getIntervalMs: () => STEP,
        pulse: (_, tick) => {
            for (let i = 0; i < tick.due; i++) {
                const a = qaEnabled ? performance.now() : 0;
                inputs.drain(w.t);
                const committed = commandEvents;
                commandEvents = [];
                w.tick();
                const b = qaEnabled ? performance.now() : 0;
                flush(committed);
                if (qaEnabled) {
                    const c = performance.now();
                    qaBatch.push({
                        tick: w.t,
                        sim: b - a,
                        publish: c - b,
                        due: tick.due,
                        wall: performance.timeOrigin + a,
                    });
                    if (qaBatch.length >= TPS) qaFlush();
                }
            }
        },
    });
    flush();
    return {
        command(c) {
            const before = w.t;
            if (['move', 'roll', 'leap'].includes(c.type)) {
                if (playing) inputs.enqueue(c, before, qaEnabled ? performance.timeOrigin + performance.now() : null);
                return;
            }
            try {
                if (c.type === 'pause') {
                    playing = false;
                    clock.stop();
                    inputs.clear();
                    w.input = { x: 0, y: 0 };
                    return;
                }
                if (c.type === 'resume') {
                    playing = true;
                    clock.start();
                    return;
                }
                if (c.type === 'restart') {
                    playing = false;
                    clock.stop();
                    inputs.clear();
                    w = new Valley(seed, { form: selectedForm, gallery, reef });
                    boundary('restart');
                    flush();
                    return;
                }
                if (c.type === 'form' && w.phase === 0 && Number.isInteger(c.form) && c.form >= 0 && c.form <= 3) {
                    selectedForm = c.form;
                    w.command(c);
                    boundary('form');
                    flush();
                    return;
                }
                if (c.type === 'skip' && w.phase === 0) {
                    clock.stop();
                    inputs.clear();
                    w.command(c);
                    boundary('skip');
                    flush();
                    if (playing) clock.start();
                }
            } finally {
                if (qaEnabled) {
                    qaCommands.push({ tick: before, after: w.t, serial: ++qaSeq, command: c });
                    if (c.type === 'pause' || c.type === 'restart') qaFlush();
                }
            }
        },
        close() {
            playing = false;
            clock.stop();
            inputs.clear();
            qaFlush();
        },
    };
}
