import { deterministicMath as DetMath } from './gamekit/deterministic.js';
// One lease per actual next owned slot. The lease is identity-scoped and
// expires only when physical arrival fails its own damping/clearance contract.
const H = DetMath.hypot;
// A supplied motion table explicitly identifies a live native row. Plain
// fixtures/proposals omit it, so equal numeric IDs cannot alias native XYZ.
const distance = (r, p, motion = null) =>
    H(
        (motion?.x ? motion.x[r.id] : r.x) - p.x,
        (motion?.y ? motion.y[r.id] : r.y) - p.y,
        (motion?.z ? motion.z[r.id] : r.z) - p.z,
    );
function envelopeTime(e, u, omega, capture, dt) {
    // A critically damped relative coordinate has envelope
    // (|e| + (omega|e|+|u|)t) exp(-omega*t). Find the first discrete
    // upper witness inside the existing physical receiver window. This
    // is derived from the actual controller, not a gameplay TTL.
    if (!(Number.isFinite(e) && Number.isFinite(u) && omega > 0 && capture > 0 && dt > 0)) return dt;
    let t = dt;
    while ((e + (omega * e + u) * t) * DetMath.exp(-omega * t) > capture) t *= 2;
    let lo = u / (omega * (omega * e + u) || 1),
        hi = t;
    if (hi <= lo) return Math.max(dt, hi + dt);
    for (let i = 0; i < 48; i++) {
        const q = (lo + hi) / 2;
        if ((e + (omega * e + u) * q) * DetMath.exp(-omega * q) > capture) lo = q;
        else hi = q;
    }
    return Math.max(dt, hi + dt);
}
export function reservationMayAcquire(r, owner, key, s, window, motion = null) {
    const f = r.magneticFailure;
    if (!f) return true;
    if (f.serial !== r.serial || f.generation !== r.generation || f.owner !== owner || f.key !== key) return true;
    // No repeated attempt while the same failed physical approach remains
    // unchanged; natural approach of receiver/rock, or a real slot change,
    // proves a fresh opportunity rather than a perpetual tether.
    return distance(r, s, motion) + window < f.distance;
}
export function rememberMagneticFailure(r, owner, key, s, why, motion = null) {
    r.magneticFailure = {
        owner,
        key,
        serial: r.serial,
        generation: r.generation,
        distance: distance(r, s, motion),
        why,
    };
}
export function startingReservation(r, state, prior, window, dt, motion) {
    const q = prior?.reservation;
    if (q && q.serial === r.serial && q.generation === r.generation && q.owner === state.owner && q.key === state.key) {
        state.reservation = q;
        return;
    }
    const e = distance(r, state.target, motion),
        u = H(
            motion.vx[r.id] - state.targetVelocity.vx,
            motion.vy[r.id] - state.targetVelocity.vy,
            motion.vz[r.id] - state.targetVelocity.vz,
        );
    state.reservation = {
        serial: r.serial,
        generation: r.generation,
        owner: state.owner,
        key: state.key,
        window,
        checkpoint: e,
        deadline: state.tick * dt + envelopeTime(e, u, state.omega, window, dt),
    };
    delete r.magneticFailure;
}
export function reservationProgress(r, state, dt, motion) {
    const q = state.reservation;
    if (!q) return true;
    const e = distance(r, state.target, motion),
        now = state.tick * dt;
    if (now <= q.deadline) return true;
    // An entire existing receiver-window reduction is a real finite
    // improvement; recompute the actual damping horizon from the new
    // distance/relative velocity. Positive progress cannot renew forever.
    if (e + q.window < q.checkpoint) {
        const u = H(
            motion.vx[r.id] - state.targetVelocity.vx,
            motion.vy[r.id] - state.targetVelocity.vy,
            motion.vz[r.id] - state.targetVelocity.vz,
        );
        q.checkpoint = e;
        q.deadline = now + envelopeTime(e, u, state.omega, q.window, dt);
        return true;
    }
    rememberMagneticFailure(r, state.owner, state.key, state.target, 'approach-no-progress', motion);
    return false;
}

export function actualContactReentry(r, s, window, authorize, motion = null) {
    // A previously refused arrival is allowed to try again without an arbitrary
    // cooldown if its *actual current* point is now within the same native
    // planar/vertical receiving window and passes the complete real admission.
    const contact =
        H((motion?.x ? motion.x[r.id] : r.x) - s.x, (motion?.y ? motion.y[r.id] : r.y) - s.y) <= window &&
        Math.abs((motion?.z ? motion.z[r.id] : r.z) - s.z) <= window;
    return contact && authorize();
}
