import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { idSlice, idFilter } from './owner-id-table.js';
import {
    actualPieceSize,
    setPieceSize,
    rockOwner,
    rockSlot,
    rockSpecial,
    rockParent,
    rockRegion,
    setRockRegion,
    setRockSegment,
    setRockParent,
    setRockPlanted,
    setRockLimb,
} from './rock-motion-columns.js';
import { poseX, poseY, poseZ, rockX, rockY, rockZ, rockPoint } from './rock-motion-columns.js';
import { sweepActorPart, actorTargetFree } from './actor-contact.js';
import { timeTravel, timeBlend } from './time.js';
import { faultAt, canAttractWorld } from './fault-site.js';
// An actual combat loss breaks anatomical links before a new connected body
// exists. Retained real material keeps its own committed sphere; no new
// primary radius, phantom support or long painted joint is authorized merely
// by compacting the inventory array. Ordinary dry only; existing wet system
// remains untouched until this physical transition is verified.
import { authoredFlatSolids, flatSphereSweep, flatLinkSweep, flatPoint } from './authored-flat-transaction.js';
const H = DetMath.hypot,
    xyz = (p) => ({ x: p.x, y: p.y, z: p.z }),
    D = (a, b) => H(a.x - b.x, a.y - b.y, a.z - b.z),
    mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }),
    bend = (x) => DetMath.atan2(DetMath.sin(x), DetMath.cos(x));
export function beginSnakeLoss(w, a, partSize) {
    if (
        a.snakeLoss ||
        a.form !== 3 ||
        !a.physicalFlat ||
        a.rig?.authoredPhysical ||
        a.faultMotion ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        Math.abs(a.z) > 1e-6 ||
        !a.ids.length
    )
        return;
    const parts = {},
        solids = authoredFlatSolids(w);
    for (let j = 0; j < a.ids.length; j++) {
        const id = a.ids[j],
            r = w.rocks[id],
            pid = rockParent(w, r) >= 0 ? a.ids[rockParent(w, r)] : null,
            p = pid != null ? w.rocks[pid] : null,
            size =
                Number.isFinite(actualPieceSize(w, r)) && actualPieceSize(w, r) > 0
                    ? actualPieceSize(w, r)
                    : partSize(a, id, j);
        const q = rockPoint(w, r),
            parent = p ? rockPoint(w, p) : null,
            parentSize =
                rockOwner(w, p) === a.id
                    ? Number.isFinite(actualPieceSize(w, p)) && actualPieceSize(w, p) > 0
                        ? actualPieceSize(w, p)
                        : partSize(a, pid, a.ids.indexOf(pid))
                    : 0,
            edge =
                rockOwner(w, p) === a.id &&
                flatLinkSweep(parent, q, parent, q, Math.min(size, parentSize) * 0.48 * 0.65, solids);
        parts[id] = {
            size,
            parent: edge ? pid : null,
            length: edge ? D(q, parent) : null,
            isPrimary: j < 12,
            region: rockRegion(w, r),
        };
    }
    a.snakeLoss = { parts, since: w.t };
    a.traction = 0;
    a.contactCount = 0;
}
export function removeSnakeLossPart(w, a, id) {
    const pending = a.snakeLoss;
    if (!pending) return;
    delete pending.parts[id];
    for (const entry of Object.values(pending.parts))
        if (entry.parent === id) {
            entry.parent = null;
            entry.length = null;
        }
    if (!a.ids.length) {
        delete a.snakeLoss;
        return;
    }
    applySnakeLossMetadata(w, a);
}
export function applySnakeLossMetadata(w, a) {
    const pending = a.snakeLoss;
    if (!pending) return;
    for (const id of a.ids) {
        const q = w.rocks[id],
            entry = pending.parts[id];
        if (!entry) continue;
        setPieceSize(w, q, entry.size);
        setRockRegion(w, q, entry.region);
        setRockSegment(w, q, -2);
        setRockParent(w, q, entry.parent != null ? a.ids.indexOf(entry.parent) : -1);
        setRockPlanted(w, q, 0);
        setRockLimb(w, q, -1);
    }
    a.contactCount = 0;
    a.traction = 0;
    a.supportCount = 0;
}
// A dry pending reconstruction is not a physical tether across a lower
// terrain layer. Release only if ALL real retained components have lost their
// links, are beyond the existing native magnet reach, and the SAME native
// layer-acquisition gate rejects every one. Connected, reachable, wet,
// airborne-action and ordinary recoverable pending bodies remain untouched.
export function unreachableSnakeLossParts(w, a, { attractionRange, heartPose, coreRadius }) {
    const pending = a.snakeLoss;
    if (
        a.form !== 3 ||
        !pending ||
        !a.ids.length ||
        !a.faultMotion ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        a.hit ||
        a.evade ||
        a.recover
    )
        return null;
    const site = faultAt(w, a.x, a.y);
    if (!site || Number.isFinite(site.waterSurface)) return null;
    const reach = attractionRange(a),
        heart = heartPose(a),
        coreR = coreRadius(a),
        rows = [];
    for (const id of a.ids) {
        const entry = pending.parts[id],
            r = w.rocks[id],
            point = r ? rockPoint(w, r) : null;
        if (
            !entry ||
            entry.parent != null ||
            entry.length != null ||
            !r ||
            rockOwner(w, r) !== a.id ||
            rockSpecial(w, r) ||
            !Number.isFinite(entry.size) ||
            !(entry.size > 0) ||
            faultAt(w, point.x, point.y) === site ||
            H(point.x - a.x, point.y - a.y) <= reach ||
            H(point.x - heart.x, point.y - heart.y) <= reach ||
            D(point, heart) <= coreR + entry.size * 0.48 ||
            canAttractWorld(w, a, point, w.groundSupportAt(point.x, point.y, point.z).z)
        )
            return null;
        rows.push({
            id,
            size: entry.size,
            region: entry.region,
            x: point.x,
            y: point.y,
            z: point.z,
            vx: Number.isFinite(poseX(w, r)) ? poseX(w, r) : 0,
            vy: Number.isFinite(poseY(w, r)) ? poseY(w, r) : 0,
            vz: Number.isFinite(poseZ(w, r)) ? poseZ(w, r) : 0,
        });
    }
    return rows;
}

