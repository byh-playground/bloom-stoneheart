import { createDistances } from './activity-kernel.js';
import { finishAuthoredPrelude } from './prequel-lifecycle.js';
import { TPS } from './time.js';

// A fixed world-space radius keeps authority independent of the viewport.
// Keep a wider exit band to avoid thrashing at a camera edge.
const ENTER = 510,
    EXIT = 640,
    ROCK_MARGIN = 245,
    CAPACITY = 4096;
function inFlight(a) {
    return a.air || a.roll || a.rollAngle || a.evade || a.hit || a.wind || a.strike || a.snakeLoss || a.grit;
}
export class ActiveField {
    actors = [];
    minerals = [];
    hot = new Uint8Array(CAPACITY);
    distances = createDistances(CAPACITY);
    awake = new Set();
    pulling = new Set();
    static start(w) {
        if (w.phase !== 0) return;
        w.field = new ActiveField();
        // Begin at the same playable seam with its real loose inventory.
        // The rival must physically draw the relic, just like any other stone.
        const m = w.rockMotion,
            id = w.wedge.id;
        m.x[id] = w.rival.x + 14;
        m.y[id] = w.rival.y;
        m.z[id] = 8;
        w.rival.corePower = 8;
        w.t = Math.ceil((275 * TPS) / 30);
        finishAuthoredPrelude.call(w, w.p);
        w.field.select(w);
    }
    select(w) {
        const { p } = w;
        this.actors.length = 0;
        this.pulling.clear();
        const { owner, claim } = w.rockMotion;
        for (const r of w.rocks) if (owner[r.id] < 0 && claim[r.id] >= 0) this.pulling.add(claim[r.id]);
        for (const a of w.actors) {
            if (!a.life) continue;
            const r = (this.awake.has(a.id) ? EXIT : ENTER) + (a.form === 3 ? a.rigSpan || 0 : 0);
            if (a === p || this.pulling.has(a.id) || inFlight(a) || (a.x - p.x) ** 2 + (a.y - p.y) ** 2 <= r * r) {
                this.actors.push(a);
                this.awake.add(a.id);
            } else this.awake.delete(a.id);
        }
        return this.actors;
    }
    // Never suspend shots, dislodged debris, falling fragments or existing pulls.
    loose(w, reach) {
        const m = w.rockMotion,
            n = w.rocks.length;
        if (n > CAPACITY) throw RangeError('Rock capacity exceeded');
        this.hot.fill(0, 0, n);
        for (const a of this.actors) {
            const radius = Math.max(ROCK_MARGIN, reach(a) + 50) + (a.form === 3 ? a.rigSpan || 0 : 0);
            const d = this.distances.run(m.x, m.y, a.x, a.y, n);
            for (let i = 0; i < n; i++) if (d[i] <= radius * radius) this.hot[i] = 1;
        }
        this.minerals.length = 0;
        for (const r of w.rocks) if (m.owner[r.id] < 0 && this.active(m, r)) this.minerals.push(r);
        return this.minerals;
    }
    active(m, r) {
        const i = r.id;
        return (
            this.hot[i] ||
            m.shot[i] ||
            m.grace[i] ||
            m.claim[i] >= 0 ||
            r.debrisImpact ||
            m.vz[i] !== 0 ||
            Math.abs(m.vx[i]) + Math.abs(m.vy[i]) > 0.15
        );
    }
}
export const activeActors = (w) => w.field?.select(w) ?? w.actors;
export const activeReceivers = (w, reach) => {
    w.field?.loose(w, reach);
    return w.field?.actors ?? w.actors;
};
export const activeMinerals = (w) => w.field?.minerals ?? w.rocks;
