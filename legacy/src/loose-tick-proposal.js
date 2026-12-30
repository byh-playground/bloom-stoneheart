import { activeReceivers, activeMinerals } from './active-field.js';
import { rampRockAcceleration } from './slope-mineral.js';
import { integrateLooseProposals } from './loose-motion-integration.js';
import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { AbsorptionReservationCoordinator } from './absorption-reservation-coordinator.js';
import {
    ARTICULATED_RECEIVER_ARRIVAL,
    articulatedGrowthZone,
    articulatedReceivingTarget,
} from './gallery-articulation.js';
import { advanceReference, referenceTick } from './time.js';
import { FORM, createSnakeIntakeGeometry, snakeIntake } from './rig.js';
import { MATERIAL_MASS as MASS } from './mineral-material.js';
import { receiverIdentity } from './magnetic-arrival.js';
import { actualContactReentry, reservationMayAcquire } from './magnetic-reservation.js';
import { canAttractWorld } from './fault-site.js';
import { looseWaterState, waterAt } from './water-physics.js';
import { idSlice } from './owner-id-table.js';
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
        canReceiveStone,
        coreStage,
        d,
        heartPose,
        radius,
        socket,
    } = api;
    const motions = [],
        intakeGeometry = new Map();
    const receiving = createReceivingLookup.call(this, socket, radius);
    if (this.phase === 0 && referenceTick(this.t) < 60) return;
    const fitScope = createFitScope.call(this, BIPED_FIT_PASS, Valley);
    const attractionBounds = collectAttractionBounds.call(this, attractionRange);
    const magneticProposals = [],
        reservations = new Map();
    collectMagneticProposals.call(this, {
        attractionBounds,
        canAbsorbRock,
        canReceiveStone,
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
    const coordinator = new AbsorptionReservationCoordinator(this, {
        oldGalleryPoses,
        oldActors,
        heartPose,
        coreStage,
        socket,
        canReceiveStone,
    });
    coordinator.admit(reservations);
    integrateLooseProposals.call(this, {
        coordinator,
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
    return { motions, receiving, coordinator };
}

function createReceivingLookup(socket, radius) {
    // Owner pose/slots are immutable during loose-motion proposal. Cache
    // prospective geometry by actual topology, material and active rig;
    // ordered contacts can change the shape and invalidate that owner cache.
    const receiverGeometry = new Map();
    const receiverApi = { socket, radius, materialMass: (k) => MASS[k] };
    return (a, r) => {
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
}
function createFitScope(BIPED_FIT_PASS, Valley) {
    // Actor poses and ownership cannot change during the loose-motion proposal
    // pass. A real center/segment union is a conservative broad phase only;
    // original exact distance, actor order, side effects and tie rules remain.
    return this.phase === 1 &&
        this.canAttachSpace === Valley.prototype.canAttachSpace &&
        this.veins.filter === Array.prototype.filter &&
        this.barriers.filter === Array.prototype.filter
        ? { [BIPED_FIT_PASS]: this, open: true, owners: new Map() }
        : null;
}
function collectAttractionBounds(attractionRange) {
    return activeReceivers(this, attractionRange).map((a) => {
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
}
function collectMagneticProposals({
    attractionBounds,
    canAbsorbRock,
    canReceiveStone,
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
    for (const r of activeMinerals(this)) {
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
                if (articulatedGrowthZone(this, a, radius) && canReceiveStone(a)) {
                    candidatePickup = receiving(a, r);
                    if (!candidatePickup) continue;
                }
                if (!this.canAttachSpace(a, r, null, candidatePickup, fitScope)) {
                    this.noticeSpaceDenied(a, r, null, candidatePickup);
                    continue;
                }
                // A valid active pull wins. Distance and ID only break simultaneous starts.
                const first = this.rockMotion.claim[r.id] === a.id;
                if (e < reach && canReceiveStone(a) && (first || e < near || (e === near && a.id < to.id))) {
                    near = e;
                    to = a;
                    pickup = candidatePickup;
                    if (first) break;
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
