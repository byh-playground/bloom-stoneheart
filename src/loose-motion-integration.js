import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint } from './rock-motion-columns.js';
import { DT, timeBlend, timeTravel } from './time.js';
import { SPENT_GRAVITY } from './spent-release.js';
import {
    receiverAnchor,
    receiverIdentity,
    advanceMagnetArrival,
    boundedMagnetStep,
    releaseMagnet,
} from './magnetic-arrival.js';
import { startingReservation } from './magnetic-reservation.js';
import { faultAt } from './fault-site.js';
import { fluidVelocity } from './water-physics.js';
import { rampRockAcceleration } from './slope-mineral.js';
import { resolveLooseBank } from './loose-contact.js';
import { usesGalleryShellJoint } from './snake-shell-joint.js';

// One real velocity integration per loose row, followed by existing
// environmental constraints. Contact resolution still sees that swept path.
export function integrateLooseProposals(context) {
    const { coordinator, magneticProposals, motions, socket } = context;
    for (const proposal of magneticProposals) {
        const { r, start, rockFloor, rockFluid } = proposal;
        let { to, pickup } = proposal,
            magnetic = null;
        const reservation = to && this.phase === 1 ? coordinator.reservationFor(to, r) : null;
        if (this.phase === 1 && to && !reservation) {
            to = null;
            pickup = null;
        } else if (reservation?.future) pickup = reservation.pickup;

        if (!this.rockMotion.shot[r.id] && !this.rockMotion.spent[r.id] && to) {
            // A legitimate magnetic acquisition cancels the original
            // ballistic witness before changing its velocity.
            r.debrisImpact = null;
            pickup = pickup ?? socket(to, to.ids.length, !!this.rockMotion.special[r.id]);
            magnetic = accelerateReservedRock.call(this, r, to, pickup, reservation, context);
        } else releaseOrAdvanceLooseRock.call(this, r);
        if (this.phase === 1 && !to) this.rockMotion.vy[r.id] += rampRockAcceleration(this, r, rockFloor) * DT;
        applyLooseMedium.call(this, r, to, pickup, magnetic, rockFluid);
        integrateRockPosition.call(this, r, magnetic);
        constrainFaultRock.call(this, r, start);
        motions.push({
            r,
            start,
            end: { x: this.rockMotion.x[r.id], y: this.rockMotion.y[r.id], z: this.rockMotion.z[r.id] },
            to,
            pickup,
            magnetic,
            wasShot: this.rockMotion.shot[r.id] > 0,
            debris: r.debrisImpact,
        });
    }
}

