import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { varyingSphereOccupiesCylinder } from './authored-flat-transaction.js';
const H = DetMath.hypot;
export function barrierCylinder(b) {
    return { x: b.x, y: b.y, size: b.r, base: 0, top: b.r * (b.kind ? 0.52 : 0.68) + 4 };
}
export function signedBarrierGap(p, r, v) {
    const s = H(p.x - v.x, p.y - v.y) - v.size,
        z = Math.max(v.base - p.z, p.z - v.top);
    return H(Math.max(0, s), Math.max(0, z)) + Math.min(Math.max(s, z), 0) - r;
}
export function barrierPartSweep(from, to, r0, r1, barriers) {
    const dr = r1 - r0,
        L = H(to.x - from.x, to.y - from.y, to.z - from.z) + Math.abs(dr),
        r = Math.max(r0, r1);
    for (const b of barriers) {
        if (b.broken) continue;
        const v = barrierCylinder(b);
        if (
            Math.min(from.x, to.x) > v.x + v.size + r ||
            Math.max(from.x, to.x) < v.x - v.size - r ||
            Math.min(from.y, to.y) > v.y + v.size + r ||
            Math.max(from.y, to.y) < v.y - v.size - r ||
            Math.min(from.z, to.z) > v.top + r ||
            Math.max(from.z, to.z) < v.base - r
        )
            continue;
        const p = (t) => ({
                x: from.x + (to.x - from.x) * t,
                y: from.y + (to.y - from.y) * t,
                z: from.z + (to.z - from.z) * t,
            }),
            gap = (t) => signedBarrierGap(p(t), r0 + dr * t, v),
            start = gap(0),
            floor = Math.min(0, start);
        let t = 0;
        if (start >= -1e-6) {
            if (!varyingSphereOccupiesCylinder(from, to, r0, r1, v)) continue;
        } else {
            // Signed distance to a convex cylinder is convex (support-halfspace maximum).
            // Affine radius preserves convexity. Prove no deeper inherited contact.
            if (!L) continue;
            let lo = 0,
                hi = 1;
            for (let i = 0; i < 48 && L * (hi - lo) > 1e-7; i++) {
                const u = (2 * lo + hi) / 3,
                    w = (lo + 2 * hi) / 3;
                if (gap(u) <= gap(w)) hi = w;
                else lo = u;
            }
            t = (lo + hi) / 2;
            if (Math.min(start, gap(1), gap(t) - (L * (hi - lo)) / 2) >= floor - 1e-6) continue;
        }
        const q = p(t),
            dx = q.x - v.x,
            dy = q.y - v.y,
            l = H(dx, dy) || 1;
        return { kind: 'barrier', t, v, p: q, nx: dx / l, ny: dy / l };
    }
    return null;
}
