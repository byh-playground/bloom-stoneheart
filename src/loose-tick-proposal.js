import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint } from './rock-motion-columns.js';
import {
    ARTICULATED_RECEIVER_ARRIVAL,
    articulatedGrowthZone,
    articulatedReceivingTarget,
} from './gallery-articulation.js';
import { DT, advanceReference, referenceTick, timeBlend, timeTravel } from './time.js';
import { FORM, createSnakeIntakeGeometry, snakeIntake } from './rig.js';
import { MATERIAL_MASS as MASS } from './mineral-material.js';
import { SPENT_GRAVITY } from './spent-release.js';
import {
    receiverAnchor,
    receiverIdentity,
    advanceMagnetArrival,
    boundedMagnetStep,
    releaseMagnet,
} from './magnetic-arrival.js';
import { actualContactReentry, reservationMayAcquire, startingReservation } from './magnetic-reservation.js';
import { canAttractWorld, faultAt } from './fault-site.js';
import { fluidVelocity, looseWaterState, waterAt } from './water-physics.js';
import { idSlice } from './owner-id-table.js';
import { rampRockAcceleration } from './slope-mineral.js';
import { resolveLooseBank } from './loose-contact.js';
import { usesDryPrimaryAppend, usesLocalInsertion } from './snake-insertion.js';
import { usesGalleryShellJoint } from './snake-shell-joint.js';
import { coreRadius } from './world-display-shared.js';
// Actual loose-rock proposal, unique prospective slot reservation and swept
// movement. Uses committed owner pose and the same world authority; no copy of
// rocks or actor state. A null result preserves the authored prequel early exit.
export function prepareLooseTick({ oldActors, oldGalleryPoses, oldParts, priorAnchor }, api) {
    const {
        BIPED_FIT_PASS,
        Valley,
        attractionRange,
        canAbsorbRock,
        canRepair,
        coreStage,
        d,
        heartPose,
        radius,
        socket,
    } = api;
    const motions = [],
        intakeGeometry = new Map(),
        receiverGeometry = new Map();
    // Owner pose/slots are immutable during loose-motion proposal. Cache
    // prospective geometry by actual topology, material and active rig;
    // ordered contacts can change the shape and invalidate that owner cache.
    const receiverApi = { socket, radius, materialMass: (k) => MASS[k] };
    const receiving = (a, r) => {
        let q = receiverGeometry.get(a.id),
            key =
                a.ids.join(',') +
                '/' +
                a.footIds?.join(',') +
                '/' +
                a.x +
                '/' +
                a.y +
                '/' +
                a.z +
                '/' +
                a.mass +
                '/' +
                a.bodyYaw +
                '/' +
                (a.galleryPitch ?? 0);
        if (!q || q.key !== key || q.rig !== a.rig) {
            q = { key, rig: a.rig, targets: new Map() };
            receiverGeometry.set(a.id, q);
        }
        const kind = this.rockMotion.k[r.id] + '/' + +!!this.rockMotion.special[r.id];
        if (!q.targets.has(kind)) q.targets.set(kind, articulatedReceivingTarget(this, a, r, receiverApi));
        return q.targets.get(kind);
    };
    if (this.phase === 0 && referenceTick(this.t) < 60) return;
    // Actor poses and ownership cannot change during the loose-motion proposal
    // pass. A real center/segment union is a conservative broad phase only;
    // original exact distance, actor order, side effects and tie rules remain.
    const fitScope =
        this.phase === 1 &&
        this.canAttachSpace === Valley.prototype.canAttachSpace &&
        this.veins.filter === Array.prototype.filter &&
        this.barriers.filter === Array.prototype.filter
            ? { [BIPED_FIT_PASS]: this, open: true, owners: new Map() }
            : null;
    const attractionBounds = this.actors.map((a) => {
        let minX = a.x,
            maxX = a.x,
            minY = a.y,
            maxY = a.y;
        if (a.form === FORM.SNAKE && a.rig?.segments?.length)
            for (const p of a.rig.segments) {
                minX = Math.min(minX, p.x);
                maxX = Math.max(maxX, p.x);
                minY = Math.min(minY, p.y);
                maxY = Math.max(maxY, p.y);
            }
        const reach = attractionRange(a);
        // World-scale conservative roundoff pad: equality remains a narrow test.
        const pad =
            reach +
            Math.max(1, Math.abs(minX), Math.abs(maxX), Math.abs(minY), Math.abs(maxY), reach) * Number.EPSILON * 16;
        return { a, reach, minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad };
    });
    const magneticProposals = [],
        reservations = new Map();
    collectMagneticProposals.call(this, {
        attractionBounds,
        canAbsorbRock,
        canRepair,
        coreStage,
        d,
        fitScope,
        heartPose,
        intakeGeometry,
        magneticProposals,
        oldGalleryPoses,
        radius,
        receiving,
        reservations,
        socket,
    });
    const admitted = admitReservations.call(this, { oldGalleryPoses, reservations });
    integrateLooseProposals.call(this, {
        admitted,
        coreStage,
        heartPose,
        magneticProposals,
        motions,
        oldActors,
        oldParts,
        priorAnchor,
        socket,
    });
    if (fitScope) {
        fitScope.open = false;
        fitScope.owners.clear();
    }
    return { motions, receiving };
}

