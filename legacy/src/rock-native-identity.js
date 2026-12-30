// A real rock belongs to the exact live registry and generation; detached or
// stale same-ID proposals retain their own ordinary object fields.
export function nativeRock(w, r) {
    return !!(w?.rockMotion && r && w.rocks?.[r.id] === r && w.rockMotion.generation[r.id] === r.generation);
}
