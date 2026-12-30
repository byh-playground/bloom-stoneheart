import { FORM } from './rig.js';

// Detached DTO for the existing whole-pose transaction. No authority is written here.
export class WalkingPoseSnapshot {
    static capture(w, a, bodyContact, forceReach, { radius, d }) {
        if (w.phase !== 1 || a.air || a.roll || a.rollAngle || !a.poseReady) return null;
        const reach = Math.max(radius(a) * 3, a.rigSpan || 0) + 70;
        const barrierContact = a.form === FORM.BIPED && w.barriers.some((v) => !v.broken && d(a, v) < v.r + reach);
        const terrainContact =
            barrierContact || w.veins.some((v) => v.state && v.height >= 72 && d(a, v) < v.size + reach);
        if (!forceReach && !bodyContact && !terrainContact && !Number.isFinite(a.bipedContactHeartHeight)) return null;
        return {
            x: a.x,
            y: a.y,
            z: a.z,
            bodyYaw: a.bodyYaw,
            bodyX: a.bodyX,
            bodyY: a.bodyY,
            yaw: a.yaw,
            faceX: a.faceX,
            faceY: a.faceY,
            gait: a.gait ? structuredClone(a.gait) : null,
            rig: a.rig ? structuredClone(a.rig) : null,
            gaitFoot: a.gaitFoot,
            gaitPhase: a.gaitPhase,
            contactCount: a.contactCount,
            supportCount: a.supportCount,
            traction: a.traction,
            rigSpan: a.rigSpan,
            snakeReflow: a.snakeReflow,
            count: a.ids.length,
            bodyContactOnly: !terrainContact,
            barrierContact,
            ...(a.form !== 3 ? { grounded: a.grounded, groundZ: a.groundZ, groundId: a.groundId, vz: a.vz } : {}),
        };
    }
}
