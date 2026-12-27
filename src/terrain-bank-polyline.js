import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { faultBoundsAtY } from './fault-site.js';
const H = DetMath.hypot,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
    dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
    sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
    at = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }),
    norm = (p) => H(p.x, p.y, p.z),
    cache = new WeakMap();
function sides(site) {
    let v = cache.get(site);
    if (v) return v;
    const sections = site.sections ?? [
        { y: site.y0, x: (site.x0 + site.x1) / 2, half: (site.x1 - site.x0) / 2 },
        { y: site.y1, x: (site.x0 + site.x1) / 2, half: (site.x1 - site.x0) / 2 },
    ];
    v = {};
    for (const side of ['left', 'right']) {
        const sign = side === 'left' ? 1 : -1;
        v[side] = sections.slice(1).map((b, i) => {
            const a = sections[i],
                p = { x: a.x - sign * a.half, y: a.y, z: 0 },
                q = { x: b.x - sign * b.half, y: b.y, z: 0 },
                e = sub(q, p),
                len = norm(e);
            return { p, q, e, L: dot(e, e), nx: (sign * e.y) / len, ny: (-sign * e.x) / len };
        });
    }
    cache.set(site, v);
    return v;
}
// Exact signed distance to the piecewise finite vertical bank side/top corner.
export function polyBankRows(site, p, depthOnly = false) {
    if (!site || p.y < site.y0 || p.y > site.y1) return [];
    const px = p.x,
        py = p.y,
        z = p.z,
        bounds = faultBoundsAtY(site, py),
        edges = sides(site),
        out = [];
    for (const side of ['left', 'right']) {
        const sign = side === 'left' ? 1 : -1,
            inside = sign * (px - bounds[side]) >= 0;
        let nearest,
            ndx,
            ndy,
            d2 = Infinity;
        for (const s of edges[side]) {
            const u = clamp(((px - s.p.x) * s.e.x + (py - s.p.y) * s.e.y) / s.L, 0, 1),
                x = s.p.x + s.e.x * u,
                y = s.p.y + s.e.y * u,
                dx = px - x,
                dy = py - y,
                D = dx * dx + dy * dy;
            if (D < d2) {
                d2 = D;
                nearest = s;
                ndx = dx;
                ndy = dy;
            }
        }
        const d = Math.sqrt(d2),
            h = inside ? d : -d,
            u = Math.max(0, h),
            v = Math.max(0, z),
            uv = H(u, v),
            sd = uv + Math.min(Math.max(h, z), 0);
        if (depthOnly) {
            out.push({ side, sd });
            continue;
        }
        const nx = d > 1e-8 ? ((inside ? 1 : -1) * ndx) / d : nearest.nx,
            ny = d > 1e-8 ? ((inside ? 1 : -1) * ndy) / d : nearest.ny,
            L = uv || 1;
        const normal =
            u || v
                ? { x: (nx * u) / L, y: (ny * u) / L, z: v / L }
                : h >= z
                  ? { x: nx, y: ny, z: 0 }
                  : { x: 0, y: 0, z: 1 };
        out.push({ side, sd, normal });
    }
    return out;
}
export function polyBankContacts(site, p, r, knownRows = undefined) {
    return (knownRows === undefined ? polyBankRows(site, p) : knownRows)
        .filter((q) => q.sd < r - 0.0001)
        .map((q) => {
            const depth = r - q.sd,
                d = depth + 0.0005;
            return { side: q.side, depth, delta: { x: q.normal.x * d, y: q.normal.y * d, z: q.normal.z * d } };
        });
}
// Given a moving segment and a finite edge, minimize point-to-segment squared
// distance exactly on each interval where the edge projection is interior or
// clamped to either endpoint. This includes closest points at contour knots.
function closestTimes(a, b, edge) {
    const d = sub(b, a),
        e = edge.e,
        c = sub(a, edge.p),
        u0 = dot(c, e) / edge.L,
        ud = dot(d, e) / edge.L,
        breaks = [0, 1];
    if (Math.abs(ud) > 1e-12) for (const t of [-u0 / ud, (1 - u0) / ud]) if (t > 0 && t < 1) breaks.push(t);
    breaks.sort((a, b) => a - b);
    const out = [];
    for (let i = 1; i < breaks.length; i++) {
        const lo = breaks[i - 1],
            hi = breaks[i],
            u = u0 + (ud * (lo + hi)) / 2,
            base = u <= 0 ? c : u >= 1 ? sub(a, edge.q) : { x: c.x - e.x * u0, y: c.y - e.y * u0, z: c.z },
            dir = u <= 0 || u >= 1 ? d : { x: d.x - e.x * ud, y: d.y - e.y * ud, z: d.z };
        out.push(clamp(-dot(base, dir) / (dot(dir, dir) || 1), lo, hi));
    }
    return out;
}
function horizontalIntersection(a, b, s) {
    const dx = b.x - a.x,
        dy = b.y - a.y,
        cx = s.p.x - a.x,
        cy = s.p.y - a.y,
        den = dx * s.e.y - dy * s.e.x;
    if (Math.abs(den) < 1e-12) return null;
    const t = (cx * s.e.y - cy * s.e.x) / den,
        u = (cx * dy - cy * dx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
// Exact closest candidates on each piecewise edge; split at the bank top,
// and at horizontal solid crossings. For inside-trench paths the unsigned
// distance has an exact minimum among these candidates. Crossing intervals
// are also sampled to expose signed penetration inside a bank wedge.
export function polyBankSweep(site, a, b, r, knownStart = undefined, knownEnd = undefined) {
    if (!site || norm(sub(b, a)) < 1e-8) return polyBankContacts(site, a, r, knownStart).map((q) => ({ ...q, t: 0 }));
    const L = norm(sub(b, a)),
        start = knownStart === undefined ? polyBankRows(site, a) : knownStart,
        end = knownEnd === undefined ? polyBankRows(site, b) : knownEnd,
        possible = ['left', 'right'].filter((side) => {
            const x = start.find((q) => q.side === side),
                y = end.find((q) => q.side === side);
            return !x || !y || (x.sd + y.sd - L) / 2 < r - 0.0001;
        });
    if (!possible.length) return [];
    const cuts = [0, 1];
    for (const y of [site.y0, site.y1]) {
        const t = (y - a.y) / (b.y - a.y);
        if (t > 0 && t < 1) cuts.push(t);
    }
    const zt = -a.z / (b.z - a.z);
    if (zt > 0 && zt < 1) cuts.push(zt);
    for (const side of possible)
        for (const e of sides(site)[side]) {
            const t = horizontalIntersection(a, b, e);
            if (t !== null) cuts.push(t);
        }
    const bounds = [...cuts].sort((a, b) => a - b),
        times = [...bounds, 0.25, 0.5, 0.75];
    for (let i = 1; i < bounds.length; i++) {
        const lo = bounds[i - 1],
            hi = bounds[i];
        if (hi - lo < 1e-10) continue;
        const mid = (lo + hi) / 2,
            mp = at(a, b, mid);
        times.push(mid);
        if (mp.y < site.y0 || mp.y > site.y1) continue;
        const x = at(a, b, lo),
            y = at(a, b, hi);
        if (mp.z < 0) {
            x.z = 0;
            y.z = 0;
        }
        for (const side of possible)
            for (const e of sides(site)[side]) {
                if (
                    Math.max(x.y, y.y) < Math.min(e.p.y, e.q.y) - r - 1 ||
                    Math.min(x.y, y.y) > Math.max(e.p.y, e.q.y) + r + 1
                )
                    continue;
                for (const u of closestTimes(x, y, e)) times.push(lo + (hi - lo) * u);
            }
    }
    const best = {};
    for (const t of times) {
        const p = at(a, b, t);
        for (const q of polyBankContacts(site, p, r))
            if (possible.includes(q.side) && (!best[q.side] || q.depth > best[q.side].depth))
                best[q.side] = { ...q, t };
    }
    return Object.values(best);
}