// Pure target geometry uses the same exact native radius, finite sphere and
// link functions as ordinary flat movement. Candidate path order is based on
// the actual retained stone direction; no new physical tolerance.
function targetPose(w, a, api, solids, heading) {
    const n = Math.min(12, a.ids.length),
        k = api.scale(a.ids.length),
        L = 14 * k,
        proxy = {
            ...a,
            snakeLoss: null,
            rig: {
                ...a.rig,
                ordinaryPhysical: true,
                segments: [],
                contactScale: k,
                spacing: L,
                wrapArc: { ...a.rig?.wrapArc },
                wrapLocal: { ...a.rig?.wrapLocal },
            },
        };
    const rows = new Map(),
        parts = proxy.rig.segments,
        root = { x: a.x, y: a.y, z: a.z + 9 * k },
        sizes = Array.from(a.ids, (id, j) => api.partSize(proxy, id, j)),
        radius = (j) => sizes[j] * 0.48;
    const staticSphere = (q, r) => flatSphereSweep(w, q, q, r, solids),
        staticLink = (p, q, r) => flatLinkSweep(p, q, p, q, r, solids);
    if (
        !staticSphere(api.heartPose(proxy), api.coreRadius(proxy)) ||
        !actorTargetFree(api.actorContact, api.heartPose(proxy), api.coreRadius(proxy))
    )
        return null;
    for (let i = 0; i < n; i++) {
        const parent = i ? parts[i - 1] : root,
            actual = rockPoint(w, w.rocks[a.ids[i]]),
            want = DetMath.atan2(actual.y - parent.y, actual.x - parent.x),
            base = i
                ? DetMath.atan2(
                      parent.y - (i > 1 ? parts[i - 2].y : root.y),
                      parent.x - (i > 1 ? parts[i - 2].x : root.x),
                  )
                : heading;
        const turn = i ? 0.78 : 0.85,
            desired = base + Math.max(-turn, Math.min(turn, bend(want - base))),
            rad = radius(i),
            z = Math.max(9 * k, rad);
        let chosen = null;
        for (const angle of [
            desired,
            base,
            base + 0.15,
            base - 0.15,
            base + 0.35,
            base - 0.35,
            base + 0.6,
            base - 0.6,
            base + turn,
            base - turn,
        ]) {
            const q = flatPoint(parent, angle, L, z);
            if (
                !q ||
                !staticSphere(q, rad) ||
                !actorTargetFree(api.actorContact, q, rad) ||
                !staticLink(parent, q, Math.min(rad, i ? radius(i - 1) : api.coreRadius(proxy)) * 0.65)
            )
                continue;
            if (i >= 2 && H(q.x - root.x, q.y - root.y) < L * 0.72) continue;
            if (parts.slice(0, Math.max(0, i - 1)).some((p) => H(q.x - p.x, q.y - p.y) < L * 0.72)) continue;
            chosen = q;
            break;
        }
        if (!chosen) return null;
        parts.push(chosen);
        rows.set(a.ids[i], { p: chosen, size: sizes[i] });
    }
    for (let j = n; j < a.ids.length; j++) {
        const id = a.ids[j],
            rad = radius(j),
            role = api.role(proxy, j),
            parent = parts[role.segment],
            priorAngle = proxy.rig.wrapArc[id] ?? role.rank * 2.39996;
        let chosen = null;
        for (const shift of [0, 0.52, -0.52, 1.04, -1.04, 1.57, -1.57, 2.09, -2.09, 3.14159]) {
            proxy.rig.wrapArc[id] = priorAngle + shift;
            const q = api.socket(proxy, j, rockSpecial(w, w.rocks[id])),
                reach = Math.max(D(q, parent), radius(role.segment) + rad * 0.45) + 2;
            if (
                staticSphere(q, rad) &&
                actorTargetFree(api.actorContact, q, rad) &&
                D(q, parent) <= reach + 0.001 &&
                staticLink(parent, q, Math.min(rad, radius(role.segment)) * 0.65)
            ) {
                chosen = q;
                break;
            }
        }
        if (!chosen) return null;
        rows.set(id, { p: chosen, size: sizes[j] });
    }
    return { proxy, rows, root, L, k };
}
// A pending component has only the edges that genuinely survived combat.
// When the straight whole-body reflow hits a cylinder, a disconnected
// component may take a physically swept detour without changing size,
// support, owner, or any surviving edge length.
function detourPending(w, a, old, target, solids, maxMove, actorContact) {
    const pending = a.snakeLoss,
        groups = [],
        seen = new Set();
    for (const id of a.ids) {
        if (seen.has(id)) continue;
        const ids = [id];
        seen.add(id);
        for (let i = 0; i < ids.length; i++)
            for (const j of a.ids)
                if (!seen.has(j) && (pending.parts[j].parent === ids[i] || pending.parts[ids[i]].parent === j)) {
                    ids.push(j);
                    seen.add(j);
                }
        groups.push(ids);
    }
    const rows = new Map(old);
    let moved = false;
    for (const ids of groups) {
        // The entire component translates rigidly, with the committed old radii.
        const aim = ids.reduce(
            (b, id) => {
                const p = old.get(id).p,
                    q = target.rows.get(id).p;
                return { x: b.x + q.x - p.x, y: b.y + q.y - p.y, z: b.z + q.z - p.z };
            },
            { x: 0, y: 0, z: 0 },
        );
        const L = H(aim.x, aim.y, aim.z);
        if (L < 1e-8) continue;
        const step = Math.min(maxMove, L / ids.length),
            delta = { x: (aim.x / L) * step, y: (aim.y / L) * step, z: (aim.z / L) * step };
        const candidate = (d) => {
            if (H(d.x, d.y, d.z) > maxMove + 1e-8) return null;
            const next = new Map();
            for (const id of ids) {
                const q = old.get(id),
                    p = { x: q.p.x + d.x, y: q.p.y + d.y, z: q.p.z + d.z },
                    r = q.size * 0.48;
                if (!flatSphereSweep(w, q.p, p, r, solids, r, true) || sweepActorPart(actorContact, id, q.p, p, r))
                    return null;
                next.set(id, { p, size: q.size });
            }
            for (const id of ids) {
                const par = pending.parts[id].parent;
                if (par != null) {
                    const x = old.get(id),
                        y = old.get(par),
                        p = next.get(id),
                        q = next.get(par);
                    if (!q || !flatLinkSweep(y.p, x.p, q.p, p.p, Math.min(x.size, y.size) * 0.48 * 0.65, solids))
                        return null;
                }
            }
            return next;
        };
        let best = candidate(delta);
        if (!best && actorContact) {
            // A disconnected actual component may follow the real tangent of its
            // blocked foreign body while preserving every surviving old link and
            // radius. The same complete sweep validates the candidate.
            for (const id of ids) {
                const q = old.get(id),
                    to = { x: q.p.x + delta.x, y: q.p.y + delta.y, z: q.p.z + delta.z },
                    h = sweepActorPart(actorContact, id, q.p, to, q.size * 0.48);
                if (!h) continue;
                const sign = -h.ny * delta.x + h.nx * delta.y >= 0 ? 1 : -1;
                for (const direction of [sign, -sign]) {
                    for (const fraction of [1, 0.5, 0.25, 0.125]) {
                        const travel = step * fraction,
                            radial = Math.min(0.005, travel * 0.01),
                            tangent = Math.sqrt(Math.max(0, travel * travel - radial * radial));
                        best = candidate({
                            x: h.nx * radial - h.ny * tangent * direction,
                            y: h.ny * radial + h.nx * tangent * direction,
                            z: 0,
                        });
                        if (best) break;
                    }
                    if (best) break;
                }
                if (best) break;
            }
        }
        if (!best) {
            // Tangential line travels outside the actual expanded circle. A small
            // outward radial component avoids a numerical equality at tangency.
            // Choose the direction around the shortest angular arc to the true goal.
            for (const id of ids) {
                const from = old.get(id),
                    p = from.p,
                    goal = target.rows.get(id).p,
                    r = from.size * 0.48;
                const to = { x: p.x + delta.x, y: p.y + delta.y, z: p.z + delta.z };
                for (const v of solids) {
                    if (flatSphereSweep(w, p, to, r, [v], r, true)) continue;
                    const dx = p.x - v.x,
                        dy = p.y - v.y,
                        len = H(dx, dy);
                    if (len < 1e-8) continue;
                    const theta = DetMath.atan2(dy, dx),
                        want = DetMath.atan2(goal.y - v.y, goal.x - v.x),
                        sign = bend(want - theta) >= 0 ? 1 : -1;
                    const nx = dx / len,
                        ny = dy / len;
                    for (const direction of [sign, -sign]) {
                        for (const scale of [1, 0.5, 0.25, 0.125]) {
                            const travel = step * scale,
                                radial = Math.min(0.005, travel * 0.01),
                                tangent = Math.sqrt(Math.max(0, travel * travel - radial * radial));
                            const d = {
                                x: nx * radial - ny * tangent * direction,
                                y: ny * radial + nx * tangent * direction,
                                z: 0,
                            };
                            best = candidate(d);
                            if (best) break;
                        }
                        if (best) break;
                    }
                    if (best) break;
                }
                if (best) break;
            }
        }
        if (best) {
            for (const [id, row] of best) rows.set(id, row);
            moved = true;
        }
    }
    return moved ? { done: false, held: false, rows } : null;
}