function collectMagneticProposals({
    attractionBounds,
    canAbsorbRock,
    canRepair,
    coreStage,
    d,
    fitScope,
    heartPose,
    intakeGeometry,
    magneticProposals,
    oldGalleryPoses,
    radius,
    receiving,
    reservations,
    socket,
}) {
    for (const r of this.rocks) {
        if (this.rockMotion.owner[r.id] >= 0) continue;
        const rockFloor = this.groundSupportAt(
                this.rockMotion.x[r.id],
                this.rockMotion.y[r.id],
                this.rockMotion.z[r.id],
            ),
            rg = rockFloor.z,
            rockFluid = looseWaterState(this, r);
        if (
            !!this.rockMotion.spent[r.id] &&
            this.rockMotion.z[r.id] <= rg + Math.max(3, this.rockMotion.spentSize[r.id] * 0.456) &&
            DetMath.hypot(this.rockMotion.vx[r.id], this.rockMotion.vy[r.id]) < 0.15 &&
            Math.abs(this.rockMotion.vz[r.id]) < 0.15 &&
            (this.phase !== 1 || rampRockAcceleration(this, r, rockFloor) === 0) &&
            !(rockFluid?.ratio > 1)
        ) {
            this.rockMotion.vx[r.id] = this.rockMotion.vy[r.id] = this.rockMotion.vz[r.id] = 0;
            continue;
        }
        const start = { x: this.rockMotion.x[r.id], y: this.rockMotion.y[r.id], z: this.rockMotion.z[r.id] };
        if (this.rockMotion.grace[r.id] > 0)
            this.rockMotion.grace[r.id] = advanceReference(this.rockMotion.grace[r.id]);
        let to = null,
            near = Infinity,
            pickup = null;
        if (r.debrisImpact && !this.validIronDebris(r)) r.debrisImpact = null;
        if (!this.rockMotion.shot[r.id] && !this.rockMotion.spent[r.id]) {
            for (const b of attractionBounds) {
                const a = b.a;
                if (start.x < b.minX || start.x > b.maxX || start.y < b.minY || start.y > b.maxY) {
                    if (r.magneticFailure?.owner === a.id) delete r.magneticFailure;
                    continue;
                }
                if (
                    !a.life ||
                    a.air ||
                    a.roll ||
                    a.recover ||
                    a.rollAngle ||
                    (this.rockMotion.grace[r.id] && this.rockMotion.from[r.id] === a.id) ||
                    this.rockMotion.z[r.id] > 120 ||
                    !canAttractWorld(this, a, r, rg)
                )
                    continue;
                if (
                    this.phase === 0 &&
                    (a.id > 1 ||
                        (a.id === 1 && referenceTick(this.t) > 133 && referenceTick(this.t) < 183) ||
                        (a.id === 0 && referenceTick(this.t) >= 161))
                )
                    continue;
                let e = d(start, a);
                if (
                    this.water &&
                    (waterAt(this, a.x, a.y, a.z) ||
                        waterAt(this, this.rockMotion.x[r.id], this.rockMotion.y[r.id], this.rockMotion.z[r.id]))
                ) {
                    const h = a.ids.length ? heartPose(a) : { x: a.x, y: a.y, z: a.z + coreRadius(a) };
                    e = DetMath.hypot(
                        this.rockMotion.x[r.id] - h.x,
                        this.rockMotion.y[r.id] - h.y,
                        this.rockMotion.z[r.id] - h.z,
                    );
                    if (a.form === 3 && a.rig?.segments?.length)
                        for (const id of idSlice(a.ids, 0, 12)) {
                            const p = this.rocks[id];
                            e = Math.min(
                                e,
                                DetMath.hypot(
                                    this.rockMotion.x[r.id] - this.rockMotion.x[p.id],
                                    this.rockMotion.y[r.id] - this.rockMotion.y[p.id],
                                    this.rockMotion.z[r.id] - this.rockMotion.z[p.id],
                                ),
                            );
                        }
                } else if (a.form === 3 && a.rig?.segments?.length)
                    for (const p of a.rig.segments) e = Math.min(e, d(start, p));
                const reach = b.reach;
                if (e > reach) {
                    if (r.magneticFailure?.owner === a.id) delete r.magneticFailure;
                    continue;
                }
                if (!canAbsorbRock(this, a, r)) {
                    if (
                        !a.id &&
                        this.phase === 1 &&
                        this.rockMotion.k[r.id] === Math.min(4, coreStage(a) + 1) &&
                        !(a.seenLocks & (1 << this.rockMotion.k[r.id]))
                    ) {
                        a.seenLocks |= 1 << this.rockMotion.k[r.id];
                        this.event(
                            'locked',
                            this.rockMotion.x[r.id],
                            this.rockMotion.y[r.id],
                            a.id,
                            this.rockMotion.k[r.id],
                        );
                        this.events.at(-1).rock = r.id;
                    }
                    continue;
                }
                let candidatePickup = null;
                if (
                    a.form === FORM.SNAKE &&
                    (a.snakeLoss ||
                        usesDryPrimaryAppend(this, a) ||
                        (a.ids.length >= 12 && a.rig?.segments.length === 12) ||
                        usesLocalInsertion(this, a)) &&
                    !this.rockMotion.special[r.id]
                ) {
                    let g = intakeGeometry.get(a.id);
                    if (!g) {
                        g = createSnakeIntakeGeometry(this, a);
                        intakeGeometry.set(a.id, g);
                    }
                    candidatePickup = snakeIntake(this, a, r, g);
                    // No feasible local shell cell means there is no actual target to show.
                    if (!candidatePickup) continue;
                }
                if (articulatedGrowthZone(this, a, radius) && canRepair(a)) {
                    candidatePickup = receiving(a, r);
                    if (!candidatePickup) continue;
                }
                if (!this.canAttachSpace(a, r, null, candidatePickup, fitScope)) {
                    this.noticeSpaceDenied(a, r, null, candidatePickup);
                    continue;
                }
                if (e < reach && !canRepair(a)) {
                    a.repairBlocked = 1;
                    if (referenceTick(this.t - a.repairNotice) >= 18) {
                        a.repairNotice = this.t;
                        this.event('repairDenied', this.rockMotion.x[r.id], this.rockMotion.y[r.id], a.id, r.id);
                    }
                    continue;
                }
                if (e < reach && e < near) {
                    near = e;
                    to = a;
                    pickup = candidatePickup;
                }
            }
            if (to && to.form === 3 && !this.rockMotion.special[r.id]) {
                pickup ??= snakeIntake(this, to, r);
                if (!pickup) to = null;
            }
        }
        if (to) {
            pickup ??= socket(to, to.ids.length, !!this.rockMotion.special[r.id]);
            if (this.phase === 1) {
                // There is only one next actual owned slot in the current topology;
                // shell alternatives are alternative locations for that same new ID,
                // not additional already-authorized slots. Reserve exactly one real
                // mineral. Preserve a currently valid reservation over a newcomer.
                const key = receiverIdentity(to, pickup, r, this.rockMotion),
                    continuing = this.rockMotion.claim[r.id] === to.id && r.magnetArrival?.key === key,
                    distance = DetMath.hypot(
                        pickup.x - this.rockMotion.x[r.id],
                        pickup.y - this.rockMotion.y[r.id],
                        pickup.z - this.rockMotion.z[r.id],
                    );
                const list = reservations.get(to.id) ?? [],
                    window =
                        pickup.articulatedReceiver ||
                        pickup.insertion ||
                        (pickup.wrap && usesGalleryShellJoint(this, to))
                            ? ARTICULATED_RECEIVER_ARRIVAL
                            : 6;
                if (
                    reservationMayAcquire(r, to.id, key, pickup, window, this.rockMotion) ||
                    actualContactReentry(
                        r,
                        pickup,
                        window,
                        () => !!this.magneticAdmission(to, r, start, pickup, oldGalleryPoses.get(to.id), true),
                        this.rockMotion,
                    )
                ) {
                    list.push({ r, to, pickup, key, continuing, distance, window });
                    reservations.set(to.id, list);
                }
            }
        }
        magneticProposals.push({ r, start, rockFloor, rockFluid, to, pickup });
    }
}

