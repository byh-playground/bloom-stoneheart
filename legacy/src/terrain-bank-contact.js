import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { polyBankContacts, polyBankSweep, polyBankRows } from './terrain-bank-polyline.js';
import { faultBoundsAtY, faultAt } from './fault-site.js';
const H = DetMath.hypot;
// Shared finite bank side/top corner. The same physical signed distance and
// outward correction apply to any actual sphere; left/right identity survives
// for monotone contact validation. This is the pre-existing shell geometry.
export function bankContacts(site, p, r, knownRows = undefined) {
    if (site?.id === 1) return polyBankContacts(site, p, r, knownRows);
    if (!site || p.y < site.y0 || p.y > site.y1) return [];
    const a = faultBoundsAtY(site, p.y),
        b = faultBoundsAtY(site, p.y + 0.1),
        c = faultBoundsAtY(site, p.y - 0.1),
        out = [];
    for (const side of ['left', 'right']) {
        const slope = (b[side] - c[side]) / 0.2,
            m = H(1, slope),
            sign = side === 'left' ? 1 : -1,
            h = (sign * (p.x - a[side])) / m,
            z = p.z,
            u = Math.max(0, h),
            v = Math.max(0, z),
            sd = H(u, v) + Math.min(Math.max(h, z), 0);
        if (sd >= r - 0.0001) continue;
        const d = r - sd + 0.0005,
            L = H(u, v) || 1;
        const delta =
            u || v
                ? { x: (sign * u * d) / (m * L), y: (-sign * slope * u * d) / (m * L), z: (v * d) / L }
                : h >= z
                  ? { x: (sign * d) / m, y: (-sign * slope * d) / m, z: 0 }
                  : { x: 0, y: 0, z: d };
        out.push({ side, depth: r - sd, delta });
    }
    return out;
}
export function bankCorrections(w, p, r) {
    const site = w.faultSites ? faultAt(w, p.x, p.y, Math.max(100, r + 35)) : w.fault;
    return bankContacts(site, p, r).map((q) => q.delta);
}
// Only actual gallery-local particles whose bounded motion could touch a
// finite bank side need the narrow phase. Piecewise-linear extrema include
// every authored section knot in the range, not just the end samples.
export function galleryBankSite(w, p, r, budget) {
    if (!w.reef || p.z - r > budget + 0.01) return null;
    const site = faultAt(w, p.x, p.y, Math.max(100, r + budget + 35));
    if (site?.id !== 1 || p.y + budget < site.y0 || p.y - budget > site.y1) return null;
    // Exact signed distance is 1-Lipschitz. For a center already in the
    // site's y range, clearance greater than the entire movement envelope
    // safely excludes every finite polyline segment and corner.
    if (p.y >= site.y0 && p.y <= site.y1 && polyBankRows(site, p).every((q) => q.sd > r + budget + 0.1)) return null;
    return site;
}
export function bankSweepContacts(site, a, b, r, knownStart = undefined, knownEnd = undefined) {
    return site?.id === 1 ? polyBankSweep(site, a, b, r, knownStart, knownEnd) : [];
}
