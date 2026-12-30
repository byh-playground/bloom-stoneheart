import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { cylinder, floorSlope } from './snake-contact-solver.js';
import { makeShellEnvironment } from './snake-shell-contact.js';
import { bankContacts } from './terrain-bank-contact.js';
import { polyBankRows } from './terrain-bank-polyline.js';
import { faultAt, terrainSites, FAULT_SITE, GALLERY_SITE, LEGACY_FAULT_SITE } from './fault-site.js';
import { DrySurfaceScratch } from './dry-surface-scratch.js';
import { SolidOrdinalIndex } from './solid-ordinal-index.js';
const H = DetMath.hypot;
export const CONTACT_SKIN = 0.12;
const SKIN = CONTACT_SKIN;
import { mix, dryCapsuleQuery, nativeTerrainCapsuleQuery } from './gallery-capsule-query.js';
// Shared exact sphere/finite cylinder and bank side/top corner geometry.
// A single monotone constraint for an inherited contact; a different surface
// is never allowed to spend the old penetration tolerance.
// One environment per pure pose/attachment solve. Active solid descriptors and
// ground geometry are unchanged until the accepted pose returns to Valley.
// Retain exact old sphere/link computations across alternative stance trials.
const priorCache = new WeakMap();
// A native, synchronous gallery pose transaction may opt in. Its environment
// is fresh, its solid list is a by-value immutable snapshot and its terrain
// descriptors are immutable. No cache follows an actor into another tick.
const linkResults = new WeakMap();
const solidIndices = new WeakMap();
const dryScratchByEnvironment = new WeakMap();
const nativeLinkEnvironment = (w) =>
    w.canMemoInsertionGeometry?.() === true &&
    w.canMemoFlatRig?.() === true &&
    Array.isArray(w.veins) &&
    Array.isArray(w.barriers) &&
    w.veins.filter === Array.prototype.filter &&
    w.barriers.filter === Array.prototype.filter &&
    terrainSites(w).every((site) => site === FAULT_SITE || site === GALLERY_SITE || site === LEGACY_FAULT_SITE);
