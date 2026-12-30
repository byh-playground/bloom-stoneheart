import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockX, rockY, rockZ, rockPoint, rockOwner, rockKind, rockSpecial } from './rock-motion-columns.js';
import { idSlice, idFilter } from './owner-id-table.js';
import { timeTravel, timeBlend } from './time.js';
import { exactNativeTerrainKey, sameNativeValues, exactNativeValue } from './native-terrain-memo.js';
import { faultAt } from './fault-site.js';
import { pointCylinderDistance, linkOccupiesCylinder } from './vein-spawn-occupancy.js';
import { cylinder, physicalSnakeContact } from './snake-contact-solver.js';
const H = DetMath.hypot,
    xyz = (p) => ({ x: p.x, y: p.y, z: p.z }),
    dist = (a, b) => H(a.x - b.x, a.y - b.y, a.z - b.z),
    mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
export function authoredFlatEligible(w, a) {
    return !!(
        a.form === 3 &&
        (a.rig?.authoredPhysical || a.rig?.ordinaryPhysical || (w.reef && a.ids.length >= 12)) &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        !a.recover &&
        !a.faultMotion &&
        Math.abs(a.z) < 1e-6 &&
        !faultAt(w, a.x, a.y, w.ownedBodyRadius(a) + 24) &&
        a.ids.every((id, j) => {
            const p = w.rocks[id],
                r = w.ownedPartRadius(a, id, j);
            return rockOwner(w, p) === a.id && !faultAt(w, rockX(w, p), rockY(w, p), r + 24);
        })
    );
}
// Handoff uses the same existing physicalReady and native flat eligibility
// that select the local/flat solvers. A short ordinary chain recovered from
// actual combat loss can also leave local terrain; no assumption about a
// twelve-stone body is needed. The marker is only pending physical solver
// compatibility, never an ownership, traction or gameplay exception.
export function ordinaryFlatHandoffEligible(w, a, physicalReady, n, rootX, rootY) {
    const g = a.rig;
    if (g?.flatHandoffRecovery && (a.form !== 3 || n < 2 || a.snakeLoss || g.authoredPhysical || !g.physicalContact))
        delete g.flatHandoffRecovery;
    const eligible = physicalReady && authoredFlatEligible(w, a);
    if (!eligible || n < 2 || !g || g.authoredPhysical || !g.physicalContact) return eligible;
    if (a.physicalFlat && !g.flatHandoffRecovery) return eligible;
    const first = rockPoint(w, w.rocks[a.ids[0]]),
        second = rockPoint(w, w.rocks[a.ids[1]]),
        h0 = DetMath.atan2(first.y - rootY, first.x - rootX),
        h1 = DetMath.atan2(second.y - first.y, second.x - first.x),
        bend = Math.abs(DetMath.atan2(DetMath.sin(h1 - h0), DetMath.cos(h1 - h0)));
    // Same actual committed primary radius and the existing flat sphere skin.
    // The flat second-joint candidate limit is .78 rad, not a new bend rule.
    const ids = idSlice(a.ids, 0, n),
        floorInvalid = ids.some((id, j) => rockZ(w, w.rocks[id]) < w.ownedPartRadius(a, id, j) - 1e-6);
    if (!g.flatHandoffRecovery && !(bend > 0.78 && floorInvalid)) return eligible;
    // Re-evaluate actual retained rocks after each paid topology transition;
    // no stale contact count from the previously integrated root or new socket.
    // The exact same physical contact predicate authorizes ordinary support.
    const supported = ids.some((id) => physicalSnakeContact(w, a, w.rocks[id]));
    if (bend > 0.78 || floorInvalid || !supported) {
        g.flatHandoffRecovery = true;
        return false;
    }
    delete g.flatHandoffRecovery;
    return eligible;
}
export function authoredFlatSolids(w) {
    return [
        ...w.veins
            .filter((v) => v.state)
            .map((v) => ({ x: v.x, y: v.y, size: v.size, base: v.base ?? 0, top: v.height })),
        ...w.barriers
            .filter((v) => !v.broken)
            .map((v) => ({ x: v.x, y: v.y, size: v.r, base: 0, top: v.r * (v.kind ? 0.52 : 0.68) + 4 })),
    ];
}
// Inherited ordinary dry floor overlap may recover only to a valid end.
// Along the actual sphere/radius affine sweep, floor clearance is linear,
// hence it cannot deepen. Wall and finite-cylinder checks remain unchanged.
function wallClear(w, p, r) {
    return (
        p.x - r >= 32 &&
        p.x + r <= w.width - 32 &&
        p.y - r >= 24 &&
        p.y + r <= w.height - 24 &&
        (p.x >= 1060 || Math.abs(p.y - 1200) + r <= w.tunnel(p.x))
    );
}
// Same exact min/max comparisons, including signed zero and NaN.
// Compute one query AABB, never six temporary mapped arrays per solid.
function axisBounds(points) {
    let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity;
    for (const p of points) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
    }
    return { minX, maxX, minY, maxY, minZ, maxZ };
}
function axisFarBounds(b, v, r) {
    return (
        b.minX > v.x + v.size + r ||
        b.maxX < v.x - v.size - r ||
        b.minY > v.y + v.size + r ||
        b.maxY < v.y - v.size - r ||
        b.minZ > v.top + r ||
        b.maxZ < v.base - r
    );
}
function axisFar(points, v, r) {
    return axisFarBounds(axisBounds(points), v, r);
}
export function flatNearSolids(solids, points, pad) {
    const b = axisBounds(points);
    return solids.filter((v) => !axisFarBounds(b, v, pad));
}
// Actual radius varies on the same continuous geometric transaction.
// Distance to a closed convex cylinder composed with a segment is convex;
// subtracting the affine radius preserves convexity. Minimize the clearance,
// not the distance alone. Bound unresolved numerical error by Lipschitz speed.
export function varyingSphereOccupiesCylinder(from, to, oldRadius, newRadius, v, knownNear = false) {
    if (oldRadius === newRadius) return linkOccupiesCylinder(from, to, oldRadius, v);
    const maxR = Math.max(oldRadius, newRadius);
    if (!knownNear && axisFar([from, to], v, maxR)) return false;
    const dr = newRadius - oldRadius,
        L = dist(from, to) + Math.abs(dr),
        gap = (t) => pointCylinderDistance(mix(from, to, t), v) - (oldRadius + dr * t);
    if (gap(0) < -1e-6 || gap(1) < -1e-6) return true;
    let lo = 0,
        hi = 1;
    for (let i = 0; i < 48 && L * (hi - lo) > 1e-7; i++) {
        const u = (2 * lo + hi) / 3,
            v = (lo + 2 * hi) / 3,
            gu = gap(u),
            gv = gap(v);
        if (Math.min(gu, gv) < -1e-6) return true;
        if (gu <= gv) hi = v;
        else lo = u;
    }
    return gap((lo + hi) / 2) - (L * (hi - lo)) / 2 < -1e-6;
}
export function flatSphereSweep(w, from, to, r, solids, oldRadius = r, allowFloorRecovery = false) {
    if (
        !wallClear(w, from, oldRadius) ||
        !wallClear(w, to, r) ||
        (!allowFloorRecovery && from.z < oldRadius - 1e-6) ||
        to.z < r - 1e-6 ||
        faultAt(w, to.x, to.y, r)
    )
        return false;
    const maxR = Math.max(r, oldRadius),
        bounds = axisBounds([from, to]);
    for (const v of solids)
        if (!axisFarBounds(bounds, v, maxR) && varyingSphereOccupiesCylinder(from, to, oldRadius, r, v, true))
            return false;
    return true;
}
// A real link is a segment capsule. Its swept endpoints yield a Lipschitz
// bound for every intermediate segment; recursively prove clearance or reject
// an unresolved near-tangent trial. This never treats a midpoint as the link.
function sweptLinkFree(a, b, c, d, r, v, oldRadius = r, bounds = axisBounds([a, b, c, d])) {
    if (axisFarBounds(bounds, v, Math.max(oldRadius, r))) return true;
    const dr = r - oldRadius,
        speed = Math.max(dist(a, c), dist(b, d)) + Math.abs(dr);
    const check = (lo, hi, depth) => {
        const t = (lo + hi) / 2,
            p = mix(a, c, t),
            q = mix(b, d, t),
            pad = (speed * (hi - lo)) / 2,
            rt = oldRadius + dr * t;
        if (linkOccupiesCylinder(p, q, rt, v)) return false;
        if (!linkOccupiesCylinder(p, q, rt + pad, v)) return true;
        if (depth >= 12) return false;
        return check(lo, t, depth + 1) && check(t, hi, depth + 1);
    };
    return !linkOccupiesCylinder(a, b, oldRadius, v) && !linkOccupiesCylinder(c, d, r, v) && check(0, 1, 0);
}
export function flatLinkSweep(oldParent, oldPart, parent, p, r, solids, oldRadius = r) {
    const bounds = axisBounds([oldParent, oldPart, parent, p]);
    return solids.every((v) => sweptLinkFree(oldParent, oldPart, parent, p, r, v, oldRadius, bounds));
}
export function flatPoint(parent, angle, spacing, z) {
    const dz = z - parent.z;
    if (Math.abs(dz) >= spacing) return null;
    const h = Math.sqrt(spacing * spacing - dz * dz);
    return { x: parent.x + DetMath.cos(angle) * h, y: parent.y + DetMath.sin(angle) * h, z };
}
function cylinderNormal(p, v) {
    const dx = p.x - v.x,
        dy = p.y - v.y,
        L = H(dx, dy),
        h = L - v.size,
        t = p.z - v.top,
        b = v.base - p.z,
        z = Math.max(t, b),
        u = L ? dx / L : 1,
        w = L ? dy / L : 0,
        nz = t >= b ? 1 : -1;
    if (h > 0 && z > 0) {
        const e = H(h, z);
        return { x: (u * h) / e, y: (w * h) / e, z: (nz * z) / e };
    }
    return h >= z ? { x: u, y: w, z: 0 } : { x: 0, y: 0, z: nz };
}
function projectEndpoint(p, r, solids) {
    const q = xyz(p);
    for (let pass = 0; pass < 3; pass++) {
        let shifted = false;
        if (q.z < r) {
            q.z = r;
            shifted = true;
        }
        for (const v of solids) {
            const d = cylinder(q, v, r);
            if (d) {
                q.x += d.x;
                q.y += d.y;
                q.z += d.z;
                shifted = true;
            }
        }
        if (!shifted) break;
    }
    return q;
}
// A shell may bend locally around a real contact while its same parent moves.
// This is not a detached world pin: commit only a fully swept actual center
// within the existing physical parent bond and movement limit.
// Physical intersection of the existing parent-bond ball and a tangent
// line on the actual blocking cylinder. The old center is the origin of
// every candidate; the existing swept sphere and travel/bond checks remain
// sole acceptance authority. No extra bond radius or travel allowance.
function tangentBondCandidates(old, parent, reach, blockers) {
    if (!parent || !Number.isFinite(reach)) return [];
    const d = { x: parent.x - old.x, y: parent.y - old.y, z: parent.z - old.z },
        R = reach + 0.001,
        out = [];
    for (const v of blockers) {
        const n = cylinderNormal(old, v),
            dot = d.x * n.x + d.y * n.y + d.z * n.z,
            tx = d.x - dot * n.x,
            ty = d.y - dot * n.y,
            tz = d.z - dot * n.z,
            L = H(tx, ty, tz);
        if (L <= 1e-10) continue;
        const u = { x: tx / L, y: ty / L, z: tz / L },
            b = d.x * u.x + d.y * u.y + d.z * u.z,
            c = d.x * d.x + d.y * d.y + d.z * d.z - R * R,
            D = b * b - c;
        if (D < 0) continue;
        const root = Math.sqrt(D),
            lo = Math.max(0, b - root),
            hi = Math.min(timeTravel(11.8) + 1e-8, b + root);
        if (lo > hi) continue;
        // Choose an interior point of the exact feasible interval when available
        // to avoid roundoff on its boundary. This is a real bounded displacement,
        // not an added numerical acceptance tolerance.
        const near = lo + Math.min(1e-5, (hi - lo) * 0.25);
        for (const s of [near, (lo + hi) * 0.5, hi])
            out.push({ x: old.x + u.x * s, y: old.y + u.y * s, z: old.z + u.z * s });
    }
    return out;
}
export function shellContactCandidates(old, carry, target, oldRadius, newRadius, solids, parent = null, reach = null) {
    const blockers = solids.filter((v) => varyingSphereOccupiesCylinder(old, carry, oldRadius, newRadius, v));
    if (
        !blockers.length &&
        !solids.some((v) => varyingSphereOccupiesCylinder(old, target, oldRadius, newRadius, v)) &&
        old.z >= newRadius
    )
        return [];
    const delta = { x: carry.x - old.x, y: carry.y - old.y, z: carry.z - old.z };
    for (let pass = 0; pass < 2; pass++)
        for (const v of blockers) {
            const n = cylinderNormal(old, v),
                inward = delta.x * n.x + delta.y * n.y + delta.z * n.z;
            if (inward < 0) {
                delta.x -= n.x * inward;
                delta.y -= n.y * inward;
                delta.z -= n.z * inward;
            }
        }
    const tangent = { x: old.x + delta.x, y: old.y + delta.y, z: old.z + delta.z };
    return [
        projectEndpoint(tangent, newRadius, solids),
        projectEndpoint(mix(old, tangent, 0.5), newRadius, solids),
        projectEndpoint(old, newRadius, solids),
        projectEndpoint(carry, newRadius, solids),
        ...tangentBondCandidates(old, parent, reach, blockers),
    ];
}
// Pure negative shell-transaction memo. The caller supplies the exact
// native actual pose context once per synchronous updateRig. No approximate
// trail key, actor-size cap, TTL, or skipped physical check on a cache miss.
const flatFailuresByWorld = new WeakMap(),
    nativeFailureContexts = new WeakSet();