function admitReservations({ oldGalleryPoses, reservations }) {
    const admitted = new Map();
    if (this.phase === 1)
        for (const [id, list] of reservations) {
            list.sort((a, b) => +b.continuing - +a.continuing || a.distance - b.distance || a.r.id - b.r.id);
            for (const q of list) {
                // Actual preview is the same admission as real ordered TOI. An
                // impossible socket is never permitted to begin/continue drawing.
                if (
                    (q.continuing && q.r.magnetArrival?.reservation) ||
                    this.magneticAdmission(q.to, q.r, q.pickup, q.pickup, oldGalleryPoses.get(id), true)
                ) {
                    admitted.set(id, q);
                    break;
                }
            }
        }
    return admitted;
}

function integrateLooseProposals({
    admitted,
    coreStage,
    heartPose,
    magneticProposals,
    motions,
    oldActors,
    oldParts,
    priorAnchor,
    socket,
}) {
    for (const proposal of magneticProposals) {
        const { r, start, rockFloor, rockFluid } = proposal;
        let { to, pickup } = proposal,
            magnetic = null;
        if (this.phase === 1 && to && admitted.get(to.id)?.r !== r) {
            to = null;
            pickup = null;
        }
        if (!this.rockMotion.shot[r.id] && !this.rockMotion.spent[r.id]) {
            if (to) {
                // A legitimate magnetic acquisition cancels the original
                // ballistic witness before changing its velocity. Pickup is
                // still subject to the normal repair and attachment rules.
                r.debrisImpact = null;
                const s = pickup ?? socket(to, to.ids.length, !!this.rockMotion.special[r.id]);
                pickup = s;
                const dx = s.x - this.rockMotion.x[r.id],
                    dy = s.y - this.rockMotion.y[r.id],
                    dz = s.z - this.rockMotion.z[r.id],
                    f = 13 + coreStage(to) * 0.75;
                if (this.phase === 1) {
                    const parent = receiverAnchor(to, s),
                        prior = parent < 0 ? oldActors[to.id] : oldParts.getInto(parent, priorAnchor),
                        current = parent < 0 ? heartPose(to) : rockPoint(this, this.rocks[parent]),
                        anchorDelta =
                            prior && current
                                ? { x: current.x - prior.x, y: current.y - prior.y, z: current.z - prior.z }
                                : null;
                    const priorMagnet = r.magnetArrival;
                    magnetic = advanceMagnetArrival(r, s, {
                        owner: to.id,
                        key: receiverIdentity(to, s, r, this.rockMotion),
                        tick: this.t,
                        f,
                        anchorDelta,
                        trackTarget: !s.pending,
                        motion: this.rockMotion,
                    });
                    startingReservation(r, magnetic, priorMagnet, admitted.get(to.id).window, DT, this.rockMotion);
                } else {
                    this.rockMotion.vx[r.id] += (dx * f - this.rockMotion.vx[r.id]) * timeBlend(0.35);
                    this.rockMotion.vy[r.id] += (dy * f - this.rockMotion.vy[r.id]) * timeBlend(0.35);
                    this.rockMotion.vz[r.id] += (dz * f - this.rockMotion.vz[r.id]) * timeBlend(0.35);
                }
                this.rockMotion.claim[r.id] = to.id;
            } else {
                if (this.phase === 1) releaseMagnet(r, undefined, this.rockMotion);
                this.rockMotion.claim[r.id] = -1;
                this.rockMotion.vz[r.id] -= 400 * DT;
            }
        } else {
            if (r.magnetArrival) delete r.magnetArrival;
            this.rockMotion.vz[r.id] -= (this.rockMotion.spent[r.id] ? SPENT_GRAVITY : 180) * DT;
        }
        if (this.phase === 1 && !to) this.rockMotion.vy[r.id] += rampRockAcceleration(this, r, rockFloor) * DT;
        const terminalFluid =
            magnetic &&
            rockFluid?.immersion > 0 &&
            (pickup?.articulatedReceiver || pickup?.insertion || (pickup?.wrap && usesGalleryShellJoint(this, to))) &&
            DetMath.hypot(
                pickup.x - this.rockMotion.x[r.id],
                pickup.y - this.rockMotion.y[r.id],
                pickup.z - this.rockMotion.z[r.id],
            ) <= 6;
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
            if (terminalFluid) {
                const dx = preFluidStep.vx - this.rockMotion.vx[r.id],
                    dy = preFluidStep.vy - this.rockMotion.vy[r.id],
                    dz = preFluidStep.vz - this.rockMotion.vz[r.id],
                    ex = preFluidEnd.vx - magnetic.endVelocity.vx,
                    ey = preFluidEnd.vy - magnetic.endVelocity.vy,
                    ez = preFluidEnd.vz - magnetic.endVelocity.vz,
                    f = Math.min(
                        1,
                        timeTravel(35) / (Math.max(DetMath.hypot(dx, dy, dz), DetMath.hypot(ex, ey, ez)) || 1),
                    );
                this.rockMotion.vx[r.id] += dx * f;
                this.rockMotion.vy[r.id] += dy * f;
                this.rockMotion.vz[r.id] += dz * f;
                magnetic.endVelocity.vx += ex * f;
                magnetic.endVelocity.vy += ey * f;
                magnetic.endVelocity.vz += ez * f;
            }
            if (boundedMagnetStep(r, pickup, DT, this.rockMotion))
                magnetic.endVelocity = { ...magnetic.targetVelocity };
        } else if (
            to &&
            (pickup?.articulatedReceiver || pickup?.insertion || (pickup?.wrap && usesGalleryShellJoint(this, to)))
        ) {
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
        r.prevX = this.rockMotion.x[r.id];
        this.rockMotion.x[r.id] += this.rockMotion.vx[r.id] * DT;
        this.rockMotion.y[r.id] += this.rockMotion.vy[r.id] * DT;
        this.rockMotion.z[r.id] += this.rockMotion.vz[r.id] * DT;
        if (magnetic)
            this.rockMotion.setLinear(r.id, magnetic.endVelocity.vx, magnetic.endVelocity.vy, magnetic.endVelocity.vz);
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
