import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { DT, REFERENCE_TPS } from './time.js';
import { ownerTopologyRevision } from './owner-id-table.js';
const xyz = (p) => ({ x: p.x, y: p.y, z: p.z }),
    finite = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z),
    H = DetMath.hypot;
// Preserve the authored magnetic stiffness (13+stage*.75, legacy .35
// velocity blend), but remove its underdamped oscillation.  Critical
// damping is analytic in elapsed seconds, not a frame-specific speed cap.
export const magnetFrequency = (f) => Math.sqrt(-DetMath.log(0.65) * REFERENCE_TPS * f);
export function receiverIdentity(a, s, r, motion = null) {
    const role = s.pending
        ? 'pending'
        : s.dryAppend
          ? 'append'
          : s.insertion
            ? 'insertion'
            : s.wrap
              ? 'wrap'
              : s.articulatedReceiver
                ? 'articulated'
                : 'ordinary';
    const topology = a.ids.join(',') + '/' + (a.footIds?.join(',') ?? '');
    return [
        a.id,
        a.form,
        ownerTopologyRevision(a),
        topology,
        r.serial,
        r.generation,
        +!!(motion?.special ? motion.special[r.id] : r.special),
        role,
        s.index ?? '',
        s.cell ?? '',
        s.receiver ?? '',
        s.wrap?.parent ?? '',
        s.wrap?.rank ?? '',
        s.wrap?.angle ?? '',
        s.role ?? '',
    ].join('|');
}
export function receiverAnchor(a, s) {
    if (s.wrap?.parent !== undefined) return s.wrap.parent;
    if (s.receiver !== undefined) return s.receiver;
    if (a.form === 3) {
        if (s.dryAppend) return a.ids.at(-1) ?? -1;
        if (s.insertion) return a.ids[Math.min(s.index ?? 0, a.ids.length - 1)] ?? -1;
        if (s.index !== undefined) return a.ids[s.index] ?? -1;
    }
    return -1;
}
// Stop only the already magnetic component when the authorized receiver
// vanishes. Preserve an actual separating bounce or shot/impact.
export function releaseMagnet(r, state = r.magnetArrival, motion = null) {
    if (!state) return;
    const p = state.target,
        dx = p.x - (motion?.x ? motion.x[r.id] : r.x),
        dy = p.y - (motion?.y ? motion.y[r.id] : r.y),
        dz = p.z - (motion?.z ? motion.z[r.id] : r.z),
        d = H(dx, dy, dz);
    const inward = d
        ? ((motion ? motion.vx[r.id] : r.vx) * dx +
              (motion ? motion.vy[r.id] : r.vy) * dy +
              (motion ? motion.vz[r.id] : r.vz) * dz) /
          d
        : 0;
    if (
        !(motion?.shot ? motion.shot[r.id] : r.shot) &&
        !(motion?.spent ? motion.spent[r.id] : r.spent) &&
        (motion?.owner ? motion.owner[r.id] : r.owner) < 0 &&
        inward > 0
    ) {
        const f = 1 - DetMath.exp(-2 * state.omega * DT),
            t = (inward * f) / d;
        if (motion) {
            motion.vx[r.id] -= dx * t;
            motion.vy[r.id] -= dy * t;
            motion.vz[r.id] -= dz * t;
        } else {
            r.vx -= dx * t;
            r.vy -= dy * t;
            r.vz -= dz * t;
        }
    }
    delete r.magnetArrival;
}
export function boundedMagnetStep(r, target, dt = DT, motion = null) {
    const dx = target.x - (motion?.x ? motion.x[r.id] : r.x),
        dy = target.y - (motion?.y ? motion.y[r.id] : r.y),
        dz = target.z - (motion?.z ? motion.z[r.id] : r.z),
        L = H(dx, dy, dz);
    if (L === 0) {
        if (motion) motion.setLinear(r.id, 0, 0, 0);
        else r.vx = r.vy = r.vz = 0;
        return true;
    }
    // Correct the actual velocity, not the position. No crossing the
    // target plane with residual momentum: if braking would arrive this
    // tick, the normal swept receiving contact still decides ownership.
    const along =
        (((motion ? motion.vx[r.id] : r.vx) * dx +
            (motion ? motion.vy[r.id] : r.vy) * dy +
            (motion ? motion.vz[r.id] : r.vz) * dz) *
            dt) /
        L;
    if (along >= L) {
        if (motion) motion.setLinear(r.id, dx / dt, dy / dt, dz / dt);
        else {
            r.vx = dx / dt;
            r.vy = dy / dt;
            r.vz = dz / dt;
        }
        return true;
    }
    return false;
}
// priorTarget is the exact previous committed target only for the same
// receiver; otherwise the real anchor translation is the best available
// motion witness (no velocity fabricated from a switched destination).
export function advanceMagnetArrival(
    r,
    target,
    { owner, key, tick, f, anchorDelta = null, trackTarget = true, dt = DT, motion = null },
) {
    const prev = r.magnetArrival,
        continuous = !!(
            prev &&
            prev.owner === owner &&
            prev.key === key &&
            prev.tick === tick - 1 &&
            (motion?.claim ? motion.claim[r.id] : r.claim) === owner
        ),
        omega = magnetFrequency(f);
    if (prev && !continuous) releaseMagnet(r, prev, motion);
    const start =
            continuous && trackTarget && finite(prev.target)
                ? prev.target
                : finite(anchorDelta)
                  ? { x: target.x - anchorDelta.x, y: target.y - anchorDelta.y, z: target.z - anchorDelta.z }
                  : xyz(target),
        decay = DetMath.exp(-omega * dt),
        targetVelocity = {},
        endVelocity = {};
    for (const k of ['x', 'y', 'z']) {
        const vk = 'v' + k,
            q = motion?.[k] ? motion[k][r.id] : r[k],
            vt = (target[k] - start[k]) / dt,
            e = start[k] - q,
            u = (motion ? motion[vk][r.id] : r[vk]) - vt,
            e1 = (e + (omega * e - u) * dt) * decay;
        // Exact integrated displacement of a critically damped relative
        // coordinate. The simulation consumes this as its real step velocity.
        const value = (target[k] - e1 - q) / dt;
        if (motion) motion[vk][r.id] = value;
        else r[vk] = value;
        targetVelocity[vk] = vt;
        endVelocity[vk] = vt + (u + omega * (omega * e - u) * dt) * decay;
    }
    const clipped = boundedMagnetStep(r, target, dt, motion);
    const state = {
        owner,
        key,
        tick,
        omega,
        target: xyz(target),
        previous: xyz(start),
        continuous: continuous && trackTarget,
        targetVelocity,
        endVelocity: clipped ? { ...targetVelocity } : endVelocity,
    };
    r.magnetArrival = state;
    return state;
}
