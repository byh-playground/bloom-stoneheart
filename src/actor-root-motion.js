import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint } from './rock-motion-columns.js';
import { scale, coreRadius } from './world-display-shared.js';
import { FORM, updateRig, constrainRigSupport, snakeContactScale } from './rig.js';
import { ordinaryFlatHandoffEligible } from './authored-flat-transaction.js';
import { faultAt } from './fault-site.js';
import {
    snapshotGalleryArticulation,
    snapshotArticulatedGrowthPose,
    snapshotDryArticulatedContact,
} from './gallery-articulation.js';

// Freeze the original authoritative contact snapshots before root integration.
// The caller's one tick-local scratch is reused across sequential actors.
function captureRootMotion(a, out, { radius, heartPose }) {
    const oldGalleryPose = snapshotGalleryArticulation(this, a, radius, heartPose, coreRadius, scale);
    const oldGrowthPose =
            oldGalleryPose ?? snapshotArticulatedGrowthPose(this, a, radius, heartPose, coreRadius, scale),
        dryContact = oldGalleryPose ? null : snapshotDryArticulatedContact(this, a, oldGrowthPose);
    if (dryContact) this.dryArticulatedOwners?.add(a.id);
    if (oldGrowthPose) out.oldGalleryPoses.set(a.id, oldGrowthPose);
    const bodyContact = out.actorContacts?.context(a);
    const oldWalkingPose = oldGalleryPose ? null : this.walkingPoseSnapshot(a, bodyContact);
    // Separate pre-proposal rollback, only consumed if the preferred
    // real IK becomes unreachable. It does not change normal mine/repair
    // ordering or enable other ordinary contact solver branches.
    const oldReachPose =
        !oldGalleryPose && !oldWalkingPose && (a.form === 0 || a.form === 1 || a.form === 2)
            ? this.walkingPoseSnapshot(a, bodyContact, true)
            : null;
    out.oldGalleryPose = oldGalleryPose;
    out.dryContact = dryContact;
    out.bodyContact = bodyContact;
    out.oldWalkingPose = oldWalkingPose;
    out.oldReachPose = oldReachPose;
}

// A real paid primary can be migrating; the physical chain may not yet be a
// valid connected handoff. This reads actual prior centers, never nominal art.
function connectedSnakeRoot(w, a, physicalN, shortPhysical, priorY, priorZ) {
    let physicalReady = false;
    if (
        a.form === FORM.SNAKE &&
        !a.snakeLoss &&
        a.rig?.segments?.length === physicalN &&
        (physicalN === 12 || shortPhysical)
    ) {
        const k = snakeContactScale(a),
            spacing = a.rig.spacing;
        let p = { x: a.prevX, y: priorY, z: priorZ + 9 * k };
        physicalReady = true;
        for (let j = 0; j < physicalN; j++) {
            const r = w.rocks[a.ids[j]];
            if (
                Math.abs(
                    DetMath.hypot(w.rockMotion.x[r.id] - p.x, w.rockMotion.y[r.id] - p.y, w.rockMotion.z[r.id] - p.z) -
                        spacing,
                ) > 0.18
            ) {
                physicalReady = false;
                break;
            }
            p = rockPoint(w, r);
        }
    }
    return physicalReady;
}

function classifyRootHandoff(a, out, { radius, d }) {
    const { priorY, priorZ } = out;
    // Growth into the articulated solver is an atomic topology handoff.
    // A newly paid local primary can still be migrating; do not take its
    // proposed socket as if it were an already connected physical body.
    const galleryContactNear = !!(
        this.reef &&
        a.form === FORM.SNAKE &&
        faultAt(this, a.prevX, priorY, Math.max(radius(a) * 3, a.rigSpan || 0) + 40)?.id === 1
    );
    const physicalN = Math.min(12, a.ids.length),
        reefNear =
            this.reef &&
            this.veins.some(
                (v) =>
                    v.support &&
                    v.height < 0 &&
                    v.state &&
                    d(a, v) < v.size + Math.max(a.rigSpan || 0, radius(a) * 3) + 80,
            ),
        shortPhysical =
            (physicalN >= 1 && a.rig?.ordinaryPhysical) ||
            (physicalN >= 2 &&
                (galleryContactNear ||
                    reefNear ||
                    a.rig?.authoredPhysical ||
                    (this.reef && a.rig?.physicalContact && a.faultMotion)));
    const physicalReady = connectedSnakeRoot(this, a, physicalN, shortPhysical, priorY, priorZ);
    a.physicalFlat = ordinaryFlatHandoffEligible(this, a, physicalReady, physicalN, a.prevX, priorY);
    a.unifiedLocal = !!(
        physicalReady &&
        !a.physicalFlat &&
        a.form === FORM.SNAKE &&
        (physicalN === 12 || shortPhysical) &&
        a.rig?.segments?.length === physicalN &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        !a.recover &&
        (galleryContactNear || a.faultMotion || a.rig.heightAware || a.rig.physicalContact)
    );
    if (a.unifiedLocal) out.oldWalkingPose = null;
}

