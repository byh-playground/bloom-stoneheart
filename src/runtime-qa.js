import { SIMULATION_VERSION } from './simulation-contract.js';
import { TPS } from './time.js';

// These scans and records are diagnostic only; production has no telemetry
// instance and never invokes them.
function rockCounts(w) {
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
    return { extant: w.rocks.length, owned, loose, spent, shot, active };
}
function frameWitness({ last, lastUsed }) {
    let f1 = 2166136261,
        f2 = 0x9e3779b9;
    for (const v of new Uint32Array(last.buffer, last.byteOffset, lastUsed / 4)) {
        f1 = Math.imul(f1 ^ v, 16777619);
        f2 = Math.imul(f2 ^ v, 0x85ebca6b);
    }
    return { bytes: lastUsed, first: f1 >>> 0, second: f2 >>> 0 };
}
function actorWitness(w) {
    return w.actors.map((a) => ({
        id: a.id,
        life: a.life,
        form: a.form,
        n: a.ids.length,
        x: a.x,
        y: a.y,
        z: a.z,
    }));
}

export class RuntimeDiagnostics {
    constructor(io, seed, form, gallery, reef, nearby = false) {
        this.io = io;
        this.init = { seed, form, gallery, reef, nearby, tps: TPS, simulationVersion: SIMULATION_VERSION };
        this.seq = 0;
        this.batch = [];
        this.commands = [];
        this.previousEmitMs = 0;
    }

    recordInput(w, c, row, before, commitWall) {
        this.commands.push({
            tick: before,
            after: w.t,
            receivedTick: row.receivedTick,
            receivedWall: row.receivedWall,
            authorityCommitWall: commitWall,
            appliedTick: before + 1,
            inputSequence: row.serial,
            serial: ++this.seq,
            command: c,
        });
    }

    recordControl(w, c, before, frames) {
        this.commands.push({ tick: before, after: w.t, serial: ++this.seq, command: c });
        if (c.type === 'pause' || c.type === 'restart') this.flush(w, frames);
    }

    sample(w, frames, a, b, due) {
        const c = performance.now();
        this.batch.push({ tick: w.t, sim: b - a, publish: c - b, due, wall: performance.timeOrigin + a });
        if (this.batch.length >= TPS) this.flush(w, frames);
    }

    flush(w, frames) {
        if (!this.batch.length && !this.commands.length) return;
        const qaStart = performance.now(),
            rocks = rockCounts(w),
            witness = frameWitness(frames),
            body = actorWitness(w);
        const qaWorkMs = performance.now() - qaStart,
            emitStart = performance.now();
        this.io.emit({
            type: 'qaPerf',
            tick: w.t,
            serial: ++this.seq,
            samples: this.batch,
            commands: this.commands,
            body,
            rocks,
            veins: w.veins.length,
            witness,
            qaWorkMs,
            previousEmitMs: this.previousEmitMs,
            workerWall: performance.timeOrigin + emitStart,
            init: { ...this.init },
            epoch: frames.epoch,
        });
        this.previousEmitMs = performance.now() - emitStart;
        this.batch = [];
        this.commands = [];
    }
}
