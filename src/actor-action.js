import { BodyStrike } from './body-strike.js';
import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockSlot, rockSpecial } from './rock-motion-columns.js';
import { DT, advanceReference, timeBlend } from './time.js';
import { scale } from './world-display-shared.js';
// Actual accepted displacement drives rotation. Existing timers advance once.
export function advanceActorTimers(a, priorY, rollStoppedAtVein, TAU) {
    if (a.roll) {
        const actual = Math.max(0, (a.x - a.prevX) * (a.rollFX ?? a.fx) + (a.y - priorY) * (a.rollFY ?? a.fy)),
            rr = 21 * scale(a.ids.length);
        a.rollAngle = (a.rollAngle + actual / Math.max(12, rr)) % TAU;
        if (!a.ids.length) a.roll = 0;
        // Preserve this step's real rotation. Ordinary timer decrement
        // enters the existing upright recovery on the following tick.
        else if (rollStoppedAtVein) a.roll = 1;
    } else if (a.rollAngle) {
        let nearest = a.rollAngle > Math.PI ? TAU : 0;
        a.rollAngle += (nearest - a.rollAngle) * timeBlend(0.35);
        if (Math.abs(nearest - a.rollAngle) < 0.045) a.rollAngle = 0;
    }
    a.step += DetMath.hypot(a.vx, a.vy) * DT;
    for (const k of ['cool', 'roll', 'rollCd', 'leapCd', 'hit', 'recover', 'grit', 'gritResist', 'evade'])
        if (a[k] > 0) a[k] = advanceReference(a[k]);
}
// Existing authored and ordinary attack decision/commit/release. It runs after
// timer progression and before mine preview/rig settlement as before.
export function advanceActorCombat(a, baseSocket) {
    if (this.phase === 1) {
        if (BodyStrike.advance(this, a)) return;
        a.aim = a.escapeGoal ? -1 : this.targetFor(a);
        if (a.wind > 0) advanceCommittedWind.call(this, a);
        else if (!a.cool && a.aim >= 0) beginActorWind.call(this, a, baseSocket);
        if (!a.wind) {
            a.attackCommit = null;
            a.throwId = -1;
            a.attackLimb = -1;
            a.throwOrigin = null;
            a.target = -1;
        }
    } else if (a.wind > 0 && (a.wind = advanceReference(a.wind)) === 0) {
        this.shot(a, this.actors[a.target]);
    }
}
function advanceCommittedWind(a) {
    const b = this.actors[a.target],
        plan = b && this.plan(a, b, a.throwId);
    if (!b || (!a.attackCommit && !this.engageIntent(a, b)) || !plan) {
        this.cancelWind(a);
    } else {
        a.aim = a.target;
        a.wind = advanceReference(a.wind);
        if (a.wind <= (a.form ? 8 : 6) && !a.attackCommit) {
            a.attackCommit = {
                x: plan.aim.x,
                y: plan.aim.y,
                z: plan.aim.z,
                tick: this.t,
            };
            this.event('commit', a.attackCommit.x, a.attackCommit.y, a.id, a.target);
            Object.assign(this.events.at(-1), {
                aimZ: a.attackCommit.z,
                rock: a.throwId,
                serial: this.rocks[a.throwId].serial,
                form: a.form,
            });
        }
        a.attackX = a.attackCommit?.x ?? b.x;
        a.attackY = a.attackCommit?.y ?? b.y;
        const driving = forwardStroke.call(this, a);
        if (!a.wind || driving) {
            const fired = this.shot(a, b);
            if (fired || !a.wind) {
                a.wind = 0;
                a.throwId = -1;
                a.target = -1;
            }
        }
    }
}
function beginActorWind(a, baseSocket) {
    a.target = a.aim;
    a.attackCommit = null;
    a.attackLimb = this.attackLeg(a, this.actors[a.target]);
    a.throwId = this.projectile(a, this.actors[a.target]);
    a.attackX = this.actors[a.target].x;
    a.attackY = this.actors[a.target].y;
    const r = this.rocks[a.throwId],
        q = baseSocket(a, rockSlot(this, r), rockSpecial(this, r)),
        dx = q.x - a.x,
        dy = q.y - a.y;
    if (a.form === 3) {
        const tx = a.attackX - this.rockMotion.x[r.id],
            ty = a.attackY - this.rockMotion.y[r.id],
            m = DetMath.hypot(tx, ty) || 1;
        a.attackTailX = this.rockMotion.x[r.id];
        a.attackTailY = this.rockMotion.y[r.id];
        a.attackDirX = tx / m;
        a.attackDirY = ty / m;
        a.attackSide = tx * a.bodyY - ty * a.bodyX < 0 ? -1 : 1;
    }
    a.throwOrigin = [dx * a.faceY - dy * a.faceX, dx * a.faceX + dy * a.faceY, q.z - a.z];
    a.wind = 12;
    this.event('wind', a.x, a.y, a.id, a.target);
    Object.assign(this.events.at(-1), {
        form: a.form,
        limb: a.attackLimb,
        rock: a.throwId,
        serial: r.serial,
    });
}

function forwardStroke(a) {
    const payload = this.rocks[a.throwId],
        moving =
            payload &&
            DetMath.hypot(this.rockMotion.poseVX[payload.id] || 0, this.rockMotion.poseVY[payload.id] || 0) > 18;
    // Release at the actual forward stroke, not an arbitrary timer
    // endpoint after a tail has already come to rest.
    const driving =
        a.form &&
        a.wind <= 5 &&
        moving &&
        (this.rockMotion.poseVX[payload.id] || 0) * (a.attackX - this.rockMotion.x[payload.id]) +
            (this.rockMotion.poseVY[payload.id] || 0) * (a.attackY - this.rockMotion.y[payload.id]) >
            0;
    return driving;
}