let nativeSocket = null,
    nativeSegment = null;
// The rig registers its real functions once. Arbitrary custom callbacks are
// never entitled to reuse a failed physical transaction.
export function registerNativeFlatShellCallbacks(socket, segment) {
    if (!nativeSocket) {
        nativeSocket = socket;
        nativeSegment = segment;
    }
}
export function prepareNativeFlatShellFailureMemo(w, a, g, solids, rigSocket, snakeSegmentFor) {
    if (
        !a.physicalFlat ||
        !g.authoredPhysical ||
        w.actors?.[a.id] !== a ||
        rigSocket !== nativeSocket ||
        snakeSegmentFor !== nativeSegment
    )
        return null;
    const terrain = exactNativeTerrainKey(w);
    if (!terrain) return null;
    const key = [
        ...terrain,
        a.id,
        a.form,
        a.x,
        a.y,
        a.z,
        a.bodyX,
        a.bodyY,
        a.relicSlot,
        g.contactScale,
        g.spacing,
        rigSocket,
        snakeSegmentFor,
        a.ids.length,
    ];
    // All actual source radii/centers and receiver topology consumed by the
    // shell transaction. Proposed primary parts/scale are the per-trial key.
    for (let j = 0; j < a.ids.length; j++) {
        const id = a.ids[j],
            r = w.rocks[id],
            role = a.snakeWrap?.[id],
            local = g.wrapLocal?.[id];
        if (!r || rockOwner(w, r) !== a.id) return null;
        key.push(
            id,
            rockOwner(w, r),
            rockX(w, r),
            rockY(w, r),
            rockZ(w, r),
            rockKind(w, r),
            rockSpecial(w, r),
            w.ownedPartRadius(a, id, j),
            snakeSegmentFor(a, j),
            !!role,
            role?.parent,
            role?.rank,
            g.wrapArc?.[id],
            !!local,
            local?.axis,
            local?.radial,
        );
    }
    key.push(solids.length);
    for (const v of solids) key.push(v.x, v.y, v.size, v.base, v.top);
    let world = flatFailuresByWorld.get(w);
    if (!world) {
        world = { actors: new Map(), hits: 0, misses: 0 };
        flatFailuresByWorld.set(w, world);
    }
    let ctx = world.actors.get(a.id);
    if (ctx) world.actors.delete(a.id);
    if (!ctx || !sameNativeValues(ctx.key, key)) {
        ctx = { key, failed: new Set(), world };
    }
    world.actors.set(a.id, ctx);
    if (world.actors.size > 32) world.actors.delete(world.actors.keys().next().value);
    const invocation = { ctx, w, a, g, solids, t: w.t };
    nativeFailureContexts.add(invocation);
    return invocation;
}
export function flatFailureMemoStats(w) {
    const m = flatFailuresByWorld.get(w);
    return {
        hits: m?.hits ?? 0,
        misses: m?.misses ?? 0,
        entries: m ? [...m.actors.values()].reduce((n, r) => n + r.failed.size, 0) : 0,
    };
}
function trialFailureKey(
    token,
    w,
    a,
    g,
    solids,
    rigSocket,
    snakeSegmentFor,
    parts,
    x,
    y,
    spacing,
    contactScale,
    previousContactScale,
) {
    if (
        !token ||
        !nativeFailureContexts.has(token) ||
        token.w !== w ||
        token.a !== a ||
        token.g !== g ||
        token.solids !== solids ||
        token.t !== w.t ||
        rigSocket !== nativeSocket ||
        snakeSegmentFor !== nativeSegment
    )
        return null;
    return exactNativeValue([
        x,
        y,
        spacing,
        contactScale,
        previousContactScale,
        parts.length,
        ...parts.flatMap((p) => [p.x, p.y, p.z]),
    ]);
}
export function flatShellTransaction(
    w,
    a,
    g,
    {
        parts,
        x,
        y,
        spacing,
        contactScale,
        previousContactScale,
        solids,
        rigSocket,
        snakeSegmentFor,
        nearMemo = null,
        failureMemo = null,
    },
) {
    const failureKey = trialFailureKey(
            failureMemo,
            w,
            a,
            g,
            solids,
            rigSocket,
            snakeSegmentFor,
            parts,
            x,
            y,
            spacing,
            contactScale,
            previousContactScale,
        ),
        ctx = failureMemo?.ctx;
    if (failureKey !== null && ctx.failed.has(failureKey)) {
        ctx.world.hits++;
        return null;
    }
    if (failureKey !== null) ctx.world.misses++;
    const reject = () => {
        if (failureKey !== null) {
            if (ctx.failed.size >= 256) ctx.failed.clear();
            ctx.failed.add(failureKey);
        }
        return null;
    };
    const ratio = contactScale / previousContactScale,
        proxy = { ...a, x, y, rig: { ...g, segments: parts, spacing, contactScale } },
        out = {};
    const n = parts.length;
    for (let j = 0; j < n; j++) out[a.ids[j]] = parts[j];
    for (let j = n; j < a.ids.length; j++) {
        const id = a.ids[j],
            r = w.rocks[id],
            parentIndex = snakeSegmentFor(a, j),
            prior = w.rocks[a.ids[parentIndex]],
            parent = parts[parentIndex],
            rad = w.ownedPartRadius(a, id, j) * ratio,
            parentR = w.ownedPartRadius(a, prior.id, parentIndex) * ratio,
            target = rigSocket(proxy, j, rockSpecial(w, r));
        if (!target || !parent || !prior) return reject();
        const reach = Math.max(dist(target, parent), parentR + rad * 0.45) + 2;
        const point = rockPoint(w, r),
            priorPoint = rockPoint(w, prior),
            carry = {
                x: point.x + parent.x - priorPoint.x,
                y: point.y + parent.y - priorPoint.y,
                z: point.z + parent.z - priorPoint.z,
            };
        // Same real parent, no independent pinned plate. Only a bounded local
        // adjustment may approach the actual target; every candidate is swept.
        const candidates = [mix(carry, target, timeBlend(0.25)), carry, mix(carry, target, timeBlend(0.55)), target],
            pad = Math.max(rad, w.ownedPartRadius(a, id, j)) + timeTravel(11.8) + 1e-8;
        // Native updateRig supplies one ephemeral memo for all same-geometry
        // candidates. Same exact old center, padding and ordered solid array only.
        // Fallback previous-scale transactions naturally use a different pad.
        const priorNear = nearMemo?.get(id),
            same =
                priorNear &&
                priorNear.solids === solids &&
                Object.is(priorNear.x, point.x) &&
                Object.is(priorNear.y, point.y) &&
                Object.is(priorNear.z, point.z) &&
                Object.is(priorNear.pad, pad),
            near = same ? priorNear.near : flatNearSolids(solids, [point], pad);
        if (nearMemo && !same) nearMemo.set(id, { solids, x: point.x, y: point.y, z: point.z, pad, near });
        const oldRad = w.ownedPartRadius(a, id, j),
            legal = (p) =>
                dist(point, p) <= timeTravel(11.8) + 1e-8 &&
                dist(p, parent) <= reach + 0.001 &&
                flatSphereSweep(w, point, p, rad, near, oldRad, !g.authoredPhysical);
        let chosen = candidates.find(legal);
        if (!chosen)
            chosen = shellContactCandidates(point, carry, target, oldRad, rad, near, parent, reach).find(legal);
        if (!chosen) return reject();
        out[id] = chosen;
    }
    return out;
}
