// The index only rejects impossible AABB candidates. The canonical geometry
// filter and original solid ordinal continue to determine every contact.
const CELL = 128;
const GUARD = 1e-7;

export class SolidOrdinalIndex {
    static #validCoordinate(n) {
        return Number.isFinite(n) && Math.abs(n) <= 1e6;
    }
    static #lower(x, r) {
        return Math.floor((x - r - GUARD) / CELL);
    }
    static #upper(x, r) {
        return Math.floor((x + r + GUARD) / CELL);
    }
    static #bounds(solids) {
        let x0 = Infinity,
            y0 = Infinity,
            x1 = -Infinity,
            y1 = -Infinity;
        for (const v of solids) {
            if (
                !SolidOrdinalIndex.#validCoordinate(v.x) ||
                !SolidOrdinalIndex.#validCoordinate(v.y) ||
                !SolidOrdinalIndex.#validCoordinate(v.size) ||
                v.size < 0
            )
                return null;
            x0 = Math.min(x0, SolidOrdinalIndex.#lower(v.x, v.size));
            y0 = Math.min(y0, SolidOrdinalIndex.#lower(v.y, v.size));
            x1 = Math.max(x1, SolidOrdinalIndex.#upper(v.x, v.size));
            y1 = Math.max(y1, SolidOrdinalIndex.#upper(v.y, v.size));
        }
        const width = x1 - x0 + 1,
            height = y1 - y0 + 1;
        // Unusual external geometry falls back to the exact original scan.
        // This is an allocation guard, not a limit on any collision candidate.
        if (!Number.isSafeInteger(width * height) || width < 1 || height < 1 || width * height > 4096) return null;
        return { x0, y0, x1, y1, width, height };
    }
    static #visitCells(v, box, visit) {
        const x0 = SolidOrdinalIndex.#lower(v.x, v.size) - box.x0,
            x1 = SolidOrdinalIndex.#upper(v.x, v.size) - box.x0;
        const y0 = SolidOrdinalIndex.#lower(v.y, v.size) - box.y0,
            y1 = SolidOrdinalIndex.#upper(v.y, v.size) - box.y0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) visit(y * box.width + x);
    }

    #box;
    #offset;
    #rows;
    #merged;
    #seen;
    #generation = 0;
    #length = 0;
    // Synchronous caller consumes this selection before the next query.
    start = 0;
    end = 0;
    ordinals = null;
    constructor(solids) {
        this.#box = SolidOrdinalIndex.#bounds(solids);
        if (!this.#box) return;
        const n = this.#box.width * this.#box.height;
        const offsets = new Uint32Array(n + 1);
        for (const v of solids) SolidOrdinalIndex.#visitCells(v, this.#box, (i) => offsets[i + 1]++);
        for (let i = 1; i <= n; i++) offsets[i] += offsets[i - 1];
        const cursor = offsets.slice(0, n),
            rows = new Uint32Array(offsets[n]);
        for (let i = 0; i < solids.length; i++)
            SolidOrdinalIndex.#visitCells(solids[i], this.#box, (cell) => {
                rows[cursor[cell]++] = i;
            });
        this.#offset = offsets;
        this.#rows = rows;
        this.#merged = new Uint32Array(solids.length);
        this.#seen = new Uint32Array(solids.length);
    }
    select(p, r) {
        const box = this.#box;
        if (
            !box ||
            !SolidOrdinalIndex.#validCoordinate(p.x) ||
            !SolidOrdinalIndex.#validCoordinate(p.y) ||
            !SolidOrdinalIndex.#validCoordinate(r) ||
            r < 0
        )
            return null;
        const x0 = Math.max(box.x0, SolidOrdinalIndex.#lower(p.x, r)) - box.x0,
            x1 = Math.min(box.x1, SolidOrdinalIndex.#upper(p.x, r)) - box.x0,
            y0 = Math.max(box.y0, SolidOrdinalIndex.#lower(p.y, r)) - box.y0,
            y1 = Math.min(box.y1, SolidOrdinalIndex.#upper(p.y, r)) - box.y0;
        if (x0 > x1 || y0 > y1) return this.#range(this.#rows, 0, 0);
        if (x0 === x1 && y0 === y1) {
            const i = y0 * box.width + x0;
            return this.#range(this.#rows, this.#offset[i], this.#offset[i + 1]);
        }
        this.#generation = (this.#generation + 1) >>> 0;
        if (!this.#generation) {
            this.#generation = 1;
            this.#seen.fill(0);
        }
        this.#length = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.#mergeCell(y * box.width + x);
        return this.#range(this.#merged, 0, this.#length);
    }
    #range(ordinals, start, end) {
        this.ordinals = ordinals;
        this.start = start;
        this.end = end;
        return this;
    }
    #mergeCell(cell) {
        for (let j = this.#offset[cell]; j < this.#offset[cell + 1]; j++) {
            const i = this.#rows[j];
            if (this.#seen[i] === this.#generation) continue;
            this.#seen[i] = this.#generation;
            let k = this.#length++;
            while (k && this.#merged[k - 1] > i) {
                this.#merged[k] = this.#merged[k - 1];
                k--;
            }
            this.#merged[k] = i;
        }
    }
}
