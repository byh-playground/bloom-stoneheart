import { headSurfaceHosts } from '../head-look.js';
import { canonicalFaceHost } from '../sculpted-face-look.js';

// One draw's physical surface readout. Its inputs are the currently sampled
// display rows, never an authority snapshot or a previous RAF's mutable rows.
// Existing actor queue/occlusion still decides which callers request a face.
export class ActorFaceReadout {
    #actors;
    #pieces;
    #entries = new Map();

    constructor(actors, pieces) {
        this.#actors = actors;
        this.#pieces = pieces;
    }

    #entry(id) {
        if (this.#entries.has(id)) return this.#entries.get(id);
        const a = this.#actors.findLast((row) => row.id === id);
        if (!a) return undefined;
        const rows = this.#pieces[id] ?? [],
            head = headSurfaceHosts(a, rows);
        const entry = { head, main: canonicalFaceHost(a, rows, head) };
        this.#entries.set(id, entry);
        return entry;
    }

    headHosts = { get: (id) => this.#entry(id)?.head };
    sculptedMain = { get: (id) => this.#entry(id)?.main };
}