function accelerateReservedRock(
    r,
    to,
    pickup,
    reservation,
    { coreStage, heartPose, oldActors, oldParts, priorAnchor },
) {
    let magnetic = null;
    // A legitimate magnetic acquisition cancels the original
    // ballistic witness before changing its velocity. Pickup is
    // still subject to the normal repair and attachment rules.
    const s = pickup;
    const dx = s.x - this.rockMotion.x[r.id],
        dy = s.y - this.rockMotion.y[r.id],
        dz = s.z - this.rockMotion.z[r.id],
        f = 13 + coreStage(to) * 0.75;
    if (this.phase === 1) {
        const parent = receiverAnchor(to, s),
            prior = parent < 0 ? oldActors[to.id] : oldParts.getInto(parent, priorAnchor),
            current = parent < 0 ? heartPose(to) : rockPoint(this, this.rocks[parent]),
            anchorDelta =
                prior && current ? { x: current.x - prior.x, y: current.y - prior.y, z: current.z - prior.z } : null;
        const priorMagnet = r.magnetArrival;
        magnetic = advanceMagnetArrival(r, s, {
            owner: to.id,
            key: reservation.future ? reservation.key : receiverIdentity(to, s, r, this.rockMotion),
            tick: this.t,
            f,
            anchorDelta,
            trackTarget: !s.pending,
            motion: this.rockMotion,
            future: reservation.future ?? null,
        });
        startingReservation(r, magnetic, priorMagnet, reservation.window, DT, this.rockMotion);
    } else {
        this.rockMotion.vx[r.id] += (dx * f - this.rockMotion.vx[r.id]) * timeBlend(0.35);
        this.rockMotion.vy[r.id] += (dy * f - this.rockMotion.vy[r.id]) * timeBlend(0.35);
        this.rockMotion.vz[r.id] += (dz * f - this.rockMotion.vz[r.id]) * timeBlend(0.35);
    }
    this.rockMotion.claim[r.id] = to.id;

    return magnetic;
}
function releaseOrAdvanceLooseRock(r) {
    if (!this.rockMotion.shot[r.id] && !this.rockMotion.spent[r.id]) {
        if (this.phase === 1) releaseMagnet(r, undefined, this.rockMotion);
        this.rockMotion.claim[r.id] = -1;
        this.rockMotion.vz[r.id] -= 400 * DT;
    } else {
        if (r.magnetArrival) delete r.magnetArrival;
        this.rockMotion.vz[r.id] -= (this.rockMotion.spent[r.id] ? SPENT_GRAVITY : 180) * DT;
    }
}
function applyLooseMedium(r, to, pickup, magnetic, rockFluid) {
    const terminalFluid = isTerminalFluid.call(this, r, to, pickup, magnetic, rockFluid);
    const preFluidStep = terminalFluid
            ? { vx: this.rockMotion.vx[r.id], vy: this.rockMotion.vy[r.id], vz: this.rockMotion.vz[r.id] }
            : null,
        preFluidEnd = terminalFluid ? { ...magnetic.endVelocity } : null;
    if (rockFluid)
        fluidVelocity(
            r,
            rockFluid,
            DT,
            this.rockMotion.shot[r.id] && !this.rockMotion.spent[r.id] ? 180 : SPENT_GRAVITY,
            !to,
            this.rockMotion,
        );
    if (magnetic) {
        // Apply the same medium impulse/drag to the analytic end velocity;
        // the step-average velocity above is solely the actual swept path.
        if (rockFluid) fluidVelocity(magnetic.endVelocity, rockFluid, DT, 400, false);
        // Existing strict receiver terminal authority counters actual fluid
        // impulse on a damped approach, not an arbitrary arrival correction.
        if (terminalFluid) counterTerminalFluid.call(this, r, magnetic, preFluidStep, preFluidEnd);
        if (boundedMagnetStep(r, pickup, DT, this.rockMotion)) magnetic.endVelocity = { ...magnetic.targetVelocity };
    } else applyLegacyTerminalVelocity.call(this, r, to, pickup);
}
function isTerminalFluid(r, to, pickup, magnetic, rockFluid) {
    return (
        magnetic &&
        rockFluid?.immersion > 0 &&
        (pickup?.articulatedReceiver || pickup?.insertion || (pickup?.wrap && usesGalleryShellJoint(this, to))) &&
        DetMath.hypot(
            pickup.x - this.rockMotion.x[r.id],
            pickup.y - this.rockMotion.y[r.id],
            pickup.z - this.rockMotion.z[r.id],
        ) <= 6
    );
}
function counterTerminalFluid(r, magnetic, preFluidStep, preFluidEnd) {
    const dx = preFluidStep.vx - this.rockMotion.vx[r.id],
        dy = preFluidStep.vy - this.rockMotion.vy[r.id],
        dz = preFluidStep.vz - this.rockMotion.vz[r.id],
        ex = preFluidEnd.vx - magnetic.endVelocity.vx,
        ey = preFluidEnd.vy - magnetic.endVelocity.vy,
        ez = preFluidEnd.vz - magnetic.endVelocity.vz,
        f = Math.min(1, timeTravel(35) / (Math.max(DetMath.hypot(dx, dy, dz), DetMath.hypot(ex, ey, ez)) || 1));
    this.rockMotion.vx[r.id] += dx * f;
    this.rockMotion.vy[r.id] += dy * f;
    this.rockMotion.vz[r.id] += dz * f;
    magnetic.endVelocity.vx += ex * f;
    magnetic.endVelocity.vy += ey * f;
    magnetic.endVelocity.vz += ez * f;
}
function applyLegacyTerminalVelocity(r, to, pickup) {
    if (to && (pickup?.articulatedReceiver || pickup?.insertion || (pickup?.wrap && usesGalleryShellJoint(this, to)))) {
        const dx = pickup.x - this.rockMotion.x[r.id],
            dy = pickup.y - this.rockMotion.y[r.id],
            dz = pickup.z - this.rockMotion.z[r.id],
            L = DetMath.hypot(dx, dy, dz);
        // Terminal magnetic capture is a bounded velocity correction, never a position snap.
        // The same swept physical arrival and link validation still decide ownership.
        if (L <= 6) {
            const ux = dx / DT - this.rockMotion.vx[r.id],
                uy = dy / DT - this.rockMotion.vy[r.id],
                uz = dz / DT - this.rockMotion.vz[r.id],
                c = DetMath.hypot(ux, uy, uz),
                s = Math.min(1, timeTravel(35) / (c || 1));
            this.rockMotion.vx[r.id] += ux * s;
            this.rockMotion.vy[r.id] += uy * s;
            this.rockMotion.vz[r.id] += uz * s;
        }
    }
}
function integrateRockPosition(r, magnetic) {
    r.prevX = this.rockMotion.x[r.id];
    this.rockMotion.x[r.id] += this.rockMotion.vx[r.id] * DT;
    this.rockMotion.y[r.id] += this.rockMotion.vy[r.id] * DT;
    this.rockMotion.z[r.id] += this.rockMotion.vz[r.id] * DT;
    if (magnetic)
        this.rockMotion.setLinear(r.id, magnetic.endVelocity.vx, magnetic.endVelocity.vy, magnetic.endVelocity.vz);
}
function constrainFaultRock(r, start) {
    if (faultAt(this, start.x, start.y, 4) || faultAt(this, this.rockMotion.x[r.id], this.rockMotion.y[r.id], 4)) {
        const from = Math.max(start.z, this.rockMotion.z[r.id]),
            before = this.groundSupportAt(start.x, start.y, start.z),
            after = this.groundSupportAt(this.rockMotion.x[r.id], this.rockMotion.y[r.id], from);
        // A lower rock cannot pop up to the bank by crossing the sheer side.
        if (after.z > from + 3 && !(after.kind === 'ramp' && after.z - before.z < 5.5)) {
            if (this.phase === 1 && !this.rockMotion.shot[r.id] && !r.debrisImpact)
                resolveLooseBank(this, r, start, before, from);
            else {
                this.rockMotion.x[r.id] = start.x;
                this.rockMotion.y[r.id] = start.y;
                this.rockMotion.vx[r.id] *= -0.14;
                this.rockMotion.vy[r.id] *= -0.14;
            }
            r.debrisImpact = null;
        }
        constrainSubmergedSupport.call(this, r, start);
    }
}
function constrainSubmergedSupport(r, start) {
    if (!this.rockMotion.shot[r.id] && !r.debrisImpact && this.rockMotion.z[r.id] < -0.1) {
        for (const v of this.veins)
            if (
                v.support &&
                v.state &&
                this.rockMotion.z[r.id] >= v.base &&
                this.rockMotion.z[r.id] < v.height + 3 &&
                DetMath.hypot(this.rockMotion.x[r.id] - v.x, this.rockMotion.y[r.id] - v.y) < v.size + 3 &&
                DetMath.hypot(start.x - v.x, start.y - v.y) >= v.size + 3
            ) {
                this.rockMotion.x[r.id] = start.x;
                this.rockMotion.y[r.id] = start.y;
                this.rockMotion.vx[r.id] *= -0.14;
                this.rockMotion.vy[r.id] *= -0.14;
                break;
            }
    }
}