export function contactEnvironment(w, { memo = false, solidOnly = false, linkMemo = false, solidIndex = false } = {}) {
    const env = makeShellEnvironment(w);
    if (solidOnly) env.solidOnly = true;
    if (memo)
        priorCache.set(env, {
            sphere: new WeakMap(),
            capsule: new WeakMap(),
            samples: new Map(),
            bankDistance: new Map(),
        });
    if (solidIndex && nativeLinkEnvironment(w)) {
        Object.freeze(env.solids);
        for (const v of env.solids) Object.freeze(v);
        solidIndices.set(env, new SolidOrdinalIndex(env.solids));
    }
    if (memo && linkMemo && !solidOnly && nativeLinkEnvironment(w)) {
        Object.freeze(env.solids);
        for (const v of env.solids) Object.freeze(v);
        Object.freeze(env);
        linkResults.set(env, { results: new Map(), priorKeys: new WeakMap() });
    }
    return env;
}
function priorSphere(env, row) {
    const memo = priorCache.get(env)?.sphere;
    if (!memo) return sphereSurfaceDepths(env, row.p, row.r);
    let found = memo.get(row);
    if (found) return found;
    found = sphereSurfaceDepths(env, row.p, row.r);
    memo.set(row, found);
    return found;
}
function priorCapsule(env, row) {
    const memo = priorCache.get(env)?.capsule;
    if (!memo) return capsuleSurfaceDepths(env, row.a, row.b, row.r);
    const link = linkResults.get(env);
    if (link) {
        const key = orderedCapsuleKey(row);
        if (key === null) return capsuleSurfaceDepths(env, row.a, row.b, row.r);
        if (link.priorKeys.get(row) !== key) {
            memo.delete(row);
            link.priorKeys.set(row, key);
        }
    }
    let found = memo.get(row);
    if (found) return found;
    found = capsuleSurfaceDepths(env, row.a, row.b, row.r);
    memo.set(row, found);
    return found;
}
function bankRows(w, p, r) {
    const site = faultAt(w, p.x, p.y, Math.max(100, r + 35));
    return bankContacts(site, p, r).map((q) => ({ ...q, siteId: site.id ?? 0 }));
}
// Exact numerical key; retain signed zero. No approximated coordinate grid or
// radius reduction. Result maps are private read-only within the pure solve.
const numberKey = (n) => (Object.is(n, -0) ? '-0' : String(n));
export function sphereSurfaceDepths(env, p, r) {
    const cache = priorCache.get(env)?.samples;
    if (!cache) return computeSphereSurfaceDepths(env, p, r);
    const key = numberKey(p.x) + '/' + numberKey(p.y) + '/' + numberKey(p.z) + '/' + numberKey(r);
    let result = cache.get(key);
    if (result) return result;
    result = computeSphereSurfaceDepths(env, p, r);
    if (cache.size < 32768) cache.set(key, result);
    return result;
}
// Signed distance to the actual bank contour does not depend on sphere radius.
// The site search still uses the original radius-dependent query pad. Reuse
// the exact same contour rows only inside one native immutable solve.
function bankDepthRows(env, p, r) {
    const cache = priorCache.get(env)?.bankDistance;
    if (!cache) return bankRows(env.w, p, r);
    const site = faultAt(env.w, p.x, p.y, Math.max(100, r + 35));
    if (site?.id !== 1) return bankContacts(site, p, r).map((q) => ({ ...q, siteId: site.id ?? 0 }));
    const key = numberKey(p.x) + '/' + numberKey(p.y) + '/' + numberKey(p.z);
    let entry = cache.get(key);
    if (!entry || entry.site !== site) {
        entry = { site, rows: polyBankRows(site, p, true) };
        if (cache.size < 32768) cache.set(key, entry);
    }
    return entry.rows.filter((q) => q.sd < r - 0.0001).map((q) => ({ side: q.side, siteId: site.id, depth: r - q.sd }));
}
function computeSphereSurfaceDepths(env, p, r) {
    const { w, solids } = env,
        out = new Map();
    const candidates = solidIndices.get(env)?.select(p, r);
    for (let j = candidates?.start ?? 0, n = candidates?.end ?? solids.length; j < n; j++) {
        const i = candidates ? candidates.ordinals[j] : j,
            v = solids[i];
        if (Math.abs(p.x - v.x) > v.size + r || Math.abs(p.y - v.y) > v.size + r || p.z - r > v.top || p.z + r < v.base)
            continue;
        const q = cylinder(p, v, r);
        if (q) out.set('solid:' + i, Math.max(0, H(q.x, q.y, q.z) - 0.0005));
    }
    if (env.solidOnly) return out;
    const f = w.groundSupportAt(p.x, p.y, p.z - r + 0.03),
        bank = bankDepthRows(env, p, r);
    for (let i = 0; i < bank.length; i++) {
        const q = bank[i];
        out.set('bank:' + q.siteId + ':' + q.side, q.depth);
    }
    if (f.kind !== 'slab' && (f.kind !== 'bank' || !bank.length)) {
        const gap = (p.z - f.z) / H(1, floorSlope(w, f)) - r;
        if (gap < -0.0001) out.set('floor:' + (f.site?.id ?? 0) + ':' + f.id, -gap);
    }
    return out;
}
// A new physical part has no inherited penetration allowance. Preserve the
// original ordered last violating witness, independently of the deepest depth.
function newSphereViolation(env, row) {
    let peak = 0,
        maxNew = 0,
        witness = null;
    for (const [surface, depth] of sphereSurfaceDepths(env, row.p, row.r))
        if (depth > SKIN) {
            peak = Math.max(peak, depth);
            maxNew = Math.max(maxNew, depth - SKIN);
            witness = { id: row.id, surface, depth, previous: 0, t: 1, p: row.p };
        }
    return witness && { peak, maxNew, witness };
}
export function validateArticulatedPose(env, prior, proposed, { newRows = false } = {}) {
    let peak = 0,
        existing = 0,
        maxNew = 0,
        witness = null,
        valid = true;
    for (const row of proposed) {
        const old = prior.get(row.id);
        if (!old) {
            const violation = newRows && newSphereViolation(env, row);
            if (violation) {
                valid = false;
                peak = Math.max(peak, violation.peak);
                maxNew = Math.max(maxNew, violation.maxNew);
                witness = violation.witness;
            }
            continue;
        }
        const before = priorSphere(env, old),
            motion = H(row.p.x - old.p.x, row.p.y - old.p.y, row.p.z - old.p.z) + Math.abs(row.r - old.r);
        for (const value of before.values()) existing = Math.max(existing, value);
        const allowance = (surface) => Math.max(SKIN, (before.get(surface) ?? 0) + 1e-6);
        function inspect(t, p, r) {
            for (const [surface, depth] of sphereSurfaceDepths(env, p, r)) {
                const previous = before.get(surface) ?? 0;
                peak = Math.max(peak, depth);
                const excess = depth - allowance(surface);
                if (excess > maxNew) {
                    maxNew = excess;
                    witness = { id: row.id, surface, depth, previous, t, p };
                }
                if (excess > 0) valid = false;
            }
        }
        inspect(1, row.p, row.r);
        if (!valid) continue;
        // A signed-distance sphere swept along a segment is conservatively covered
        // by its midpoint enlarged by the maximum endpoint displacement. Subdivide
        // only uncertain intervals; do not mistake a sparse sample for proof.
        const visit = (a, b) => {
            if (!valid) return;
            const t = (a + b) / 2,
                p = mix(old.p, row.p, t),
                r = old.r + (row.r - old.r) * t,
                bound = (motion * (b - a)) / 2;
            inspect(t, p, r);
            if (!valid || bound < 0.0125) return;
            const safe = [...sphereSurfaceDepths(env, p, r + bound)].every(([surface, d]) => d <= allowance(surface));
            if (!safe) {
                visit(a, t);
                visit(t, b);
            }
        };
        if (motion > 1e-8) visit(0, 1);
    }
    return { valid, peak, existing, maxNew, witness };
}

