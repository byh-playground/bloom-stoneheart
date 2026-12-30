import { SIZE, publish } from './frame.js';

// The authoritative world owns event order; transport consumes each list once.
export function drainEvents(w) {
    const e = w.events;
    w.events = [];
    return e;
}

// Own the previous/current packed publication pair, also when the transport
// cannot accept a frame. A session boundary rebases the previous state first.
export class RuntimeFrames {
    constructor(io, w) {
        this.io = io;
        this.last = new Uint8Array(SIZE);
        this.now = new Uint8Array(SIZE);
        this.lastUsed = publish(w, this.last);
        this.epoch = 0;
    }

    flush(w, commandEvents = []) {
        const nowUsed = publish(w, this.now);
        this.io.publish((b) => {
            b.set(this.last.subarray(0, this.lastUsed), 0);
            b.set(this.now.subarray(0, nowUsed), SIZE);
        });
        [this.last, this.now] = [this.now, this.last];
        this.lastUsed = nowUsed;
        for (const e of commandEvents) this.io.emit(e);
        for (const e of drainEvents(w)) this.io.emit(e);
    }

    boundary(w, reason) {
        this.epoch++;
        this.io.emitFrameBoundary({ type: 'frameBoundary', epoch: this.epoch, reason, tick: w.t });
        this.lastUsed = publish(w, this.last);
    }
}
