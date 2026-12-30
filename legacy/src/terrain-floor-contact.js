import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { faultAt, faultBoundsAtY } from './fault-site.js';
const H = DetMath.hypot,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
    dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
    sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
    at = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }),
    norm = (p) => H(p.x, p.y, p.z),
    cache = new WeakMap();
export function profileHeight(s, y) {
    return y <= s.y0 || y >= s.y1
        ? 0
        : y < s.northRampY
          ? (-s.depth * (y - s.y0)) / (s.northRampY - s.y0)
          : y > s.rampY
            ? (-s.depth * (s.y1 - y)) / (s.y1 - s.rampY)
            : -s.depth;
}
function edges(p, q) {
    const e = sub(q, p);
    return { p, q, e, L: dot(e, e) };
}
function strips(s) {
    let out = cache.get(s);
    if (out) return out;
    const ys = [...new Set([s.y0, s.northRampY, s.rampY, s.y1, ...(s.sections ?? []).map((q) => q.y)])].sort(
        (a, b) => a - b,
    );
    out = [];
    for (let i = 1; i < ys.length; i++) {
        const a = ys[i - 1],
            b = ys[i],
            l = faultBoundsAtY(s, a),
            r = faultBoundsAtY(s, b),
            za = profileHeight(s, a),
            zb = profileHeight(s, b),
            slope = (zb - za) / (b - a),
            intercept = za - slope * a,
            p = { x: l.left, y: a, z: za },
            q = { x: l.right, y: a, z: za },
            u = { x: r.left, y: b, z: zb },
            v = { x: r.right, y: b, z: zb };
        out.push({ a, b, l, r, slope, intercept, edges: [edges(p, q), edges(q, v), edges(v, u), edges(u, p)] });
    }
    cache.set(s, out);
    return out;
}
export function galleryFloorSite(w, p, r = 0, budget = 0) {
    if (!w.reef) return null;
    const s = faultAt(w, p.x, p.y, Math.max(100, r + budget + 35));
    return s?.id === 1 ? s : null;
}
function corridor(s, p) {
    const b = faultBoundsAtY(s, clamp(p.y, s.y0, s.y1));
    return p.x >= b.left - 1e-8 && p.x <= b.right + 1e-8;
}
// Actual finite 3D floor trapezoids, with flat bank rays beyond north/south
// ends. Plane projection accepted only inside authored strip; otherwise use
// closest actual finite edge/corner. No infinite ramp extension at crests.
// A flat finite strip's perpendicular projection is globally nearest only
// when a conservative lower bound excludes every other face/edge/ray. Use
// the original full finite search at corners, ramps, knots and ties. This
// proof does not change radius, geometry, signed depth, or tolerance.
function provenFlatRow(s, p, faces) {
    for (const f of faces) {
        if (f.slope !== 0 || p.y <= f.a || p.y >= f.b) continue;
        const y = (p.y + f.slope * (p.z - f.intercept)) / (1 + f.slope * f.slope),
            t = (y - f.a) / (f.b - f.a),
            left = f.l.left + (f.r.left - f.l.left) * t,
            right = f.l.right + (f.r.right - f.l.right) * t;
        if (!(p.x > left && p.x < right)) return null;
        const z = f.slope * y + f.intercept,
            dx = p.x - p.x,
            dy = p.y - y,
            dz = p.z - z,
            d2 = dx * dx + dy * dy + dz * dz,
            margin = Math.max(1, d2) * 64 * Number.EPSILON + 1e-10;
        const lm = (f.r.left - f.l.left) / (f.b - f.a),
            rm = (f.r.right - f.l.right) / (f.b - f.a),
            edge = Math.min(y - f.a, f.b - y, (p.x - left) / H(1, lm), (right - p.x) / H(1, rm));
        if (edge * edge <= margin) return null;
        if (DetMath.pow(p.y - s.y0, 2) <= d2 + margin || DetMath.pow(s.y1 - p.y, 2) <= d2 + margin) return null;
        for (const g of faces) {
            if (g === f) continue;
            const bound = Math.max(0, g.a - p.y, p.y - g.b);
            if (bound * bound <= (g.slope === 0 && g.intercept === f.intercept ? margin : d2 + margin)) return null;
        }
        const d = Math.sqrt(d2),
            inside = p.z >= profileHeight(s, p.y) - 1e-10,
            sign = inside ? 1 : -1,
            normal = d > 1e-9 ? { x: (sign * dx) / d, y: (sign * dy) / d, z: (sign * dz) / d } : { x: 0, y: 0, z: 1 };
        return { sd: sign * d, normal, point: { x: p.x, y, z }, face: f };
    }
    return null;
}
// Allocation-light, same ordered finite geometry queries and strict winner.
// Keep every candidate and arithmetic operation in the original order; only
// construct the winning point/normal. Never approximate the finite surface.
export function finiteFloorRow(s, p) {
    if (!s || !corridor(s, p)) return null;
    const faces = strips(s),
        flat = provenFlatRow(s, p, faces);
    if (flat) return flat;
    let d2 = Infinity,
        bx,
        by,
        bz,
        bdx,
        bdy,
        bdz,
        face = null;
    function offer(x, y, z, f = null) {
        const dx = p.x - x,
            dy = p.y - y,
            dz = p.z - z,
            D = dx * dx + dy * dy + dz * dz;
        if (D < d2) {
            d2 = D;
            bx = x;
            by = y;
            bz = z;
            bdx = dx;
            bdy = dy;
            bdz = dz;
            face = f;
        }
    }
    offer(p.x, Math.min(p.y, s.y0), 0);
    offer(p.x, Math.max(p.y, s.y1), 0);
    for (const f of faces) {
        const dyBound = Math.max(0, f.a - p.y, p.y - f.b);
        if (dyBound * dyBound > d2) continue;
        const y = (p.y + f.slope * (p.z - f.intercept)) / (1 + f.slope * f.slope);
        if (y >= f.a && y <= f.b) {
            const t = (y - f.a) / (f.b - f.a),
                left = f.l.left + (f.r.left - f.l.left) * t,
                right = f.l.right + (f.r.right - f.l.right) * t;
            if (p.x >= left && p.x <= right) offer(p.x, y, f.slope * y + f.intercept, f);
        }
        for (const e of f.edges) {
            const dx = p.x - e.p.x,
                dy = p.y - e.p.y,
                dz = p.z - e.p.z,
                t = clamp((dx * e.e.x + dy * e.e.y + dz * e.e.z) / (e.L || 1), 0, 1);
            offer(e.p.x + (e.q.x - e.p.x) * t, e.p.y + (e.q.y - e.p.y) * t, e.p.z + (e.q.z - e.p.z) * t);
        }
    }
    const d = Math.sqrt(d2),
        inside = p.z >= profileHeight(s, p.y) - 1e-10,
        sign = inside ? 1 : -1,
        normal = d > 1e-9 ? { x: (sign * bdx) / d, y: (sign * bdy) / d, z: (sign * bdz) / d } : { x: 0, y: 0, z: 1 };
    return { sd: sign * d, normal, point: { x: bx, y: by, z: bz }, face };
}
export function finiteFloorContactFromRow(q, r) {
    if (!q || q.sd >= r - 0.0001) return null;
    const depth = r - q.sd,
        d = depth + 0.0005;
    return { depth, delta: { x: q.normal.x * d, y: q.normal.y * d, z: q.normal.z * d } };
}
export function finiteFloorContact(s, p, r) {
    return finiteFloorContactFromRow(finiteFloorRow(s, p), r);
}
function closestTimes(a, b, e) {
    const d = sub(b, a),
        c = sub(a, e.p),
        u0 = dot(c, e.e) / (e.L || 1),
        ud = dot(d, e.e) / (e.L || 1),
        cuts = [0, 1];
    if (Math.abs(ud) > 1e-12) for (const t of [-u0 / ud, (1 - u0) / ud]) if (t > 0 && t < 1) cuts.push(t);
    cuts.sort((a, b) => a - b);
    const out = [];
    for (let i = 1; i < cuts.length; i++) {
        const lo = cuts[i - 1],
            hi = cuts[i],
            u = u0 + (ud * (lo + hi)) / 2,
            base =
                u <= 0 ? c : u >= 1 ? sub(a, e.q) : { x: c.x - e.e.x * u0, y: c.y - e.e.y * u0, z: c.z - e.e.z * u0 },
            dir = u <= 0 || u >= 1 ? d : { x: d.x - e.e.x * ud, y: d.y - e.e.y * ud, z: d.z - e.e.z * ud };
        out.push(clamp(-dot(base, dir) / (dot(dir, dir) || 1), lo, hi));
    }
    return out;
}
// Exact closest approach to finite face/edges across a straight physical
// trajectory, plus profile transition/crossing samples for signed depth.
export function finiteFloorSweep(s, a, b, r, knownA = undefined, knownB = undefined) {
    if (!s) return null;
    const A = knownA === undefined ? finiteFloorRow(s, a) : knownA,
        B = knownB === undefined ? finiteFloorRow(s, b) : knownB,
        L = norm(sub(b, a));
    if (A && B && (A.sd + B.sd - L) / 2 >= r - 0.0001) return null;
    if (
        A?.face &&
        A.face === B?.face &&
        Math.min(A.point.y - A.face.a, A.face.b - A.point.y, B.point.y - B.face.a, B.face.b - B.point.y) > r + L
    ) {
        const q = A.sd <= B.sd ? A : B,
            t = A.sd <= B.sd ? 0 : 1;
        if (q.sd >= r - 0.0001) return null;
        const depth = r - q.sd,
            d = depth + 0.0005;
        return { depth, t, delta: { x: q.normal.x * d, y: q.normal.y * d, z: q.normal.z * d } };
    }
    const times = [0, 0.25, 0.5, 0.75, 1],
        dy = b.y - a.y,
        dx = b.x - a.x,
        dz = b.z - a.z;
    for (const f of strips(s)) {
        if (Math.max(a.y, b.y) < f.a - r - 1 || Math.min(a.y, b.y) > f.b + r + 1) continue;
        for (const y of [f.a, f.b]) if (Math.abs(dy) > 1e-12) times.push((y - a.y) / dy);
        const py0 = (a.y + f.slope * (a.z - f.intercept)) / (1 + f.slope * f.slope),
            pyd = (dy + f.slope * dz) / (1 + f.slope * f.slope);
        if (Math.abs(pyd) > 1e-12) for (const y of [f.a, f.b]) times.push((y - py0) / pyd);
        const denom = dz - f.slope * dy;
        if (Math.abs(denom) > 1e-12) times.push((f.slope * a.y + f.intercept - a.z) / denom);
        for (const e of f.edges) times.push(...closestTimes(a, b, e));
        for (const side of ['left', 'right']) {
            const m = (f.r[side] - f.l[side]) / (f.b - f.a),
                v0 = a.x - f.l[side] - m * (py0 - f.a),
                vd = dx - m * pyd;
            if (Math.abs(vd) > 1e-12) times.push(-v0 / vd);
        }
    }
    const ts = [...new Set(times.filter((t) => t >= 0 && t <= 1))].sort((a, b) => a - b);
    for (let i = 1; i < ts.length; i++) times.push((ts[i - 1] + ts[i]) / 2);
    let best = null;
    for (const t of times)
        if (t >= 0 && t <= 1) {
            const hit = finiteFloorContact(s, at(a, b, t), r);
            if (hit && (!best || hit.depth > best.depth)) best = { ...hit, t };
        }
    return best;
}
// Exact feasible root point on the actual linear ramp plane: tangent dy
// must fit z bounds, horizontal disk and full 3D ball simultaneously.
export function feasibleRampRoot(p, prior, rootOffset, f, rootBudget, maxH, lo, hi) {
    const s = f?.site;
    if (f?.kind !== 'ramp' || s?.id !== 1) return null;
    const south = f.id !== -4,
        slope = south ? s.depth / (s.y1 - s.rampY) : -s.depth / (s.northRampY - s.y0),
        y0 = south ? s.rampY : s.y0,
        y1 = south ? s.y1 : s.northRampY,
        intercept = (south ? -s.depth : 0) - slope * y0,
        g0 = prior.z - (slope * prior.y + intercept + rootOffset),
        A = 1 + slope * slope,
        D = A * rootBudget * rootBudget - g0 * g0;
    if (D < 0) return null;
    const z0 = (lo - prior.z + g0) / slope,
        z1 = (hi - prior.z + g0) / slope,
        lower = Math.max(-maxH, (slope * g0 - Math.sqrt(D)) / A, Math.min(z0, z1), y0 - prior.y),
        upper = Math.min(maxH, (slope * g0 + Math.sqrt(D)) / A, Math.max(z0, z1), y1 - prior.y);
    if (lower > upper + 1e-10) return null;
    const projected = (p.y + slope * (p.z - intercept - rootOffset)) / A,
        dy = clamp(projected - prior.y, lower, upper),
        dz = slope * dy - g0,
        dxLimit = Math.sqrt(Math.max(0, Math.min(rootBudget * rootBudget - dy * dy - dz * dz, maxH * maxH - dy * dy))),
        dx = clamp(p.x - prior.x, -dxLimit, dxLimit);
    return { x: prior.x + dx, y: prior.y + dy, z: prior.z + dz };
}