// Every retained actual sphere follows one common bounded fraction of the
// whole proposed reconstruction, with its true current/next physical radius.
// If any actual sphere sweep is invalid, the entire proposal is rejected.
// Old connected edges are retained only while their true length and sweep
// remain physical; they otherwise become explicit disconnected material.
export function recoverSnakeLoss(w, a, api) {
    const pending = a.snakeLoss;
    if (!pending || !a.ids.length) return null;
    if (a.air || a.roll || a.rollAngle || a.faultMotion || Math.abs(a.z) > 1e-6) {
        applySnakeLossMetadata(w, a);
        return { done: false, held: true, rows: new Map() };
    }
    const solids = authoredFlatSolids(w),
        first = rockPoint(w, w.rocks[a.ids[0]]),
        heading = DetMath.atan2(first.y - a.y, first.x - a.x),
        old = new Map(Array.from(a.ids, (id) => [id, { p: rockPoint(w, w.rocks[id]), size: pending.parts[id].size }]));
    let fallback = null,
        actorFallback = null;
    const commitPartial = (rows) => {
        for (const id of a.ids) {
            const e = pending.parts[id],
                p = rows.get(id);
            if (e.parent != null) {
                const par = rows.get(e.parent),
                    o = old.get(e.parent),
                    from = old.get(id),
                    rr = Math.min(p.size, par?.size ?? 0) * 0.48 * 0.65;
                if (
                    !par ||
                    Math.abs(D(p.p, par.p) - e.length) > 1e-6 ||
                    !flatLinkSweep(o.p, from.p, par.p, p.p, rr, solids, Math.min(o.size, from.size) * 0.48 * 0.65)
                ) {
                    e.parent = null;
                    e.length = null;
                }
            }
            e.size = p.size;
        }
        return { done: false, held: false, rows };
    };
    const maxMove = timeTravel(7); // existing retained snake reflow motion budget when core stationary
    for (const offset of [0, 0.35, -0.35, 0.78, -0.78, Math.PI / 2, -Math.PI / 2, Math.PI]) {
        const target = targetPose(w, a, api, solids, heading + offset);
        if (!target) continue;
        if (!fallback) fallback = target;
        const maxTravel = Math.max(...Array.from(a.ids, (id) => D(old.get(id).p, target.rows.get(id).p))),
            full = maxTravel <= maxMove;
        let fraction = full ? 1 : maxMove / maxTravel,
            actorLimited = false;
        for (let retry = 0; retry < 12; retry++, fraction *= 0.5) {
            const rows = new Map();
            let valid = true;
            for (const id of a.ids) {
                const from = old.get(id),
                    to = target.rows.get(id),
                    p = mix(from.p, to.p, fraction),
                    size = from.size + (to.size - from.size) * fraction;
                if (!flatSphereSweep(w, from.p, p, size * 0.48, solids, from.size * 0.48, true)) {
                    valid = false;
                    break;
                }
                if (sweepActorPart(api.actorContact, id, from.p, p, size * 0.48)) {
                    valid = false;
                    actorLimited = true;
                    break;
                }
                rows.set(id, { p, size });
            }
            if (!valid) continue;
            // Commit a physical new topology only at actual full target occupancy.
            if (fraction === 1) {
                const n = Math.min(12, a.ids.length);
                for (let j = 0; j < n; j++) {
                    const id = a.ids[j],
                        p = rows.get(id),
                        par = j ? rows.get(a.ids[j - 1]).p : target.root,
                        r = Math.min(p.size * 0.48, j ? rows.get(a.ids[j - 1]).size * 0.48 : api.coreRadius(a)) * 0.65;
                    if (Math.abs(D(par, p.p) - target.L) > 1e-6 || !flatLinkSweep(par, p.p, par, p.p, r, solids)) {
                        valid = false;
                        break;
                    }
                }
                if (!valid) continue;
                a.rig = target.proxy.rig;
                a.rig.ordinaryPhysical = true;
                a.rig.heightAware = true;
                a.rig.physicalContact = true;
                a.rig.blocked = false;
                a.rig.bodyZ = a.z;
                a.rig.validContacts = Array(n).fill(false);
                a.rig.trail = [{ x: a.x, y: a.y }, ...a.rig.segments.map((p) => ({ x: p.x, y: p.y }))];
                a.rigSpan = Math.max(0, ...a.rig.segments.map((p) => H(p.x - a.x, p.y - a.y)));
                delete a.snakeLoss;
                a.snakeReflow = false;
                return { done: true, held: false, rows };
            }
            // A surviving old edge stays exact. Only an actual foreign-contact
            // limited path defers this legal fraction while searching other targets.
            if (actorLimited) {
                if (!actorFallback || fraction > actorFallback.fraction) actorFallback = { rows, target, fraction };
                break;
            }
            return commitPartial(rows);
        }
    }
    if (actorFallback) {
        const detour = detourPending(w, a, old, actorFallback.target, solids, maxMove, api.actorContact);
        if (detour) {
            const movement = (rows) => a.ids.reduce((sum, id) => sum + D(old.get(id).p, rows.get(id).p), 0);
            if (movement(detour.rows) > movement(actorFallback.rows) + 1e-6) return detour;
        }
        return commitPartial(actorFallback.rows);
    }
    return (
        (fallback && detourPending(w, a, old, fallback, solids, maxMove, api.actorContact)) || {
            done: false,
            held: true,
            rows: new Map(),
        }
    );
}

