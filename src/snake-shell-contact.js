import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { timeTravel, timeBlend } from './time.js';
import { cylinder, floorSlope } from './snake-contact-solver.js';
import { bankCorrections } from './terrain-bank-contact.js';
export { bankCorrections } from './terrain-bank-contact.js';
const H = DetMath.hypot,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const xyz = (p) => ({ x: p.x, y: p.y, z: p.z }),
    dist = (p, q) => H(p.x - q.x, p.y - q.y, p.z - q.z);
const mix = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
function cap(p, from, r) {
    const d = dist(p, from);
    if (d > r && d > 0) Object.assign(p, mix(from, p, r / d));
}
function add(p, d) {
    p.x += d.x;
    p.y += d.y;
    p.z += d.z;
}
export function makeShellEnvironment(w) {
    const solids = [
        ...w.veins
            .filter((v) => v.state)
            .map((v) => ({ x: v.x, y: v.y, size: v.size, base: v.base ?? 0, top: v.height })),
        ...w.barriers
            .filter((v) => !v.broken)
            .map((v) => ({ x: v.x, y: v.y, size: v.r, base: 0, top: v.r * (v.kind ? 0.52 : 0.68) + 4 })),
    ];
    return { w, solids };
}
// The actual center, rather than an unrendered angular target, is the contact
// transaction. Parent-relative distance is bounded and may only reduce a
// previously inherited long attachment offset. No serial/parent switch.
export function resolveShellContact(env, prior, target, parent, priorParent, r, parentRadius, span) {
    const { w, solids } = env,
        limit = timeTravel(11.8),
        reach = Math.max(span, parentRadius + r * 0.45) + 2,
        bond = Math.max(reach, dist(prior, priorParent) - 0.02),
        near = solids.filter(
            (v) =>
                H(prior.x - v.x, prior.y - v.y) < v.size + r + limit + 1 &&
                prior.z + limit >= v.base - r &&
                prior.z - limit <= v.top + r,
        );
    function corrections(p) {
        const out = [];
        for (const v of near) {
            const d = cylinder(p, v, r);
            if (d) out.push(d);
        }
        const f = w.groundSupportAt(p.x, p.y, p.z - r + 0.03);
        if (f.kind !== 'slab') {
            const slope = floorSlope(w, f),
                norm = H(1, slope),
                gap = (p.z - f.z) / norm - r;
            const bank = bankCorrections(w, p, r);
            if (bank.length) out.push(...bank);
            if (gap < -0.0001 && (f.kind !== 'bank' || !bank.length))
                out.push({ x: 0, y: (slope * gap) / norm, z: -gap / norm + 0.0005 });
        } else out.push(...bankCorrections(w, p, r));
        return out;
    }
    const depth = (p) => corrections(p).reduce((m, d) => Math.max(m, H(d.x, d.y, d.z)), 0);
    const before = depth(prior),
        prevReach = dist(prior, priorParent);
    function evaluate(p) {
        const length = dist(p, prior),
            link = dist(p, parent),
            end = depth(p);
        let peak = end;
        for (const t of [0.2, 0.4, 0.6, 0.8]) peak = Math.max(peak, depth(mix(prior, p, t)));
        const error = Math.max(0, peak - before),
            bondError = Math.max(0, link - bond),
            score = error * 1e9 + end * 1e6 + bondError * 1e8 + dist(p, target) * 0.1 + length * 0.002;
        return { p, score, end, peak, bondError, length, link };
    }
    const desired = xyz(target);
    cap(desired, prior, limit);
    let best = evaluate(desired);
    const accepted = (q) =>
        q.end < 0.015 &&
        q.peak <= Math.max(before + 0.001, 0.015) &&
        q.bondError < 0.01 &&
        q.length <= limit + 0.000001;
    if (accepted(best)) return best.p;
    const carry = {
        x: prior.x + parent.x - priorParent.x,
        y: prior.y + parent.y - priorParent.y,
        z: prior.z + parent.z - priorParent.z,
    };
    // Generate bounded legal local alternatives from the current real center,
    // intended socket and same parent's transported center. No global search.
    const seeds = [desired, carry, prior, mix(prior, desired, 0.5), mix(carry, desired, 0.5)];
    for (const seed of seeds) {
        const p = xyz(seed);
        for (let k = 0; k < 10; k++) {
            for (const d of corrections(p)) add(p, d);
            cap(p, parent, bond);
            cap(p, prior, limit);
        }
        const q = evaluate(p);
        if (q.score < best.score) best = q;
        if (accepted(q) && dist(q.p, target) < 0.03) break;
    }
    // If the old contact was already bad, prefer an actual monotone recovery.
    // This is not a fabricated contact or teleport: inability to satisfy all
    // constraints remains visible in the resulting physical audit.
    const hold = evaluate(xyz(prior));
    if (hold.score < best.score) best = hold;
    return best.p;
}
