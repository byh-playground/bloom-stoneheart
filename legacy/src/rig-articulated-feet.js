import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { countSupportIds } from './owner-id-table.js';
import { rockOwner, rockPlanted, rockPoint, rockSpecial, rockX, rockY, rockZ } from './rock-motion-columns.js';
import { REF_TICK, timeTravel } from './time.js';
import { faultAt } from './fault-site.js';
import { CONTACT_SKIN } from './gallery-articulated-contact.js';

// The ordinary articulated feet phase owns retained anchor identity, swing,
// striking foot return, physical knee/armor candidate and support accounting.
// Actual full-pose caller still accepts or rolls back the whole rig.
export function updateArticulatedFeet(w, a, dx, dy, holdFeet, distance, k, g, floor, geometry) {
    const {
        FORM,
        hypot,
        clamp,
        feetWanted,
        legLength,
        legHome,
        plantedOnFloor,
        landing,
        quadKickPhase,
        localHeight,
        free,
        twoBone,
        quadKneeAnatomy,
        legArmorParent,
        rigSocket,
        flatKneePlane,
    } = geometry;
    const wanted = feetWanted(a),
        active = a.footIds ? countSupportIds(a.footIds) : Math.min(wanted, a.ids.length),
        L1 = legLength(a),
        L2 = L1,
        max = L1 + L2 - 1 * k;
    const prior = new Map(g.legs.filter(Boolean).map((f) => [f.id, f]));
    for (let i = 0; i < wanted; i++) {
        const id = a.footIds?.[i] ?? a.ids[i];
        if (id === undefined || id < 0) {
            g.legs[i] = null;
            continue;
        }
        const _id = id,
            home = legHome(a, i),
            old = prior.get(id);
        if (old) {
            g.legs[i] = old;
            if (old.planted && !plantedOnFloor(w, a, old.p, 6 * k)) old.planted = false;
            if (old.swing && !plantedOnFloor(w, a, old.swing.to, 6 * k)) {
                old.swing = null;
                old.planted = false;
            }
            continue;
        }
        const dest = landing(w, a, home.foot, home.hip, max),
            r = w.rocks[id];
        const start = r && Number.isFinite(rockX(w, r)) ? rockPoint(w, r) : home.foot;
        const delta = hypot(start.x - home.hip.x, start.y - home.hip.y, start.z - home.hip.z),
            ratio = Math.min(1, max / (delta || 1)),
            q = {
                x: home.hip.x + (start.x - home.hip.x) * ratio,
                y: home.hip.y + (start.y - home.hip.y) * ratio,
                z: home.hip.z + (start.z - home.hip.z) * ratio,
            };
        g.legs[i] = {
            id,
            p: q,
            planted: !!dest && hypot(q.x - dest.x, q.y - dest.y, q.z - dest.z) < 1,
            swing: dest && hypot(q.x - dest.x, q.y - dest.y, q.z - dest.z) >= 1 ? { from: q, to: dest, t: 0 } : null,
        };
    }
    g.legs.length = wanted;
    if (a.form === 1) {
        const old = g.quadLoad ?? { x: 0, y: 0, z: 0 },
            goal = { x: 0, y: 0, z: 0 };
        // A poised kick first transfers its actual upper material toward the
        // three remaining physical supports, then releases and unloads.
        // A missing/unplanted/depleted anchor cannot supply this weight shift.
        if (
            a.wind > 0 &&
            a.attackLimb >= 0 &&
            a.attackLimb < 4 &&
            !a.air &&
            !a.faultMotion &&
            a.grounded &&
            !a.roll &&
            !a.rollAngle
        ) {
            const anchors = g.legs.filter(
                (f, i) =>
                    i !== a.attackLimb &&
                    f?.planted &&
                    rockOwner(w, w.rocks[f.id]) === a.id &&
                    rockPlanted(w, w.rocks[f.id]) &&
                    plantedOnFloor(w, a, f.p, 6 * k),
            );
            if (anchors.length === 3) {
                const q = w.quadSupportLoadTarget?.(a, anchors);
                if (q) {
                    const load = quadKickPhase(a.wind).load,
                        dx = q.x,
                        dy = q.y,
                        d = hypot(dx, dy),
                        ratio = d ? Math.min(1, (legLength(a) * 0.32) / d) : 0;
                    goal.x = dx * ratio * load;
                    goal.y = dy * ratio * load;
                    goal.z = -legLength(a) * 0.22 * load;
                }
            }
        }
        const dx = goal.x - old.x,
            dy = goal.y - old.y,
            dz = goal.z - old.z,
            d = hypot(dx, dy, dz),
            step = Math.min(1, timeTravel(3.4) / (d || 1));
        const q = { x: old.x + dx * step, y: old.y + dy * step, z: old.z + dz * step };
        if (hypot(q.x, q.y, q.z) > 1e-7) g.quadLoad = q;
        else delete g.quadLoad;
    }
    // The same real striking foot returns from its actual airborne anchor.
    // A successful physical landing is required before it is planted;
    // prioritize this replant instead of another unrelated diagonal step.
    if ((a.form === 1 || a.form === 2) && !a.wind && !holdFeet)
        for (let i = 0; i < wanted; i++) {
            const f = g.legs[i];
            if (!f?.attackFrom) continue;
            const h = legHome(a, i);
            f.attackFrom = null;
            if (!f.planted && !f.swing) {
                const dest =
                    landing(w, a, h.foot, h.hip, max, f.p) ?? landing(w, a, { ...f.p, z: h.foot.z }, h.hip, max, f.p);
                if (dest) f.swing = { from: { ...f.p }, to: dest, t: 0, attackReturn: true };
            }
        }
    let swinging = g.legs.some((f) => f?.swing),
        group = g.group;
    if (!swinging && !a.wind && !holdFeet) {
        const candidates = g.legs
            .map((f, i) => ({ i, f, h: legHome(a, i) }))
            .filter(
                (z) =>
                    z.f &&
                    !(a.wind && z.i === a.attackLimb) &&
                    (!z.f.planted ||
                        hypot(z.f.p.x - z.h.foot.x, z.f.p.y - z.h.foot.y) >
                            Math.max(6 * k, (distance * 1.9) / REF_TICK)),
            );
        if (candidates.length) {
            let selected = candidates.filter((z) => (Math.floor(z.i / 2) + (z.i % 2)) % 2 === group);
            if (!selected.length) selected = candidates.slice(0, 1);
            for (const { i, f, h } of selected) {
                let target = {
                        ...h.foot,
                        x: h.foot.x + (dx * 3.2) / REF_TICK,
                        y: h.foot.y + (dy * 3.2) / REF_TICK,
                    },
                    dest =
                        landing(w, a, target, h.hip, max, f.p) ??
                        (!f.planted
                            ? (landing(w, a, { ...f.p, z: h.foot.z }, h.hip, max, f.p) ??
                              landing(w, a, { ...h.hip, z: h.foot.z }, h.hip, max, f.p))
                            : null);
                if (dest) {
                    f.swing = { from: { ...f.p }, to: dest, t: 0 };
                    f.planted = false;
                }
            }
            g.group = 1 - group;
        }
    }
    let contacts = 0,
        span = 0;
    for (let i = 0; i < wanted; i++) {
        let f = g.legs[i],
            h = legHome(a, i);
        if (!f) continue;
        if (a.wind > 0 && i === a.attackLimb) {
            if (!f.attackFrom) f.attackFrom = { ...f.p };
            const kick = a.form === 1 ? quadKickPhase(a.wind) : null,
                t = kick?.t ?? clamp((12 - a.wind) / 12, 0, 1),
                reachDir = DetMath.atan2(a.attackY - h.hip.y, a.attackX - h.hip.x),
                stroke = kick
                    ? kick.pull
                    : t < 0.42
                      ? -DetMath.sin(((t / 0.42) * Math.PI) / 2)
                      : -1 + 2 * DetMath.sin((((t - 0.42) / 0.58) * Math.PI) / 2),
                wanted = {
                    x:
                        h.foot.x +
                        DetMath.cos(reachDir) * stroke * 18 * k +
                        (a.form === 2 ? -DetMath.sin(reachDir) * DetMath.sin(Math.PI * t) * 12 * k : 0),
                    y:
                        h.foot.y +
                        DetMath.sin(reachDir) * stroke * 18 * k +
                        (a.form === 2 ? DetMath.cos(reachDir) * DetMath.sin(Math.PI * t) * 12 * k : 0),
                    z: h.foot.z + (kick ? kick.lift * 10 : DetMath.sin(Math.PI * t) * 16) * k,
                },
                rr = hypot(wanted.x - h.hip.x, wanted.y - h.hip.y, wanted.z - h.hip.z),
                ratio = Math.min(1, max / (rr || 1)),
                q = {
                    x: h.hip.x + (wanted.x - h.hip.x) * ratio,
                    y: h.hip.y + (wanted.y - h.hip.y) * ratio,
                    z: h.hip.z + (wanted.z - h.hip.z) * ratio,
                };
            const u = kick ? clamp(t / 0.2, 0, 1) : clamp(t * 3, 0, 1);
            if (free(w, q.x, q.y, 4 * k, q.z))
                f.p = {
                    x: f.attackFrom.x + (q.x - f.attackFrom.x) * u,
                    y: f.attackFrom.y + (q.y - f.attackFrom.y) * u,
                    z: f.attackFrom.z + (q.z - f.attackFrom.z) * u,
                };
            f.planted = false;
            f.swing = null;
        } else if (f.swing && !holdFeet) {
            f.attackFrom = null;
            let s = f.swing,
                t = Math.min(1, (s.t += REF_TICK) / 5),
                u = t * t * (3 - 2 * t);
            const next = {
                x: s.from.x + (s.to.x - s.from.x) * u,
                y: s.from.y + (s.to.y - s.from.y) * u,
                z: s.attackReturn
                    ? s.from.z + (s.to.z - s.from.z) * u
                    : (floor &&
                      (floor.kind !== 'bank' ||
                          a.groundZ < -0.001 ||
                          localHeight(w, a, s.from.x, s.from.y) != null ||
                          localHeight(w, a, s.to.x, s.to.y) != null)
                          ? s.from.z + (s.to.z - s.from.z) * u
                          : h.foot.z) +
                      DetMath.sin(Math.PI * t) * 10 * k,
            };
            if (w.veinPartSweep?.(f.p, next, 5 * k)) {
                // Genuine foot obstruction: choose a reachable new landing
                // from its current world anchor, not from stale swing start.
                const dest =
                    landing(w, a, h.foot, h.hip, max, f.p) ??
                    landing(w, a, { ...f.p, z: h.foot.z }, h.hip, max, f.p) ??
                    landing(w, a, { ...h.hip, z: h.foot.z }, h.hip, max, f.p);
                f.swing = dest ? { from: { ...f.p }, to: dest, t: 0 } : null;
                f.planted =
                    !dest &&
                    Math.abs(f.p.z - h.foot.z) < 0.25 &&
                    plantedOnFloor(w, a, f.p, 6 * k) &&
                    free(w, f.p.x, f.p.y, 5 * k, localHeight(w, a, f.p.x, f.p.y) == null ? 0 : f.p.z);
            } else {
                f.p = next;
                if (t === 1) {
                    f.swing = null;
                    f.planted =
                        plantedOnFloor(w, a, f.p, 6 * k) &&
                        free(w, f.p.x, f.p.y, 5 * k, localHeight(w, a, f.p.x, f.p.y) == null ? 0 : f.p.z);
                }
            }
        }
        if (!(a.wind && i === a.attackLimb)) f.attackFrom = null;
        if (hypot(f.p.x - h.hip.x, f.p.y - h.hip.y, f.p.z - h.hip.z) > max) {
            let dest =
                landing(w, a, h.foot, h.hip, max, f.p) ?? landing(w, a, { ...f.p, z: h.foot.z }, h.hip, max, f.p);
            if (dest) {
                f.planted = false;
                if (!f.swing) f.swing = { from: { ...f.p }, to: dest, t: 0 };
            } else f.planted = false;
        }
        const reach = hypot(f.p.x - h.hip.x, f.p.y - h.hip.y, f.p.z - h.hip.z);
        if (reach > max) {
            if (holdFeet) {
                g.blocked = true;
                return;
            }
            f.planted = false;
            let u = max / reach;
            f.p = {
                x: h.hip.x + (f.p.x - h.hip.x) * u,
                y: h.hip.y + (f.p.y - h.hip.y) * u,
                z: h.hip.z + (f.p.z - h.hip.z) * u,
            };
        }
        // Settle the same real foot endpoint as the collider before solving
        // its knee. The swing schedule retains its destination and time; a
        // capped final touchdown continues toward that destination next tick.
        const actual = w.rocks[f.id],
            actualPoint = actual ? (w.rockMotion ? rockPoint(w, actual) : actual) : null;
        if (a.poseReady && actual && Number.isFinite(actualPoint.x)) {
            const bound = Math.max(timeTravel(16), distance + timeTravel(9)),
                travel = hypot(f.p.x - actualPoint.x, f.p.y - actualPoint.y, f.p.z - actualPoint.z);
            if (travel > bound + 1e-7) {
                const target = f.p,
                    u = bound / travel;
                f.p = {
                    x: actualPoint.x + (target.x - actualPoint.x) * u,
                    y: actualPoint.y + (target.y - actualPoint.y) * u,
                    z: actualPoint.z + (target.z - actualPoint.z) * u,
                };
                if (!f.swing) f.swing = { from: { ...f.p }, to: target, t: 0 };
                f.planted = false;
            }
        }
        if (
            f.planted &&
            (!plantedOnFloor(w, a, f.p, 6 * k) ||
                !free(w, f.p.x, f.p.y, 5 * k, localHeight(w, a, f.p.x, f.p.y) == null ? 0 : f.p.z))
        )
            f.planted = false;
        if (f.planted) contacts++;
        f.hip = h.hip;
        const m = w.rockMotion,
            actualOldKnee =
                actual && Number.isFinite(m ? m.kneeX[actual.id] : actual.kneeX)
                    ? {
                          x: m ? m.kneeX[actual.id] : actual.kneeX,
                          y: m ? m.kneeY[actual.id] : actual.kneeY,
                          z: m ? m.kneeZ[actual.id] : actual.kneeZ,
                      }
                    : f.knee;
        let alternateKnees = [];
        const knee = twoBone(
            h.hip,
            f.p,
            L1,
            L2,
            h.side,
            a.bodyX,
            a.bodyY,
            a.form === 1 ? (i < 2 ? -1 : 1) : 0,
            actualOldKnee,
        );
        if (!knee) {
            // Reject this whole ordinary pose, never translate a planted foot to
            // GameKit's clamped end. The full coupled contact solver may try a
            // legal alternative using real committed geometry.
            g.kitReachRejected = { id: f.id, hip: { ...h.hip }, foot: { ...f.p }, upper: L1, lower: L2 };
            g.blocked = true;
            f.knee = actualOldKnee ?? { ...h.hip };
            continue;
        }
        // Keep the same links and real foot, but allow a spider to fold a knee
        // around a pillar rather than forcing the outward knee plane through it.
        const clearKnee = (q) =>
            quadKneeAnatomy(a, h.hip, f.p, q) &&
            [
                q,
                {
                    x: (q.x + h.hip.x) / 2,
                    y: (q.y + h.hip.y) / 2,
                    z: (q.z + h.hip.z) / 2,
                },
                { x: (q.x + f.p.x) / 2, y: (q.y + f.p.y) / 2, z: (q.z + f.p.z) / 2 },
            ].every((p) => free(w, p.x, p.y, 4.8 * k, p.z));
        if ((a.form === 2 || a.form === 1) && f.knee) {
            // The knee circle is determined by two exact physical link lengths.
            // Project the preceding knee onto this circle, then rotate the bend
            // plane a bounded arc instead of flipping between pole vectors.
            const hx = f.p.x - h.hip.x,
                hy = f.p.y - h.hip.y,
                hz = f.p.z - h.hip.z;
            const d = hypot(hx, hy, hz) || 0.001,
                ux = hx / d,
                uy = hy / d,
                uz = hz / d;
            const cx = (h.hip.x + f.p.x) / 2,
                cy = (h.hip.y + f.p.y) / 2,
                cz = (h.hip.z + f.p.z) / 2;
            const rr = Math.sqrt(Math.max(0, L1 * L1 - (d * d) / 4));
            const priorKnee = a.form === 1 ? actualOldKnee : f.knee;
            let vx = priorKnee.x - cx,
                vy = priorKnee.y - cy,
                vz = priorKnee.z - cz;
            const proj = vx * ux + vy * uy + vz * uz;
            vx -= proj * ux;
            vy -= proj * uy;
            vz -= proj * uz;
            const vm = hypot(vx, vy, vz);
            if (vm < 1e-6 || rr < 1e-6) f.knee = knee;
            else {
                vx /= vm;
                vy /= vm;
                vz /= vm;
                const bx = uy * vz - uz * vy,
                    by = uz * vx - ux * vz,
                    bz = ux * vy - uy * vx;
                const nx = knee.x - cx,
                    ny = knee.y - cy,
                    nz = knee.z - cz;
                const want = DetMath.atan2(nx * bx + ny * by + nz * bz, nx * vx + ny * vy + nz * vz);
                const point = (theta) => ({
                    x: cx + rr * (vx * DetMath.cos(theta) + bx * DetMath.sin(theta)),
                    y: cy + rr * (vy * DetMath.cos(theta) + by * DetMath.sin(theta)),
                    z: cz + rr * (vz * DetMath.cos(theta) + bz * DetMath.sin(theta)),
                });
                const step = clamp(want, -0.45, 0.45);
                const options = [step, 0, 0.22, -0.22, 0.45, -0.45].map(point);
                if (a.form === 1) {
                    // Exact lower-hemisphere boundary on the same physical circle.
                    // If the preferred arc direction is blocked, seek nearest
                    // reachable lower bend rather than switching to the other side.
                    const A = rr * vz,
                        B = rr * bz,
                        amp = hypot(A, B);
                    if (amp > 1e-8) {
                        const v = DetMath.atan2(B, A),
                            e = DetMath.acos(clamp((h.hip.z - cz) / amp, -1, 1));
                        for (const t of [v - e, v + e]
                            .map((t) => DetMath.atan2(DetMath.sin(t), DetMath.cos(t)))
                            .sort((a, b) => Math.abs(a) - Math.abs(b)))
                            if (Math.abs(t) <= 0.45 + 1e-8) options.push(point(t));
                    }
                }
                alternateKnees = options;
                f.knee = options.find(clearKnee) ?? (a.form === 1 ? knee : options[0]);
            }
        } else f.knee = knee;
        // A 50ms swing sample can move a distal armor socket farther than the
        // foot itself. Keep the real sagittal two-bone pose and retained serials
        // within the same existing per-second physical travel budget. Only a
        // swinging foot is eligible; no planted anchor is translated.
        if (a.form === FORM.QUAD && f.swing && a.poseReady && actual) {
            const bound = Math.max(timeTravel(16), distance + timeTravel(9)),
                armor = [];
            for (let j = 0; j < a.ids.length; j++) {
                const parent = legArmorParent(a, j);
                if (parent >= 0 && a.ids[parent] === f.id) armor.push(j);
            }
            const fits = () =>
                armor.every((j) => {
                    const r = w.rocks[a.ids[j]],
                        q = rigSocket(a, j, rockSpecial(w, r));
                    return hypot(q.x - rockX(w, r), q.y - rockY(w, r), q.z - rockZ(w, r)) <= bound + 1e-7;
                });
            if (!fits()) {
                const wantedFoot = f.p,
                    wantedKnee = f.knee;
                let accepted = false;
                for (const fraction of [0.9, 0.75, 0.5, 0.25, 0]) {
                    f.p = {
                        x: actualPoint.x + (wantedFoot.x - actualPoint.x) * fraction,
                        y: actualPoint.y + (wantedFoot.y - actualPoint.y) * fraction,
                        z: actualPoint.z + (wantedFoot.z - actualPoint.z) * fraction,
                    };
                    if (
                        hypot(f.p.x - h.hip.x, f.p.y - h.hip.y, f.p.z - h.hip.z) > max + 1e-7 ||
                        !free(w, f.p.x, f.p.y, 5 * k, f.p.z) ||
                        w.veinPartSweep?.(actualPoint, f.p, 5 * k)
                    )
                        continue;
                    f.knee = twoBone(h.hip, f.p, L1, L2, h.side, a.bodyX, a.bodyY, i < 2 ? -1 : 1, actualOldKnee);
                    if (f.knee && fits() && clearKnee(f.knee)) {
                        f.planted = false;
                        accepted = true;
                        break;
                    }
                    if (fraction === 0) {
                        f.p = wantedFoot;
                        f.knee = wantedKnee;
                    }
                }
                // If all samples were rejected by foot geometry, retain the original
                // candidate for the existing full actual world contact transaction.
                if (!accepted) {
                    f.p = wantedFoot;
                    f.knee = wantedKnee;
                }
            }
        }
        const capsuleR = 2 * k;
        if (w.reef && a.grounded && !a.faultMotion && f.knee.z < capsuleR - CONTACT_SKIN) {
            const cx = (h.hip.x + f.p.x) / 2,
                cy = (h.hip.y + f.p.y) / 2,
                reach = L1 + capsuleR;
            if (!faultAt(w, cx, cy, reach)) {
                const maxMove = Math.max(timeTravel(16), distance + timeTravel(9)),
                    legal = (q) =>
                        q.z >= capsuleR - CONTACT_SKIN &&
                        (!actualOldKnee ||
                            hypot(q.x - actualOldKnee.x, q.y - actualOldKnee.y, q.z - actualOldKnee.z) <=
                                maxMove + 1e-7) &&
                        clearKnee(q);
                const repaired =
                    alternateKnees.find(legal) ??
                    flatKneePlane(h.hip, f.p, f.knee, actualOldKnee, L1, capsuleR, maxMove, clearKnee);
                if (repaired) f.knee = repaired;
                // If no bounded bend is feasible, the dry whole-pose transaction
                // detects the actual invalid capsule and resolves/rejects the root.
            }
        }
        span = Math.max(span, hypot(f.p.x - a.x, f.p.y - a.y));
    }
    a.contactCount = contacts;
    a.supportCount = active;
    a.rigSpan = span;
    a.traction =
        clamp(contacts / Math.max(1, Math.min(wanted * 0.5, a.ids.length * 0.28)), 0, 1) *
        (active / Math.max(2, Math.min(wanted, a.ids.length - 1)));
}
