import { W, H } from './world-display-shared.js';
import { faultAt } from './fault-site.js';
const insideEpsilon = 1e-5,
    sweepEpsilon = 1e-6;
const barrierActive = (b, z) => !b.broken && z <= b.r * (b.kind ? 0.52 : 0.68) + 5;
const veinActive = (v, z) => v.state && z < v.height;
const gap = (p, o, r) => Math.hypot(p.x - o.x, p.y - o.y) - o.size - r;
function activeCircles(w, z) {
    const out = [];
    for (const b of w.barriers) if (barrierActive(b, z)) out.push({ x: b.x, y: b.y, size: b.r });
    for (const v of w.veins) if (veinActive(v, z)) out.push({ x: v.x, y: v.y, size: v.size });
    return out;
}
// Existing center occupancy rules, not a new collider or a new terrain surface.
export function bareCoreCirclesClear(w, p, r) {
    return (
        !w.barriers.some((b) => barrierActive(b, p.z) && Math.hypot(p.x - b.x, p.y - b.y) < b.r + r - insideEpsilon) &&
        !w.veins.some((v) => veinActive(v, p.z) && Math.hypot(p.x - v.x, p.y - v.y) < v.size + r - insideEpsilon)
    );
}
function minSegmentGap(from, to, o, r) {
    const dx = to.x - from.x,
        dy = to.y - from.y,
        l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((o.x - from.x) * dx + (o.y - from.y) * dy) / l)) : 0;
    return gap({ x: from.x + dx * t, y: from.y + dy * t }, o, r);
}
function inDrySurface(w, p, r) {
    return (
        p.x >= 1060 + r &&
        p.x <= W - 32 - r &&
        p.y >= 24 + r &&
        p.y <= H - 24 - r &&
        p.z >= 0 &&
        !faultAt(w, p.x, p.y, r + 2)
    );
}
// Only recover an already invalid *actual* ordinary bare core on the dry
// surface. The authored/wet/air/rolling and valid-body paths keep their rules.
export function prepareBareCoreRecovery(w, a, out, r) {
    if (
        !out ||
        w.phase !== 1 ||
        w.actors[a.id] !== a ||
        !a.life ||
        a.ids.length ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        a.evade ||
        a.recover ||
        a.hit ||
        a.faultMotion ||
        a.waterborne
    )
        return null;
    const from = { x: a.prevX, y: out.priorY, z: out.priorZ };
    if (!inDrySurface(w, from, r) || bareCoreCirclesClear(w, from, r)) return null;
    const requested = out.requestedStep,
        budget = Math.hypot(requested.x, requested.y);
    const rows = activeCircles(w, a.z),
        oldRows = activeCircles(w, from.z);
    // A real vertical activation/deactivation is a distinct collision problem,
    // never use inherited horizontal recovery to authorize that transition.
    if (
        rows.length !== oldRows.length ||
        rows.some((o, i) => o.x !== oldRows[i].x || o.y !== oldRows[i].y || o.size !== oldRows[i].size)
    )
        return null;
    return { from, z: a.z, r, rows, requested, budget, mx: out.mx, my: out.my };
}
export function bareCoreRecoveryLegal(w, c, to) {
    if (!c || to.z !== c.z || !inDrySurface(w, to, c.r)) return false;
    const { from, r, rows, budget, mx, my } = c,
        dx = to.x - from.x,
        dy = to.y - from.y;
    if (Math.hypot(dx, dy) > budget + 1e-8 || dx * mx + dy * my <= 0) return false;
    const live = activeCircles(w, to.z);
    if (
        live.length !== rows.length ||
        live.some((o, i) => o.x !== rows[i].x || o.y !== rows[i].y || o.size !== rows[i].size)
    )
        return false;
    let improved = false;
    for (const o of rows) {
        const old = gap(from, o, r),
            end = gap(to, o, r),
            min = minSegmentGap(from, to, o, r);
        if (min < Math.min(0, old) - sweepEpsilon) return false;
        if (old < -insideEpsilon && end > old + sweepEpsilon) improved = true;
    }
    return improved;
}
// Ordered input-derived proposals only. A contact tangent uses the component
// of that very requested displacement, never full-speed arbitrary redirection.
export function chooseBareCoreRecovery(w, c, accept) {
    const { from, z, requested, rows, r } = c;
    const moves = [requested];
    for (const o of rows) {
        if (gap(from, o, r) > insideEpsilon) continue;
        const dx = from.x - o.x,
            dy = from.y - o.y,
            l = Math.hypot(dx, dy);
        if (!l) continue;
        const nx = dx / l,
            ny = dy / l,
            k = requested.x * nx + requested.y * ny;
        moves.push({ x: requested.x - nx * k, y: requested.y - ny * k });
    }
    for (const m of moves) {
        const p = { x: from.x + m.x, y: from.y + m.y, z };
        if (bareCoreRecoveryLegal(w, c, p) && accept(p)) return p;
    }
    return null;
}