// Ground normal follows the real ramp plane. Bend a whole local body
// transform about its actual root; no independent painted-heart offset.
export function terrainTilt(w, a, old = 0) {
    const f = w.groundSupportAt(a.x, a.y, a.z + 0.03),
        target = f.kind === 'ramp' ? DetMath.atan(floorSlope(w, f)) : 0;
    return old + Math.max(-0.075, Math.min(0.075, target - old));
}
export function tiltPoint(a, p) {
    const t = a.galleryPitch || 0;
    if (!t) return p;
    const y = p.y - a.y,
        z = p.z - a.z,
        c = DetMath.cos(t),
        s = DetMath.sin(t);
    return { ...p, y: a.y + y * c - z * s, z: a.z + y * s + z * c };
}
export function contactNormal(env, witness, rad) {
    const { w, solids } = env,
        { surface, p } = witness || {};
    if (!p) return null;
    let q;
    if (surface.startsWith('solid:')) q = cylinder(p, solids[Number(surface.split(':')[1])], rad);
    else if (surface.startsWith('bank:'))
        q = bankRows(w, p, rad).find((v) => 'bank:' + v.siteId + ':' + v.side === surface)?.delta;
    else {
        const f = w.groundSupportAt(p.x, p.y, p.z - rad + 0.03);
        q = { x: 0, y: -floorSlope(w, f), z: 1 };
    }
    const m = q && H(q.x, q.y, q.z);
    return m ? { x: q.x / m, y: q.y / m, z: q.z / m } : null;
}

// A finite capsule is the union of spheres along an actual IK link. The
// midpoint sphere enlarged by half segment length encloses each subsegment.
// Recursion only follows potentially contacting intervals; report the actual
// centerline point/contact, not the enlarged conservative proxy.
// The ORIGINAL dyadic recursion evaluates almost entirely unique sphere
// samples in a hot retained dry leg contact. Build one conservative ordered
// solid candidate set for the entire capsule and its largest inflated bound,
// then run exactly the SAME sphere depth, dyadic sample order, stopping
// condition, and witness tie rule without allocating a global query Map/key
// or scanning every distant vein at every node. This is not an approximation:
// all potentially queried cylinders (including enlarged bounds) are retained.
// For native dry flat-only query envelopes, the original ground query is the
// constant BANK descriptor and no bank correction can occur; no scan side
// effects. Gallery/fault/custom callback paths use the exact original code.
// Share the exact dry traversal between the public/durable Map result and
// privately borrowed numeric scratch. Coordinates and pruning stay identical.
function walkDryCapsule(dry, a, b, r, D, depthAt, record) {
    function sample(t, p = mix(a, b, t)) {
        dry(p, r, (surface, depth) => {
            record(surface, depth, p, t);
            return false;
        });
    }
    // Keep the exact original mix arithmetic even at t=0 and t=1:
    // a raw endpoint or a recursively averaged coordinate need not be bit
    // identical. These points are only read by the dry native query.
    const p0 = mix(a, b, 0),
        p1 = mix(a, b, 1);
    sample(0, p0);
    sample(1, p1);
    function walk(t0, t1, left, right) {
        const t = (t0 + t1) / 2,
            p = mix(a, b, t),
            extra = (D * (t1 - t0)) / 2;
        sample(t, p);
        if (extra < 0.02) return;
        if (dry(p, r + extra, (surface, depth) => depth > (depthAt(surface) ?? 0) + 0.02)) {
            // Visit left then right exactly as before. Only skip an entire
            // subtree when NO possible sampled center can alter the current result.
            // Strict depth dominance preserves equal-value/first-witness ties.
            if (dry.canImprove(left, p, depthAt)) walk(t0, t, left, p);
            if (dry.canImprove(p, right, depthAt)) walk(t, t1, p, right);
        }
    }
    walk(0, 1, p0, p1);
}