// Unconnected but surviving magnetic material can still receive another
// actual loose stone. The new serial remains pending (no fictitious joint,
// traction or snap), and the ordinary repair debit is authorized only after
// the true swept contact center fits its real prospective sphere.
export function pendingSnakePickup(w, a, rock, freeRank) {
    if (!a.snakeLoss || !a.ids.length || a.faultMotion || a.air || a.roll || a.rollAngle || Math.abs(a.z) > 1e-6)
        return null;
    const n = a.ids.length,
        solids = authoredFlatSolids(w),
        point = w.rocks?.[rock.id] === rock ? rockPoint(w, rock) : rock,
        parents = idSlice(a.ids, 0, Math.min(12, n))
            .map((id) => ({ id, ...rockPoint(w, w.rocks[id]) }))
            .sort((p, q) => D(p, point) - D(q, point) || p.id - q.id);
    for (const parent of parents) {
        const wrap =
                n >= 12
                    ? { parent: parent.id, rank: freeRank(a, parent.id), angle: freeRank(a, parent.id) * 2.39996 }
                    : null,
            proxy = {
                ...a,
                ids: [...a.ids, rock.id],
                snakeWrap: wrap ? { ...a.snakeWrap, [rock.id]: wrap } : a.snakeWrap,
            },
            rad = w.ownedPartRadius(proxy, rock.id, n),
            pr = w.ownedPartRadius(a, parent.id, a.ids.indexOf(parent.id)),
            heading = DetMath.atan2(point.y - parent.y, point.x - parent.x);
        for (const angle of [
            heading,
            heading + 0.52,
            heading - 0.52,
            heading + 1.04,
            heading - 1.04,
            heading + Math.PI,
        ]) {
            const span = pr + rad,
                q = {
                    x: parent.x + DetMath.cos(angle) * span,
                    y: parent.y + DetMath.sin(angle) * span,
                    z: Math.max(parent.z, rad),
                };
            if (flatSphereSweep(w, q, q, rad, solids))
                return { ...q, index: n, pending: true, wrap, receiver: parent.id, radius: rad };
        }
    }
    return null;
}
export function pendingSnakeArrival(w, a, rock, pickup, hit = null) {
    if (
        !a.snakeLoss ||
        !pickup?.pending ||
        pickup.index !== a.ids.length ||
        !a.ids.includes(pickup.receiver) ||
        rockOwner(w, w.rocks[pickup.receiver]) !== a.id
    )
        return false;
    const n = a.ids.length,
        proxy = {
            ...a,
            ids: [...a.ids, rock.id],
            snakeWrap: pickup.wrap ? { ...a.snakeWrap, [rock.id]: pickup.wrap } : a.snakeWrap,
        },
        rad = w.ownedPartRadius(proxy, rock.id, n),
        solids = authoredFlatSolids(w);
    if (rad !== pickup.radius || !flatSphereSweep(w, pickup, pickup, rad, solids)) return false;
    return !hit || flatSphereSweep(w, hit, hit, rad, solids);
}
export function admitSnakeLossPart(w, a, r, partSize) {
    if (!a.snakeLoss) return;
    a.snakeLoss.parts[r.id] = {
        size: partSize(a, r.id, rockSlot(w, r)),
        parent: null,
        length: null,
        isPrimary: false,
        region: rockRegion(w, r),
    };
    applySnakeLossMetadata(w, a);
}
