import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { cylinder, cylinderDepth, floorSlope } from './snake-contact-solver.js';
import { bankContacts } from './terrain-bank-contact.js';
import { polyBankRows } from './terrain-bank-polyline.js';
import { faultAt, terrainSites, faultBoundsAtY } from './fault-site.js';
const H = DetMath.hypot;
export const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
export function dryCapsuleQuery(env, a, b, r, D, numeric = false) {
    const w = env.w;
    if (!Number.isFinite(D + r) || r < 0 || w.canMemoInsertionGeometry?.() !== true || w.canMemoFlatRig?.() !== true)
        return null;
    const maxR = r + D * 0.5,
        guard = 1e-8,
        x0 = Math.min(a.x, b.x) - guard,
        x1 = Math.max(a.x, b.x) + guard,
        y0 = Math.min(a.y, b.y) - guard,
        y1 = Math.max(a.y, b.y) + guard,
        z0 = Math.min(a.z, b.z) - guard,
        z1 = Math.max(a.z, b.z) + guard;
    if (!env.solidOnly) {
        const pad = Math.max(100, maxR + 35) + guard;
        // Native groundSupportWorld has no y padding. Both legacy bankContacts
        // and finite polyBankRows return no contacts for any actual center outside
        // the authored [y0,y1], independent of its radius (including recursive
        // inflated bounds). Thus a whole guarded centerline interval outside that
        // actual y range is flat for this query even when faultAt's conservative
        // search padding would select a nearby site. Preserve x padding where
        // actual center y could intersect a site's finite side.
        for (const q of terrainSites(w))
            if (x1 >= q.x0 - pad && x0 <= q.x1 + pad && y1 >= q.y0 && y0 <= q.y1) return null;
    }
    const near = [];
    for (let i = 0; i < env.solids.length; i++) {
        const v = env.solids[i];
        if (
            x1 + maxR < v.x - v.size ||
            x0 - maxR > v.x + v.size ||
            y1 + maxR < v.y - v.size ||
            y0 - maxR > v.y + v.size ||
            z1 + maxR < v.base ||
            z0 - maxR > v.top
        )
            continue;
        near.push({ v, surface: numeric ? i : 'solid:' + i });
    }
    const floorKey = numeric ? env.solids.length : 'floor:0:-1';
    // Reproduce original depth arithmetic and enumeration order. The visitor
    // can stop on the first qualifying bound exactly as original Array.some.
    const query = (p, r, visit) => {
        for (const { v, surface } of near) {
            if (
                Math.abs(p.x - v.x) > v.size + r ||
                Math.abs(p.y - v.y) > v.size + r ||
                p.z - r > v.top ||
                p.z + r < v.base
            )
                continue;
            const depth = cylinderDepth(p, v, r);
            if (depth !== null && visit(surface, depth)) return true;
        }
        if (!env.solidOnly) {
            const gap = (p.z - 0) / H(1, 0) - r;
            if (gap < -0.0001 && visit(floorKey, -gap)) return true;
        }
        return false;
    };
    // A mathematical LOWER bound on the signed cylinder distance over the
    // entire current centerline interval: independently minimize radial XY
    // distance and linear vertical slab distance. The canonical SDF is
    // monotone in both inputs, so this remains conservative even when those
    // minima occur at different t. Expand the numerical bound OUTWARD; this
    // is a pruning margin only, never an altered collision acceptance skin.
    // The dry traversal already owns exact centerline endpoints generated
    // by mix(a,b,t). Carry those immutable points, not an incremental midpoint
    // or a reconstructed/rounded coordinate. All bound arithmetic is unchanged.
    query.canImprove = (p, q, depthAt) => {
        const dx = q.x - p.x,
            dy = q.y - p.y,
            den = dx * dx + dy * dy;
        const margin =
            1e-8 *
            Math.max(1, r, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z), Math.abs(q.x), Math.abs(q.y), Math.abs(q.z));
        for (const { v, surface } of near) {
            const px = p.x - v.x,
                py = p.y - v.y,
                u = den ? Math.max(0, Math.min(1, -(px * dx + py * dy) / den)) : 0;
            const side = H(px + u * dx, py + u * dy) - v.size - margin;
            const mid = v.base + (v.top - v.base) * 0.5,
                z = Math.max(Math.min(p.z, q.z), Math.min(Math.max(p.z, q.z), mid));
            const vertical = Math.max(v.base - z, z - v.top) - margin;
            const lower = H(Math.max(0, side), Math.max(0, vertical)) + Math.min(Math.max(side, vertical), 0) - margin;
            // No actual sampled sphere can write this surface, including the
            // original strict cylinder threshold. If it could write, the existing
            // exact witness must already be STRICTLY deeper than the upper bound.
            if (lower >= r - 0.0001 + margin) continue;
            const old = depthAt(surface);
            if (old === undefined || !(Math.max(0, r - lower) + margin < old)) return true;
        }
        if (!env.solidOnly) {
            const upper = r - Math.min(p.z, q.z) + margin,
                old = depthAt(floorKey);
            if (upper > 0.0001 && (old === undefined || !(Math.max(0, upper) + margin < old))) return true;
        }
        return false;
    };
    return query;
}
// The native full-terrain capsule path still enumerates exactly the same
// solid, bank and floor depth rows at each original sampled coordinate.
// A capsule-local ordered list excludes only impossible inflated cylinder
// queries. No global sphere Map or full solid-list scan at each dyadic node.
// An entire straight centerline lies strictly inside one authored gallery
// basin iff its endpoints and crossings of every piecewise contour knot do.
// This proves both the ground descriptor family and the selected bank site,
// for actual AND recursively inflated queries. Outside paths fall back.
function containedCapsuleCenterline(site, a, b, guard) {
    const contained = (p) => {
        const q = faultBoundsAtY(site, p.y);
        return p.x > q.left + guard && p.x < q.right - guard;
    };
    if (!contained(a) || !contained(b)) return false;
    if (b.y !== a.y)
        for (const knot of site.sections) {
            const t = (knot.y - a.y) / (b.y - a.y);
            if (t > 0 && t < 1 && !contained(mix(a, b, t))) return false;
        }
    return true;
}
function galleryCapsuleRegion(w, a, b, r, D, guard) {
    const sites = terrainSites(w),
        site = sites.find((q) => q.id === 1);
    if (!site || !Object.isFrozen(site) || !site.sections?.every(Object.isFrozen)) return null;
    const x0 = Math.min(a.x, b.x) - guard,
        x1 = Math.max(a.x, b.x) + guard,
        y0 = Math.min(a.y, b.y) - guard,
        y1 = Math.max(a.y, b.y) + guard;
    if (y0 <= site.northRampY || y1 >= site.rampY || x0 <= site.x0 || x1 >= site.x1) return null;
    const pad = Math.max(100, r + D * 0.5 + 35) + guard;
    for (const q of sites) {
        if (q === site) break;
        if (x1 >= q.x0 - pad && x0 <= q.x1 + pad && y1 >= q.y0 - pad && y0 <= q.y1 + pad) return null;
    }
    if (!containedCapsuleCenterline(site, a, b, guard)) return null;
    const zMax = Math.max(a.z, b.z) - r + 0.03 + guard;
    // Supports are live real objects. Any active support that could supply an
    // actual/inflated sample prevents the constant-floor query shortcut; it
    // only suppresses the basin floor row and cannot invalidate its upper bound.
    const noSlab =
        zMax < (site.reef?.height ?? 0) - 0.015 ||
        !w.veins.some(
            (v) =>
                v.support &&
                v.state &&
                zMax >= v.height - 0.015 &&
                x1 >= v.x - v.size &&
                x0 <= v.x + v.size &&
                y1 >= v.y - v.size &&
                y0 <= v.y + v.size,
        );
    const maxR = r + D * 0.5 + guard,
        mid = mix(a, b, 0.5),
        bankClear = polyBankRows(site, mid, true).every((q) => q.sd > maxR + D * 0.5 + guard);
    return { site, noSlab, bankClear };
}
export function nativeTerrainCapsuleQuery(env, a, b, r, D) {
    const w = env.w;
    if (
        env.solidOnly ||
        w.canMemoInsertionGeometry?.() !== true ||
        w.canMemoFlatRig?.() !== true ||
        !(r >= 0 && Number.isFinite(r + D))
    )
        return null;
    const guard =
            1e-8 *
            Math.max(1, Math.abs(a.x), Math.abs(a.y), Math.abs(a.z), Math.abs(b.x), Math.abs(b.y), Math.abs(b.z), r, D),
        maxR = r + D * 0.5 + guard,
        x0 = Math.min(a.x, b.x) - guard,
        x1 = Math.max(a.x, b.x) + guard,
        y0 = Math.min(a.y, b.y) - guard,
        y1 = Math.max(a.y, b.y) + guard,
        z0 = Math.min(a.z, b.z) - guard,
        z1 = Math.max(a.z, b.z) + guard,
        near = [];
    for (let i = 0; i < env.solids.length; i++) {
        const v = env.solids[i];
        if (
            x1 + maxR < v.x - v.size ||
            x0 - maxR > v.x + v.size ||
            y1 + maxR < v.y - v.size ||
            y0 - maxR > v.y + v.size ||
            z1 + maxR < v.base ||
            z0 - maxR > v.top
        )
            continue;
        near.push({ v, key: 'solid:' + i });
    }
    const region = galleryCapsuleRegion(w, a, b, r, D, guard),
        solidBound = region ? dryCapsuleQuery({ ...env, solidOnly: true }, a, b, r, D) : null;
    let lastPoint = null,
        lastSite = null,
        lastRows = null;
    const banks = (p, rad) => {
        if (region?.bankClear) return [];
        const site = region?.site ?? faultAt(w, p.x, p.y, Math.max(100, rad + 35));
        if (site?.id !== 1) return bankContacts(site, p, rad).map((q) => ({ ...q, siteId: site.id ?? 0 }));
        // A recursion node tests its actual sphere then its enlarged bound at
        // the very same center. Signed contour rows depend on center and selected
        // site, not the radius. Keep only this one actual point (no per-query
        // numeric serialization or globally growing cache). Radius selection and
        // actual strict threshold are independently evaluated on both visits.
        if (lastPoint !== p || lastSite !== site) {
            lastPoint = p;
            lastSite = site;
            lastRows = polyBankRows(site, p, true);
        }
        const out = [];
        for (const q of lastRows)
            if (q.sd < rad - 0.0001) out.push({ side: q.side, siteId: site.id, depth: rad - q.sd });
        return out;
    };
    const query = (p, rad, visit) => {
        // The original sphere query always performs this native ground query,
        // including initialization of its support-list cache, before testing
        // whether an emitted depth qualifies. Preserve that side effect even
        // when the first cylinder is sufficient for the visitor.
        const zFrom = p.z - rad + 0.03,
            scan = w.floorQueryScan;
        // If the original native query would initialize the live support cache,
        // perform that exact query before using the proven constant descriptor.
        // Endpoints have maximal zFrom, so pruning later samples cannot skip an
        // initialization that neither endpoint performed.
        const canSkipFloor =
            region?.noSlab &&
            (!scan ||
                zFrom < (region.site.reef?.height ?? 0) - 0.015 ||
                (scan.veins === w.veins && scan.length === w.veins.length));
        const f = canSkipFloor
                ? { z: -region.site.depth, id: -2, kind: 'basin', site: region.site }
                : w.groundSupportAt(p.x, p.y, zFrom),
            bank = banks(p, rad);
        if (visitNativeSolids(near, p, rad, visit)) return true;
        for (const q of bank) if (visit('bank:' + q.siteId + ':' + q.side, q.depth)) return true;
        if (f.kind !== 'slab' && (f.kind !== 'bank' || !bank.length)) {
            const gap = (p.z - f.z) / H(1, floorSlope(w, f)) - rad;
            if (gap < -0.0001 && visit('floor:' + (f.site?.id ?? 0) + ':' + f.id, -gap)) return true;
        }
        return false;
    };
    if (region && solidBound) query.canImprove = nativeCapsuleImprove(region, solidBound, a, b, r, D, guard);
    return query;
}

