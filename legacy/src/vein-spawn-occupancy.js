import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint, rockOwner } from './rock-motion-columns.js';
import { FORM, snakeSegmentFor, articulatedGeometryScale } from './rig.js';
import { actualLegContactLinks } from './articulated-link-geometry.js';
/* Spawn occupancy uses the exact current finite cylinder and actual owned
 * body centers. Ordinary root proximity remains a separate ecology rule.
 * No actor is moved, and no randomness is consumed by this check. */
const H = DetMath.hypot;
export function pointCylinderDistance(p, v) {
    const h = H(p.x - v.x, p.y - v.y) - v.size,
        z = Math.max(v.base - p.z, p.z - v.top);
    return H(Math.max(0, h), Math.max(0, z));
}
const outside = (p, r, v) =>
    Math.abs(p.x - v.x) > v.size + r || Math.abs(p.y - v.y) > v.size + r || p.z + r < v.base || p.z - r > v.top;
export function sphereOccupiesCylinder(p, r, v) {
    return !outside(p, r, v) && pointCylinderDistance(p, v) < r - 1e-6;
}
// Distance to a closed convex cylinder along a segment is convex. A bounded
// minimizer handles actual long articulated links, not just actor center or
// midpoint. The interval length gives a conservative numerical error bound.
export function linkOccupiesCylinder(a, b, r, v) {
    if (
        Math.min(a.x, b.x) > v.x + v.size + r ||
        Math.max(a.x, b.x) < v.x - v.size - r ||
        Math.min(a.y, b.y) > v.y + v.size + r ||
        Math.max(a.y, b.y) < v.y - v.size - r ||
        Math.min(a.z, b.z) > v.top + r ||
        Math.max(a.z, b.z) < v.base - r
    )
        return false;
    const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z,
        L = H(dx, dy, dz),
        at = (t) => pointCylinderDistance({ x: a.x + dx * t, y: a.y + dy * t, z: a.z + dz * t }, v);
    if (at(0) < r - 1e-6 || at(1) < r - 1e-6) return true;
    let lo = 0,
        hi = 1;
    for (let i = 0; i < 48 && L * (hi - lo) > 1e-7; i++) {
        const x = (2 * lo + hi) / 3,
            y = (lo + 2 * hi) / 3,
            fx = at(x),
            fy = at(y);
        if (Math.min(fx, fy) < r - 1e-6) return true;
        if (fx <= fy) hi = y;
        else lo = x;
    }
    return at((lo + hi) / 2) - (L * (hi - lo)) / 2 < r - 1e-6;
}
export function actualVeinSpawnOccupied(w, x, y, size, vein, heartPose, coreRadius, scale) {
    const v = { x, y, size, base: vein.base ?? 0, top: vein.height };
    if (!Number.isFinite(v.base + v.top) || v.top < v.base) return true;
    for (const a of w.actors) {
        if (!a.life) continue;
        const heart = heartPose(a),
            heartR = coreRadius(a);
        if (sphereOccupiesCylinder(heart, heartR, v)) return true;
        // Only actual serials owned by this actor count. No proposed sockets,
        // inventory cap, legacy root envelope, or guessed distant body extent.
        let prior = { p: heart, r: heartR };
        for (let j = 0; j < a.ids.length; j++) {
            const id = a.ids[j],
                p = w.rocks[id],
                primary = a.form === FORM.SNAKE && snakeSegmentFor(a, j) === j;
            if (!p || rockOwner(w, p) !== a.id) {
                if (primary) prior = null;
                continue;
            }
            const r = w.ownedPartRadius(a, id, j),
                point = rockPoint(w, p);
            if (sphereOccupiesCylinder(point, r, v)) return true;
            // The actual primary chain uses the same linked-envelope radius as
            // the existing coupled contact solver, min(endpoint radius)*.65.
            if (primary) {
                if (prior && linkOccupiesCylinder(prior.p, point, Math.min(prior.r, r) * 0.65, v)) return true;
                prior = { p: point, r };
            } else if (a.form !== FORM.SNAKE) {
                for (const link of actualLegContactLinks(
                    p,
                    a.form === 1 || a.form === 2 ? articulatedGeometryScale(a) : scale(a.ids.length),
                    w.rockMotion,
                ))
                    if (linkOccupiesCylinder(link.a, link.b, link.r, v)) return true;
            }
        }
    }
    return false;
}