function constrainPlantedBiped(a, baseSocket) {
    if (
        !a.form &&
        a.gait &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        !a.recover &&
        !a.hit &&
        (!a.faultMotion || a.grounded)
    ) {
        const k = scale(a.ids.length);
        for (let j = 0; j < 2; j++) {
            const f = a.gait.feet[j];
            if (
                !f ||
                f.invalid ||
                f.id !== a.ids[j] ||
                (this.rocks[f.id] ? !!this.rockMotion.special[f.id] : undefined) ||
                a.gait.swing?.i === j
            )
                continue;
            const q = baseSocket(a, j, false),
                dx = f.pos.x - q.x,
                dy = f.pos.y - q.y,
                len = DetMath.hypot(dx, dy),
                limit = 18 * k;
            if (len > limit) {
                a.x += (dx * (len - limit)) / len;
                a.y += (dy * (len - limit)) / len;
            }
        }
    }
}

function verifyBareRecoveryAfterProjection(a, out) {
    // Later root contact projection must not replace a bounded inherited
    // recovery with a path that was never accepted by its common predicate.
    const recovery = out.bareRecovery;
    if (
        recovery &&
        (a.x !== recovery.from.x || a.y !== recovery.from.y) &&
        !this.bareCoreRecoveryPath(a, recovery, a, out.bodyContact)
    ) {
        a.x = recovery.from.x;
        a.y = recovery.from.y;
        a.vx = a.vy = 0;
    }
}

function sweepRootContacts(a, out, { rollClearance }) {
    const { mx, my, priorY, priorZ, oldGrounded, landed } = out;
    constrainRigSupport(a, mx, my, this);
    const rotating = this.phase === 1 && !a.form && (a.roll || a.rollAngle);
    if (!a.unifiedLocal) this.constrain(a, rollClearance(a), rotating, null, out);
    const rollStoppedAtVein = rotating && this.rollingVeinContact(a, a.prevX, priorY, priorZ);
    if (!rotating && !a.unifiedLocal) this.constrainWalkingVeins(a, a.prevX, priorY, priorZ, mx, my);
    if (!a.unifiedLocal) this.faultRecheck(a, a.prevX, priorY);
    verifyBareRecoveryAfterProjection.call(this, a, out);
    this.guardBareFlightBoundary(a, out);

    if (!a.unifiedLocal && a.faultMotion && a.grounded && !oldGrounded && !landed && priorZ - a.z > 0.05)
        this.event('faultLand', a.x, a.y, a.id, a.groundId);
    if (a.form === 3 && !a.snakeLoss && !this.commitOrdinarySnakeFlatHandoff(a, out))
        updateRig(this, a, a.x - a.prevX, a.y - priorY);
    if (a.unifiedLocal && a.grounded && !oldGrounded && !landed && priorZ - a.z > 0.05)
        this.event('faultLand', a.x, a.y, a.id, a.groundId);
    if (landed) this.event('land', a.x, a.y, a.id, 0);
    out.rollStoppedAtVein = rollStoppedAtVein;
}

// The root proposal/contact phase ends before any repair, action timers,
// mine/facing, final full-body articulation, or owned-pose commit.
export function advanceActorRootMotion(a, out, api) {
    out.bareRecovery = null;
    captureRootMotion.call(this, a, out, api);
    out.priorY = a.y;
    out.priorZ = a.z;
    out.oldGrounded = a.grounded;
    const articulatedRamp = api.shortRampProposal(this, a, out.tetherDrive);
    out.landed = api.stepBodyMotion(a, this, out.fluid, articulatedRamp);
    out.requestedStep = { x: a.x - a.prevX, y: a.y - out.priorY };
    classifyRootHandoff.call(this, a, out, api);
    constrainPlantedBiped.call(this, a, api.baseSocket);
    sweepRootContacts.call(this, a, out, api);
}