// Internal only: complete and consume one scratch result before another query.
// Return null to use the original public result path (including reentry).
function visitDryCapsuleScratch(env, a, b, r, visit) {
    if (!linkResults.has(env)) return null;
    let scratch = dryScratchByEnvironment.get(env);
    if (scratch?.busy) return null;
    const D = H(b.x - a.x, b.y - a.y, b.z - a.z),
        dry = dryCapsuleQuery(env, a, b, r, D, true);
    if (!dry) return null;
    if (!scratch) {
        scratch = new DrySurfaceScratch(env.solids.length + 1);
        dryScratchByEnvironment.set(env, scratch);
    }
    if (!scratch.begin()) return null;
    try {
        walkDryCapsule(dry, a, b, r, D, scratch.depthAt, scratch.record);
        for (let j = 0; j < scratch.length; j++) {
            const i = scratch.order[j],
                surface = i === env.solids.length ? 'floor:0:-1' : 'solid:' + i;
            if (visit(surface, scratch.depth[i], scratch.x[i], scratch.y[i], scratch.z[i], scratch.t[i])) return true;
        }
        return false;
    } finally {
        scratch.release();
    }
}

export function capsuleSurfaceDepths(env, a, b, r) {
    const D = H(b.x - a.x, b.y - a.y, b.z - a.z),
        out = new Map(),
        dry = dryCapsuleQuery(env, a, b, r, D);
    if (dry) {
        walkDryCapsule(
            dry,
            a,
            b,
            r,
            D,
            (surface) => out.get(surface)?.depth,
            (surface, depth, p, t) => {
                const old = out.get(surface);
                if (!old || old.depth < depth) out.set(surface, { depth, p, t });
            },
        );
        return out;
    }
    const native = nativeTerrainCapsuleQuery(env, a, b, r, D);
    function sample(t, p = mix(a, b, t)) {
        const visit = (surface, depth) => {
            const old = out.get(surface);
            if (!old || old.depth < depth) out.set(surface, { depth, p, t });
            return false;
        };
        if (native) {
            native(p, r, visit);
            return;
        }
        for (const [surface, depth] of sphereSurfaceDepths(env, p, r)) visit(surface, depth);
    }
    sample(0);
    sample(1);
    function walk(t0, t1) {
        const t = (t0 + t1) / 2,
            p = mix(a, b, t),
            extra = (D * (t1 - t0)) / 2;
        sample(t, p);
        if (extra < 0.02) return;
        const possible = native
            ? native(p, r + extra, (surface, depth) => depth > (out.get(surface)?.depth ?? 0) + 0.02)
            : [...sphereSurfaceDepths(env, p, r + extra)].some(
                  ([surface, depth]) => depth > (out.get(surface)?.depth ?? 0) + 0.02,
              );
        if (possible) {
            if (!native?.canImprove || native.canImprove(t0, t, out)) walk(t0, t);
            if (!native?.canImprove || native.canImprove(t, t1, out)) walk(t, t1);
        }
    }
    walk(0, 1);
    return out;
}
// Ordered full sweep key: complete finite endpoints and radii, exact prior
// geometry or explicit absence. IDs are the native string link identifiers.
// Delimiters inside IDs cannot alias since JSON encodes the ordered tuples.
function orderedCapsuleKey(row) {
    const q = [row.a?.x, row.a?.y, row.a?.z, row.b?.x, row.b?.y, row.b?.z, row.r];
    return q.every(Number.isFinite) ? q.map(numberKey).join('/') : null;
}
function linkResultKey(prior, proposed) {
    const rows = [];
    for (const link of proposed) {
        if (typeof link.id !== 'string') return null;
        const now = orderedCapsuleKey(link),
            before = prior.get(link.id),
            old = before ? orderedCapsuleKey(before) : null;
        if (now === null || (before && old === null)) return null;
        rows.push([link.id, now, old]);
    }
    return JSON.stringify(rows);
}
const copyLinkResult = (q) => ({
    valid: q.valid,
    peak: q.peak,
    witness: q.witness ? { ...q.witness, p: { ...q.witness.p } } : null,
});
export function validateArticulatedLinks(env, prior, proposed) {
    const cache = linkResults.get(env)?.results;
    if (
        !cache ||
        !nativeLinkEnvironment(env.w) ||
        !(prior instanceof Map) ||
        prior.get !== Map.prototype.get ||
        !Array.isArray(proposed)
    )
        return validateArticulatedLinksUncached(env, prior, proposed);
    const key = linkResultKey(prior, proposed);
    if (key === null) return validateArticulatedLinksUncached(env, prior, proposed);
    if (cache.has(key)) return copyLinkResult(cache.get(key));
    const result = validateArticulatedLinksUncached(env, prior, proposed, true);
    // Memory bound only; every further distinct constraint runs the original
    // exact validator. All callers receive their own mutable result witness.
    if (cache.size < 512) cache.set(key, copyLinkResult(result));
    return result;
}
function validateArticulatedLinksUncached(env, prior, proposed, useDryScratch = false) {
    let peak = 0,
        witness = null;
    for (const link of proposed) {
        const old = prior.get(link.id),
            before = old ? priorCapsule(env, old) : new Map();
        const allowance = (surface) => Math.max(SKIN, (before.get(surface)?.depth ?? 0) + 1e-6);
        const travel = old
            ? Math.max(
                  H(link.a.x - old.a.x, link.a.y - old.a.y, link.a.z - old.a.z),
                  H(link.b.x - old.b.x, link.b.y - old.b.y, link.b.z - old.b.z),
              ) + Math.abs(link.r - old.r)
            : 0;
        function inspect(t, a, b, r) {
            if (useDryScratch) {
                const hit = visitDryCapsuleScratch(env, a, b, r, (surface, depth, x, y, z, along) => {
                    peak = Math.max(peak, depth);
                    if (depth > allowance(surface)) {
                        witness = {
                            id: link.id,
                            surface,
                            depth,
                            previous: before.get(surface)?.depth ?? 0,
                            t,
                            p: { x, y, z },
                            along,
                        };
                        return true;
                    }
                    return false;
                });
                if (hit !== null) return !hit;
            }
            for (const [surface, q] of capsuleSurfaceDepths(env, a, b, r)) {
                peak = Math.max(peak, q.depth);
                if (q.depth > allowance(surface)) {
                    witness = {
                        id: link.id,
                        surface,
                        depth: q.depth,
                        previous: before.get(surface)?.depth ?? 0,
                        t,
                        p: q.p,
                        along: q.t,
                    };
                    return false;
                }
            }
            return true;
        }
        if (!inspect(1, link.a, link.b, link.r)) return { valid: false, peak, witness };
        if (!old || travel < 1e-8) continue;
        // Conservative swept capsule bound: the capsule at midpoint, enlarged
        // by maximum endpoint displacement, covers every linear intermediate
        // endpoint. Only uncertain intervals recurse to the same contact skin.
        function visit(lo, hi) {
            const t = (lo + hi) / 2,
                a = mix(old.a, link.a, t),
                b = mix(old.b, link.b, t),
                r = old.r + (link.r - old.r) * t,
                extra = (travel * (hi - lo)) / 2;
            if (!inspect(t, a, b, r)) return false;
            if (extra < 0.02) return true;
            const scratchPossible = useDryScratch
                ? visitDryCapsuleScratch(env, a, b, r + extra, (surface, depth) => depth > allowance(surface) - 0.02)
                : null;
            const possible =
                scratchPossible ??
                [...capsuleSurfaceDepths(env, a, b, r + extra)].some(
                    ([surface, q]) => q.depth > allowance(surface) - 0.02,
                );
            return !possible || (visit(lo, t) && visit(t, hi));
        }
        if (!visit(0, 1)) return { valid: false, peak, witness };
    }
    return { valid: true, peak, witness };
}
