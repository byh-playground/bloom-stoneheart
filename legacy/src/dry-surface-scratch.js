// Native synchronous dry capsule result only. A numeric surface ordinal
// represents one actual solid or the flat floor. No transport/persistent alias.
export class DrySurfaceScratch {
    constructor(count) {
        this.depth = new Float64Array(count);
        this.x = new Float64Array(count);
        this.y = new Float64Array(count);
        this.z = new Float64Array(count);
        this.t = new Float64Array(count);
        this.stamp = new Uint32Array(count);
        this.order = new Int32Array(count);
        this.generation = 0;
        this.length = 0;
        this.busy = false;
    }

    begin() {
        if (this.busy) return false;
        this.busy = true;
        this.length = 0;
        this.generation = (this.generation + 1) >>> 0;
        if (!this.generation) {
            this.stamp.fill(0);
            this.generation = 1;
        }
        return true;
    }

    release() {
        this.busy = false;
    }

    depthAt = i => this.stamp[i] === this.generation ? this.depth[i] : undefined;

    record = (i, depth, p, t) => {
        const first = this.stamp[i] !== this.generation;
        // Strictly deeper only: equal/NaN depth retains the first witness.
        if (!first && !(this.depth[i] < depth)) return;
        if (first) {
            this.order[this.length++] = i;
            this.stamp[i] = this.generation;
        }
        this.depth[i] = depth;
        this.x[i] = p.x;
        this.y[i] = p.y;
        this.z[i] = p.z;
        this.t[i] = t;
    };
}