function nativeCapsuleImprove(region, solidBound, a, b, r, D, guard) {
    // For an inside centerline, each polyline side's nonnegative distance
    // is 1-Lipschitz; combining it with max(0,z) remains 1-Lipschitz in 3D.
    // Midpoint distance minus half interval length is therefore a LOWER
    // bound. Use outward margin and strict dominance to retain exact ties.
    return (t0, t1, out) => {
        if (solidBound.canImprove(t0, t1, (surface) => out.get(surface)?.depth)) return true;
        const p = mix(a, b, (t0 + t1) / 2),
            half = (D * (t1 - t0)) / 2,
            margin = guard * 4;
        if (!region.bankClear)
            for (const q of polyBankRows(region.site, p, true)) {
                const lower = q.sd - half - margin,
                    key = 'bank:' + region.site.id + ':' + q.side,
                    old = out.get(key);
                if (lower >= r - 0.0001 + margin) continue;
                if (!old || !(r - lower + margin < old.depth)) return true;
            }
        const z = Math.min(mix(a, b, t0).z, mix(a, b, t1).z),
            upper = r - (z + region.site.depth) + margin,
            key = 'floor:' + region.site.id + ':-2',
            old = out.get(key);
        if (upper > 0.0001 && (!old || !(Math.max(0, upper) + margin < old.depth))) return true;
        return false;
    };
}

function visitNativeSolids(near, p, rad, visit) {
    for (const { v, key } of near) {
        if (
            Math.abs(p.x - v.x) > v.size + rad ||
            Math.abs(p.y - v.y) > v.size + rad ||
            p.z - rad > v.top ||
            p.z + rad < v.base
        )
            continue;
        const q = cylinder(p, v, rad);
        if (q && visit(key, Math.max(0, H(q.x, q.y, q.z) - 0.0005))) return true;
    }
    return false;
}
