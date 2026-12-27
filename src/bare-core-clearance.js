import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { W, H, coreRadius } from './world-display-shared.js';
import { faultAt } from './fault-site.js';
import { referenceTick } from './time.js';
import { barrierPartSweep } from './biped-barrier-contact.js';
import { sweepActorPart } from './actor-contact.js';
const insideEpsilon = 1e-5,
    sweepEpsilon = 1e-6;
// Native corridor width is shared with ordinary world motion.
export function tunnelWidth(x) {
    return 100 + Math.max(0, x - 800) * 0.45;
}
function worldBounded(p, r) {
    return (
        p.x >= 32 + r - insideEpsilon &&
        p.x <= W - 32 - r + insideEpsilon &&
        p.y >= 24 + r - insideEpsilon &&
        p.y <= H - 24 - r + insideEpsilon
    );
}
const tunnelGap = (p, r) => tunnelWidth(p.x) - Math.abs(p.y - 1200) - r;
// The finite corridor is piecewise linear. Each half-plane on a single
// piece is convex, so endpoints and actual kink/mouth intersections certify
// the whole linear center/radius chord, without arbitrary samples.
export function bareCoreBoundaryChordClear(from, to, r) {
    if (!worldBounded(from, r) || !worldBounded(to, r)) return false;
    for (const p of [from, to]) if (p.x < 1060 && tunnelGap(p, r) < -insideEpsilon) return false;
    const dx = to.x - from.x;
    if (dx)
        for (const x of [800, 1060]) {
            const t = (x - from.x) / dx;
            if (t < 0 || t > 1 || (x === 1060 && Math.min(from.x, to.x) >= 1060)) continue;
            const p = { x, y: from.y + (to.y - from.y) * t };
            if (tunnelGap(p, r) < -insideEpsilon) return false;
        }
    return true;
}
function flatTunnelRecoveryDomain(w, p, r) {
    return (
        p.x >= 32 + r &&
        p.x <= 800 - r &&
        p.y >= 24 + r &&
        p.y <= H - 24 - r &&
        p.z >= 0 &&
        !faultAt(w, p.x, p.y, r + 2)
    );
}
const barrierActive = (b, z) => !b.broken && z <= b.r * (b.kind ? 0.52 : 0.68) + 5;
const veinActive = (v, z) => v.state && z < v.height;
const gap = (p, o, r) => DetMath.hypot(p.x - o.x, p.y - o.y) - o.size - r;
function activeCircles(w, z) {
    const out = [];
    for (const b of w.barriers) if (barrierActive(b, z)) out.push({ x: b.x, y: b.y, size: b.r });
    for (const v of w.veins) if (veinActive(v, z)) out.push({ x: v.x, y: v.y, size: v.size });
    return out;
}
// Existing center occupancy rules, not a new collider or a new terrain surface.
export function bareCoreCirclesClear(w, p, r) {
    return (
        !w.barriers.some(
            (b) => barrierActive(b, p.z) && DetMath.hypot(p.x - b.x, p.y - b.y) < b.r + r - insideEpsilon,
        ) &&
        !w.veins.some((v) => veinActive(v, p.z) && DetMath.hypot(p.x - v.x, p.y - v.y) < v.size + r - insideEpsilon)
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
    const tunnel =
        !out.landed &&
        flatTunnelRecoveryDomain(w, from, r) &&
        flatTunnelRecoveryDomain(w, { ...from, z: a.z }, r) &&
        tunnelGap(from, r) < -insideEpsilon;
    if (!tunnel && (!inDrySurface(w, from, r) || bareCoreCirclesClear(w, from, r))) return null;
    const requested = out.requestedStep,
        budget = DetMath.hypot(requested.x, requested.y);
    const rows = activeCircles(w, a.z),
        oldRows = activeCircles(w, from.z);
    // A real vertical activation/deactivation is a distinct collision problem,
    // never use inherited horizontal recovery to authorize that transition.
    if (
        rows.length !== oldRows.length ||
        rows.some((o, i) => o.x !== oldRows[i].x || o.y !== oldRows[i].y || o.size !== oldRows[i].size)
    )
        return null;
    return { from, z: a.z, r, rows, requested, budget, mx: out.mx, my: out.my, tunnel };
}
// Both true wall half-planes must improve or remain legal. A center
// may not exchange inherited penetration for the opposite wall.
function tunnelWallRecoveryChange(from, to, r) {
    let improved = false;
    for (const side of [-1, 1]) {
        const old = tunnelWidth(from.x) - r - side * (from.y - 1200);
        const end = tunnelWidth(to.x) - r - side * (to.y - 1200);
        if (end < Math.min(0, old) - sweepEpsilon) return -1;
        if (old < -insideEpsilon && end > old + sweepEpsilon) improved = true;
    }
    return +improved;
}
export function bareCoreRecoveryLegal(w, c, to) {
    if (!c || to.z !== c.z || !(c.tunnel ? flatTunnelRecoveryDomain(w, to, c.r) : inDrySurface(w, to, c.r)))
        return false;
    const { from, r, rows, budget, mx, my } = c,
        dx = to.x - from.x,
        dy = to.y - from.y;
    if (DetMath.hypot(dx, dy) > budget + 1e-8 || dx * mx + dy * my <= 0) return false;
    const live = activeCircles(w, to.z);
    if (
        live.length !== rows.length ||
        live.some((o, i) => o.x !== rows[i].x || o.y !== rows[i].y || o.size !== rows[i].size)
    )
        return false;
    const wall = c.tunnel ? tunnelWallRecoveryChange(from, to, r) : 0;
    if (wall < 0) return false;
    let improved = wall > 0;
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
        if (
            gap(from, o, r) > insideEpsilon &&
            !(
                c.tunnel &&
                minSegmentGap(from, { x: from.x + requested.x, y: from.y + requested.y }, o, r) < -sweepEpsilon
            )
        )
            continue;
        const dx = from.x - o.x,
            dy = from.y - o.y,
            l = DetMath.hypot(dx, dy);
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

export function staticLeapTrajectory(w, a, power, { leapSpeed, leapRise, stepBodyMotion }) {
    const model = { corePower: power, ids: [], mass: 0 },
        speed = leapSpeed(model),
        q = {
            x: a.x,
            y: a.y,
            z: a.z,
            vx: a.fx * speed,
            vy: a.fy * speed,
            vz: leapRise(model),
            air: 1,
            corePower: power,
            ids: [],
            mass: 0,
        };
    let ticks = 0;
    while (q.air && referenceTick(ticks) < 180) {
        const prior = { x: q.x, y: q.y };
        stepBodyMotion(q, w);
        w.constrain(q, coreRadius(model));
        w.faultRecheck(q, q.prevX, q.prevY);
        ticks++;
        if (
            w.phase === 1 &&
            (!bareCoreCirclesClear(w, q, coreRadius(model)) || !bareCoreBoundaryChordClear(prior, q, coreRadius(model)))
        )
            return { q, model, ticks, valid: false };
    }
    return { q, model, ticks, valid: w.phase !== 1 || !q.air };
}
export function invalidLeapForecast(a) {
    return { x: a.x, y: a.y, z: a.z, supportId: a.groundId ?? -1, ore: 0, build: 0, ticks: 0, valid: false };
}

// A dynamic obstacle may invalidate a previously valid launch. Preserve
// the prior real XY only when its actual vertical chord remains clear;
// never invent a landing location or horizontal escape.
export function guardBareFlightBoundary(w, a, out, heartPose) {
    if (
        w.phase !== 1 ||
        a.ids.length ||
        (!a.air && !out.landed) ||
        a.roll ||
        a.rollAngle ||
        a.faultMotion ||
        a.waterborne
    )
        return false;
    const prior = { x: a.prevX, y: out.priorY, z: out.priorZ },
        end = { x: prior.x, y: prior.y, z: a.z },
        r = coreRadius(a);
    if (
        bareCoreBoundaryChordClear(prior, a, r) ||
        !bareCoreBoundaryChordClear(prior, end, r) ||
        !bareCoreCirclesClear(w, prior, r) ||
        !bareCoreCirclesClear(w, end, r) ||
        faultAt(w, prior.x, prior.y, r + 2)
    )
        return false;
    const start = heartPose({ ...a, ...prior }),
        target = heartPose({ ...a, ...end });
    if (
        barrierPartSweep(start, target, r, r, w.barriers) ||
        w.veinPartSweep(start, target, r, true) ||
        sweepActorPart(out.bodyContact, -1, start, target, r)
    )
        return false;
    a.x = prior.x;
    a.y = prior.y;
    a.vx = a.vy = 0;
    return true;
}

export function bareCoreRecoveryPath(w, a, recovery, p, bodyContact, heartPose) {
    if (!bareCoreRecoveryLegal(w, recovery, p)) return false;
    const r = recovery.r,
        start = heartPose({ ...a, ...recovery.from }),
        end = heartPose(p);
    return (
        !barrierPartSweep(start, end, r, r, w.barriers) &&
        !w.veinPartSweep(start, end, r, true) &&
        !sweepActorPart(bodyContact, -1, start, end, r)
    );
}
