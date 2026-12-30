import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { actualPieceSize, rockPoint, rockOwner } from './rock-motion-columns.js';
import { BoundsIndex } from './gamekit/geometry.js';
// Ordinary body contact uses the same real committed rock and heart sphere
// geometry as movement, attachment and terrain. No aggregate body circle,
// phantom limb, visual offset, or push through a solid.
import { DT, timeTravel } from './time.js';
const H = DetMath.hypot,
    xyz = (p) => ({ x: p.x, y: p.y, z: p.z }),
    EPS = 1e-6;
const box = (a, b, r) => ({
    l: Math.min(a.x, b.x) - r,
    r: Math.max(a.x, b.x) + r,
    t: Math.min(a.y, b.y) - r,
    b: Math.max(a.y, b.y) + r,
    z0: Math.min(a.z, b.z) - r,
    z1: Math.max(a.z, b.z) + r,
});
const intersects = (a, b, pad = 0) =>
    a.l <= b.r + pad &&
    a.r + pad >= b.l &&
    a.t <= b.b + pad &&
    a.b + pad >= b.t &&
    a.z0 <= b.z1 + pad &&
    a.z1 + pad >= b.z0;
const union = (a, b) =>
    a
        ? {
              l: Math.min(a.l, b.l),
              r: Math.max(a.r, b.r),
              t: Math.min(a.t, b.t),
              b: Math.max(a.b, b.b),
              z0: Math.min(a.z0, b.z0),
              z1: Math.max(a.z1, b.z1),
          }
        : b;
// Exact relative sphere sweep with linear radii. Non-overlapping previous
// centers may touch but not penetrate. An inherited overlap must never
// deepen during the complete proposed interval, not just the endpoint.
export function actorSphereSweep(a0, a1, ra0, ra1, b0, b1, rb0, rb1) {
    const x = a0.x - b0.x,
        y = a0.y - b0.y,
        z = a0.z - b0.z,
        dx = a1.x - b1.x - x,
        dy = a1.y - b1.y - y,
        dz = a1.z - b1.z - z;
    const r0 = ra0 + rb0,
        r1 = ra1 + rb1,
        dr = r1 - r0,
        oldGap = H(x, y, z) - r0,
        allow = Math.min(0, oldGap) - EPS;
    const base = r0 + allow;
    // Restrict the quadratic to intervals where its clearance radius is >0.
    let lo = 0,
        hi = 1;
    if (base <= 0 && base + dr <= 0) return null;
    if (base <= 0) lo = Math.max(lo, -base / dr);
    if (base + dr <= 0) hi = Math.min(hi, -base / dr);
    const A = dx * dx + dy * dy + dz * dz - dr * dr,
        B = 2 * (x * dx + y * dy + z * dz - base * dr),
        C = x * x + y * y + z * z - base * base;
    const f = (t) => (A * t + B) * t + C;
    let t = f(lo) <= f(hi) ? lo : hi;
    if (A > 0) {
        const u = Math.max(lo, Math.min(hi, -B / (2 * A)));
        if (f(u) < f(t)) t = u;
    }
    // Squared evaluation's roundoff is proportional to actual geometry; EPS
    // remains the only world-space numerical allowance and never scales with size.
    if (f(t) >= -1e-10 * Math.max(1, r0 * r0, r1 * r1)) return null;
    const xx = x + dx * t,
        yy = y + dy * t,
        zz = z + dz * t,
        L = H(xx, yy, zz),
        xy = H(xx, yy),
        oldXY = H(x, y);
    const nx = xy > 1e-9 ? xx / xy : oldXY > 1e-9 ? x / oldXY : 0,
        ny = xy > 1e-9 ? yy / xy : oldXY > 1e-9 ? y / oldXY : 0;
    return {
        t,
        nx,
        ny,
        p: { x: a0.x + (a1.x - a0.x) * t, y: a0.y + (a1.y - a0.y) * t, z: a0.z + (a1.z - a0.z) * t },
        oldDepth: Math.max(0, -oldGap),
        depth: Math.max(0, r0 + dr * t - L),
        endDepth: Math.max(0, r1 - H(x + dx, y + dy, z + dz)),
    };
}
const sphereGap = (a, ra, b, rb) => H(a.x - b.x, a.y - b.y, a.z - b.z) - ra - rb;
const coreRow = (a, heartPose, coreRadius) => ({ id: -1, p: xyz(heartPose(a)), r: coreRadius(a) });
// Tick-start real identity/radius snapshot; current other-body endpoints are
// read only once per moving actor. When a later actor moves, it validates the
// relative sweep against any earlier committed movement in the same tick.
export function createActorContactScene(w, { heartPose, coreRadius, partSize }) {
    const old = new Map(),
        current = new Map();
    for (const a of w.actors)
        if (a.life) {
            const rows = new Map();
            const h = coreRow(a, heartPose, coreRadius);
            rows.set(-1, h);
            for (let j = 0; j < a.ids.length; j++) {
                const id = a.ids[j],
                    r = w.rocks[id];
                if (rockOwner(w, r) === a.id)
                    rows.set(id, {
                        id,
                        p: rockPoint(w, r),
                        r: (actualPieceSize(w, r) > 0 ? actualPieceSize(w, r) : partSize(a, id, j)) * 0.48,
                        serial: r.serial,
                    });
            }
            old.set(a.id, rows);
        }
    const rowsFor = (a) => {
        const out = [];
        const prior = old.get(a.id),
            items = [coreRow(a, heartPose, coreRadius)];
        for (let j = 0; j < a.ids.length; j++) {
            const id = a.ids[j],
                r = w.rocks[id];
            if (rockOwner(w, r) === a.id)
                items.push({
                    id,
                    p: rockPoint(w, r),
                    r: (actualPieceSize(w, r) > 0 ? actualPieceSize(w, r) : partSize(a, id, j)) * 0.48,
                    serial: r.serial,
                });
        }
        for (const q of items) {
            const prev = prior?.get(q.id),
                same = prev && (q.id < 0 || prev.serial === q.serial),
                p0 = same ? prev.p : q.p,
                r0 = same ? prev.r : q.r;
            out.push({ ...q, p0, r0, bounds: box(p0, q.p, Math.max(r0, q.r)) });
        }
        return out;
    };
    function update(a) {
        const rows = rowsFor(a);
        let bounds = null;
        for (const r of rows) bounds = union(bounds, r.bounds);
        current.set(a.id, { rows, bounds });
    }
    for (const a of w.actors)
        if (a.life) {
            const rows = [];
            let bounds = null;
            for (const r of old.get(a.id).values()) {
                const q = { ...r, p0: r.p, r0: r.r, bounds: box(r.p, r.p, r.r) };
                rows.push(q);
                bounds = union(bounds, q.bounds);
            }
            current.set(a.id, { rows, bounds });
        }
    function context(a) {
        if (
            !old.has(a.id) ||
            !a.life ||
            a.air ||
            a.roll ||
            a.rollAngle ||
            (a.recover && !a.snakeLoss) ||
            (a.faultMotion && a.form !== 1 && a.form !== 2)
        )
            return null;
        const own = current.get(a.id)?.rows,
            bounds = current.get(a.id)?.bounds;
        if (!bounds || !own) return null;
        // Actual constituent AABBs plus their permitted maximum physical proposal.
        // Core rotation can sweep its forward offset even when the root is still.
        const heart = own[0].p,
            pad =
                Math.max(timeTravel(16), H(a.vx || 0, a.vy || 0) * DT + timeTravel(9)) +
                2 * H(heart.x - a.x, heart.y - a.y) +
                2;
        const others = [];
        for (const b of w.actors) {
            if (a === b || !b.life || b.air || b.roll || b.rollAngle) continue;
            const other = current.get(b.id),
                rows = other?.rows,
                bb = other?.bounds;
            if (bb && (a.snakeLoss || intersects(bounds, bb, pad))) {
                for (const q of rows)
                    if (a.snakeLoss || intersects(bounds, q.bounds, pad)) others.push({ ...q, actor: b.id });
            }
        }
        if (!others.length) return null;
        // Exact conservative XY broadphase. Query returns a superset; the original
        // full 3D box and analytic sweep still decide. Preserve ordered witness ties.
        const index =
            others.length > 12
                ? new BoundsIndex(
                      others.map((q, ordinal) => ({
                          minX: q.bounds.l,
                          minY: q.bounds.t,
                          maxX: q.bounds.r,
                          maxY: q.bounds.b,
                          q,
                          ordinal,
                      })),
                      64,
                  )
                : null;
        return { actor: a.id, prior: old.get(a.id), others, index };
    }
    return { context, update, old };
}
export function sweepActorPart(ctx, id, start, end, rad) {
    if (!ctx) return null;
    const prior = ctx.prior.get(id),
        a0 = prior?.p ?? start,
        ra0 = prior?.r ?? rad,
        ab = box(a0, end, Math.max(ra0, rad));
    let best = null;
    const rows = ctx.index
        ? ctx.index
              .query(a0.x, a0.y, end.x, end.y, Math.max(ra0, rad))
              .slice()
              .sort((u, v) => u.ordinal - v.ordinal)
              .map((v) => v.q)
        : ctx.others;
    for (const r of rows) {
        if (!intersects(ab, r.bounds)) continue;
        const h = actorSphereSweep(a0, end, ra0, rad, r.p0, r.p, r.r0, r.r);
        if (h && (!best || h.depth - h.oldDepth > best.depth - best.oldDepth)) {
            best = { ...h, kind: 'body', actor: r.actor, otherPart: r.id };
        }
    }
    return best;
}
// Paid attachment is a real geometry transaction too. It may not grow a
// retained radius or seat a new serial through an already-present other
// body's actual sphere. Only called at the real attempted payment, not for
// every magnet attraction candidate. Nothing is debited on denial.
export function attachmentActorContact(w, a, rows, { heartPose, coreRadius, partSize }) {
    let bounds = null;
    for (const r of rows) {
        r.bounds = box(r.start, r.end, Math.max(r.r0, r.r1));
        bounds = union(bounds, r.bounds);
    }
    if (!bounds) return null;
    for (const b of w.actors) {
        if (a === b || !b.life) continue;
        const test = (q, rad, otherPart) => {
            const bb = box(q, q, rad);
            if (!intersects(bounds, bb)) return null;
            for (const p of rows) {
                if (!intersects(p.bounds, bb)) continue;
                if (p.fresh && sphereGap(p.start, p.r0, q, rad) < -EPS)
                    return { kind: 'body', actor: b.id, id: p.id, otherPart, newArrival: true };
                const hit = actorSphereSweep(p.start, p.end, p.r0, p.r1, q, q, rad, rad);
                if (hit) return { ...hit, kind: 'body', actor: b.id, id: p.id, otherPart };
            }
            return null;
        };
        let hit = test(heartPose(b), coreRadius(b), -1);
        if (hit) return hit;
        for (let j = 0; j < b.ids.length; j++) {
            const id = b.ids[j],
                r = w.rocks[id];
            if (rockOwner(w, r) !== b.id) continue;
            hit = test(
                rockPoint(w, r),
                (actualPieceSize(w, r) > 0 ? actualPieceSize(w, r) : partSize(b, id, j)) * 0.48,
                id,
            );
            if (hit) return hit;
        }
    }
    return null;
}

// Final target topology is not a swept move. It still has to be physically
// occupiable by the SAME real serial against the current foreign body;
// incremental actual path validation remains a separate mandatory sweep.
export function actorTargetFree(ctx, p, rad) {
    if (!ctx) return true;
    const ab = box(p, p, rad),
        rows = ctx.index ? ctx.index.query(p.x, p.y, p.x, p.y, rad).map((v) => v.q) : ctx.others;
    for (const q of rows) if (intersects(ab, q.bounds) && sphereGap(p, rad, q.p, q.r) < -EPS) return false;
    return true;
}
