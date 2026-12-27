import { deterministicMath as DetMath } from './gamekit/deterministic.js';
export { SIMULATION_VERSION } from './simulation-contract.js';
import { advanceActorRepair } from './actor-repair.js';
import { countSupportIds } from './owner-id-table.js';
import { advanceActorTimers, advanceActorCombat } from './actor-action.js';
import { advanceAuthoredPrelude, finishAuthoredPrelude } from './prequel-lifecycle.js';
import { finalizeOwnedPose } from './owned-pose-commit.js';
import { resolveActorIntent } from './actor-intent.js';
import { advanceActorRootMotion } from './actor-root-motion.js';
import {
    staticLeapTrajectory as traceStaticLeap,
    invalidLeapForecast,
    guardBareFlightBoundary,
    tunnelWidth,
    prepareBareCoreRecovery,
    bareCoreRecoveryPath,
    chooseBareCoreRecovery,
} from './bare-core-clearance.js';
import { prepareLooseTick } from './loose-tick-proposal.js';
import { resolveLooseTickContacts } from './loose-tick-contacts.js';
import { finishLooseTick } from './loose-tick-finalize.js';
import { initOwnerIds, appendOwnerId, removeOwnerId, idSlice, idFilter } from './owner-id-table.js';
import {
    RockMotionColumns,
    rockX,
    rockY,
    rockZ,
    rockPoint,
    rockGeometry,
    assignRockPose,
    rockOwner,
    rockKind,
    rockSpecial,
    rockSpent,
    rockShot,
    rockGrace,
    rockFrom,
    setRockOffset,
    hasRockOffset,
    addRockOffset,
    rockSpentAt,
    setRockSpentAt,
    setRockSpentBy,
    setRockSpentSlot,
    setRockSpentSize,
    setRockSpentLimb,
    setRockSpentRegion,
    setRockSpentForm,
    setRockShedSize,
    setRockShedRegion,
} from './rock-motion-columns.js';
import { beginTickPoses } from './tick-pose-table.js';
import { spentReleaseImpulse } from './spent-release.js';
import { barrierPartSweep } from './biped-barrier-contact.js';
import { articulatedPartNominal, bipedPartDiameter } from './world-display-shared.js';
import { SNAKE_SPRING_FRAMES, snakeSpringPhase } from './snake-spring.js';
import { createActorContactScene, sweepActorPart, attachmentActorContact } from './actor-contact.js';
import { W, H, MINERAL, clamp, scale, plateSize, relicSize, coreRadius } from './world-display-shared.js';
export {
    W,
    H,
    CORE,
    MAT,
    MINERAL,
    clamp,
    scale,
    plateSize,
    relicSize,
    coreScale,
    coreRadius,
} from './world-display-shared.js';
import {
    DT,
    REF_TICK,
    referenceTick,
    tickDeadline,
    advanceReference,
    timeRetain,
    timeBlend,
    timeTravel,
} from './time.js';
export { DT } from './time.js';
import { snakeCoreHeight } from './snake-core-geometry.js';
import {
    beginSnakeLoss,
    removeSnakeLossPart,
    unreachableSnakeLossParts,
    pendingSnakeArrival,
    admitSnakeLossPart,
} from './snake-loss-reflow.js';
import { authoredFlatSolids, flatSphereSweep, flatLinkSweep } from './authored-flat-transaction.js';
import { preflightInitialSnake, commitInitialSnake } from './initial-snake-pose.js';
import { actualVeinSpawnOccupied } from './vein-spawn-occupancy.js';
import { validJointShellArrival } from './snake-shell-joint.js';
import {
    preserveRetainedLimb,
    retainedDryArticulation,
    dryLegacyContact,
    solveGalleryArticulation,
    commitGalleryArticulation,
    galleryArticulationZone,
    articulatedGrowthZone,
    recomputeGalleryPlant,
    planGalleryAttachment,
    validGalleryAttachmentPlan,
} from './gallery-articulation.js';
import { tiltPoint } from './gallery-articulated-contact.js';
import {
    usesDryPrimaryAppend,
    validateInsertion,
    planDryPrimaryAppend,
    validDryAppendPlan,
} from './snake-insertion.js';
import { MATERIAL_MASS } from './mineral-material.js';
import { appendGalleryShore, isGalleryShore } from './gallery-shore.js';
import { bodyWaterState, waterAt, supportedByWater } from './water-physics.js';
import { appendSlopeSeam, isAuthoredSlopeSource, isSlopeShoulder, sampleSlopeShoulder } from './slope-mineral.js';
import { IRON_SADDLE, SHOVE_QUARRY } from './route-site.js';
import { appendFaultScree, isAuthoredScreeSource } from './fault-scree.js';
import {
    FAULT_SITE,
    GALLERY_SITE,
    GALLERY_REEF,
    faultAt,
    groundSupportWorld,
    canAttractWorld,
    appendGallerySupports,
    FAULT_CONTACT_SKIN,
    appendFaultSupports,
    reservedFault,
    stepFaultBody,
    resolveFaultLower,
} from './fault-site.js';
import { ironOreLane, ironShoveImpulse } from './combat-intent.js';
import {
    FORM,
    feetWanted,
    assignFootTopology,
    syncArticulatedSlots,
    releaseArticulatedSlot,
    syncBipedSlots,
    articulatedGeometryScale,
    articulatedForeFactor,
    holdArticulatedScale,
    clearArticulatedScale,
    pendingArticulatedScale,
    footSlots,
    rigHeight,
    rigSocket,
    updateRig,
    rigMetadata,
    stoneRegion,
    bipedAnatomy,
    bipedFootReach,
    bipedGaitReach,
    snakeIntake,
    snakeSegment,
    snakeSegmentFor,
    snakeFreeRank,
    snakeWrapClear,
    legArmorParent,
    bipedHeartHeight,
    snakeGroundTraction,
    snakeContactScale,
    quadBodyLoad,
    articulatedCorePose,
} from './rig.js';
import { SeededPRNG } from './gamekit/deterministic.js';
import { SweptCircleContact } from './gamekit/geometry.js';
// Physical deposit footprint and height. The starter passage retains low seams
// regardless of material; deep-field pillars are tall enough to create cover
// against full-grown golems. A respawn preserves the original deposit geometry.
export function veinGeometry(k, x) {
    return { size: 24, height: x <= 1100 || k === 0 ? 32.4 : k === 1 ? 72 : 108 };
}
export const REPAIR = Object.freeze({
    max: 12,
    cost: 1,
    near: 90,
    nearTravel: 24,
    farTravel: 48,
});
export function coreStage(a) {
    return Math.floor((Math.sqrt(1 + Math.max(0, a.corePower || 0)) - 1) / 2);
}
// Material IDs, stage gates and impact verbs share one canonical order. The relic
// is unique story cargo; it is not crystal ammunition or an early crystal unlock.

export function canAbsorb(a, r) {
    return canAbsorbMaterial(a, r.k, r.special);
}
const canAbsorbMaterial = (a, k, special) => !!special || MINERAL[k].stage <= coreStage(a);
export function canAbsorbRock(w, a, r) {
    return canAbsorbMaterial(a, rockKind(w, r), rockSpecial(w, r));
}
export function coreNext(a) {
    const s = coreStage(a);
    return 4 * (s + 1) * (s + 2);
}

export function repairMax(a) {
    return REPAIR.max + coreStage(a) * 2 + Math.floor(Math.sqrt(a.corePower || 0) * 0.5);
}
export function attractionRange(a) {
    return 52 + radius(a) * 0.8 + coreStage(a) * 5 + Math.sqrt(a.corePower || 0) * 1.8;
}
export function leapSpeed(a) {
    return 365 + coreStage(a) * 16 + Math.sqrt(a.corePower || 0) * 3;
}
export function leapRise(a) {
    return 315 + coreStage(a) * 5;
}
export function sacrificeValue(w, a) {
    let gain = 0,
        count = 0;
    for (const id of a.ids) {
        const r = w.rocks[id];
        if (rockSpecial(w, r) || rockSpent(w, r)) continue;
        gain += MASS[rockKind(w, r)];
        count++;
    }
    return { gain, count };
}
export function actorWaterState(w, a) {
    const r = coreRadius(a);
    return w?.water
        ? bodyWaterState(
              w,
              a,
              a.ids.length ? heartPose(a) : { x: a.x, y: a.y, z: a.z + r },
              r,
              (a, id, i) => partSize(a, id, i) * 0.48,
          )
        : null;
}
// Only a real already coherent short gallery chain, supported by actual
// rear stones, can propose uphill ramp motion while its head is suspended.
// StepFaultBody creates a trial pose; the existing unified contact solver
// still commits or rejects the complete actual root/primary body.
function shortRampProposal(w, a, tetherDrive) {
    if (
        !w.reef ||
        a.form !== FORM.SNAKE ||
        a.ids.length < 2 ||
        a.ids.length >= 12 ||
        !a.rig?.physicalContact ||
        a.rig.segments.length !== a.ids.length ||
        !tetherDrive ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        a.recover ||
        a.hit
    )
        return false;
    const floor = w.groundSupportAt(a.x, a.y, a.z);
    if (floor.site?.id !== 1 || floor.kind !== 'ramp') return false;
    const k = snakeContactScale(a),
        spacing = a.rig.spacing;
    let p = { x: a.x, y: a.y, z: a.z + 9 * k };
    for (const id of a.ids) {
        const r = w.rocks[id],
            q = rockPoint(w, r);
        if (rockOwner(w, r) !== a.id || Math.abs(DetMath.hypot(q.x - p.x, q.y - p.y, q.z - p.z) - spacing) > 0.18)
            return false;
        p = q;
    }
    return true;
}
export function stepBodyMotion(a, w = null, fluid = undefined, articulatedRamp = false) {
    if (w?.fault && (faultAt(w, a.x, a.y, 2) || faultAt(w, a.x + a.vx * DT, a.y + a.vy * DT, 2) || a.z < 0))
        return stepFaultBody(w, a, DT, fluid === undefined ? actorWaterState(w, a) : fluid, articulatedRamp);
    a.faultMotion = false;
    a.groundZ = 0;
    a.groundId = -1;
    a.prevX = a.x;
    a.prevY = a.y;
    a.x += a.vx * DT;
    a.y += a.vy * DT;
    a.z += a.vz * DT;
    a.vz -= 590 * DT;
    a.grounded = 0;
    if (a.z <= 0) {
        a.z = a.vz = 0;
        a.grounded = 1;
        if (a.air) {
            a.air = 0;
            a.vx *= 0.28;
            a.vy *= 0.28;
            a.recoilX = a.recoilY = 0;
            return true;
        }
    }
    return false;
}
// Static-world forecast uses the same ballistic integrator, grown core radius and map
// constraint solver. A value-only proxy has no body inventory and cannot break terrain.
const STATIC_LEAP_API = Object.freeze({ leapSpeed, leapRise, stepBodyMotion });
function staticLeapTrajectory(w, a, power) {
    return traceStaticLeap(w, a, power, STATIC_LEAP_API);
}
export function forecastLeap(w, a) {
    if (!canLeap(a)) return invalidLeapForecast(a);
    const { gain, count } = sacrificeValue(w, a);
    const { q, model, ticks, valid } = staticLeapTrajectory(w, a, (a.corePower || 0) + gain);
    if (!valid) return invalidLeapForecast(a);
    const reach = attractionRange(model),
        wetLanding = !!(w.water && waterAt(w, q.x, q.y, q.z));
    let ore = 0;
    for (const r of w.rocks) {
        if (
            rockOwner(w, r) >= 0 ||
            rockSpecial(w, r) ||
            rockSpent(w, r) ||
            rockShot(w, r) ||
            !canAbsorbRock(w, model, r) ||
            (!wetLanding && rockZ(w, r) > (q.faultMotion ? q.groundZ : 0) + 20) ||
            (wetLanding
                ? !canAttractWorld(w, q, r, w.groundSupportAt(rockX(w, r), rockY(w, r), rockZ(w, r)).z)
                : q.faultMotion &&
                  Math.abs(w.groundSupportAt(rockX(w, r), rockY(w, r), rockZ(w, r)).z - q.groundZ) > 24) ||
            (rockGrace(w, r) > referenceTick(ticks) && rockFrom(w, r) === a.id)
        )
            continue;
        if (
            (wetLanding
                ? DetMath.hypot(rockX(w, r) - q.x, rockY(w, r) - q.y, rockZ(w, r) - (q.z + coreRadius(model)))
                : dRock(w, r, q)) <= reach
        )
            ore++;
    }
    const budget = Math.min(repairMax(model), a.repair + count * 0.9);
    return {
        x: q.x,
        y: q.y,
        z: q.z,
        supportId: w.groundSupportAt(q.x, q.y, q.z).id,
        ore,
        build: Math.min(ore, Math.floor(budget + 1e-8)),
        ticks,
        valid: true,
    };
}
export function canRepair(a) {
    return !!(
        a.life &&
        a.repair >= REPAIR.cost &&
        !a.air &&
        !a.roll &&
        !a.recover &&
        !a.rollAngle &&
        (!a.faultMotion || a.grounded || a.waterborne)
    );
}
export const MASS = MATERIAL_MASS;
const BIPED_FIT_PASS = Symbol('immutable biped loose proposal pass');
export const d = (a, b) => DetMath.hypot(a.x - b.x, a.y - b.y);
const dRock = (w, r, p) => DetMath.hypot(rockX(w, r) - p.x, rockY(w, r) - p.y);
const dRocks = (w, r, q) => DetMath.hypot(rockX(w, r) - rockX(w, q), rockY(w, r) - rockY(w, q));
const TAU = Math.PI * 2,
    rnd = (w) => w.rng.nextUint32() / 4294967296;
export { tunnelWidth };
const shape = [
    [-11, 0, 5],
    [11, 0, 5],
    [-8, 0, 18],
    [8, 0, 18],
    [-18, 0, 41],
    [18, 0, 41],
    [-25, 0, 34],
    [25, 0, 34],
    [-5, 0, 33],
    [5, 0, 33],
    [-10, 0, 11],
    [10, 0, 11],
    [-27, 0, 23],
    [27, 0, 23],
];

function bodyRadius(a, mass, count) {
    return count ? Math.max(coreRadius(a), 11 + Math.sqrt(mass) * 3.4) : coreRadius(a);
}
export function radius(a) {
    return bodyRadius(a, a.mass, a.ids.length);
}
function contactRadius(a) {
    return Math.max(radius(a), a.rigSpan || 0);
}
function uprightHeart(a) {
    if (a.form && a.ids.length)
        return a.z + (a.form === FORM.SNAKE ? snakeCoreHeight(snakeContactScale(a), coreRadius(a)) : rigHeight(a));
    return a.z + (a.ids.length ? bipedHeartHeight(a) : coreRadius(a));
}
export function heartZ(a) {
    return heartPose(a).z;
}

// Actual ownership role, not compact inventory order, determines support vs shell size.
export function limbRole(a, id, slot = a.ids.indexOf(id)) {
    if (a.form === 1 || a.form === 2) return a.footIds?.indexOf(id) ?? -1;
    if (!a.form && slot >= 0 && slot < 2 && slot !== a.relicSlot) return slot;
    return -1;
}
export function partSize(a, id, slot = a.ids.indexOf(id), n = a.ids.length) {
    if (a.form === 3 && n === a.ids.length && a.snakeLoss?.parts?.[id]) return a.snakeLoss.parts[id].size;
    if (slot === a.relicSlot) return a.form === 1 || a.form === 2 ? 25 * articulatedGeometryScale(a, n) : relicSize(n);
    if (a.form === 3) {
        const seg = snakeSegmentFor(a, slot);
        return (
            (seg === 0 ? 20 : seg === 1 ? 16 : 13 * (1 - (0.2 * seg) / 11)) *
            (n === a.ids.length ? snakeContactScale(a) : scale(n))
        );
    }
    const limb = limbRole(a, id, slot);
    if (a.form === 1 || a.form === 2) {
        const k = articulatedGeometryScale(a, n),
            role = stoneRegion(a, slot);
        return articulatedPartNominal(role, limb) * k;
    }
    if (!a.form && slot >= 2) return bipedPartDiameter(stoneRegion(a, slot), n);
    return plateSize(a.footIds ? (limb >= 0 ? limb : Math.max(feetWanted(a), slot)) : slot, n, a.form);
}
export function canLeap(a) {
    return !!(
        a.life &&
        !a.leapCd &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        a.z - (a.groundZ || 0) <= 17 &&
        (!a.faultMotion || a.grounded) &&
        a.ids.length > 0
    );
}
// Right-side center coordinate where a circular rolling body first clears the entrance walls.
function rollMouthStop(y, r) {
    const gap = tunnelWidth(1060) - Math.abs(y - 1200);
    return gap >= r ? 1060 : 1060 + Math.sqrt(Math.max(0, r * r - DetMath.pow(Math.max(0, gap), 2)));
}
export function canRoll(a, w = null) {
    if (
        !a.life ||
        a.ids.length < 2 ||
        a.rollCd ||
        a.roll ||
        a.rollAngle ||
        a.air ||
        a.z - (a.groundZ || 0) > 16 ||
        (a.faultMotion && !a.grounded)
    )
        return false;
    if (a.form) return !a.evade && a.ids.length >= 2 && (a.contactCount ?? 0) > 0;
    // A roll needs space for the actual rotating body, including long spine and
    // front core. Do not grow a clearance radius wider than a gallery and snap
    // an otherwise grounded actor through the tunnel wall.
    const proxy = {
        ...a,
        rig: null,
        roll: 1,
        rollAngle: 0,
        rollEnvelope: 0,
        rollFootOffsets: null,
        clearCount: -1,
        gait: null,
    };
    const r = rollClearance(proxy);
    if (a.x - r < 32 || a.x + r > W - 32 || a.y - r < 24 || a.y + r > H - 24) return false;
    if (a.x < 1060 && Math.abs(a.y - 1200) + r > tunnelWidth(a.x)) return false;
    if (a.x >= 1060 && a.x + 1e-6 < rollMouthStop(a.y, r)) return false;
    if (
        w &&
        (w.barriers.some((o) => !o.broken && d(a, o) < r + o.r) || w.veins.some((v) => v.state && d(a, v) < r + v.size))
    )
        return false;
    return true;
}
export function attackRange(a) {
    return 176 + Math.min(72, Math.sqrt(a.mass) * 4);
}

// Local axes: side = camera-facing right at yaw +Y, forward = unit body face.
const local = (a, sx, sy, sz, lower = false) => {
    const fx = lower ? a.bodyX : a.faceX,
        fy = lower ? a.bodyY : a.faceY;
    return {
        x: a.x + sx * fy + sy * fx,
        y: a.y - sx * fx + sy * fy,
        z: a.z + sz,
    };
};
const lerp = (a, b, t) => a + (b - a) * t,
    smooth = (t) => t * t * (3 - 2 * t);
function baseSocket(a, i, special = false) {
    if (a.form) return rigSocket(a, i, special);
    const n = a.ids.length,
        k = scale(n),
        q = special ? [27, 0, 25] : shape[i % 14],
        l = Math.floor(i / 14),
        ang = i * 2.39996,
        shell = l ? Math.sqrt(l) * 2.8 : 0;
    const j = i % 14,
        base = [0, 0, -2, -2, 0, 0, 5, 5, 5, 5, 0, 0, 10, 10][j];
    const swing =
            a.gaitFoot >= 0 && !a.wind && [6, 7, 12, 13].includes(j)
                ? (j % 2 === a.gaitFoot ? -1 : 1) * DetMath.sin(Math.PI * a.gaitPhase) * 5
                : 0,
        depth = base + swing;
    const basePose = local(
        a,
        (q[0] + shell * DetMath.cos(ang)) * k,
        (depth + shell * DetMath.sin(ang)) * k,
        (j < 2 && !special ? Math.max(6.5, q[2] + l * 0.32) : q[2] + l * 0.32) * k,
        !special && [0, 1, 2, 3, 10, 11].includes(j),
    );
    if (i >= 2 && !special) return bipedAnatomy(a, i);
    return basePose;
}
function uprightSocket(a, i, special = false) {
    let q = baseSocket(a, i, special);
    if (
        !a.form &&
        i < 2 &&
        !special &&
        !a.roll &&
        !a.rollAngle &&
        !a.air &&
        a.gait?.feet[i] &&
        a.gait.feet[i].id === a.ids[i]
    )
        q = { ...a.gait.feet[i].pos };
    if (!a.form && i < 2 && a.roll && a.rollFootOffsets?.[i]) {
        const p = a.rollFootOffsets[i],
            mix = clamp((a.roll - 14) / 4, 0, 1);
        q.x += p.x * mix;
        q.y += p.y * mix;
        q.z += p.z * mix;
    }
    if (a.form === 0 && a.wind > 0 && a.ids[i] === a.throwId && a.throwOrigin) {
        // Four continuous key poses. The first is the physical shard's local origin,
        // then it travels to the throwing arm, winds back and accelerates forward.
        const k = scale(a.ids.length),
            t = clamp(1 - a.wind / 12, 0, 1),
            o = a.throwOrigin;
        const keys = [
            o,
            [o[0] >= 0 ? 29 * k : -29 * k, 1 * k, 40 * k],
            [o[0] >= 0 ? 31 * k : -31 * k, -18 * k, 49 * k],
            [o[0] >= 0 ? 21 * k : -21 * k, 34 * k, 38 * k],
        ];
        const part = Math.min(2, Math.floor(t * 3)),
            f = smooth(t * 3 - part),
            u = keys[part],
            v = keys[part + 1];
        q = local(a, lerp(u[0], v[0], f), lerp(u[1], v[1], f), lerp(u[2], v[2], f));
    }
    if ((a.form === 1 || a.form === 2) && a.wind > 0 && a.ids[i] === a.throwId) {
        const f = a.rig?.legs?.[a.attackLimb];
        if (f) {
            const u = smooth(clamp((12 - a.wind) / 5, 0, 1));
            q = {
                x: lerp(q.x, f.p.x, u),
                y: lerp(q.y, f.p.y, u),
                z: lerp(q.z, f.p.z + 4 * articulatedGeometryScale(a), u),
            };
        }
    }
    return q;
}
function turnAngle(old, want, max = 0.25) {
    const diff = DetMath.atan2(DetMath.sin(want - old), DetMath.cos(want - old));
    return old + clamp(diff, -timeTravel(max), timeTravel(max));
}
function updateFacing(a, dx, dy, tx, ty, mx, my, spiderStance = null) {
    if (a.roll || a.rollAngle || a.air || (a.form === 2 && a.evade)) return;
    const moving = DetMath.hypot(dx, dy) > timeTravel(0.18),
        aim = DetMath.hypot(tx, ty) > 0.01,
        intent = DetMath.hypot(mx, my) > 0.12;
    // Anticipate an intentional turn during braking, before the old velocity crosses zero.
    // A planted sole still belongs to the old world point until its ordinary swing.
    if (a.form === 2 && spiderStance && DetMath.hypot(spiderStance.x, spiderStance.y) > 0.01) {
        // An actual engaged arthropod can walk sideways/backwards relative to
        // its prey. Keep the real body orientation aimed at the already-valid
        // target, independently of the player's unchanged translation input.
        // Native turn-angle bounds and full actual leg/terrain/body sweep
        // still validate every physical orientation/step.
        const want = DetMath.atan2(spiderStance.y, spiderStance.x);
        a.bodyYaw = turnAngle(a.bodyYaw, want, 0.18);
        a.bodyX = DetMath.cos(a.bodyYaw);
        a.bodyY = DetMath.sin(a.bodyYaw);
    } else if (intent || moving) {
        const want = intent ? DetMath.atan2(my, mx) : DetMath.atan2(dy, dx);
        a.bodyYaw = turnAngle(a.bodyYaw, want);
        a.bodyX = DetMath.cos(a.bodyYaw);
        a.bodyY = DetMath.sin(a.bodyYaw);
    } else if (aim) {
        a.bodyYaw = turnAngle(a.bodyYaw, DetMath.atan2(ty, tx), 0.13);
        a.bodyX = DetMath.cos(a.bodyYaw);
        a.bodyY = DetMath.sin(a.bodyYaw);
    }
    let want = aim ? DetMath.atan2(ty, tx) : a.bodyYaw;
    if ((moving || intent) && aim) {
        const arc = DetMath.atan2(DetMath.sin(want - a.bodyYaw), DetMath.cos(want - a.bodyYaw));
        want = a.bodyYaw + clamp(arc, -Math.PI * 0.67, Math.PI * 0.67);
    }
    a.yaw = turnAngle(a.yaw, want, 0.28);
    a.faceX = DetMath.cos(a.yaw);
    a.faceY = DetMath.sin(a.yaw);
}
function updateGait(a, dx, dy, w = null) {
    const local = !!w?.fault && faultAt(w, a.x, a.y, 55);
    if (
        a.ids.length < 2 ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        a.z - (a.groundZ || 0) > 5 ||
        a.recover ||
        a.hit ||
        (a.faultMotion && !a.grounded)
    ) {
        a.gait = null;
        a.gaitPhase = 0;
        a.gaitFoot = -1;
        return;
    }
    let g = (a.gait ??= { feet: [null, null], next: 0, swing: null }),
        k = scale(a.ids.length),
        distance = DetMath.hypot(dx, dy),
        ux = distance > 0.05 ? dx / distance : 0,
        uy = distance > 0.05 ? dy / distance : 0;
    const base = [baseSocket(a, 0), baseSocket(a, 1)];
    const localTarget = (q, i) => {
        if (!local) return q;
        const floor = w.groundSupportAt(q.x, q.y, a.z),
            offset = base[i].z - a.z;
        if (Math.abs(floor.z - a.z) > Math.max(10, 18 * k)) return null;
        return { ...q, z: floor.z + offset, supportId: floor.id };
    };
    if (local) {
        for (let i = 0; i < 2; i++) {
            const f = g.feet[i];
            if (!f || g.swing?.i === i) continue;
            const target = localTarget(f.pos, i);
            if (!target || Math.abs(f.pos.z - target.z) > 0.8) f.invalid = true;
            else {
                f.pos.supportId = target.supportId;
                f.invalid = false;
            }
        }
    }
    const footTarget = (i, from, want) => {
        want = localTarget(want, i);
        if (!want) return null;
        if (!bipedFootReach(a, i, want)) {
            const home = localTarget(base[i], i);
            if (!home || !bipedFootReach(a, i, home)) return null;
            want = home;
        }
        if (!w || !w.veins.some((v) => v.state && v.height >= 72 && d(want, v) < v.size + 28 * k)) return want;
        const rad = partSize(a, a.ids[i], i) * 0.48,
            b = base[i];
        for (const [side, fore] of [
            [0, 0],
            [-4, 0],
            [4, 0],
            [-8, 0],
            [8, 0],
            [-4, -4],
            [4, -4],
            [0, -8],
            [-8, -8],
            [8, -8],
        ]) {
            const q = {
                x: want.x + (side * a.bodyY + fore * a.bodyX) * k,
                y: want.y + (-side * a.bodyX + fore * a.bodyY) * k,
                z: want.z,
            };
            if (d(q, b) > Math.max(d(want, b), 18 * k) + 0.01 || !bipedFootReach(a, i, q)) continue;
            if (
                w.veins.some(
                    (v) =>
                        v.state &&
                        v.height >= 72 &&
                        DetMath.hypot(Math.max(0, d(q, v) - v.size), Math.max(0, -q.z, q.z - v.height) / 0.95) <
                            rad - 1e-5,
                )
            )
                continue;
            if (!w.veinPartSweep(from, q, rad)) return q;
        }
        return null;
    };
    for (let i = 0; i < 2; i++) {
        if (!g.feet[i] || g.feet[i].id !== a.ids[i]) {
            const q = localTarget(base[i], i);
            g.feet[i] = { id: a.ids[i], pos: { ...(q || base[i]) }, invalid: !q };
            if (g.swing?.i === i) g.swing = null;
        }
    }
    if (!g.swing && distance > timeTravel(0.18)) {
        for (const i of [g.next, 1 - g.next]) {
            const f = g.feet[i].pos,
                b = base[i],
                drift = d(f, b);
            if (drift < 9 * k && !g.feet[i].invalid) continue;
            const end = footTarget(i, f, {
                x: b.x + ux * clamp((distance * 5 * 1.1) / REF_TICK, 5 * k, 22 * k),
                y: b.y + uy * clamp((distance * 5 * 1.1) / REF_TICK, 5 * k, 22 * k),
                z: b.z,
            });
            if (!end) continue;
            g.swing = { i, age: g.swingCarry || 0, start: { ...f }, end, frames: 5 };
            g.swingCarry = 0;
            break;
        }
    }
    if (!g.swing && distance <= timeTravel(0.18)) {
        g.swingCarry = 0;
        for (const i of [g.next, 1 - g.next]) {
            const f = g.feet[i].pos,
                b = base[i];
            if (d(f, b) > 5 * k || g.feet[i].invalid) {
                const end = footTarget(i, f, { ...b });
                if (!end) continue;
                g.swing = { i, age: 0, start: { ...f }, end, frames: 5 };
                break;
            }
        }
    }
    if (g.swing) {
        const sw = g.swing,
            b = base[sw.i],
            t = Math.min(1, (sw.age += REF_TICK) / sw.frames),
            f = smooth(t);
        if (distance < timeTravel(0.18) || ux * (sw.end.x - b.x) + uy * (sw.end.y - b.y) < -10 * k) {
            const end = footTarget(sw.i, g.feet[sw.i].pos, {
                x: lerp(sw.end.x, b.x, timeBlend(0.45)),
                y: lerp(sw.end.y, b.y, timeBlend(0.45)),
                z: b.z,
            });
            if (end) {
                sw.end.x = end.x;
                sw.end.y = end.y;
                if (local) sw.end.z = end.z;
            }
        }
        const foot = g.feet[sw.i].pos,
            next = {
                x: lerp(sw.start.x, sw.end.x, f),
                y: lerp(sw.start.y, sw.end.y, f),
                z: (local ? lerp(sw.start.z, sw.end.z, f) : b.z) + DetMath.sin(Math.PI * t) * 6 * k,
            };
        // Keep the same physical movement budget as the final retained-stone
        // commit. Quantized swing timing never authorizes a different sole
        // collider from its actual committed foot or fabricated touchdown.
        const priorRock = w?.rocks[a.ids[sw.i]],
            priorFoot = priorRock ? rockPoint(w, priorRock) : null,
            footBudget = Math.max(timeTravel(16), distance + timeTravel(9));
        let swingLimited = false;
        if (a.poseReady && priorFoot) {
            const L = DetMath.hypot(next.x - priorFoot.x, next.y - priorFoot.y, next.z - priorFoot.z);
            if (L > footBudget + 1e-7) {
                const u = footBudget / L;
                next.x = priorFoot.x + (next.x - priorFoot.x) * u;
                next.y = priorFoot.y + (next.y - priorFoot.y) * u;
                next.z = priorFoot.z + (next.z - priorFoot.z) * u;
                swingLimited = true;
                sw.limited = true;
            }
        }
        if (w?.veinPartSweep(foot, next, partSize(a, a.ids[sw.i], sw.i) * 0.48)) {
            // Restart only from the real current foot, never replay the same
            // blocked interpolant or jump to a corrected socket.
            const end = footTarget(sw.i, foot, b);
            if (end && d(foot, end) > 0.05) g.swing = { i: sw.i, age: 0, start: { ...foot }, end, frames: 5 };
            else {
                g.next = 1 - sw.i;
                g.swing = null;
            }
            a.gaitFoot = g.swing?.i ?? -1;
            a.gaitPhase = 0;
            return;
        }
        Object.assign(foot, next);
        a.gaitPhase = t;
        a.gaitFoot = sw.i;
        if (t === 1 && !swingLimited) {
            if (local) {
                const q = localTarget(foot, sw.i);
                g.feet[sw.i].invalid = !q || Math.abs(foot.z - q.z) > 0.8;
            }
            g.next = 1 - sw.i;
            g.swingCarry = sw.limited ? 0 : Math.max(0, sw.age - sw.frames);
            g.swing = null;
        }
    } else {
        g.swingCarry = 0;
        a.gaitPhase = 0;
        a.gaitFoot = -1;
    }
    // A world-anchored planted sole cannot slide to satisfy an animated socket.
    // The support constraint limits body travel; extra yaw/reversal reach becomes
    // a new explicit swing, not an invisible correction to the grounded stone.
    for (let i = 0; i < 2; i++) {
        const f = g.feet[i].pos,
            b = base[i],
            len = d(f, b),
            limit = 18 * k;
        if (len > limit && g.swing?.i === i) {
            f.x = b.x + ((f.x - b.x) * limit) / len;
            f.y = b.y + ((f.y - b.y) * limit) / len;
        }
        if (len > limit && !g.swing && a.gaitFoot !== i) {
            g.swing = { i, age: 0, start: { ...f }, end: { ...b }, frames: 5 };
            g.next = 1 - i;
        }
        if (g.swing?.i !== i && a.gaitFoot !== i) {
            if (local) {
                const q = localTarget(f, i);
                if (!q || Math.abs(f.z - q.z) > 0.8) g.feet[i].invalid = true;
                else {
                    f.supportId = q.supportId;
                    g.feet[i].invalid = false;
                }
            } else {
                f.z = b.z;
                g.feet[i].invalid = false;
            }
        }
    }
}
function rawRoll(a, q) {
    const fx = a.rollFX ?? a.fx,
        fy = a.rollFY ?? a.fy,
        theta = a.rollAngle || 0,
        cs = DetMath.cos(theta),
        sn = DetMath.sin(theta),
        h = a.z + 21 * scale(a.ids.length),
        side = (q.x - a.x) * fx + (q.y - a.y) * fy,
        rz = q.z - h,
        nd = side * cs + rz * sn;
    return {
        x: q.x + (nd - side) * fx,
        y: q.y + (nd - side) * fy,
        z: h - side * sn + rz * cs,
    };
}
function support(a) {
    if (!a.rollAngle) return 0;
    const key = [
        a.x,
        a.y,
        a.z,
        a.rollAngle,
        a.ids.length,
        a.relicSlot,
        a.faceX,
        a.faceY,
        a.bodyX,
        a.bodyY,
        a.step,
    ].join('/');
    if (a.supportKey === key) return a.supportValue;
    let bottom = rawRoll(a, uprightHeartPose(a)).z - coreRadius(a);
    for (let i = 0; i < a.ids.length; i++) {
        const special = a.relicSlot === i,
            q = rawRoll(a, uprightSocket(a, i, special)),
            half = partSize(a, a.ids[i], i) * 0.456;
        bottom = Math.min(bottom, q.z - half);
    }
    a.supportKey = key;
    a.supportValue = a.z - bottom;
    return a.supportValue;
}
function uprightHeartPose(a) {
    if (a.ids.length && (a.form === FORM.QUAD || a.form === FORM.SPIDER)) return articulatedCorePose(a);
    const fore =
        a.ids.length && (a.form === 1 || a.form === 2)
            ? articulatedForeFactor(a) * (a.form === 1 ? 32 : 27) * articulatedGeometryScale(a)
            : 0;
    return quadBodyLoad(
        a,
        tiltPoint(a, {
            x: a.x + a.bodyX * fore,
            y: a.y + a.bodyY * fore,
            z: uprightHeart(a),
        }),
    );
}
export function heartPose(a) {
    const q = uprightHeartPose(a);
    if (!a.rollAngle) return q;
    const p = rawRoll(a, q);
    p.z += support(a);
    return p;
}
export function socket(a, i, special = false) {
    const q = uprightSocket(a, i, special);
    if (!a.rollAngle) return q;
    const p = rawRoll(a, q);
    p.z += support(a);
    return p;
}

function arcTOI(r0, r1, a0, a1, rad, halfZ) {
    // Intersect the planar swept-disc contact interval with the vertical slab.
    const rx = r0.x - a0.x,
        ry = r0.y - a0.y,
        dx = r1.x - a1.x - rx,
        dy = r1.y - a1.y - ry,
        rz = r0.z - a0.z,
        dz = r1.z - a1.z - rz;
    let lo = 0,
        hi = 1;
    if (Math.abs(dz) < 1e-8) {
        if (Math.abs(rz) > halfZ) return Infinity;
    } else {
        let u = (-halfZ - rz) / dz,
            v = (halfZ - rz) / dz;
        if (u > v) [u, v] = [v, u];
        lo = Math.max(lo, u);
        hi = Math.min(hi, v);
        if (lo > hi) return Infinity;
    }
    const x = rx + dx * lo,
        y = ry + dy * lo;
    if (x * x + y * y <= rad * rad) return lo;
    const out = {};
    return SweptCircleContact.cast(x, y, dx * (hi - lo), dy * (hi - lo), rad, SweptCircleContact.policies.relative, out)
        ? lo + (hi - lo) * out.t
        : Infinity;
}
// Ground collision clearance for rolling pose sweeps, conservative across a full revolution.
export function rollClearance(a) {
    const base = radius(a);
    if (!a.roll && !a.rollAngle) return base;
    if (a.clearCount === a.ids.length && a.clearRelic === a.relicSlot)
        return Math.max(base, a.clearance, a.rollEnvelope || 0);
    const h = a.z + 21 * scale(a.ids.length),
        head = uprightHeartPose(a);
    let r = Math.max(base, DetMath.hypot(head.x - a.x, head.y - a.y, head.z - h) + coreRadius(a));
    for (let i = 0; i < a.ids.length; i++) {
        const special = a.relicSlot === i,
            q = uprightSocket(a, i, special);
        r = Math.max(r, DetMath.hypot(q.x - a.x, q.y - a.y, q.z - h) + partSize(a, a.ids[i], i) * 0.48);
    }
    a.clearCount = a.ids.length;
    a.clearRelic = a.relicSlot;
    a.clearance = r + 4 * scale(a.ids.length);
    return Math.max(a.clearance, a.rollEnvelope || 0);
}
export function sortedContacts(plans) {
    return plans.sort((a, b) => a.t - b.t || a.kind - b.kind || a.rock - b.rock || a.actor - b.actor);
}
export class Valley {
    constructor(seed = 79, { form = 0, gallery = false, reef = false } = {}) {
        this.requestedForm = [0, 1, 2, 3].includes(form) ? form : 0;
        this.width = W;
        this.gallery = gallery;
        this.reef = gallery && reef;
        if (gallery) this.water = { surface: GALLERY_SITE.waterSurface, density: 1, siteId: 1 };
        this.height = H;
        this.tunnel = tunnelWidth;
        this.rng = new SeededPRNG(seed);
        this.t = 0;
        this.phase = 0;
        this.actors = [];
        this.rocks = [];
        this.rockMotion = new RockMotionColumns();
        this.veins = [];
        this.floorQueryScan = null;
        this.rockSerial = 0;
        this.barriers = [];
        this.events = [];
        this.log = [];
        this.surface = false;
        this.best = 0;
        this.reclaimed = false;
        this.giantFelled = false;
        this.input = { x: 0, y: 0 };
        this.p = this.actor(210, 1200, 0, 0);
        this.rival = this.actor(804.4, 1200, 1, 0);
        this.rival.yaw = this.rival.bodyYaw = Math.PI;
        this.rival.faceX = this.rival.bodyX = -1;
        this.rival.faceY = this.rival.bodyY = 0;
        // Wedge is a unique physical object, not a texture substituted in a cutscene.
        this.wedge = this.rock(210, 1200, 2);
        this.rockMotion.special[this.wedge.id] = 1;
        this.rockMotion.z[this.wedge.id] = 70;
        this.rockMotion.grace[this.wedge.id] = 0;
        this.rock(220, 1205, 0);
        this.rock(205, 1192, 0);
        for (let i = 0; i < 6; i++) {
            const r = this.rock(363 + DetMath.cos(i * 2.4) * 13, 1200 + DetMath.sin(i * 2.4) * 10, 0);
            this.rockMotion.z[r.id] = 4;
        }
        for (let i = 0; i < 9; i++) this.rock(804 + DetMath.cos(i * 2.4) * 11, 1200 + DetMath.sin(i * 2.4) * 13, 0);
        this.rock(362, 1206, 1);
        this.rock(372, 1202, 1);
        for (let i = 0; i < 19; i++) this.rock(228 + i * 35, 1200 + ((i % 3) - 1) * 34, i % 5 === 0 ? 2 : 0);
        for (let i = 0; i < 16; i++)
            this.rock(475 + (i % 8) * 22, 1275 + (i >> 3) * 9, i % 5 === 0 ? 2 : i % 3 === 0 ? 1 : 0);
        for (let i = 0; i < 18; i++) this.rock(855 + i * 17, 1200 + DetMath.sin(i) * 55, i % 4 === 0 ? 1 : 0);
        const clusters = [
            [1160, 1410, 34, 4],
            [1395, 1470, 24, 0],
            [1240, 1190, 30, 0],
            [1550, 1060, 26, 0],
            [1780, 820, 32, 3],
            [1950, 620, 45, 1],
            [2200, 885, 24, 1],
            [2410, 1570, 30, 4],
            [2540, 1870, 52, 2],
            [3050, 1470, 35, 0],
            [3520, 740, 38, 1],
            [3350, 530, 28, 2],
            [1510, 1720, 26, 4],
            [2850, 900, 30, 3],
            [3650, 1900, 40, 3],
        ];
        for (const [x, y, n, k] of clusters)
            for (let i = 0; i < Math.ceil(n / 16); i++) {
                const phi = rnd(this) * TAU,
                    rad = Math.sqrt(rnd(this)) * 105;
                this.vein(x + DetMath.cos(phi) * rad, y + DetMath.sin(phi) * rad, k, 16);
            }
        const saddleHome = IRON_SADDLE.guardHomes[Math.abs(seed) % IRON_SADDLE.guardHomes.length];
        for (const [x, y, n, k] of [
            [...saddleHome, 10, 0],
            [1950, 675, 21, 3],
            [2350, 1580, 16, 4],
            [2720, 1780, 26, 2],
            [3130, 1160, 43, 1],
            [3480, 590, 72, 1],
            [3650, 1800, 47, 3],
        ]) {
            const a = this.actor(x, y, k + 2, n);
            a.form = [1, 2, 3, 1, 2, 3, 0][a.id - 2];
            if (a.id === 2) {
                a.territorial = true;
                a.territory = 156;
            }
            this.give(a, n, k);
        }
        // A pushable talus shortcut and a narrow natural passage; both have alternate paths.
        for (const [x, y, r, need, kind] of [
            [1475, 906, 64, 999, 0],
            [1518, 1073, 65, 999, 0],
            [1590, 1155, 96, 999, 0],
            [1595, 1400, 110, 999, 0],
            [1590, 1272, 39, 22, 1],
            [2110, 750, 89, 999, 0],
            [2300, 650, 95, 999, 0],
            [2207, 700, 39, 34, 1],
            [3040, 690, 88, 999, 0],
            [3180, 920, 100, 999, 0],
            [3150, 780, 62, 53, 1],
            [2760, 1620, 74, 999, 0],
            [2870, 1725, 66, 999, 0],
            [2000, 1850, 84, 999, 0],
            [1930, 1980, 63, 999, 0],
        ])
            this.barriers.push({
                id: this.barriers.length,
                x,
                y,
                r,
                need,
                kind,
                broken: 0,
            });
        const scavenger = this.actor(884, 1108, 2, 4);
        scavenger.territorial = true;
        scavenger.territory = 156;
        this.give(scavenger, 6, 0);
        for (let i = 0; i < 12; i++) this.rock(415 + (i % 6) * 21, 1170 + (i % 2) * 53, i % 6 === 0 ? 1 : 0);
        // Authored lower seam deposits are physically present before any leap. The upper
        // passage remains an active territorial competitor route.
        for (let i = 0; i < 5; i++) this.rock(760 + i * 28, 1270 + (i % 2) * 14, 0);
        // Iron vein continues from the starter seam into the landing basin: same free
        // objects before/after growth, with enough stone outside it for non-leap routes.
        for (let i = 0; i < 15; i++) this.rock(382 + (i % 5) * 23, 1235 + (i % 3) * 14, i % 3 === 0 ? 0 : 1);
        for (let i = 0; i < 5; i++) this.rock(795 + i * 16, 1195 + (i % 2) * 18, 0);
        // Distinct stationary mineral deposits; only world fragments have inventory IDs.
        for (const [x, y, k, n] of [
            [326, 1240, 0, 12],
            [530, 1240, 1, 18],
            [650, 1260, 0, 12],
            [814, 1268, 1, 17],
            [920, 1250, 1, 17],
            [985, 1150, 2, 15],
            [515, 1150, 0, 12],
            [1225, 1300, 0, 12],
        ])
            this.vein(x, y, k, n);
        // The natural ridge is the same ore system as the rest of the field.
        // Protect authored geometry from random cluster overlap without consuming RNG
        // or changing the normal collision, mining, respawn or material contract.
        const [quarryX, quarryY] = SHOVE_QUARRY.home;
        const quarryFootprint = {
            x: quarryX,
            y: quarryY,
            ids: [0],
            mass: SHOVE_QUARRY.guardMass,
            corePower: 0,
        };
        const route = [...IRON_SADDLE.deposits, SHOVE_QUARRY.deposit, SHOVE_QUARRY.repairSeam].map(([x, y, k, n]) =>
            this.vein(x, y, k, n),
        );
        const reserved = new Set(route),
            requested = this.veins;
        this.veins = [];
        for (const v of requested) {
            if (
                !reserved.has(v) &&
                (route.some((q) => d(v, q) < v.size + q.size + 22) ||
                    d(v, quarryFootprint) < v.size + radius(quarryFootprint) + 6)
            )
                continue;
            if (this.validVein(v.x, v.y, v.size, null, false)) {
                v.id = this.veins.length;
                this.veins.push(v);
            }
        }
        for (const v of this.veins) {
            if (
                v.x > 1100 &&
                v.k === 0 &&
                (v.x !== IRON_SADDLE.seam.x || v.y !== IRON_SADDLE.seam.y) &&
                (v.x !== SHOVE_QUARRY.repairSeam[0] || v.y !== SHOVE_QUARRY.repairSeam[1])
            )
                for (let i = 0; i < 3; i++)
                    this.rock(
                        v.x + DetMath.cos(i * 2.1) * (v.size + 29),
                        v.y + DetMath.sin(i * 2.1) * (v.size + 29),
                        0,
                    );
        }
        const seam = this.veins.find((v) => v.x === IRON_SADDLE.seam.x && v.y === IRON_SADDLE.seam.y);
        if (seam)
            for (const [x, y] of IRON_SADDLE.exposed) {
                this.rock(x, y, seam.k);
                seam.hp--;
            }
        // Exposed crust at the initial iron landing basin, initially inaccessible to
        // stone-stage actors. Its actual fragments are debited from the source mound.
        for (const v of this.veins.filter((v) => v.k === 1 && v.x > 760 && v.x < 970))
            for (let i = 0; i < 5; i++) {
                const phi = 0.35 + i * 0.54;
                this.rock(v.x + DetMath.cos(phi) * (v.size + 27), v.y + DetMath.sin(phi) * (v.size + 27), 1);
                v.hp--;
            }
        const repairSeam = this.veins.find(
            (v) => v.x === SHOVE_QUARRY.repairSeam[0] && v.y === SHOVE_QUARRY.repairSeam[1],
        );
        if (repairSeam)
            for (const [x, y] of SHOVE_QUARRY.exposed) {
                this.rock(x, y, repairSeam.k);
                repairSeam.hp--;
            }
        const quarryGuard = this.actor(quarryX, quarryY, 2, SHOVE_QUARRY.guardMass);
        quarryGuard.territorial = true;
        quarryGuard.territory = SHOVE_QUARRY.territory;
        this.give(quarryGuard, SHOVE_QUARRY.guardMass, 0);
        // Appended after all existing authored IDs, so previous routes and random
        // stock remain unchanged. Geometry is an actual finite vein support.
        appendFaultSupports(this, FAULT_SITE);
        // A real existing-type stone seam and exposed fragments at the ballistic
        // landing range, not a hidden grant. Two irregular finite patches on the
        // far bank allow different core sizes to reconstruct.
        for (const [x, y, offsets] of [
            [
                2190,
                1490,
                [
                    [-21, -34],
                    [4, -40],
                    [25, -32],
                    [35, -30],
                ],
            ],
            [
                2248,
                1404,
                [
                    [-25, 34],
                    [-5, 38],
                    [22, 34],
                    [32, 32],
                ],
            ],
        ]) {
            const vein = this.vein(x, y, 0, 16);
            for (const [dx, dy] of offsets) {
                const r = this.rock(x + dx, y + dy, 0);
                if (r) vein.hp--;
            }
        }
        // Ordinary territorial native rival on far bank; no protected spawn or
        // scripted collision. Existing iron attack, mining and locomotion apply.
        const guard = this.actor(2005, 1450, 3, 18);
        guard.territorial = true;
        guard.territory = 330;
        guard.form = 0;
        this.give(guard, 18, 1);
        appendFaultScree(this);
        appendSlopeSeam(this);
        if (this.gallery) {
            appendGallerySupports(this);
            appendGalleryShore(this);
        }
        const initialPoseApi = { scale, partSize, heartPose, coreRadius, radius };
        for (const a of this.actors)
            if (a.form === FORM.SNAKE) {
                const pose = preflightInitialSnake(this, a, initialPoseApi);
                if (!commitInitialSnake(this, a, pose, initialPoseApi)) a.initialPoseRejected = true;
            }
    }
    rockMaterialMass(k) {
        return MASS[k];
    }
    ownedBodyRadius(a) {
        return radius(a);
    }
    quadSupportLoadTarget(a, anchors) {
        const heart = heartPose(a),
            hm = DetMath.pow(coreRadius(a) / 8, 3) * 0.55;
        let mass = hm,
            x = heart.x * hm,
            y = heart.y * hm;
        for (const id of a.ids) {
            const r = this.rocks[id];
            if (!r || this.rockMotion.owner[r.id] !== a.id) continue;
            const m = MATERIAL_MASS[this.rockMotion.k[r.id]];
            if (!Number.isFinite(m)) continue;
            mass += m;
            x += this.rockMotion.x[r.id] * m;
            y += this.rockMotion.y[r.id] * m;
        }
        const ax = anchors.reduce((v, f) => v + f.p.x, 0) / anchors.length,
            ay = anchors.reduce((v, f) => v + f.p.y, 0) / anchors.length;
        // Return the full desired absolute upper-body shift from its neutral
        // pose, not an accumulated per-tick drift. Actual current COM includes
        // existing committed shift; add that back before solving the target.
        return { x: ax - x / mass + (a.rig?.quadLoad?.x ?? 0), y: ay - y / mass + (a.rig?.quadLoad?.y ?? 0) };
    }
    canMemoInsertionGeometry() {
        return (
            this.ownedPartRadius === Valley.prototype.ownedPartRadius &&
            this.groundSupportAt === Valley.prototype.groundSupportAt
        );
    }
    canMemoFlatRig() {
        return this.tunnel === tunnelWidth && this.groundSupportAt === Valley.prototype.groundSupportAt;
    }
    groundSupportAt(x, y, zFrom = Infinity) {
        return groundSupportWorld(this, x, y, zFrom);
    }
    faultRecheck(a, oldX, oldY) {
        if (!this.fault || (!a.faultMotion && !faultAt(this, a.x, a.y, 2))) return;
        let floor = this.groundSupportAt(a.x, a.y, a.z);
        const old = this.groundSupportAt(oldX, oldY, a.z);
        // Post-IK correction must stay on the same actual shallow surface. If the
        // body center has been constrained a few units uphill, project its root
        // onto that floor; don't alternate between penetration and falling.
        const rise = floor.z - a.z,
            ramp = floor.kind === 'ramp' || old.kind === 'ramp';
        if (rise > 0.015) {
            if (ramp && rise <= 7.2 && !a.air) {
                a.z = floor.z;
                a.vz = 0;
            } else {
                a.x = oldX;
                a.y = oldY;
                a.vx = a.vy = 0;
                floor = this.groundSupportAt(a.x, a.y, a.z);
                if (floor.z > a.z && floor.z - a.z <= 7.2 && !a.air) {
                    a.z = floor.z;
                    a.vz = 0;
                }
            }
        }
        // A constrained root moving along a shallow ramp may end a fraction of
        // the same integration step just above its actual surface. Resolve that
        // narrow physical contact skin to the real ramp, not to a fake support.
        // Never catch an airborne/jumping or genuinely suspended body here.
        const gap = a.z - floor.z;
        if (
            floor.kind === 'ramp' &&
            !a.air &&
            a.vz <= 0 &&
            gap > 0 &&
            gap <= FAULT_CONTACT_SKIN &&
            (old.kind === 'ramp' || old.kind === 'bank') &&
            Math.abs(floor.z - old.z) <= 7.2
        ) {
            a.z = floor.z;
            a.vz = 0;
        }
        a.groundZ = floor.z;
        a.groundId = floor.id;
        a.grounded = +(Math.abs(a.z - floor.z) < 0.015 && a.vz === 0);
    }
    actor(x, y, color, rank) {
        const a = {
            id: this.actors.length,
            x,
            y,
            hx: x,
            hy: y,
            z: 0,
            groundZ: 0,
            groundId: -1,
            grounded: 1,
            faultMotion: false,
            vx: 0,
            vy: 0,
            vz: 0,
            recoilX: 0,
            recoilY: 0,
            fx: 1,
            fy: 0,
            yaw: 0,
            faceX: 1,
            faceY: 0,
            bodyYaw: 0,
            bodyX: 1,
            bodyY: 0,
            gait: null,
            gaitPhase: 0,
            gaitFoot: -1,
            throwOrigin: null,
            color,
            rank,
            ids: [],
            mass: 0,
            life: 1,
            corePower: 0,
            repair: REPAIR.max,
            repairBlocked: 0,
            brace: 0,
            braceNX: 0,
            braceNY: 0,
            braceX: 0,
            braceY: 0,
            braceZ: 0,
            bracePart: -1,
            braceVein: -1,
            braceTick: -1,
            repairNotice: -100,
            spaceNotice: -100,
            repairGain: 0,
            cool: 0,
            roll: 0,
            rollAngle: 0,
            rollCd: 0,
            leapCd: 0,
            air: 0,
            step: 0,
            hit: 0,
            wind: 0,
            grit: 0,
            gritResist: 0,
            gritX: 0,
            gritY: 0,
            form: 0,
            footIds: null,
            rig: null,
            contactCount: 0,
            supportCount: 0,
            traction: 1,
            rigSpan: 0,
            lastShotMat: -1,
            mineTarget: -1,
            mineWind: 0,
            mineHitZ: 18,
            seenLocks: 0,
            relicSlot: -1,
            target: -1,
            aim: -1,
            throwId: -1,
            attackLimb: -1,
            evade: 0,
            evadeKind: 0,
            evadeX: 0,
            evadeY: 0,
            kills: 0,
            recover: 0,
        };
        initOwnerIds(a);
        this.actors.push(a);
        return a;
    }
    rock(x, y, k) {
        let slot = this.rocks.length,
            gen = 0;
        if (slot >= 4096) {
            const old = this.rocks.find(
                (r) =>
                    !!this.rockMotion.spent[r.id] &&
                    !this.rockMotion.special[r.id] &&
                    this.rockMotion.owner[r.id] < 0 &&
                    !this.rockMotion.shot[r.id] &&
                    referenceTick(this.t - (rockSpentAt(this, r) ?? this.t)) > 600 &&
                    DetMath.hypot(this.rockMotion.vx[r.id], this.rockMotion.vy[r.id], this.rockMotion.vz[r.id]) <
                        0.15 &&
                    this.actors.every((a) => !a.life || dRock(this, r, a) > 400),
            );
            if (!old) return null;
            slot = old.id;
            gen = (old.generation || 0) + 1;
        }
        const r = {
            id: slot,
            serial: this.rockSerial++,
            generation: gen,
        };
        this.rockMotion.allocate(slot, gen, k);
        this.rockMotion.setPosition(slot, x, y, 3);
        this.rockMotion.setJoints(slot, x, y, 3, x, y, 3);
        this.rocks[slot] = r;
        return r;
    }
    vein(x, y, k, hp = 16) {
        const v = {
            id: this.veins.length,
            x,
            y,
            k,
            hp,
            maxHp: hp,
            ...veinGeometry(k, x),
            state: 1,
            respawnAt: 0,
            generation: 0,
        };
        this.veins.push(v);
        return v;
    }
    validVein(x, y, size, self = null, avoidActors = true, allowSlope = false) {
        if (
            this.gallery &&
            !self?.support &&
            reservedFault(GALLERY_SITE, x, y, size) &&
            !isGalleryShore(self, x, y, size)
        )
            return false;
        if (self?.support)
            return (
                ([FAULT_SITE, ...(this.gallery ? [GALLERY_SITE] : [])].some((s) =>
                    s.centers.some((c) => c.x === x && c.y === y && c.size === size),
                ) ||
                    (this.reef &&
                        x === GALLERY_REEF.x &&
                        y === GALLERY_REEF.y &&
                        size === GALLERY_REEF.size &&
                        self.height === GALLERY_REEF.height)) &&
                this.barriers.every((b) => b.broken || d(b, { x, y }) >= b.r + size) &&
                this.veins.every((v) => v === self || v.support || !v.state || d(v, { x, y }) >= v.size + size)
            );
        const originalScree = isAuthoredScreeSource(self ?? {}) && x === self.x && y === self.y && size === self.size;
        const shoulder =
            (allowSlope || (self?.slopeSource === 1 && x === self.x && y === self.y)) &&
            isSlopeShoulder(FAULT_SITE, x, y, size);
        if (
            !originalScree &&
            !isAuthoredSlopeSource(self, x, y, size) &&
            !shoulder &&
            reservedFault(FAULT_SITE, x, y, size)
        )
            return false;
        if (
            x - size < 55 ||
            x + size > W - 55 ||
            y - size < 55 ||
            y + size > H - 55 ||
            (x < 1100 && Math.abs(y - 1200) + size + 8 > tunnelWidth(x))
        )
            return false;
        return (
            !this.barriers.some((b) => !b.broken && DetMath.hypot(x - b.x, y - b.y) < b.r + size + 12) &&
            !this.veins.some((v) => v !== self && v.state && DetMath.hypot(x - v.x, y - v.y) < v.size + size + 22) &&
            (!avoidActors ||
                (this.actors.every((a) => !a.life || DetMath.hypot(x - a.x, y - a.y) > radius(a) + size + 180) &&
                    (!self || !actualVeinSpawnOccupied(this, x, y, size, self, heartPose, coreRadius, scale))))
        );
    }
    mineTick(a, mx = 0, my = 0, preview = false) {
        const clear = () => {
            a.mineTarget = -1;
            a.mineWind = 0;
            a.mineHitZ = 18;
        };
        if (
            !a.life ||
            (a.footIds
                ? countSupportIds(a.footIds) < 2 || this.projectile(a) < 0
                : a.ids.length < Math.max(4, footSlots(a) + 1)) ||
            a.air ||
            a.roll ||
            a.rollAngle ||
            a.evade ||
            a.recover ||
            a.hit ||
            a.wind ||
            a.aim >= 0
        ) {
            clear();
            return;
        }
        let best = null,
            dist = Infinity;
        // Mining contact considers the actual owned pose, not the nominal actor
        // radius. Its geometry is immutable throughout this target scan. Cache
        // exact per-part radius lazily, and reject only fully disjoint XY bounds.
        let mineralParts = null,
            minX = Infinity,
            minY = Infinity,
            maxX = -Infinity,
            maxY = -Infinity;
        const reachesTall = (v) => {
            if (mineralParts === null) {
                mineralParts = [];
                for (let j = 0; j < a.ids.length; j++) {
                    const id = a.ids[j],
                        r = this.rocks[id],
                        rad = partSize(a, id, j) * 0.48;
                    if (this.rockMotion.owner[r.id] !== a.id) continue;
                    mineralParts.push({ r, rad });
                    const pad = rad + 8 + 1e-7;
                    minX = Math.min(minX, this.rockMotion.x[r.id] - pad);
                    minY = Math.min(minY, this.rockMotion.y[r.id] - pad);
                    maxX = Math.max(maxX, this.rockMotion.x[r.id] + pad);
                    maxY = Math.max(maxY, this.rockMotion.y[r.id] + pad);
                }
            }
            if (
                v.x < minX - v.size - 1e-7 ||
                v.x > maxX + v.size + 1e-7 ||
                v.y < minY - v.size - 1e-7 ||
                v.y > maxY + v.size + 1e-7
            )
                return false;
            return mineralParts.some(
                ({ r, rad }) =>
                    DetMath.hypot(
                        Math.max(0, dRock(this, r, v) - v.size),
                        Math.max(0, -this.rockMotion.z[r.id], this.rockMotion.z[r.id] - v.height) / 0.95,
                    ) <=
                    rad + 8,
            );
        };
        for (const v of this.veins) {
            if (!v.state) continue;
            let dd = d(a, v);
            // A walkable support is also a finite ore source. Only deliberate lower
            // side approach against its physical wall invokes existing auto-mining;
            // pausing on a bridge does not silently eat the route under the player.
            // AI shares the same intent/contact test. Ordinary auto-mining unchanged.
            if (v.support) {
                const intent = DetMath.hypot(mx, my),
                    toward = ((v.x - a.x) * mx + (v.y - a.y) * my) / (Math.max(0.001, dd) * Math.max(0.001, intent));
                if (
                    a.z > v.height - 8 ||
                    a.z < v.base - 2 ||
                    !a.grounded ||
                    intent < 0.16 ||
                    toward < 0.68 ||
                    DetMath.hypot(a.vx, a.vy) > 40 ||
                    dd > radius(a) + v.size + 8
                )
                    continue;
            }
            if (dd > radius(a) + v.size + 12 && (v.height < 72 || !reachesTall(v))) continue;
            if (!canAbsorb(a, v)) {
                if (!preview && !a.id && !(a.seenLocks & (1 << v.k))) {
                    a.seenLocks |= 1 << v.k;
                    this.event('locked', v.x, v.y, a.id, v.k);
                    Object.assign(this.events.at(-1), { vein: v.id, rock: -1 });
                }
                continue;
            }
            if (dd < dist) {
                dist = dd;
                best = v;
            }
        }
        if (!best) {
            clear();
            return;
        }
        a.mineHitZ = best.support
            ? clamp(a.z + Math.min(28, Math.max(12, scale(a.ids.length) * 17)), best.base + 6, best.height)
            : 18;
        if (a.mineTarget !== best.id || !a.mineWind) {
            a.mineTarget = best.id;
            a.mineWind = 11;
            return;
        }
        a.mineWind = advanceReference(a.mineWind);
        if (a.mineWind) return;
        const n = Math.min(4, 2 + Math.floor(Math.sqrt(a.mass) / 5));
        const dx = (a.x - best.x) / (dist || 1),
            dy = (a.y - best.y) / (dist || 1);
        if (preview) {
            if (best.hp <= n) clear();
            return;
        }
        if (!this.fractureVein(best, a.id, n, dx, dy, 'mine', a.mineHitZ)) return;
        if (!best.state) clear();
    }
    // All extraction is finite, including accidental combat impacts. Material
    // unlock still governs absorption (and deliberate automatic mining).
    fractureVein(v, who, requested, dx, dy, cause, hitZ = 18) {
        if (!v.state || v.hp <= 0) return 0;
        const n = Math.min(v.hp, Math.max(0, Math.floor(requested))),
            ids = [],
            serials = [];
        const len = DetMath.hypot(dx, dy);
        if (len < 0.001) {
            dx = 1;
            dy = 0;
        } else {
            dx /= len;
            dy /= len;
        }
        for (let i = 0; i < n; i++) {
            const phi = (i - (n - 1) / 2) * 0.46 + (this.phase === 1 ? DetMath.sin((v.maxHp - v.hp) * 1.21) * 0.37 : 0),
                ux = dx * DetMath.cos(phi) - dy * DetMath.sin(phi),
                uy = dy * DetMath.cos(phi) + dx * DetMath.sin(phi),
                r = this.rock(v.x + ux * v.size, v.y + uy * v.size, v.k);
            if (!r) break;
            this.rockMotion.z[r.id] = v.support
                ? Math.max(v.base + 8, Math.min(8, hitZ))
                : Math.min(v.height, Math.max(14, hitZ - 4) + (i % 2) * 4);
            const impulse = 55 + (this.phase === 1 ? 13 * DetMath.sin((v.maxHp - v.hp + i) * 2.39996) : 0);
            this.rockMotion.vx[r.id] = ux * impulse;
            this.rockMotion.vy[r.id] = uy * impulse;
            this.rockMotion.vz[r.id] = 76 + i * 7;
            ids.push(r.id);
            serials.push(r.serial);
        }
        if (!ids.length) return 0;
        v.hp -= ids.length;
        this.event('mine', v.x, v.y, who, v.id);
        Object.assign(this.events.at(-1), {
            mat: v.k,
            hp: v.hp,
            maxHp: v.maxHp,
            pieces: ids.length,
            generation: v.generation,
            rockIds: ids,
            rockSerials: serials,
            hitX: v.x + dx * v.size,
            hitY: v.y + dy * v.size,
            hitZ: clamp(hitZ, v.support ? v.base : 0, v.height),
            cause,
        });
        if (v.hp <= 0) {
            v.state = 0;
            if (v.support) {
                for (const a of this.actors) {
                    if (a.faultMotion || faultAt(this, a.x, a.y, 30)) {
                        const floor = this.groundSupportAt(a.x, a.y, a.z);
                        a.groundZ = floor.z;
                        a.groundId = floor.id;
                        if (a.z > floor.z + 0.015) {
                            a.grounded = 0;
                            a.contactCount = 0;
                            a.traction = 0;
                        }
                        for (const id of a.ids) {
                            const r = this.rocks[id];
                            if (
                                r &&
                                this.rockMotion.planted[r.id] &&
                                this.groundSupportAt(
                                    this.rockMotion.x[r.id],
                                    this.rockMotion.y[r.id],
                                    this.rockMotion.z[r.id],
                                ).id !== v.id &&
                                DetMath.hypot(this.rockMotion.x[r.id] - v.x, this.rockMotion.y[r.id] - v.y) <= v.size
                            ) {
                                const q = this.groundSupportAt(
                                    this.rockMotion.x[r.id],
                                    this.rockMotion.y[r.id],
                                    this.rockMotion.z[r.id],
                                );
                                if (q.z < a.z - 8) {
                                    this.rockMotion.planted[r.id] = 0;
                                    const f = a.gait?.feet?.find((f) => f?.id === id);
                                    if (f) f.invalid = true;
                                    const f2 = a.rig?.legs?.find((f) => f?.id === id);
                                    if (f2) f2.planted = false;
                                }
                            }
                        }
                    }
                }
            }
            v.respawnAt = v.support ? Number.MAX_SAFE_INTEGER : tickDeadline(this.t, 150 + Math.floor(rnd(this) * 151));
            this.event('veinBreak', v.x, v.y, -1, v.id);
            Object.assign(this.events.at(-1), {
                mat: v.k,
                generation: v.generation,
                cause,
            });
        }
        return ids.length;
    }
    respawnVeins() {
        for (const v of this.veins) {
            if (v.support || v.state || this.t < v.respawnAt) continue;
            let ok = false;
            for (let attempt = 0; attempt < 32; attempt++) {
                // One finite slope resource population, no special spawn timer or
                // player-interaction trigger. The existing world RNG picks the site;
                // ordinary world candidates and existing safety checks still apply.
                const vacancy =
                    this.phase === 1 && v.k === 1 && !this.veins.some((s) => s !== v && s.state && s.slopeSource);
                const shoulder =
                    attempt < 3 && vacancy && rnd(this) < 0.35
                        ? sampleSlopeShoulder(FAULT_SITE, v.size, rnd(this), rnd(this), rnd(this))
                        : null;
                const x = shoulder?.x ?? 1130 + rnd(this) * (W - 1260),
                    y = shoulder?.y ?? 150 + rnd(this) * (H - 300);
                if (d(v, { x, y }) < 350 || !this.validVein(x, y, v.size, v, true, !!shoulder)) continue;
                v.x = x;
                v.y = y;
                v.slopeSource = +!!shoulder;
                ok = true;
                break;
            }
            if (!ok) {
                v.respawnAt = tickDeadline(this.t, 60);
                continue;
            }
            v.state = 1;
            v.hp = v.maxHp;
            v.generation++;
            v.respawnAt = 0;
            // A newly exposed ordinary vein has loose rubble at its edges. Debit actual
            // stored rock from the new source so bare travelers always have a recovery route.
            if (v.k === 0) {
                const ids = [];
                for (let i = 0; i < 4 && v.hp > 1; i++) {
                    const phi = (i * TAU) / 4,
                        r = this.rock(
                            v.x + DetMath.cos(phi) * (v.size + 20),
                            v.y + DetMath.sin(phi) * (v.size + 20),
                            0,
                        );
                    if (!r) break;
                    v.hp--;
                    ids.push(r.id);
                }
                if (ids.length) {
                    this.event('veinShed', v.x, v.y, -1, v.id);
                    Object.assign(this.events.at(-1), {
                        mat: 0,
                        generation: v.generation,
                        hp: v.hp,
                        rockIds: ids,
                    });
                }
            }
            this.event('veinSpawn', v.x, v.y, -1, v.id);
            Object.assign(this.events.at(-1), { mat: v.k, generation: v.generation });
        }
    }

    give(a, n, k) {
        if (n >= 2) a.corePower = Math.max(a.corePower, 4 * k * (k + 1));
        for (let i = 0; i < n; i++) {
            const r = this.rock(a.x, a.y, i % 6 === 0 ? 0 : k);
            this.attach(r, a, true);
        }
    }
    event(type, x, y, who, what) {
        const e = { type, x, y, who, what, tick: this.t };
        this.events.push(e);
        this.log.push(e);
        if (this.log.length > 300) this.log.shift();
    }
    canAttachSpace(a, r, at = null, pickup = null, fitScope = null) {
        if (this.phase !== 1) return true;
        if (a.snakeLoss) {
            pickup ??= snakeIntake(this, a, r);
            const next = bodyRadius(a, a.mass + MASS[this.rockMotion.k[r.id]], a.ids.length + 1);
            if (this.veins.some((v) => v.state && a.z < v.height && d(a, v) < v.size + next - 1e-5)) return false;
            return pendingSnakeArrival(this, a, r, pickup, at);
        }
        let wrap = null;
        if (
            a.form === FORM.SNAKE &&
            a.ids.length >= 12 &&
            a.rig?.segments.length >= 12 &&
            !this.rockMotion.special[r.id]
        ) {
            pickup ??= snakeIntake(this, a, r);
            wrap = pickup?.wrap;
            if (
                !wrap ||
                a.ids.indexOf(wrap.parent) < 0 ||
                a.ids.indexOf(wrap.parent) >= 12 ||
                snakeFreeRank(a, wrap.parent) !== wrap.rank
            )
                return false;
            const proxy = {
                ...a,
                ids: [...a.ids, r.id],
                snakeWrap: { ...a.snakeWrap, [r.id]: wrap },
            };
            const rad = partSize(proxy, r.id, a.ids.length) * 0.48;
            if (!snakeWrapClear(this, pickup, rad) || (at && !snakeWrapClear(this, at, rad))) return false;
            if (
                a.physicalFlat &&
                !a.rig?.authoredPhysical &&
                (!validJointShellArrival(this, a, pickup, pickup) ||
                    (at && !validJointShellArrival(this, a, at, pickup)))
            )
                return false;
        }
        // The prospective center and actual oriented sockets must fit before
        // ownership and repair are committed. Never grow through a vein wall.
        const next = bodyRadius(a, a.mass + MASS[this.rockMotion.k[r.id]], a.ids.length + 1);
        // Only the native synchronous loose-motion proposal pass has immutable
        // owner pose/ids and retained rock geometry. A fresh ordinary append
        // beyond the two actual foot slots uses the same vacant body ordinal
        // when its ID is absent from the frozen authoritative biped slot map.
        // Paid arrival, special, charge/throw or rolling and other forms never reuse.
        let fit = null,
            cache = null;
        if (
            !at &&
            fitScope?.[BIPED_FIT_PASS] === this &&
            fitScope.open &&
            a.form === FORM.BIPED &&
            a.ids.length >= 2 &&
            !this.rockMotion.special[r.id] &&
            this.rockMotion.owner[r.id] < 0 &&
            !a.ids.includes(r.id) &&
            a.bipedSlots &&
            Object.isFrozen(a.bipedSlots) &&
            !Object.hasOwn(a.bipedSlots, r.id) &&
            !a.roll &&
            !a.rollAngle &&
            !a.air &&
            !a.wind &&
            !a.evade &&
            r.id !== a.throwId
        ) {
            const pose = [
                    a.x,
                    a.y,
                    a.z,
                    a.mass,
                    a.corePower,
                    a.bodyX,
                    a.bodyY,
                    a.faceX,
                    a.faceY,
                    a.bodyYaw,
                    a.yaw,
                    a.gaitFoot,
                    a.gaitPhase,
                    a.galleryPitch,
                    a.bipedContactHeartHeight,
                    a.relicSlot,
                    a.rigSpan,
                    a.roll,
                    a.rollAngle,
                    a.air,
                    a.wind,
                    a.throwId,
                    a.evade,
                ],
                old = fitScope.owners.get(a);
            if (
                old &&
                old.ids === a.ids &&
                old.idsValues.length === a.ids.length &&
                old.slots === a.bipedSlots &&
                old.gait === a.gait &&
                old.rig === a.rig &&
                old.idsValues.every((id, j) => id === a.ids[j]) &&
                pose.every((v, j) => Object.is(v, old.pose[j]))
            )
                fit = old;
            else {
                fit = {
                    ids: a.ids,
                    idsValues: idSlice(a.ids),
                    slots: a.bipedSlots,
                    gait: a.gait,
                    rig: a.rig,
                    pose,
                    byMass: new Map(),
                };
                fitScope.owners.set(a, fit);
            }
            cache = fit.byMass.get(a.mass + MASS[this.rockMotion.k[r.id]]) ?? null;
        }
        let solids, barriers;
        if (cache) {
            if (cache.rootBlocked) return false;
            ({ solids, barriers } = cache);
        } else {
            const nearby = this.veins.filter(
                (v) => v.state && d(a, v) < v.size + Math.max(next * 3, a.rigSpan || 0) + 64,
            );
            const rootBlocked = nearby.some((v) => a.z < v.height && d(a, v) < v.size + next - 1e-5);
            if (rootBlocked) {
                if (fit) fit.byMass.set(a.mass + MASS[this.rockMotion.k[r.id]], { rootBlocked: true });
                return false;
            }
            solids = nearby.filter((v) => v.height >= 72);
            barriers =
                a.form === FORM.BIPED
                    ? this.barriers.filter((v) => !v.broken && d(a, v) < v.r + Math.max(next * 3, a.rigSpan || 0) + 64)
                    : [];
            if (fit) {
                cache = { rootBlocked: false, solids, barriers, retained: null };
                fit.byMass.set(a.mass + MASS[this.rockMotion.k[r.id]], cache);
            }
        }
        if (!solids.length && !barriers.length) return true;
        if (cache?.retained === false) return false;
        const proxy = {
            ...a,
            mass: a.mass + MASS[this.rockMotion.k[r.id]],
            ids: [...a.ids, r.id],
            snakeWrap: wrap ? { ...a.snakeWrap, [r.id]: wrap } : a.snakeWrap,
            footIds: a.footIds?.slice(),
            relicSlot: this.rockMotion.special[r.id] ? a.ids.length : a.relicSlot,
            supportKey: null,
            clearCount: -1,
        };
        if (proxy.form === FORM.BIPED) Object.freeze(proxy.ids);
        assignFootTopology(proxy, r.id, !!this.rockMotion.special[r.id], this.rocks, this.rockMotion);
        const free = (p, rad) =>
            solids.every(
                (v) =>
                    DetMath.hypot(Math.max(0, d(p, v) - v.size), Math.max(0, -p.z, p.z - v.height) / 0.95) >=
                    rad - 1e-5,
            );
        if (cache?.retained !== true) {
            if (!free(heartPose(proxy), coreRadius(proxy))) {
                if (fit) cache.retained = false;
                return false;
            }
            if (
                barriers.length &&
                barrierPartSweep(heartPose(a), heartPose(proxy), coreRadius(a), coreRadius(proxy), barriers)
            ) {
                if (fit) cache.retained = false;
                return false;
            }
        }
        // Validate both the immediate paid grow-in-place envelope and the
        // intended eventual socket before ownership/repair changes. The
        // actual new candidate socket/radius and swept path are always fresh.
        for (let i = cache?.retained === true ? a.ids.length : 0; i < proxy.ids.length; i++) {
            if (fit && i === a.ids.length) cache.retained = true;
            const id = proxy.ids[i],
                rock = this.rocks[id],
                center = rockPoint(this, rock);
            let p;
            if (a.form === 3)
                p =
                    id === r.id
                        ? (pickup ?? snakeIntake(this, a, r) ?? socket(proxy, i, !!this.rockMotion.special[rock.id]))
                        : center;
            else p = socket(proxy, i, !!this.rockMotion.special[rock.id]);
            const rad = partSize(proxy, id, i) * 0.48;
            if (!free(p, rad)) {
                if (fit && i < a.ids.length) cache.retained = false;
                return false;
            }
            if (barriers.length) {
                const fresh = id === r.id,
                    oldRadius = fresh
                        ? rad
                        : (this.rockMotion.pieceSize[rock.id] > 0
                              ? this.rockMotion.pieceSize[rock.id]
                              : partSize(a, id, i)) * 0.48;
                if (!fresh && barrierPartSweep(center, center, oldRadius, rad, barriers)) {
                    if (fit) cache.retained = false;
                    return false;
                }
                if (barrierPartSweep(fresh ? (at ?? center) : center, p, oldRadius, rad, barriers)) {
                    if (fit && !fresh) cache.retained = false;
                    return false;
                }
            }
        }
        return !at || free(at, partSize(proxy, r.id, proxy.ids.length - 1) * 0.48);
    }
    noticeSpaceDenied(a, r, hit = null, pickup = null) {
        if (
            this.rockMotion.owner[r.id] >= 0 ||
            !!this.rockMotion.spent[r.id] ||
            !canAbsorbMaterial(a, this.rockMotion.k[r.id], this.rockMotion.special[r.id]) ||
            !canRepair(a) ||
            referenceTick(this.t - (a.spaceNotice ?? -100)) < 18
        )
            return;
        if (!hit) {
            const target =
                a.form === 3 && !this.rockMotion.special[r.id]
                    ? (pickup ?? snakeIntake(this, a, r))
                    : socket(a, a.ids.length, !!this.rockMotion.special[r.id]);
            if (!target || dRock(this, r, target) > 6 || Math.abs(this.rockMotion.z[r.id] - target.z) > 6) return;
            hit = rockPoint(this, r);
        }
        a.spaceNotice = this.t;
        this.event('spaceDenied', hit.x, hit.y, a.id, r.id);
        Object.assign(this.events.at(-1), {
            rock: r.id,
            serial: r.serial,
            generation: r.generation,
            z: hit.z,
        });
    }
    attachmentForeignContact(a, r, pickup, galleryPlan, arrival, dryAppendPlan, pendingArrival) {
        if (this.phase !== 1 || !this.actors.some((b) => b !== a && b.life)) return null;
        const slot = a.ids.length,
            proxy = galleryPlan?.p ?? {
                ...a,
                ids: [...a.ids, r.id],
                mass: a.mass + MASS[this.rockMotion.k[r.id]],
                footIds: a.footIds?.slice(),
                snakeWrap: a.snakeWrap ? { ...a.snakeWrap } : undefined,
                supportKey: null,
                clearCount: -1,
            };
        if (!galleryPlan) {
            if (a.form === FORM.SNAKE && slot >= 12) {
                proxy.snakeWrap ??= {};
                proxy.snakeWrap[r.id] = pickup?.wrap ?? {
                    parent: proxy.ids[snakeSegment(slot)],
                    rank: Math.floor((slot - 12) / 12),
                };
                if (proxy.rig && pickup?.wrap)
                    proxy.rig = { ...proxy.rig, wrapArc: { ...proxy.rig.wrapArc, [r.id]: pickup.wrap.angle } };
            }
            assignFootTopology(proxy, r.id, !!this.rockMotion.special[r.id], this.rocks, this.rockMotion);
            if (this.rockMotion.special[r.id]) proxy.relicSlot = slot;
        }
        const oldHeart = heartPose(a),
            newHeart = heartPose(proxy),
            rows = [{ id: -1, start: oldHeart, end: newHeart, r0: coreRadius(a), r1: coreRadius(proxy) }];
        for (let j = 0; j < proxy.ids.length; j++) {
            const id = proxy.ids[j],
                q = this.rocks[id],
                fresh = id === r.id,
                rad = partSize(proxy, id, j) * 0.48,
                center = rockPoint(this, q),
                start = fresh ? (arrival ?? center) : center,
                end =
                    galleryPlan?.coords.get(id) ??
                    (fresh
                        ? (dryAppendPlan?.p ?? pendingArrival ?? socket(proxy, j, !!this.rockMotion.special[q.id]))
                        : center);
            rows.push({
                id,
                start,
                end,
                r0: fresh
                    ? rad
                    : (this.rockMotion.pieceSize[q.id] > 0 ? this.rockMotion.pieceSize[q.id] : partSize(a, id, j)) *
                      0.48,
                r1: rad,
                fresh,
            });
        }
        const foreign = attachmentActorContact(this, a, rows, { heartPose, coreRadius, partSize });
        return foreign;
    }
    // One physical admission contract for a prospective socket and the ordered
    // actual contact. A preview never transfers ownership or pays repair.
    magneticAdmission(a, r, hit, pickup, priorTickPose, preview = false) {
        if (
            !a.life ||
            this.rockMotion.owner[r.id] >= 0 ||
            !!this.rockMotion.spent[r.id] ||
            this.rockMotion.shot[r.id] ||
            !canRepair(a) ||
            !canAbsorbMaterial(a, this.rockMotion.k[r.id], this.rockMotion.special[r.id])
        )
            return null;
        const dryAppendPlan = pickup?.dryAppend ? planDryPrimaryAppend(this, a, r, hit, pickup) : null;
        if (pickup?.dryAppend && !dryAppendPlan) return null;
        if (pickup?.insertion && !pickup?.dryAppend && !validateInsertion(this, a, hit, pickup)) return null;
        if (!pickup?.pending && pickup?.wrap && !validJointShellArrival(this, a, hit, pickup)) return null;
        if (!this.canAttachSpace(a, r, hit, pickup)) return null;
        const localGrowth = articulatedGrowthZone(this, a, radius),
            galleryPlan = localGrowth
                ? planGalleryAttachment(this, a, r, hit, {
                      heartPose,
                      coreRadius,
                      socket,
                      radius,
                      scale,
                      materialMass: (k) => MASS[k],
                      priorTickPose,
                  })
                : null;
        if (localGrowth && !galleryPlan) return null;
        const pendingArrival = a.snakeLoss ? { x: hit.x, y: hit.y, z: hit.z } : null;
        if (preview && this.attachmentForeignContact(a, r, pickup, galleryPlan, hit, dryAppendPlan, pendingArrival))
            return null;
        return { dryAppendPlan, galleryPlan };
    }
    attach(r, a, initial = false, pickup = null, galleryPlan = null, arrival = null, dryAppendPlan = null) {
        if (
            !initial &&
            a.form === FORM.SNAKE &&
            (a.snakeLoss || usesDryPrimaryAppend(this, a) || (a.ids.length >= 12 && a.rig?.segments.length >= 12)) &&
            !this.rockMotion.special[r.id]
        )
            pickup ??= snakeIntake(this, a, r);
        if (
            this.rockMotion.owner[r.id] >= 0 ||
            !!this.rockMotion.spent[r.id] ||
            !a.life ||
            !canAbsorbMaterial(a, this.rockMotion.k[r.id], this.rockMotion.special[r.id]) ||
            (!initial && (!canRepair(a) || !this.canAttachSpace(a, r, null, pickup)))
        )
            return false;
        if (!initial && usesDryPrimaryAppend(this, a) && !this.rockMotion.special[r.id]) {
            dryAppendPlan ??= planDryPrimaryAppend(this, a, r, arrival ?? rockPoint(this, r), pickup);
            if (!validDryAppendPlan(this, a, r, dryAppendPlan, pickup)) return false;
        }
        const pendingArrival = a.snakeLoss
            ? {
                  x: (arrival ?? rockPoint(this, r)).x,
                  y: (arrival ?? rockPoint(this, r)).y,
                  z: (arrival ?? rockPoint(this, r)).z,
              }
            : null;
        if (!initial && a.snakeLoss && !pendingSnakeArrival(this, a, r, pickup, pendingArrival)) return false;
        if (
            !initial &&
            !a.snakeLoss &&
            pickup?.wrap &&
            a.physicalFlat &&
            !a.rig?.authoredPhysical &&
            !validJointShellArrival(this, a, arrival ?? rockPoint(this, r), pickup)
        )
            return false;
        if (!initial && articulatedGrowthZone(this, a, radius)) {
            galleryPlan ??= planGalleryAttachment(this, a, r, rockPoint(this, r), {
                heartPose,
                coreRadius,
                socket,
                radius,
                scale,
                materialMass: (k) => MASS[k],
            });
            if (!validGalleryAttachmentPlan(this, a, r, galleryPlan)) return false;
        }
        if (!initial) {
            const foreign = this.attachmentForeignContact(
                a,
                r,
                pickup,
                galleryPlan,
                arrival,
                dryAppendPlan,
                pendingArrival,
            );
            if (foreign) {
                if (this.qaActorContact)
                    this.qaActorContact.push({ tick: this.t, a: a.id, kind: 'growth', ...foreign });
                return false;
            }
        }
        const repairBefore = a.repair;
        if (!initial) a.repair = Math.max(0, a.repair - REPAIR.cost);
        r.debrisImpact = null;
        setRockShedSize(this, r, 0);
        setRockShedRegion(this, r, -1);
        delete r.magnetArrival;
        delete r.magneticFailure;
        this.rockMotion.owner[r.id] = a.id;
        this.rockMotion.slot[r.id] = a.ids.length;
        this.rockMotion.shot[r.id] = 0;
        this.rockMotion.claim[r.id] = -1;
        appendOwnerId(a, r.id);
        syncBipedSlots(a);
        if (a.form === FORM.SNAKE && this.rockMotion.slot[r.id] >= 12) {
            a.snakeWrap ??= {};
            const role = pickup?.wrap ?? {
                parent: a.ids[snakeSegment(this.rockMotion.slot[r.id])],
                rank: Math.floor((this.rockMotion.slot[r.id] - 12) / 12),
            };
            a.snakeWrap[r.id] = { parent: role.parent, rank: role.rank };
            if (a.rig && pickup?.wrap) {
                a.rig.wrapArc ??= {};
                a.rig.wrapArc[r.id] = pickup.wrap.angle;
            }
        }
        assignFootTopology(a, r.id, !!this.rockMotion.special[r.id], this.rocks, this.rockMotion);
        a.supportKey = null;
        a.clearCount = -1;
        if (this.rockMotion.special[r.id]) a.relicSlot = this.rockMotion.slot[r.id];
        a.mass += MASS[this.rockMotion.k[r.id]];
        if (galleryPlan) {
            // Authorization and commit use the SAME actual mass/ID/pose. No
            // physical/economy partial commit and no later socket-only snap.
            const p = galleryPlan.p;
            a.rig = p.rig;
            a.footIds = p.footIds;
            a.articulatedSlots = p.articulatedSlots;
            a.contactCount = p.contactCount;
            a.supportCount = p.supportCount;
            a.traction = p.traction;
            a.rigSpan = p.rigSpan;
            for (let j = 0; j < a.ids.length; j++) {
                const q = this.rocks[a.ids[j]],
                    prev = { x: this.rockMotion.x[q.id], y: this.rockMotion.y[q.id], z: this.rockMotion.z[q.id] },
                    posed = galleryPlan.coords.get(q.id);
                assignRockPose(this, q, posed);
                const offset = galleryPlan.offsets.get(q.id);
                setRockOffset(this, q, offset && DetMath.hypot(offset.x, offset.y, offset.z) > 0.0001 ? offset : null);
                this.rockMotion.slot[q.id] = j;
                this.rockMotion.region[q.id] = stoneRegion(a, j, !!this.rockMotion.special[q.id]);
                this.rockMotion.pieceSize[q.id] = partSize(a, q.id, j);
                rigMetadata(a, j, q, this.rockMotion);
                this.rockMotion.parent[q.id] = legArmorParent(a, j);
                if (q !== r) {
                    const m = this.rockMotion,
                        id = q.id;
                    m.setPose(
                        id,
                        (m.poseVX[id] || 0) + (this.rockMotion.x[q.id] - prev.x) / DT,
                        (m.poseVY[id] || 0) + (this.rockMotion.y[q.id] - prev.y) / DT,
                        (m.poseVZ[id] || 0) + (this.rockMotion.z[q.id] - prev.z) / DT,
                    );
                }
            }
            recomputeGalleryPlant(this, a, radius);
        } else {
            assignRockPose(this, r, socket(a, this.rockMotion.slot[r.id], !!this.rockMotion.special[r.id]));
            this.rockMotion.region[r.id] = stoneRegion(a, this.rockMotion.slot[r.id], !!this.rockMotion.special[r.id]);
            this.rockMotion.pieceSize[r.id] = partSize(a, r.id, this.rockMotion.slot[r.id]);
        }
        if (dryAppendPlan) {
            assignRockPose(this, r, dryAppendPlan.p);
            setRockOffset(this, r, null);
            this.rockMotion.pieceSize[r.id] = partSize(a, r.id, this.rockMotion.slot[r.id]);
            a.rig.segments = [
                ...dryAppendPlan.retained.map((q) => ({ x: q.x, y: q.y, z: q.z })),
                { ...dryAppendPlan.p },
            ];
            a.rig.validContacts = [...(a.rig.validContacts ?? []).slice(0, dryAppendPlan.ids.length), false];
            if (a.rig.validContacts.length !== a.ids.length) a.rig.validContacts = Array(a.ids.length).fill(false);
            a.rig.trail = [{ x: a.x, y: a.y }, ...a.rig.segments.map((p) => ({ x: p.x, y: p.y }))];
            a.rigSpan = Math.max(...a.rig.segments.map((p) => d(a, p)), 0);
            a.snakeReflow = false;
            rigMetadata(a, this.rockMotion.slot[r.id], r, this.rockMotion);
            this.rockMotion.parent[r.id] = this.rockMotion.slot[r.id] > 0 ? this.rockMotion.slot[r.id] - 1 : -1;
        }
        if (a.snakeLoss && pickup?.pending) {
            assignRockPose(this, r, pendingArrival);
            admitSnakeLossPart(this, a, r, partSize);
        }
        this.rockMotion.vx[r.id] = this.rockMotion.vy[r.id] = this.rockMotion.vz[r.id] = 0;
        if (!initial) {
            this.event('attach', this.rockMotion.x[r.id], this.rockMotion.y[r.id], a.id, r.id);
            Object.assign(this.events.at(-1), {
                repairBefore,
                repairAfter: a.repair,
                mat: this.rockMotion.k[r.id],
                serial: r.serial,
                generation: r.generation,
                ...(this.water ? { grounded: a.grounded, waterborne: a.waterborne ?? 0 } : {}),
            });
            if (r === this.wedge && a.id === 0) this.tryReclaimRelic();
        }
        return true;
    }
    // The story milestone is the conjunction of actual surface arrival and
    // physical possession of the unique stolen relic, in either event order.
    tryReclaimRelic() {
        const a = this.p,
            r = this.wedge;
        if (
            this.phase !== 1 ||
            !a?.life ||
            !this.surface ||
            this.reclaimed ||
            !r ||
            r !== this.rocks[0] ||
            r.id !== 0 ||
            r.serial !== 0 ||
            !this.rockMotion.special[r.id] ||
            this.rockMotion.owner[r.id] !== a.id ||
            a.id !== 0 ||
            !a.ids.includes(r.id) ||
            !!this.rockMotion.spent[r.id] ||
            this.rockMotion.shot[r.id]
        )
            return false;
        this.reclaimed = true;
        this.event('reclaim', a.x, a.y, 0, r.id);
        return true;
    }
    releaseUnreachableSnakeLoss(a) {
        const release = unreachableSnakeLossParts(this, a, { attractionRange, heartPose, coreRadius });
        if (release) {
            for (const q of release) {
                const r = this.detach(a, q.id);
                this.rockMotion.setLinear(r.id, q.vx, q.vy, q.vz);
                assignRockPose(this, r, { shot: 0, shedSize: q.size, shedRegion: q.region, debrisImpact: null });
                this.event('reflowRelease', q.x, q.y, a.id, r.id);
                Object.assign(this.events.at(-1), {
                    serial: r.serial,
                    generation: r.generation,
                    z: q.z,
                    size: q.size,
                    region: q.region,
                    vx: q.vx,
                    vy: q.vy,
                    vz: q.vz,
                    cause: 'unreachableLayer',
                });
            }
            updateRig(this, a, 0, 0);
        }
        return release;
    }
    detach(a, id) {
        let i = a.ids.indexOf(id);
        if (i < 0) return null;
        let r = this.rocks[id];
        beginSnakeLoss(this, a, partSize);
        syncBipedSlots(a);
        syncArticulatedSlots(a);
        // Actual geometry exists before real removal. Its scale/maturity stays
        // authoritative until the next whole-pose shrink transaction succeeds.
        if (a.rig?.legs?.some(Boolean)) {
            let hold = galleryArticulationZone(this, a, radius) || this.dryArticulatedOwners?.has(a.id);
            // Real loss can shrink the elevated heart *into* an existing rival
            // even when the actor is standing in open dry terrain. Use the same
            // actual variable-radius sphere sweep as paid growth, without delaying
            // or undoing the real loss. The already-authoritative geometry scale
            // remains committed until the existing coupled shrink solver accepts it.
            if (
                !hold &&
                (a.form === 1 || a.form === 2) &&
                a.ids.length > 1 &&
                a.poseReady &&
                !a.air &&
                !a.roll &&
                !a.rollAngle
            ) {
                const p = { ...a, ids: idFilter(a.ids, (q) => q !== id) },
                    r = coreRadius(a),
                    start = heartPose(a),
                    end = heartPose(p);
                if (start.x !== end.x || start.y !== end.y || start.z !== end.z)
                    hold = !!attachmentActorContact(this, a, [{ id: -1, start, end, r0: r, r1: r }], {
                        heartPose,
                        coreRadius,
                        partSize,
                    });
            }
            if (hold) holdArticulatedScale(a);
        }
        // Retain committed biped heart/socket height only when real loss would
        // deepen contact with another actual body. New count/ownership still
        // changes immediately. The ordinary complete walking-pose transaction
        // below is responsible for accepting subsequent shrink.
        if (a.form === FORM.BIPED && a.ids.length > 1 && a.poseReady && !a.air && !a.roll && !a.rollAngle) {
            const p = { ...a, ids: idFilter(a.ids, (q) => q !== id), bipedContactHeartHeight: undefined },
                r = coreRadius(a),
                start = heartPose(a),
                end = heartPose(p);
            if (
                (start.x !== end.x || start.y !== end.y || start.z !== end.z) &&
                (attachmentActorContact(this, a, [{ id: -1, start, end, r0: r, r1: r }], {
                    heartPose,
                    coreRadius,
                    partSize,
                }) ||
                    barrierPartSweep(start, end, r, r, this.barriers))
            )
                a.bipedContactHeartHeight = bipedHeartHeight(a);
        }
        a.snakeReflow = true;
        removeOwnerId(a, i);
        syncBipedSlots(a);
        if (!a.ids.length) delete a.bipedContactHeartHeight;
        releaseArticulatedSlot(a, id);
        if (a.form === FORM.SNAKE && a.snakeWrap) {
            delete a.snakeWrap[id];
            if (a.rig?.wrapArc) delete a.rig.wrapArc[id];
            if (a.rig?.wrapLocal) delete a.rig.wrapLocal[id];
            const primary = idSlice(a.ids, 0, 12);
            for (const key of Object.keys(a.snakeWrap))
                if (primary.includes(Number(key)) || !a.ids.includes(Number(key))) delete a.snakeWrap[key];
            // A destroyed primary has no phantom child anchor. Preserve every
            // surviving parent's physical ID; orphaned plates choose a local
            // surviving parent and keep their actual positions until reflow.
            for (let j = 12; j < a.ids.length; j++) {
                const child = a.ids[j],
                    role = a.snakeWrap[child];
                if (role && primary.includes(role.parent)) continue;
                const q = this.rocks[child],
                    parent = primary.reduce(
                        (best, id) =>
                            best < 0 || dRocks(this, q, this.rocks[id]) < dRocks(this, q, this.rocks[best]) ? id : best,
                        -1,
                    );
                if (parent < 0) continue;
                a.snakeWrap[child] = { parent, rank: snakeFreeRank(a, parent) };
                if (a.rig?.wrapArc) delete a.rig.wrapArc[child];
                if (a.rig?.wrapLocal) delete a.rig.wrapLocal[child];
            }
            if (!a.ids.length) delete a.snakeWrap;
        }
        if (a.footIds) {
            const leg = a.footIds.indexOf(id);
            if (leg >= 0) {
                if (a.attackLimb === leg) this.cancelWind(a);
                a.footIds[leg] = -1;
                if (a.rig?.legs?.[leg]) a.rig.legs[leg] = null;
                a.contactCount = Math.max(0, a.contactCount - 1);
                a.traction = Math.min(a.traction, countSupportIds(a.footIds) / feetWanted(a));
            }
        }
        a.supportKey = null;
        a.clearCount = -1;
        if (a.throwId === id) this.cancelWind(a);
        if (this.rockMotion.special[r.id]) a.relicSlot = -1;
        else if (a.relicSlot > i) a.relicSlot--;
        this.rockMotion.limb[r.id] = -1;
        this.rockMotion.segment[r.id] = -1;
        this.rockMotion.parent[r.id] = -1;
        this.rockMotion.region[r.id] = -1;
        this.rockMotion.planted[r.id] = 0;
        a.mass -= MASS[this.rockMotion.k[r.id]];
        if (!a.ids.length) {
            a.mass = 0;
            clearArticulatedScale(a);
        }
        for (let j = i; j < a.ids.length; j++) this.rockMotion.slot[a.ids[j]] = j;
        if (a.form === 1 || a.form === 2)
            for (let j = 0; j < a.ids.length; j++) {
                const q = this.rocks[a.ids[j]];
                // Slot/parent metadata must reflect actual retained IDs immediately,
                // even while the committed physical scale is awaiting reflow.
                this.rockMotion.region[q.id] = stoneRegion(a, j, !!this.rockMotion.special[q.id]);
                this.rockMotion.parent[q.id] = legArmorParent(a, j);
                if (pendingArticulatedScale(a)) this.rockMotion.pieceSize[q.id] = partSize(a, q.id, j);
            }
        this.rockMotion.owner[r.id] = -1;
        this.rockMotion.claim[r.id] = -1;
        this.rockMotion.slot[r.id] = -1;
        removeSnakeLossPart(this, a, id);
        this.rockMotion.from[r.id] = a.id;
        this.rockMotion.grace[r.id] = 12;
        return r;
    }
    scatter(a, dx, dy, all = false, count = 1, hitId = -1) {
        const hit = this.rocks[hitId],
            dist = (r) =>
                DetMath.pow(this.rockMotion.x[r.id] - this.rockMotion.x[hit.id], 2) +
                DetMath.pow(this.rockMotion.y[r.id] - this.rockMotion.y[hit.id], 2) +
                DetMath.pow(this.rockMotion.z[r.id] - this.rockMotion.z[hit.id], 2);
        let ids = idSlice(a.ids).sort((u, v) => {
            const p = this.rocks[u],
                q = this.rocks[v];
            if (hit) return dist(p) - dist(q) || u - v;
            return (
                ((this.rockMotion.x[p.id] - this.rockMotion.x[q.id]) * dx +
                    (this.rockMotion.y[p.id] - this.rockMotion.y[q.id]) * dy) *
                    0.9 +
                (this.rockMotion.z[q.id] - this.rockMotion.z[p.id]) * 0.12
            );
        });
        let retainedLimbGroups = [];
        if (!all && (a.form === 1 || a.form === 2) && a.footIds?.some((id) => id >= 0)) {
            const limit = Math.min(count, ids.length),
                ordered = ids,
                selected = [],
                seen = new Set();
            syncArticulatedSlots(a);
            const add = (id) => {
                if (seen.has(id) || selected.length >= limit) return;
                seen.add(id);
                selected.push(id);
            };
            const children = new Map();
            for (let j = 0; j < a.ids.length; j++) {
                const id = a.ids[j],
                    r = this.rocks[id];
                if (!!this.rockMotion.special[r.id] || this.rockMotion.owner[r.id] !== a.id || a.footIds.includes(id))
                    continue;
                const parent = legArmorParent(a, j);
                if (parent < 0) continue;
                const foot = a.ids[parent];
                if (!children.has(foot)) children.set(foot, new Set());
                children.get(foot).add(id);
            }
            const group = (id) => [id, ...ordered.filter((q) => children.get(id)?.has(q))].filter((q) => !seen.has(q));
            // A direct actual foot impact always removes that foot. Its connected
            // real armor collapses together where the existing damage budget fits.
            // A larger group is not made immune and no extra damage is invented:
            // remaining orphan reparenting is a separate physical transition.
            if (ordered.includes(hitId) && a.footIds.includes(hitId)) for (const id of group(hitId)) add(id);
            for (const id of ordered) {
                if (seen.has(id) || selected.length >= limit) continue;
                if (a.footIds.includes(id)) {
                    const linked = group(id);
                    if (linked.length <= limit - selected.length) for (const q of linked) add(q);
                    // A secondary limb does not partially collapse when other real
                    // nearby material can fill the unchanged hit budget.
                } else add(id);
            }
            // Extreme oversized-group / near-total edge: keep exact hit count,
            // never reserve a foot from a direct hit. Any true surviving orphan
            // remains explicit (no phantom parent or silent extra loss).
            for (const id of ordered) if (selected.length < limit) add(id);
            ids = selected;
            const lost = new Set(ids);
            for (let slot = 0; slot < a.footIds.length; slot++) {
                const id = a.footIds[slot],
                    f = a.rig?.legs?.[slot],
                    remaining = [...(children.get(id) ?? [])].filter((q) => !lost.has(q));
                if (lost.has(id) && remaining.length) {
                    const rock = this.rocks[id];
                    retainedLimbGroups.push({
                        id,
                        slot,
                        p: f?.p ? { ...f.p } : rockPoint(this, rock),
                        knee: f?.knee ? { ...f.knee } : null,
                        hip: f?.hip ? { ...f.hip } : null,
                        children: remaining,
                    });
                }
            }
            if (retainedLimbGroups.length) holdArticulatedScale(a);
        } else if (!all) ids.length = Math.min(count, ids.length);
        for (const id of ids) {
            const r = this.detach(a, id),
                g = rnd(this) * TAU,
                s = 34 + 80 * rnd(this);
            this.rockMotion.vx[r.id] = a.vx * 0.35 + dx * 65 + DetMath.cos(g) * s;
            this.rockMotion.vy[r.id] = a.vy * 0.35 + dy * 65 + DetMath.sin(g) * s;
            this.rockMotion.vz[r.id] = 60 + 90 * rnd(this);
            this.rockMotion.grace[r.id] = 14;
            this.rockMotion.shot[r.id] = 0;
        }
        if (retainedLimbGroups.length)
            preserveRetainedLimb(this, a, retainedLimbGroups, {
                heartPose,
                coreRadius,
                socket,
                radius,
                scale,
                partSize,
            });
        return ids;
    }
    hurt(a, dirx, diry, force, source, hitId = -1) {
        if (!a.life) return;
        if (!a.ids.length) {
            this.cancelWind(a);
            a.life = 0;
            this.event('death', a.x, a.y, a.id, source);
            if (this.actors[source]) this.actors[source].kills++;
            if (a.rank === 72) this.giantFelled = true;
            if (!a.id) this.phase = 2;
            return;
        }
        const repairBefore = a.repair;
        a.repair = 0;
        a.repairGain = 0;
        let n = Math.max(5, Math.ceil(force * 5), Math.ceil((this.actors[source]?.mass || 0) * 0.12)),
            all = force >= 3.1 || a.ids.length <= n;
        const ids = this.scatter(a, dirx, diry, all, n, hitId);
        a.hit = 9;
        if (a.form && all) {
            this.cancelWind(a);
            a.evade = 0;
        }
        const impulse = 70 / Math.sqrt(1 + a.mass * 0.06);
        a.recoilX += dirx * impulse;
        a.recoilY += diry * impulse;
        a.vx += dirx * impulse;
        a.vy += diry * impulse;
        if (!a.ids.length) {
            a.roll = 0;
            a.rollAngle = 0;
            this.cancelWind(a);
            a.vz = 125;
            a.recover = 12;
        }
        this.event(all ? 'shatter' : 'chip', a.x, a.y, a.id, ids.length);
        Object.assign(this.events.at(-1), { repairBefore, repairAfter: a.repair });
        return ids;
    }
    // A transferred iron impulse can spend itself on an actual solid ore contact.
    // Only a retained body plate/core at the accepted physical pose is a witness;
    // speculative rejected poses and ordinary walking pressure cannot fracture ore.
    shoveOreContact(a, requestedStep, x0, y0) {
        const shove = a.shoveImpact;
        if (!shove) return;
        if (!this.ironCreditOpen(shove.credit)) {
            a.shoveImpact = null;
            return;
        }
        if (
            !a.life ||
            !a.ids.length ||
            a.air ||
            a.roll ||
            a.rollAngle ||
            referenceTick(this.t - shove.tick) > 20 ||
            DetMath.hypot(shove.x, shove.y) < 48
        ) {
            a.shoveImpact = null;
            return;
        }
        const travelX = a.x - x0,
            travelY = a.y - y0;
        const solids = this.veins.filter(
            (v) => v.state && v.height >= 72 && d(v, a) < v.size + Math.max(radius(a) * 3, a.rigSpan || 0) + 20,
        );
        let best = null;
        for (const v of solids) {
            // Bare heart contact does not convey a shell impact.
            for (let i = 0; i < a.ids.length; i++) {
                const r = this.rocks[a.ids[i]],
                    rad = this.ownedPartRadius(a, r.id, i);
                if (this.rockMotion.owner[r.id] !== a.id) continue;
                const dx = this.rockMotion.x[r.id] - v.x,
                    dy = this.rockMotion.y[r.id] - v.y,
                    len = DetMath.hypot(dx, dy);
                if (len < 1e-6) continue;
                const h = len - v.size,
                    z = Math.max(-this.rockMotion.z[r.id], this.rockMotion.z[r.id] - v.height) / 0.95;
                const gap = DetMath.hypot(Math.max(0, h), Math.max(0, z)) + Math.min(Math.max(h, z), 0) - rad;
                if (gap < -0.03 || gap > 0.08) continue;
                const nx = dx / len,
                    ny = dy / len;
                const inward = -(shove.x * nx + shove.y * ny),
                    lost = -((requestedStep.x - travelX) * nx + (requestedStep.y - travelY) * ny);
                if (inward < 48 || lost < 0.08 || -(requestedStep.x * nx + requestedStep.y * ny) < 0.3) continue;
                if (!best || inward > best.inward) best = { v, r, nx, ny, inward, gap, lost };
            }
        }
        if (!best) {
            // A barrier or another constraint can absorb momentum without an
            // eligible shell witness. Do not carry that spent momentum into
            // later voluntary motion and credit it as a second collision.
            const len = DetMath.hypot(shove.x, shove.y),
                travel = Math.max(0, (travelX * shove.x + travelY * shove.y) / len / DT),
                speed = Math.max(0, (a.vx * shove.x + a.vy * shove.y) / len),
                retained = Math.min(1, travel / len, speed / len);
            shove.x *= retained;
            shove.y *= retained;
            if (DetMath.hypot(shove.x, shove.y) < 48) a.shoveImpact = null;
            return;
        }
        a.shoveImpact = null;
        const { v, r, nx, ny, inward, gap, lost } = best;
        // One impact can spend one ore fracture, bounded by the same finite HP
        // and fragment pool as mining and incoming projectile impacts.
        const amount = Math.min(3, Math.max(1, Math.floor(inward / 48)));
        if (!this.spendIronCredit(shove.credit, v, amount, nx, ny, 'bodyImpact', this.rockMotion.z[r.id])) return;
        const e = this.events.findLast((e) => e.type === 'mine' && e.what === v.id && e.cause === 'bodyImpact');
        Object.assign(e, {
            victim: a.id,
            contactPart: r.id,
            contactSerial: r.serial,
            contactX: e.hitX,
            contactY: e.hitY,
            contactZ: e.hitZ,
            normalX: nx,
            normalY: ny,
            sourceRock: shove.rock,
            sourceSerial: shove.serial,
            sourceGeneration: shove.generation,
            impulse: inward,
            contactGap: gap,
            blockedTravel: lost,
            impactKey: shove.credit.key,
        });
    }
    // One committed iron impact owns one finite fracture, irrespective of how
    // many real body parts its scatter released or which vein they touch first.
    ironCreditOpen(credit) {
        return !!credit && !credit.used && this.t <= credit.expiry;
    }
    spendIronCredit(credit, v, n, nx, ny, cause, z) {
        if (!this.ironCreditOpen(credit)) return 0;
        const pieces = this.fractureVein(v, credit.source, Math.min(3, n), nx, ny, cause, z);
        if (pieces) credit.used = true;
        return pieces;
    }
    validIronDebris(r, token = r.debrisImpact) {
        return (
            !!token &&
            r.debrisImpact === token &&
            this.rocks[r.id] === r &&
            this.rockMotion.owner[r.id] < 0 &&
            !this.rockMotion.spent[r.id] &&
            !this.rockMotion.special[r.id] &&
            !this.rockMotion.shot[r.id] &&
            r.serial === token.serial &&
            r.generation === token.generation &&
            this.t <= token.credit.expiry
        );
    }
    cancelWind(a) {
        a.wind = 0;
        a.attackCommit = null;
        a.attackLimb = -1;
        a.throwOrigin = null;
        a.throwId = -1;
        a.target = -1;
        a.aim = -1;
    }
    leap(a) {
        if (!canLeap(a)) return false;
        if (this.phase === 1 && !staticLeapTrajectory(this, a, (a.corePower || 0) + sacrificeValue(this, a).gain).valid)
            return false;
        const ids = idSlice(a.ids),
            bodyCount = ids.length,
            shapeSnapshot = ids.map((id, slot) => ({
                size: partSize(a, id, slot, bodyCount),
                limb: limbRole(a, id, slot),
                region: stoneRegion(a, slot, !!this.rockMotion.special[id]),
            })),
            consumedIds = [],
            before = a.corePower,
            stageBefore = coreStage(a),
            capacityBefore = repairMax(a),
            repairBefore = a.repair;
        // Snapshot actual centers before any owned topology is removed.
        const release =
            this.phase === 1
                ? spentReleaseImpulse(
                      ids.map((id, slot) => {
                          const r = this.rocks[id];
                          return {
                              id,
                              x: this.rockMotion.x[r.id],
                              y: this.rockMotion.y[r.id],
                              z: this.rockMotion.z[r.id],
                              k: this.rockMotion.k[r.id],
                              special: !!this.rockMotion.special[r.id],
                              size: shapeSnapshot[slot].size,
                          };
                      }),
                      a,
                  )
                : null;
        let gain = 0;
        // Voluntary sacrifice differs from hostile impact: shed the same objects where the armor stood.
        for (let slot = 0; slot < ids.length; slot++) {
            const id = ids[slot],
                r = this.detach(a, id);
            this.rockMotion.shot[r.id] = 0;
            this.rockMotion.grace[r.id] = 14;
            const dx = this.rockMotion.x[r.id] - a.x,
                dy = this.rockMotion.y[r.id] - a.y,
                len = Math.max(1, DetMath.hypot(dx, dy));
            this.rockMotion.vx[r.id] = a.vx * 0.08 + (dx / len) * 12;
            this.rockMotion.vy[r.id] = a.vy * 0.08 + (dy / len) * 12;
            const impulse = release?.get(id);
            if (impulse) {
                this.rockMotion.vx[r.id] += impulse.x;
                this.rockMotion.vy[r.id] += impulse.y;
            }
            this.rockMotion.vz[r.id] = -20;
            if (!this.rockMotion.special[r.id]) {
                this.rockMotion.spent[r.id] = 1;
                setRockSpentAt(this, r, this.t);
                setRockSpentBy(this, r, a.id);
                setRockSpentSlot(this, r, slot);
                setRockSpentSize(this, r, shapeSnapshot[slot].size);
                setRockSpentLimb(this, r, shapeSnapshot[slot].limb);
                setRockSpentRegion(this, r, shapeSnapshot[slot].region);
                setRockSpentForm(this, r, a.form);
                consumedIds.push(id);
                gain += MASS[this.rockMotion.k[r.id]];
                this.event('spend', this.rockMotion.x[r.id], this.rockMotion.y[r.id], a.id, id);
                Object.assign(this.events.at(-1), {
                    z: this.rockMotion.z[r.id],
                    stone: id,
                    serial: r.serial,
                    generation: r.generation,
                    value: MASS[this.rockMotion.k[r.id]],
                    slot: this.rockMotion.spentSlot[r.id],
                    size: this.rockMotion.spentSize[r.id],
                    limb: this.rockMotion.spentLimb[r.id],
                    form: this.rockMotion.spentForm[r.id],
                    region: this.rockMotion.spentRegion[r.id],
                });
            }
        }
        a.corePower += gain;
        a.repair = Math.min(repairMax(a), a.repair + consumedIds.length * 0.9);
        a.rollAngle = 0;
        a.evade = 0;
        a.gait = null;
        a.rig = null;
        a.contactCount = 0;
        a.traction = 0;
        a.air = 1;
        a.vz = leapRise(a);
        const speed = leapSpeed(a);
        a.vx = a.fx * speed;
        a.vy = a.fy * speed;
        a.leapCd = 48;
        this.cancelWind(a);
        this.event('leap', a.x, a.y, a.id, consumedIds.length);
        Object.assign(this.events.at(-1), {
            consumedIds,
            consumedSerials: consumedIds.map((id) => this.rocks[id].serial),
            gain,
            coreBefore: before,
            coreAfter: a.corePower,
            coreStageBefore: stageBefore,
            coreStageAfter: coreStage(a),
            coreNext: coreNext(a),
            capacityBefore,
            capacityAfter: repairMax(a),
            repairBefore,
            repairAfter: a.repair,
        });
        for (let level = stageBefore + 1; level <= Math.min(MINERAL.length - 1, coreStage(a)); level++) {
            this.event('unlock', a.x, a.y, a.id, level);
            this.events.at(-1).stage = level;
        }
        return true;
    }
    roll(a) {
        if (!canRoll(a, this)) return false;
        if (a.form) {
            a.evadeKind = a.form;
            a.evade = a.form === 1 ? 20 : a.form === 2 ? 12 : SNAKE_SPRING_FRAMES;
            const x = a.fx,
                y = a.fy,
                m = DetMath.hypot(x, y) || 1;
            // Input direction remains the escape intent. Spider body orientation stays
            // fixed during its lateral planted-foot push; it does not spin.
            a.evadeX = x / m;
            a.evadeY = y / m;
            if (a.form === 2) {
                const sx = a.bodyY,
                    sy = -a.bodyX,
                    sign = x * sx + y * sy < 0 ? -1 : 1;
                a.evadeX = sx * sign;
                a.evadeY = sy * sign;
            }
            a.rollCd = 41;
            a.rammed = new Set();
            this.cancelWind(a);
            this.event('evade', a.x, a.y, a.id, a.form);
            Object.assign(this.events.at(-1), {
                kind: a.form,
                dx: a.evadeX,
                dy: a.evadeY,
            });
            return true;
        }
        a.rollEnvelope = rollClearance({
            ...a,
            rig: null,
            roll: 1,
            rollAngle: 0,
            rollEnvelope: 0,
            rollFootOffsets: null,
            clearCount: -1,
            gait: null,
        });
        a.rollFootOffsets = [0, 1].map((i) => {
            const f = a.gait?.feet[i]?.pos,
                b = baseSocket(a, i, false);
            return f ? { x: f.x - b.x, y: f.y - b.y, z: f.z - b.z } : null;
        });
        if (a.form !== 3) a.rig = null;
        a.snakeReflow = true;
        a.contactCount = 0;
        a.traction = 0;
        a.roll = 18;
        a.rollAngle = 0;
        a.clearCount = -1;
        a.rollFX = a.fx;
        a.rollFY = a.fy;
        a.rollCd = 41;
        this.cancelWind(a);
        a.vx = a.fx * (330 + Math.min(160, a.mass * 2));
        a.vy = a.fy * (330 + Math.min(160, a.mass * 2));
        a.rammed = new Set();
        this.event('roll', a.x, a.y, a.id, 0);
        return true;
    }
    command(c) {
        if (c.type === 'form' && this.phase === 0 && [0, 1, 2, 3].includes(c.form)) {
            this.requestedForm = c.form;
            return;
        }
        if (c.type === 'skip' && this.phase === 0) {
            while (this.phase === 0) this.tick();
            return;
        }
        if (this.phase !== 1) return;
        if (c.type === 'move') {
            this.input = { x: clamp(c.x, -1, 1), y: clamp(c.y, -1, 1) };
            if ((c.x || c.y) && !this.p.roll && !this.p.rollAngle) {
                const l = DetMath.hypot(c.x, c.y);
                this.p.fx = c.x / l;
                this.p.fy = c.y / l;
            }
        }
        if (c.type === 'roll') this.roll(this.p);
        if (c.type === 'leap') this.leap(this.p);
    }
    bareCoreRecoveryPath(a, recovery, p, bodyContact) {
        return bareCoreRecoveryPath(this, a, recovery, p, bodyContact, heartPose);
    }
    guardBareFlightBoundary(a, out) {
        return guardBareFlightBoundary(this, a, out, heartPose);
    }
    constrain(q, r, skipVeins = false, rockMotion = null, rootMotion = null) {
        const pos = rockMotion ? rockPoint(this, q) : q;
        const motion = rockMotion ? { vx: rockMotion.vx[q.id], vy: rockMotion.vy[q.id] } : q;
        try {
            const recovery = !rockMotion && !skipVeins ? prepareBareCoreRecovery(this, q, rootMotion, r) : null;
            if (recovery) {
                const choice = chooseBareCoreRecovery(this, recovery, (p) =>
                    this.bareCoreRecoveryPath(q, recovery, { ...q, ...p }, rootMotion.bodyContact),
                );
                pos.x = choice?.x ?? recovery.from.x;
                pos.y = choice?.y ?? recovery.from.y;
                motion.vx = (pos.x - recovery.from.x) / DT;
                motion.vy = (pos.y - recovery.from.y) / DT;
                rootMotion.bareRecovery = recovery;
                return !!choice;
            }
            const ox = pos.x,
                oy = pos.y,
                originalVX = motion.vx,
                originalVY = motion.vy;
            pos.x = clamp(pos.x, 32 + r, W - 32 - r);
            pos.y = clamp(pos.y, 24 + r, H - 24 - r);
            if (q.roll && q.prevX >= 1060) {
                const stop = rollMouthStop(pos.y, r);
                if (stop > 1060 && pos.x < stop) {
                    pos.x = Math.min(q.prevX, stop);
                    if (motion.vx < 0) motion.vx = 0;
                }
            }
            if (pos.x < 1060) {
                const b = tunnelWidth(pos.x) - r;
                if (q.prevX >= 1060 && (b < 0 || Math.abs(pos.y - 1200) > b)) {
                    if (q.roll) {
                        pos.x = q.prevX;
                        motion.vx = 0;
                    } else pos.x = 1060 + r;
                } else if (b >= 0) pos.y = clamp(pos.y, 1200 - b, 1200 + b);
                else if (q.ids && q.roll) {
                    pos.x = q.prevX ?? pos.x;
                    q.roll = 0;
                    q.rollAngle = 0;
                    motion.vx = motion.vy = 0;
                    return true;
                }
            }
            for (const o of this.barriers) {
                if (o.broken || pos.z > o.r * (o.kind ? 0.52 : 0.68) + 5) continue;
                let dx = pos.x - o.x,
                    dy = pos.y - o.y,
                    m = DetMath.hypot(dx, dy) || 0.01;
                if (m < r + o.r) {
                    if (
                        o.kind &&
                        this.rocks.length < 4090 &&
                        q.ids &&
                        q.mass >= o.need &&
                        DetMath.hypot(motion.vx, motion.vy) > 48
                    ) {
                        o.broken = 1;
                        this.event('break', o.x, o.y, q.id, o.id);
                        for (let i = 0; i < 6; i++) {
                            const s = this.rock(
                                o.x + DetMath.cos(i) * o.r * 0.55,
                                o.y + DetMath.sin(i) * o.r * 0.55,
                                1,
                            );
                            this.rockMotion.vx[s.id] = DetMath.cos(i) * 75;
                            this.rockMotion.vy[s.id] = DetMath.sin(i) * 75;
                            this.rockMotion.vz[s.id] = 92;
                            this.rockMotion.grace[s.id] = 5;
                        }
                        continue;
                    }
                    pos.x = o.x + (dx / m) * (o.r + r);
                    pos.y = o.y + (dy / m) * (o.r + r);
                    let inward = (motion.vx * dx) / m + (motion.vy * dy) / m;
                    if (inward < 0) {
                        motion.vx -= (inward * dx) / m;
                        motion.vy -= (inward * dy) / m;
                    }
                }
            }
            if (!skipVeins && this.phase === 1 && q.ids) {
                for (const v of this.veins) {
                    if (!v.state || pos.z >= v.height) continue;
                    let dx = pos.x - v.x,
                        dy = pos.y - v.y,
                        m = DetMath.hypot(dx, dy);
                    if (m >= v.size + r) continue;
                    if (m < 0.001) {
                        dx = 1;
                        dy = 0;
                        m = 1;
                    }
                    pos.x = v.x + (dx / m) * (v.size + r);
                    pos.y = v.y + (dy / m) * (v.size + r);
                    let inward = (motion.vx * dx + motion.vy * dy) / m;
                    const ramKey = -1 - v.id;
                    if (
                        q.life &&
                        q.ids.length &&
                        q.rammed &&
                        !q.rammed.has(ramKey) &&
                        (q.roll || (q.form === 1 && q.evade)) &&
                        inward < -125
                    ) {
                        q.rammed.add(ramKey);
                        this.fractureVein(v, q.id, Math.min(4, 2 + Math.floor(q.mass / 18)), dx, dy, 'charge');
                    }
                    if (inward < 0) {
                        motion.vx -= (inward * dx) / m;
                        motion.vy -= (inward * dy) / m;
                    }
                }
                // Sequential pushes can place the body inside the previous vein
                // when their expanded circles overlap (e.g. a narrow natural slot).
                // Keep the ordinary circle collider but resolve to a jointly legal
                // position, never the last constraint's invalid answer.
                const live = this.veins.filter((v) => v.state && pos.z < v.height);
                const inside = (p, v) => d(p, v) < v.size + r - 1e-5;
                if (live.some((v) => inside(pos, v))) {
                    const nearby = live.filter((v) => d(v, { x: ox, y: oy }) < v.size + r * 3 + 30);
                    const legal = (p) =>
                        p.x >= 32 + r &&
                        p.x <= W - 32 - r &&
                        p.y >= 24 + r &&
                        p.y <= H - 24 - r &&
                        (p.x >= 1060 || Math.abs(p.y - 1200) <= tunnelWidth(p.x) - r) &&
                        live.every((v) => !inside(p, v)) &&
                        this.barriers.every(
                            (o) => o.broken || pos.z > o.r * (o.kind ? 0.52 : 0.68) + 5 || d(p, o) >= o.r + r - 1e-5,
                        );
                    const prev = { x: q.prevX, y: q.prevY },
                        hasPrev = Number.isFinite(prev.x) && Number.isFinite(prev.y),
                        prevLegal = hasPrev && legal(prev),
                        budget = prevLegal ? d(prev, { x: ox, y: oy }) + 0.005 : Infinity,
                        options = prevLegal ? [prev] : [];
                    for (let i = 0; i < nearby.length; i++) {
                        const a = nearby[i],
                            ra = a.size + r;
                        // Single-circle closest point is sometimes also legal.
                        const dx = ox - a.x,
                            dy = oy - a.y,
                            m = DetMath.hypot(dx, dy);
                        if (m > 1e-9) options.push({ x: a.x + (dx * ra) / m, y: a.y + (dy * ra) / m });
                        for (let j = i + 1; j < nearby.length; j++) {
                            const b = nearby[j],
                                rb = b.size + r,
                                sep = d(a, b);
                            if (sep < 1e-9 || sep > ra + rb || sep < Math.abs(ra - rb)) continue;
                            const u = (ra * ra - rb * rb + sep * sep) / (2 * sep),
                                h = Math.sqrt(Math.max(0, ra * ra - u * u)),
                                nx = (b.x - a.x) / sep,
                                ny = (b.y - a.y) / sep;
                            for (const side of [-1, 1])
                                options.push({
                                    x: a.x + nx * u - ny * h * side,
                                    y: a.y + ny * u + nx * h * side,
                                });
                        }
                    }
                    const best = options
                        .filter((p) => legal(p) && (!prevLegal || d(p, prev) <= budget))
                        .sort((a, b) => d(a, { x: ox, y: oy }) - d(b, { x: ox, y: oy }))[0];
                    if (best) {
                        pos.x = best.x;
                        pos.y = best.y;
                        for (const v of nearby)
                            if (d(pos, v) <= v.size + r + 0.01) {
                                const dx = pos.x - v.x,
                                    dy = pos.y - v.y,
                                    m = DetMath.hypot(dx, dy) || 1,
                                    inward = (motion.vx * dx + motion.vy * dy) / m;
                                if (inward < 0) {
                                    motion.vx -= (inward * dx) / m;
                                    motion.vy -= (inward * dy) / m;
                                }
                            }
                    }
                }
            }
            if (
                this.phase === 1 &&
                q.ids &&
                pos.z < -0.015 &&
                faultAt(this, ox, oy, 2) &&
                this.groundSupportAt(pos.x, pos.y, pos.z).z > pos.z + 7.2
            ) {
                pos.x = ox;
                pos.y = oy;
                motion.vx = originalVX;
                motion.vy = originalVY;
                resolveFaultLower(this, q, r);
            }
            return Math.abs(ox - pos.x) + Math.abs(oy - pos.y) > 1e-6;
        } finally {
            if (rockMotion) {
                rockMotion.vx[q.id] = motion.vx;
                rockMotion.vy[q.id] = motion.vy;
                rockMotion.setPosition(q.id, pos.x, pos.y, pos.z);
            }
        }
    }
    // Actual oriented stone / solid cylinder collision. The vertical radius
    // matches the existing part contact envelope, including rounded top edges.
    ownedPartRadius(a, id, i) {
        return partSize(a, id, i) * 0.48;
    }
    veinPartSweep(from, to, rad, recovering = false, solids = this.veins) {
        const travel = DetMath.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
        const mix = (t) => ({
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t,
            z: from.z + (to.z - from.z) * t,
        });
        let best = null;
        for (const v of solids) {
            if (!v.state || v.height < 72) continue;
            // Conservative axis bound only skips genuinely distant solids. Preserve
            // the original exact start/end and swept narrow-phase order.
            const reach = v.size + rad + travel;
            if (Math.abs(from.x - v.x) > reach + 1e-8 || Math.abs(from.y - v.y) > reach + 1e-8 || d(from, v) > reach)
                continue;
            const gap = (p) => {
                const h = d(p, v) - v.size,
                    z = Math.max(-p.z, p.z - v.height) / 0.95;
                return DetMath.hypot(Math.max(0, h), Math.max(0, z)) + Math.min(Math.max(h, z), 0) - rad;
            };
            // Existing overlap from a growing/reflowing pose must be able to
            // escape. Do not reject a retreat simply because its start was invalid.
            const startGap = gap(from),
                endGap = gap(to);
            if (!recovering && startGap < -1e-5 && endGap > startGap + 1e-6) continue;
            const floor = recovering ? Math.min(0, startGap) : 0;
            const steps = Math.max(1, Math.ceil(travel / 2));
            let lo = 0,
                hi = 0,
                hit = false;
            for (let i = 1; i <= steps; i++) {
                hi = i / steps;
                if (gap(mix(hi)) < floor - 1e-5) {
                    hit = true;
                    break;
                }
                lo = hi;
            }
            if (!hit) continue;
            for (let i = 0; i < 12; i++) {
                const mid = (lo + hi) / 2;
                if (gap(mix(mid)) < floor) hi = mid;
                else lo = mid;
            }
            if (!best || lo < best.t) {
                const p = mix(lo),
                    dx = p.x - v.x,
                    dy = p.y - v.y,
                    length = DetMath.hypot(dx, dy) || 1;
                best = { t: lo, v, p, nx: dx / length, ny: dy / length };
            }
        }
        return best;
    }
    braceAt(a, hit, id, mx, my, lost) {
        const pressure = Math.max(0, Math.min(1, lost, -(mx * hit.nx + my * hit.ny)));
        if (pressure <= 0.025 || pressure <= a.brace) return;
        const fresh =
            a.braceTick == null ||
            a.braceTick < 0 ||
            ((a.bracePart !== id || a.braceVein !== hit.v.id) && referenceTick(this.t - a.braceTick) >= 12);
        a.brace = pressure;
        a.braceNX = hit.nx;
        a.braceNY = hit.ny;
        a.braceX = hit.v.x + hit.nx * hit.v.size;
        a.braceY = hit.v.y + hit.ny * hit.v.size;
        a.braceZ = clamp(hit.p.z, 0, hit.v.height);
        a.bracePart = id;
        a.braceVein = hit.v.id;
        if (fresh) a.braceTick = this.t;
    }
    constrainWalkingVeins(a, x0, y0, z0, mx, my) {
        if (
            this.phase !== 1 ||
            a.air ||
            a.roll ||
            a.rollAngle ||
            !a.poseReady ||
            DetMath.hypot(a.poseCenterX - x0, a.poseCenterY - y0) > 12
        )
            return;
        const dx = a.x - x0,
            dy = a.y - y0,
            dz = a.z - z0;
        if (DetMath.hypot(dx, dy) < 1e-6) return;
        const span = Math.max(radius(a) * 3, a.rigSpan || 0) + 24;
        if (!this.veins.some((v) => v.state && v.height >= 72 && d(a, v) < v.size + span)) return;
        const parts = [
            {
                id: -1,
                p: heartPose({ ...a, x: x0, y: y0, z: z0 }),
                rad: coreRadius(a),
            },
        ];
        // A planted foot and an articulated snake tail have their own world
        // anchors; translating those with the body would invent a contact.
        if (a.form !== 3)
            for (let j = 0; j < a.ids.length; j++) {
                const r = this.rocks[a.ids[j]];
                if (
                    this.rockMotion.planted[r.id] ||
                    limbRole(a, r.id, j) >= 0 ||
                    ((a.form === 1 || a.form === 2) && legArmorParent(a, j) >= 0)
                )
                    continue;
                parts.push({ id: r.id, p: rockPoint(this, r), rad: partSize(a, r.id, j) * 0.48 });
            }
        let best = null;
        for (const { id, p, rad } of parts) {
            const hit = this.veinPartSweep(p, { x: p.x + dx, y: p.y + dy, z: p.z + dz }, rad);
            if (hit && (!best || hit.t < best.hit.t)) best = { id, hit };
        }
        if (!best) return;
        const { id, hit } = best;
        let sx = dx * hit.t,
            sy = dy * hit.t;
        // Remaining displacement tangential to the contacted surface may still
        // be legal. Re-sweep all real parts (and center occupancy) along this
        // tangent, rather than treating any contact as a total stop.
        let tx = dx * (1 - hit.t),
            ty = dy * (1 - hit.t),
            dot = tx * hit.nx + ty * hit.ny;
        if (dot < 0) {
            tx -= dot * hit.nx;
            ty -= dot * hit.ny;
        }
        if (DetMath.hypot(tx, ty) > 1e-5) {
            let t = 1;
            const center = { id: -1, p: { x: x0, y: y0, z: z0 }, rad: radius(a) };
            for (const { p, rad } of [...parts, center]) {
                const from = { x: p.x + sx, y: p.y + sy, z: p.z + dz * hit.t },
                    h = this.veinPartSweep(from, { x: from.x + tx, y: from.y + ty, z: from.z }, rad);
                if (h) t = Math.min(t, h.t);
            }
            const end = { x: x0 + sx + tx * t, y: y0 + sy + ty * t },
                r = radius(a);
            if (
                end.x >= 32 + r &&
                end.x <= W - 32 - r &&
                end.y >= 24 + r &&
                end.y <= H - 24 - r &&
                (end.x >= 1060 || Math.abs(end.y - 1200) <= tunnelWidth(end.x) - r) &&
                !this.barriers.some((o) => !o.broken && a.z <= o.r * (o.kind ? 0.52 : 0.68) + 5 && d(end, o) < r + o.r)
            ) {
                sx += tx * t;
                sy += ty * t;
            }
        }
        a.x = x0 + sx;
        a.y = y0 + sy;
        const inward = a.vx * hit.nx + a.vy * hit.ny;
        if (inward < 0) {
            a.vx -= inward * hit.nx;
            a.vy -= inward * hit.ny;
        }
        const lost = 1 - (sx * dx + sy * dy) / (dx * dx + dy * dy);
        this.braceAt(a, hit, id, mx, my, lost);
    }
    constrainHeartTurn(a, oldHeart, yaw0, mx, my) {
        if (this.phase !== 1 || (a.form !== 1 && a.form !== 2) || !a.ids.length || a.air || !a.poseReady) return;
        // Backstep out of a tight contact before attempting a 180-degree
        // turn. The forward core sweeps a large arc while turning; making the
        // first tiny legal rotation can trap the next retreat step between two
        // pillars. Preserve the real orientation until the turning arc is clear.
        const oldX = DetMath.cos(yaw0),
            oldY = DetMath.sin(yaw0),
            fore = d(a, heartPose(a));
        if (
            mx * oldX + my * oldY < -0.25 &&
            this.veins.some(
                (v) => v.state && v.height >= 72 && a.z < v.height && d(a, v) < v.size + fore + coreRadius(a) + 4,
            )
        ) {
            a.bodyYaw = yaw0;
            a.bodyX = oldX;
            a.bodyY = oldY;
            return;
        }
        const target = a.bodyYaw,
            delta = DetMath.atan2(DetMath.sin(target - yaw0), DetMath.cos(target - yaw0));
        if (Math.abs(delta) < 1e-7) return;
        const apply = (t) => {
            a.bodyYaw = yaw0 + delta * t;
            a.bodyX = DetMath.cos(a.bodyYaw);
            a.bodyY = DetMath.sin(a.bodyYaw);
        };
        const rad = coreRadius(a),
            hit = this.veinPartSweep(oldHeart, heartPose(a), rad);
        if (!hit) return;
        // A forward-offset core belongs to the same oriented body transform.
        // Restrict that transform, rather than moving its painted or combat
        // position independently. A planted stance can still reverse away.
        apply(0);
        if (this.veinPartSweep(oldHeart, heartPose(a), rad)) return;
        let lo = 0,
            hi = 1;
        for (let i = 0; i < 12; i++) {
            const mid = (lo + hi) / 2;
            apply(mid);
            if (this.veinPartSweep(oldHeart, heartPose(a), rad)) hi = mid;
            else lo = mid;
        }
        apply(lo);
        this.braceAt(a, hit, -1, mx, my, 1 - lo);
    }
    walkingPoseSnapshot(a, bodyContact = null, forceReach = false) {
        if (this.phase !== 1 || a.air || a.roll || a.rollAngle || !a.poseReady) return null;
        const reach = Math.max(radius(a) * 3, a.rigSpan || 0) + 70;
        const barrierContact = a.form === FORM.BIPED && this.barriers.some((v) => !v.broken && d(a, v) < v.r + reach);
        const terrainContact =
            barrierContact || this.veins.some((v) => v.state && v.height >= 72 && d(a, v) < v.size + reach);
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
    // Coordinated local primary growth: serials near the paid pickup move as
    // one continuous chain towards the expanded spine. A common blend of both
    // adjacent endpoint positions cannot introduce a new gap between them.
    // The same proposed actual positions are used by collision trials and commit.
    snakePrimaryReflow(a, priorRoot) {
        const n = Math.min(12, a.ids.length);
        const primaries = idSlice(a.ids, 0, n);
        if (
            a.form !== FORM.SNAKE ||
            !a.snakeReflow ||
            a.roll ||
            a.rollAngle ||
            a.air ||
            n < 2 ||
            !a.rig ||
            a.rig.segments.length < n ||
            !primaries.some((id) => hasRockOffset(this, this.rocks[id]))
        )
            return null;
        const rootTravel = DetMath.hypot(a.x - priorRoot.x, a.y - priorRoot.y);
        const limit = Math.max(timeTravel(7), rootTravel + timeTravel(5));
        const delta = {
            x: a.x - priorRoot.x,
            y: a.y - priorRoot.y,
            z: a.z - priorRoot.z,
        };
        const dl = DetMath.hypot(delta.x, delta.y, delta.z);
        if (dl > limit * 0.65) {
            const f = (limit * 0.65) / dl;
            delta.x *= f;
            delta.y *= f;
            delta.z *= f;
        }
        const rows = primaries.map((id, j) => {
            const r = this.rocks[id],
                target = socket(a, j, !!this.rockMotion.special[r.id]);
            return {
                r,
                target,
                carry: {
                    x: this.rockMotion.x[r.id] + delta.x,
                    y: this.rockMotion.y[r.id] + delta.y,
                    z: this.rockMotion.z[r.id] + delta.z,
                },
            };
        });
        const position = (row, f) => ({
            x: row.carry.x + (row.target.x - row.carry.x) * f,
            y: row.carry.y + (row.target.y - row.carry.y) * f,
            z: row.carry.z + (row.target.z - row.carry.z) * f,
        });
        const admissible = (f) =>
            rows.every((row) => {
                const p = position(row, f);
                return (
                    DetMath.hypot(
                        p.x - this.rockMotion.x[row.r.id],
                        p.y - this.rockMotion.y[row.r.id],
                        p.z - this.rockMotion.z[row.r.id],
                    ) <=
                    limit + 1e-6
                );
            });
        let lo = 0,
            hi = 1;
        if (admissible(1)) lo = 1;
        else
            for (let i = 0; i < 12; i++) {
                const mid = (lo + hi) / 2;
                if (admissible(mid)) lo = mid;
                else hi = mid;
            }
        return rows.map((row) => position(row, lo));
    }
    // Validate an entire proposed articulated pose, never pin a single rock
    // to a wall while its owner continues walking.
    coherentWalkingPose(a, old, mx, my, requestedStep, bodyContact = null, bareRecovery = null) {
        if (!old || a.air || a.roll || a.rollAngle) return false;
        const oldHeart = heartPose({ ...a, ...old });
        const budget = Math.max(timeTravel(6), DetMath.hypot(requestedStep.x, requestedStep.y) + 0.005);
        const evaluate = (p, rigid = null, initial = false, staticContact = false) => {
            if (p.rig?.kitReachRejected) return { hit: null, id: p.rig.kitReachRejected.id };
            if (p.bipedReachRejected || !bipedGaitReach(p, old.gait) || !bipedGaitReach(p))
                return { hit: null, id: -1 };
            const bodyOnly = initial && old.bodyContactOnly,
                r0 = radius(p),
                travel0 = DetMath.hypot(p.x - old.x, p.y - old.y);
            // The trial cannot bypass the ordinary body occupancy, walls or
            // kinematic per-step speed. An invalid center is a rejected pose.
            const recoveringBare = !p.ids.length && this.bareCoreRecoveryPath(a, bareRecovery, p, bodyContact);
            if (bareRecovery && !recoveringBare && (p.x !== bareRecovery.from.x || p.y !== bareRecovery.from.y))
                return { hit: null, id: -1 };
            const invalidCenter =
                !bodyOnly &&
                (travel0 > budget ||
                    p.x < 32 + r0 ||
                    p.x > W - 32 - r0 ||
                    p.y < 24 + r0 ||
                    p.y > H - 24 - r0 ||
                    (!recoveringBare && p.x < 1060 && Math.abs(p.y - 1200) > tunnelWidth(p.x) - r0) ||
                    (!recoveringBare &&
                        (this.barriers.some(
                            (o) => !o.broken && p.z <= o.r * (o.kind ? 0.52 : 0.68) + 5 && d(p, o) < r0 + o.r - 1e-5,
                        ) ||
                            this.veins.some((v) => v.state && p.z < v.height && d(p, v) < v.size + r0 - 1e-5))));
            const heart = heartPose(p),
                barrierSweep = (from, to, r0, r1) =>
                    old.barrierContact ? barrierPartSweep(from, to, r0, r1, this.barriers) : null,
                foreignRows = staticContact
                    ? [{ id: -1, start: oldHeart, end: heart, r0: coreRadius(a), r1: coreRadius(p) }]
                    : null;
            let hit =
                barrierSweep(oldHeart, heart, coreRadius({ ...a, ...old }), coreRadius(p)) ??
                (bodyOnly ? null : this.veinPartSweep(oldHeart, heart, coreRadius(p), true)) ??
                sweepActorPart(bodyContact, -1, oldHeart, heart, coreRadius(p));
            if (invalidCenter && !hit) {
                const v = this.veins.find((v) => v.state && p.z < v.height && d(p, v) < v.size + r0 - 1e-5);
                if (v) {
                    const dx = p.x - v.x,
                        dy = p.y - v.y,
                        l = DetMath.hypot(dx, dy) || 1;
                    hit = { t: 0, v, p: heart, nx: dx / l, ny: dy / l };
                } else return { hit: null, id: -1 };
            }
            if (hit) return { hit, id: -1 };
            const travel = DetMath.hypot(p.x - old.x, p.y - old.y);
            const flatPhysical = p.physicalFlat ? p.rig?.flatPhysicalPose : null;
            const reflow = !rigid && !flatPhysical ? this.snakePrimaryReflow(p, old) : null;
            for (let j = 0; j < p.ids.length; j++) {
                const r = this.rocks[p.ids[j]],
                    center = rockPoint(this, r),
                    q = rigid
                        ? {
                              x: this.rockMotion.x[r.id] + rigid.x,
                              y: this.rockMotion.y[r.id] + rigid.y,
                              z: this.rockMotion.z[r.id],
                          }
                        : (flatPhysical?.[r.id] ?? reflow?.[j] ?? socket(p, j, !!this.rockMotion.special[r.id]));
                if (
                    !flatPhysical &&
                    !reflow &&
                    !rigid &&
                    hasRockOffset(this, r) &&
                    !((p.form === 1 || p.form === 2) && p.footIds?.includes(r.id))
                )
                    addRockOffset(this, r, q);
                const len = DetMath.hypot(
                        q.x - this.rockMotion.x[r.id],
                        q.y - this.rockMotion.y[r.id],
                        q.z - this.rockMotion.z[r.id],
                    ),
                    limit =
                        p.form === 3 && p.snakeReflow
                            ? Math.max(timeTravel(7), travel + timeTravel(5))
                            : Math.max(timeTravel(16), travel + timeTravel(9));
                if (!flatPhysical && !rigid && len > limit) {
                    q.x = this.rockMotion.x[r.id] + ((q.x - this.rockMotion.x[r.id]) * limit) / len;
                    q.y = this.rockMotion.y[r.id] + ((q.y - this.rockMotion.y[r.id]) * limit) / len;
                    q.z = this.rockMotion.z[r.id] + ((q.z - this.rockMotion.z[r.id]) * limit) / len;
                }
                hit =
                    barrierSweep(
                        center,
                        q,
                        (this.rockMotion.pieceSize[r.id] > 0 ? this.rockMotion.pieceSize[r.id] : partSize(a, r.id, j)) *
                            0.48,
                        partSize(p, r.id, j) * 0.48,
                    ) ??
                    (bodyOnly ? null : this.veinPartSweep(center, q, partSize(p, r.id, j) * 0.48, true)) ??
                    sweepActorPart(bodyContact, r.id, center, q, partSize(p, r.id, j) * 0.48);
                if (hit) return { hit, id: r.id };
                if (foreignRows)
                    foreignRows.push({
                        id: r.id,
                        start: center,
                        end: q,
                        r0:
                            (this.rockMotion.pieceSize[r.id] > 0
                                ? this.rockMotion.pieceSize[r.id]
                                : partSize(a, r.id, j)) * 0.48,
                        r1: partSize(p, r.id, j) * 0.48,
                    });
            }
            // The normal actor scene intentionally excludes certain recovery/fault
            // states. A pending count-driven shape release still needs the same
            // true current foreign sphere transaction in that domain. Reuse the
            // exact candidate positions just evaluated; no extra socket algorithm.
            if (foreignRows) {
                const contact = attachmentActorContact(this, a, foreignRows, { heartPose, coreRadius, partSize });
                if (contact) return { hit: contact, id: -1 };
            }
            return null;
        };
        // Bounded whole-chain recovery: the existing world-space chain can
        // be carried by a legal input step while the ordinary articulated
        // solver has no solution. No root reset, stretch or independent plate
        // motion: every real anchor and attachment keeps its geometry.
        const tall = a.form === 3 ? this.veins.filter((v) => v.state && v.height >= 72) : [];
        const priorOverlap =
            a.form === 3 &&
            a.ids.some((id, j) => {
                const rock = this.rocks[id],
                    rad = partSize(a, id, j) * 0.48;
                return tall.some((v) => {
                    const reach = v.size + rad;
                    if (
                        Math.abs(this.rockMotion.x[rock.id] - v.x) > reach + 1e-8 ||
                        Math.abs(this.rockMotion.y[rock.id] - v.y) > reach + 1e-8
                    )
                        return false;
                    return (
                        DetMath.hypot(
                            Math.max(0, dRock(this, rock, v) - v.size),
                            Math.max(0, -this.rockMotion.z[rock.id], this.rockMotion.z[rock.id] - v.height) / 0.95,
                        ) <
                        rad - 1e-5
                    );
                });
            });
        // Only native pure physical searches may reuse a failed attempt within
        // this same synchronous pose evaluation. No cached success, no later
        // tick or world state; all original physical queries remain exact.
        let triedChainStep = false;
        const nativeChain =
            this.veinPartSweep === Valley.prototype.veinPartSweep &&
            this.snakePrimaryReflow === Valley.prototype.snakePrimaryReflow;
        const tryChainStep = () => {
            const flatRecovery = !!(
                a.physicalFlat &&
                bodyContact &&
                !a.faultMotion &&
                a.z === old.z &&
                a.z === 0 &&
                old.rig?.segments?.length === Math.min(12, a.ids.length)
            );
            if (a.physicalFlat && !flatRecovery) return false;
            if (nativeChain && triedChainStep) return false;
            triedChainStep = true;
            if (
                a.form !== 3 ||
                !old.rig?.segments?.length ||
                old.count !== a.ids.length ||
                (a.faultMotion && Math.abs(a.z - old.z) > 0.015) ||
                DetMath.hypot(requestedStep.x, requestedStep.y) < 0.02
            )
                return false;
            const { x, y } = requestedStep;
            // Existing dry physical solver may reject every rearticulation even
            // though its complete already committed linked body can take a legal
            // input-driven step. Use the same finite sphere/link query and actor
            // contact, preserve physical sizes, spacing and actual shell parent.
            const flatSolids = flatRecovery ? authoredFlatSolids(this) : null;
            const flatRadii = flatRecovery
                ? Array.from(a.ids, (id, j) => (this.rockMotion.pieceSize[id] || partSize(a, id, j)) * 0.48)
                : null;
            const flatLegal = (dx, dy) => {
                if (!flatRecovery) return true;
                const n = Math.min(12, a.ids.length),
                    root = { x: old.x, y: old.y, z: old.z + 9 * old.rig.contactScale },
                    move = (p) => ({ x: p.x + dx, y: p.y + dy, z: p.z }),
                    head = oldHeart,
                    cr = coreRadius(a);
                if (
                    !flatSphereSweep(this, head, move(head), cr, flatSolids) ||
                    sweepActorPart(bodyContact, -1, head, move(head), cr)
                )
                    return false;
                for (let j = 0; j < a.ids.length; j++) {
                    const id = a.ids[j],
                        p = rockPoint(this, this.rocks[id]),
                        q = move(p),
                        rad = flatRadii[j];
                    if (!flatSphereSweep(this, p, q, rad, flatSolids) || sweepActorPart(bodyContact, id, p, q, rad))
                        return false;
                    if (j < n) {
                        const par = j ? rockPoint(this, this.rocks[a.ids[j - 1]]) : root;
                        if (
                            Math.abs(DetMath.hypot(p.x - par.x, p.y - par.y, p.z - par.z) - old.rig.spacing) > 0.03 ||
                            !flatLinkSweep(
                                par,
                                p,
                                move(par),
                                q,
                                Math.min(rad, j ? flatRadii[j - 1] : cr) * 0.65,
                                flatSolids,
                            )
                        )
                            return false;
                    }
                }
                return true;
            };
            // Shorter and tangentially biased candidates remain within the
            // same raw step magnitude and always have a positive progress
            // component along that actual integrated motion.
            const moves = [
                [x, y],
                [x * 0.6, y * 0.6],
                [x * 0.7 - y * 0.35, y * 0.7 + x * 0.35],
                [x * 0.7 + y * 0.35, y * 0.7 - x * 0.35],
            ];
            // Project the original step against actual first-contact normals
            // to try a legal tangent rather than just arbitrary rotated rays.
            let tangent = { x, y };
            const radii = Array.from(a.ids, (id, j) => partSize(a, id, j) * 0.48);
            for (let pass = 0; pass < 2; pass++) {
                for (let j = 0; j < a.ids.length; j++) {
                    const r = this.rocks[a.ids[j]],
                        h = this.veinPartSweep(
                            rockPoint(this, r),
                            {
                                x: this.rockMotion.x[r.id] + tangent.x,
                                y: this.rockMotion.y[r.id] + tangent.y,
                                z: this.rockMotion.z[r.id],
                            },
                            radii[j],
                            true,
                        );
                    if (h) {
                        const k = tangent.x * h.nx + tangent.y * h.ny;
                        if (k < 0) {
                            tangent.x -= k * h.nx;
                            tangent.y -= k * h.ny;
                        }
                    }
                }
            }
            if (tangent.x * x + tangent.y * y > 1e-4) moves.splice(1, 0, [tangent.x, tangent.y]);
            for (const [dx, dy] of moves) {
                const q = {
                    ...a,
                    ...old,
                    x: old.x + dx,
                    y: old.y + dy,
                    z: a.z,
                    rig: structuredClone(old.rig),
                };
                q.rig.segments = q.rig.segments.map((p) => ({
                    ...p,
                    x: p.x + dx,
                    y: p.y + dy,
                }));
                q.rig.trail = [{ x: q.x, y: q.y }, ...q.rig.segments.map((p) => ({ x: p.x, y: p.y }))];
                q.rig.phase = (q.rig.phase || 0) + DetMath.hypot(dx, dy);
                if (
                    DetMath.hypot(dx, dy) < 1e-5 ||
                    !flatLegal(dx, dy) ||
                    (!flatRecovery && evaluate(q, { x: dx, y: dy }))
                )
                    continue;
                if (flatRecovery) {
                    // Rigid translation keeps every actual bond and radius; synchronize
                    // the existing flat physical transaction with these actual centers.
                    q.rig.flatPhysicalPose = Object.fromEntries(
                        Array.from(a.ids, (id) => {
                            const p = this.rocks[id];
                            return [
                                id,
                                {
                                    x: this.rockMotion.x[p.id] + dx,
                                    y: this.rockMotion.y[p.id] + dy,
                                    z: this.rockMotion.z[p.id],
                                },
                            ];
                        }),
                    );
                    q.rig.shellTransaction = Object.fromEntries(
                        idSlice(a.ids, Math.min(12, a.ids.length)).map((id) => [id, q.rig.flatPhysicalPose[id]]),
                    );
                    if (this.qaActorContact)
                        this.qaActorContact.push({ tick: this.t, a: a.id, kind: 'flat-body-recovery', dx, dy });
                }
                a.rigidChainStep = { x: dx, y: dy };
                a.x = q.x;
                a.y = q.y;
                a.rig = q.rig;
                for (const key of [
                    'bodyYaw',
                    'bodyX',
                    'bodyY',
                    'yaw',
                    'faceX',
                    'faceY',
                    'contactCount',
                    'supportCount',
                    'traction',
                    'rigSpan',
                    'snakeReflow',
                ])
                    a[key] = q[key];
                return true;
            }
            return false;
        };
        if (priorOverlap && tryChainStep()) return false;
        if (a.form === FORM.BIPED && Number.isFinite(a.bipedContactHeartHeight)) {
            const trial = { ...a, bipedContactHeartHeight: undefined };
            // The same complete pose sweep as ordinary movement checks core and
            // every retained actual serial before releasing committed height.
            if (!evaluate(trial, null, true, !bodyContact)) {
                delete a.bipedContactHeartHeight;
                a.supportKey = null;
            }
        }
        const rejectedReach = a.rig?.kitReachRejected || a.bipedReachRejected;
        const first = evaluate(a, null, true);
        if (!first) {
            if (
                (!old.bodyContactOnly || (a.physicalFlat && bodyContact)) &&
                DetMath.hypot(a.x - old.x, a.y - old.y) < 0.2
            )
                tryChainStep();
            return false;
        }
        if (tryChainStep()) return false;
        const dx = a.x - old.x,
            dy = a.y - old.y,
            delta = DetMath.atan2(DetMath.sin(a.bodyYaw - old.bodyYaw), DetMath.cos(a.bodyYaw - old.bodyYaw)),
            fdelta = DetMath.atan2(DetMath.sin(a.yaw - old.yaw), DetMath.cos(a.yaw - old.yaw));
        const make = (t, turn, reset = false, stepX = dx, stepY = dy, holdFeet = false, yawOverride = null) => {
            const p = {
                ...a,
                ...old,
                x: old.x + stepX * t,
                y: old.y + stepY * t,
                z: a.z,
                gait: old.gait ? structuredClone(old.gait) : null,
                rig: old.rig ? structuredClone(old.rig) : null,
            };
            p.bodyYaw = old.bodyYaw + (yawOverride == null ? delta * turn : clamp(yawOverride, -0.25, 0.25));
            p.bodyX = DetMath.cos(p.bodyYaw);
            p.bodyY = DetMath.sin(p.bodyYaw);
            p.yaw = old.yaw + fdelta * turn;
            p.faceX = DetMath.cos(p.yaw);
            p.faceY = DetMath.sin(p.yaw);
            if (reset && p.gait?.swing) {
                p.gait.next = 1 - p.gait.swing.i;
                p.gait.swing = null;
            }
            if (reset && p.rig?.legs) for (const f of p.rig.legs) if (f?.swing) f.swing = null;
            if (p.form) updateRig(this, p, p.x - old.x, p.y - old.y, holdFeet);
            else {
                delete p.bipedReachRejected;
                if (!bipedGaitReach(p, old.gait)) {
                    p.bipedReachRejected = true;
                    return p;
                }
                updateGait(p, p.x - old.x, p.y - old.y, this);
                if (!bipedGaitReach(p)) p.bipedReachRejected = true;
                p.contactCount = p.gait
                    ? p.gait.feet.filter(
                          (f, j) =>
                              f &&
                              !(this.rocks[f.id] ? !!this.rockMotion.special[f.id] : undefined) &&
                              p.gait.swing?.i !== j,
                      ).length
                    : 0;
                p.supportCount = idSlice(p.ids, 0, 2).filter((id) => !this.rockMotion.special[id]).length;
                p.traction = p.contactCount ? 1 : 0;
            }
            return p;
        };
        const fields = [
            'x',
            'y',
            'bodyYaw',
            'bodyX',
            'bodyY',
            'yaw',
            'faceX',
            'faceY',
            'gait',
            'rig',
            'gaitFoot',
            'gaitPhase',
            'contactCount',
            'supportCount',
            'traction',
            'rigSpan',
            'snakeReflow',
        ];
        let chosen = null;
        const variants = [
            [1, 0, false],
            [1, 0, true],
            [1, 0, true, requestedStep.x, requestedStep.y],
            [0.5, 0, true, requestedStep.x, requestedStep.y],
            [1, 0, false, requestedStep.x, requestedStep.y, true],
            [0.5, 0, false, requestedStep.x, requestedStep.y, true],
            [0.75, 0.75, false],
            [0.5, 0, false],
            [0.25, 0, true],
            [0, 1, false],
            [0, 0, true],
        ];
        if (first.hit?.kind === 'body' || first.hit?.kind === 'barrier') {
            const h = first.hit,
                k = requestedStep.x * h.nx + requestedStep.y * h.ny,
                tx = requestedStep.x - Math.min(0, k) * h.nx,
                ty = requestedStep.y - Math.min(0, k) * h.ny;
            if (DetMath.hypot(tx, ty) > 1e-5)
                variants.unshift([1, 0, false, tx, ty], [0.5, 0, false, tx, ty], [1, 0, true, tx, ty, true]);
        }
        if (a.form === 2 && first.hit && DetMath.hypot(requestedStep.x, requestedStep.y) > 0.05) {
            // A broad spider may have a legal backwards root step but a
            // shoulder/leg plate rotates into the contact. Test a bounded
            // torso rotation with the current real feet held, then require
            // the complete articulated pose to clear. Torque sign chooses
            // the side that turns the contact point out of the surface.
            const h = first.hit,
                rx = h.p.x - old.x,
                ry = h.p.y - old.y,
                sign = rx * h.ny - ry * h.nx >= 0 ? 1 : -1;
            const extra = [];
            for (const t of [1, 0.6])
                for (const yaw of [0.12 * sign, 0.24 * sign, -0.12 * sign, -0.24 * sign])
                    extra.push([t, 0, false, requestedStep.x, requestedStep.y, true, yaw]);
            variants.splice(Math.max(0, variants.length - 2), 0, ...extra);
            // A single sphere normal need not describe the complete broad
            // arthropod (core and another actual plate may constrain different
            // sides). Before stationary fallback, seek the nearest bounded
            // input-positive displacement around that contact. The unchanged
            // complete physical pose and relative sphere sweep decide legality.
            // This is ordinary movement only, not an added dodge or force.
            if (h.kind === 'body' && !a.evade && !a.hit && !a.grit && DetMath.hypot(mx, my) > 0.12) {
                const l = DetMath.hypot(requestedStep.x, requestedStep.y),
                    base = DetMath.atan2(requestedStep.y, requestedStep.x),
                    toward = requestedStep.x * h.ny - requestedStep.y * h.nx >= 0 ? 1 : -1,
                    slides = [];
                for (const da of [Math.PI / 8, Math.PI / 4, (3 * Math.PI) / 8]) {
                    for (const sign of [toward, -toward]) {
                        const x = DetMath.cos(base + sign * da) * l,
                            y = DetMath.sin(base + sign * da) * l;
                        if (x * mx + y * my <= 0) continue;
                        slides.push([1, 0, false, x, y, true]);
                    }
                }
                variants.splice(Math.max(0, variants.length - 2), 0, ...slides);
            }
        }
        // Native authored dry snakes have no foot swing, and the snake branch
        // of updateRig does not consume holdFeet. Equal effective coordinates
        // and angles therefore produce the same cloned rig and actual sweep
        // against the unchanged world in this one synchronous pose search.
        // Cache only rejected trials; evaluate accepted candidates normally.
        // Do not collapse a holdFeet-only rejection into an evaluated failure.
        const nativeDrySnakeTrial =
            a.form === FORM.SNAKE &&
            a.rig?.authoredPhysical &&
            !a.physicalFlat &&
            !a.unifiedLocal &&
            !a.snakeLoss &&
            !a.faultMotion &&
            a.z === 0 &&
            !old.gait?.swing &&
            !old.rig?.legs?.some((f) => f?.swing) &&
            nativeChain &&
            this.canMemoInsertionGeometry?.() === true &&
            this.canMemoFlatRig?.() === true &&
            this.ownedBodyRadius === Valley.prototype.ownedBodyRadius;
        const failedTrials = nativeDrySnakeTrial ? [] : null;
        for (const [t, turn, reset, stepX, stepY, holdFeet, yawOverride] of variants) {
            let key;
            if (failedTrials) {
                const sx = stepX === undefined ? dx : stepX,
                    sy = stepY === undefined ? dy : stepY;
                key = [
                    old.x + sx * t,
                    old.y + sy * t,
                    old.bodyYaw + (yawOverride == null ? delta * turn : clamp(yawOverride, -0.25, 0.25)),
                    old.yaw + fdelta * turn,
                ];
                if (
                    failedTrials.some(
                        (q) =>
                            q.key.every((v, i) => Object.is(v, key[i])) && (q.evaluatedFail || (holdFeet && q.blocked)),
                    )
                )
                    continue;
            }
            const p = make(t, turn, reset, stepX, stepY, holdFeet, yawOverride);
            const blocked = !!(p.rig?.kitReachRejected || (holdFeet && p.rig?.blocked));
            if (!blocked && !evaluate(p)) {
                chosen = p;
                break;
            }
            if (failedTrials) failedTrials.push({ key, blocked, evaluatedFail: !blocked });
        }
        const hit = first.hit,
            lost = chosen
                ? 1 - DetMath.hypot(chosen.x - old.x, chosen.y - old.y) / Math.max(1e-5, DetMath.hypot(dx, dy))
                : 1;
        if (hit) {
            if (hit.kind !== 'body' && hit.kind !== 'barrier') this.braceAt(a, hit, first.id, mx, my, lost);
            else if (hit.kind === 'body' && this.qaActorContact)
                this.qaActorContact.push({
                    tick: this.t,
                    a: a.id,
                    id: first.id,
                    other: hit.actor,
                    otherPart: hit.otherPart,
                    oldDepth: hit.oldDepth,
                    depth: hit.depth,
                    endDepth: hit.endDepth,
                    requested: requestedStep,
                    accepted: !!chosen,
                    progress: chosen ? DetMath.hypot(chosen.x - old.x, chosen.y - old.y) : 0,
                });
            const inward = a.vx * hit.nx + a.vy * hit.ny;
            if (inward < 0) {
                a.vx -= inward * hit.nx;
                a.vy -= inward * hit.ny;
            }
        }
        if (chosen) {
            delete a.bipedReachRejected;
            for (const k of fields) a[k] = chosen[k];
            // The committed local articulated displacement is the actual velocity.
            // A rejected broad-collider push must not be fed into the next tick.
            if (a.form === FORM.SNAKE && a.faultMotion) {
                a.z = chosen.z;
                a.vz = chosen.vz;
                a.vx = (a.x - old.x) / DT;
                a.vy = (a.y - old.y) / DT;
            }
            return false;
        }
        // The whole preceding pose remains coherent. A new intent can try a
        // different legal pose next tick.
        for (const k of fields) a[k] = old[k];
        delete a.bipedReachRejected;
        if (rejectedReach) {
            a.z = old.z;
            a.vx = a.vy = 0;
            for (const k of ['grounded', 'groundZ', 'groundId', 'vz']) if (old[k] !== undefined) a[k] = old[k];
        }
        if (a.form === FORM.SNAKE && a.faultMotion) {
            // Reject the complete 3D pose, not only horizontal coordinates.
            a.z = old.z;
            a.vx = a.vy = a.vz = 0;
            if (a.rig) a.rig.bodyZ = old.z;
        }
        return true;
    }
    rollingVeinContact(a, x0, y0, z0) {
        // Wall/tunnel clearance remains conservative. Veins use their solid
        // cylinder and actual roll sockets; a corner uses the true combined
        // horizontal/vertical distance, not a rectangular slab.
        const x1 = a.x,
            y1 = a.y,
            z1 = a.z,
            angle0 = a.rollAngle,
            fx = a.rollFX ?? a.fx,
            fy = a.rollFY ?? a.fy,
            rr = Math.max(12, 21 * scale(a.ids.length)),
            rest = (angle0 > Math.PI ? TAU : 0) - angle0,
            turn = a.roll
                ? Math.max(0, (x1 - x0) * fx + (y1 - y0) * fy) / rr
                : Math.abs(rest * timeRetain(0.65)) < 0.045
                  ? rest
                  : rest * timeBlend(0.35),
            envelope = rollClearance(a);
        const candidates = this.veins.filter(
            (v) => v.state && d(v, a) <= v.size + envelope + DetMath.hypot(x1 - x0, y1 - y0),
        );
        if (!candidates.length) return false;
        const witness = (t) => {
            const pose = {
                ...a,
                x: x0 + (x1 - x0) * t,
                y: y0 + (y1 - y0) * t,
                z: z0 + (z1 - z0) * t,
                rollAngle: (angle0 + turn * t + TAU) % TAU,
            };
            const parts = [{ id: -1, p: heartPose(pose), r: coreRadius(pose) }];
            for (let i = 0; i < a.ids.length; i++) {
                const id = a.ids[i],
                    rock = this.rocks[id],
                    p = socket(pose, i, !!this.rockMotion.special[rock.id]);
                if (hasRockOffset(this, rock)) addRockOffset(this, rock, p);
                parts.push({ id, p, r: partSize(pose, id, i) * 0.48 });
            }
            let deepest = null;
            for (const v of candidates) {
                for (const { id, p, r } of parts) {
                    const dx = p.x - v.x,
                        dy = p.y - v.y,
                        dist = DetMath.hypot(dx, dy),
                        dz = Math.max(0, -p.z, p.z - v.height) / 0.95,
                        overlap = r - DetMath.hypot(Math.max(0, dist - v.size), dz);
                    if (overlap >= 0 && (!deepest || overlap > deepest.overlap))
                        deepest = { v, id, p, dx, dy, dist, overlap };
                }
            }
            return deepest;
        };
        // Small angular and translational substeps prevent a limb from sweeping
        // through a deposit between two clear endpoint poses.
        const steps = Math.max(1, Math.ceil((DetMath.hypot(x1 - x0, y1 - y0) + Math.abs(turn) * envelope) / 2));
        let hit = null,
            lo = 0,
            hi = 0;
        for (let i = 1; i <= steps; i++) {
            hi = i / steps;
            hit = witness(hi);
            if (hit) break;
            lo = hi;
        }
        if (!hit) return false;
        for (let i = 0; i < 12; i++) {
            const mid = (lo + hi) / 2,
                q = witness(mid);
            if (q) {
                hi = mid;
                hit = q;
            } else lo = mid;
        }
        const { v, id, p, dx, dy, dist } = hit,
            nx = dist > 1e-5 ? dx / dist : -fx,
            ny = dist > 1e-5 ? dy / dist : -fy,
            inward = a.vx * nx + a.vy * ny,
            ramKey = -1 - v.id;
        a.x = x0 + (x1 - x0) * lo;
        a.y = y0 + (y1 - y0) * lo;
        if (!a.roll) {
            // During the short upright recovery the actual pose may extend
            // forward. Resolve the small penetration rather than snap back to
            // the full revolving envelope or leave the angle stuck forever.
            const endHit = witness(1);
            if (endHit) {
                const ex = endHit.dist > 1e-5 ? endHit.dx / endHit.dist : nx,
                    ey = endHit.dist > 1e-5 ? endHit.dy / endHit.dist : ny,
                    r = endHit.id < 0 ? coreRadius(a) : partSize(a, endHit.id, a.ids.indexOf(endHit.id)) * 0.48,
                    dz = Math.max(0, -endHit.p.z, endHit.p.z - endHit.v.height) / 0.95,
                    push = Math.max(0, endHit.v.size + Math.sqrt(Math.max(0, r * r - dz * dz)) - endHit.dist);
                a.x = x1 + ex * (push + 0.002);
                a.y = y1 + ey * (push + 0.002);
            }
        }
        if (a.roll && inward < -125 && a.rammed && !a.rammed.has(ramKey)) {
            a.rammed.add(ramKey);
            if (this.fractureVein(v, a.id, Math.min(4, 2 + Math.floor(a.mass / 18)), dx, dy, 'charge', p.z)) {
                const e = this.events.findLast((e) => e.type === 'mine' && e.what === v.id && e.who === a.id);
                Object.assign(e, {
                    contactPart: id,
                    contactX: p.x,
                    contactY: p.y,
                    contactZ: p.z,
                    contactAngle: (angle0 + turn * hi + TAU) % TAU,
                    contactRadius: id < 0 ? coreRadius(a) : partSize(a, id, a.ids.indexOf(id)) * 0.48,
                    hitZ: clamp(p.z, 0, v.height),
                });
            }
        }
        if (inward < 0) {
            a.vx -= inward * nx;
            a.vy -= inward * ny;
        }
        // Only a frontal, almost motionless collision ends the active roll.
        // A grazing contact retains its existing momentum and roll timer.
        return !!(
            a.roll &&
            nx * fx + ny * fy < -0.95 &&
            a.vx * fx + a.vy * fy < 24 &&
            ((inward < 0 && DetMath.hypot(a.vx, a.vy) < 35) || DetMath.hypot(a.x - x0, a.y - y0) < 0.5)
        );
    }
    attackLeg(a, b) {
        if (a.form !== 1 && a.form !== 2) return -1;
        const legs = a.rig?.legs || [],
            need = a.form === 1 ? 3 : 2;
        let best = -1,
            score = Infinity;
        for (let i = 0; i < legs.length; i++) {
            const f = legs[i];
            if (!f || (a.form === 1 && i >= 2)) continue;
            if (legs.filter((q, j) => j !== i && q?.planted).length < need) continue;
            if (!b) return i;
            const d0 = d(f.p, b);
            if (d0 < score) {
                score = d0;
                best = i;
            }
        }
        return best;
    }
    projectile(a, b = null) {
        const stock = (
            a.footIds ? idFilter(a.ids, (id) => !a.footIds.includes(id)) : idSlice(a.ids, footSlots(a))
        ).filter((id) => !this.rockMotion.special[id]);
        if (a.form === 3)
            return stock.reduce(
                (best, id) =>
                    best < 0 ||
                    snakeSegmentFor(a, this.rockMotion.slot[id]) >= snakeSegmentFor(a, this.rockMotion.slot[best])
                        ? id
                        : best,
                -1,
            );
        if (a.form === 1 || a.form === 2) {
            const i = a.wind ? a.attackLimb : this.attackLeg(a, b),
                f = a.rig?.legs?.[i];
            if (!f) return -1;
            return stock.reduce(
                (best, id) =>
                    best < 0 || dRock(this, this.rocks[id], f.p) < dRock(this, this.rocks[best], f.p) ? id : best,
                -1,
            );
        }
        if (!stock.length || a.lastShotMat < 0) return stock.at(-1) ?? -1;
        // Cycle the materials actually present in detachable body sockets. No hidden
        // primary-ammo buff; this prevents later pickups burying an entire material.
        for (let i = 1; i <= MINERAL.length; i++) {
            const k = (a.lastShotMat + i) % MINERAL.length,
                id = stock.findLast((id) => this.rockMotion.k[id] === k);
            if (id !== undefined) return id;
        }
        return -1;
    }
    plan(a, b, id = this.projectile(a, b)) {
        if (
            a.grit ||
            a.evade ||
            !b?.life ||
            a.air ||
            a.roll ||
            a.rollAngle ||
            a.recover ||
            id < 0 ||
            a.footIds?.includes(id) ||
            (this.rocks[id] ? this.rockMotion.owner[id] : undefined) !== a.id
        )
            return null;
        // Target visibility matters before a wind starts. Once the physical stroke
        // begins, its direction can be committed; the target cannot cancel it by crossing cover.
        const locked = this.phase === 1 && a.target === b.id && a.throwId === id ? a.attackCommit : null;
        if (!locked && this.phase === 1 && a.form === 3) {
            const tail = this.rocks[id];
            if (dRock(this, tail, b) > Math.min(118, 64 + contactRadius(b))) return null;
        } else if (!locked && this.phase === 1 && d(a, b) > (a.form ? Math.min(138, attackRange(a)) : attackRange(a)))
            return null;
        if ((a.form === 1 || a.form === 2) && this.phase === 1) {
            const limb = a.throwId === id && a.attackLimb >= 0 ? a.attackLimb : this.attackLeg(a, b);
            if (
                limb < 0 ||
                !a.rig?.legs[limb] ||
                a.footIds?.[limb] !== a.rig.legs[limb].id ||
                a.rig.legs.filter((q, j) => j !== limb && q?.planted).length < (a.form === 1 ? 3 : 2)
            )
                return null;
        }
        const r = this.rocks[id];
        let aim = locked;
        if (!aim) {
            if (this.phase === 0 && this.rockMotion.owner[this.wedge.id] === b.id) aim = rockGeometry(this, this.wedge);
            else {
                aim = heartPose(b);
                if (a.form === 1 || a.form === 2) {
                    let best = dRock(this, r, aim),
                        selected = null;
                    const limit = 38 * scale(b.ids.length);
                    for (const id of b.ids) {
                        const q = this.rocks[id];
                        if (this.rockMotion.z[q.id] < limit) {
                            const distance = dRocks(this, r, q);
                            if (distance < best) {
                                best = distance;
                                selected = q;
                            }
                        }
                    }
                    if (selected) aim = rockGeometry(this, selected);
                }
            }
        }
        const dist = Math.max(1, dRock(this, r, aim)),
            speed = 350 + Math.sqrt(a.mass) * 8,
            flight = dist / speed;
        const vz = (aim.z - this.rockMotion.z[r.id]) / Math.max(0.1, flight) + 0.5 * 180 * flight;
        if (this.phase === 1) {
            const steps = Math.max(4, Math.ceil(dist / 9));
            for (let j = 1; j <= steps; j++) {
                const t = j / steps,
                    x = this.rockMotion.x[r.id] + (aim.x - this.rockMotion.x[r.id]) * t,
                    y = this.rockMotion.y[r.id] + (aim.y - this.rockMotion.y[r.id]) * t,
                    z = this.rockMotion.z[r.id] + vz * flight * t - 90 * DetMath.pow(flight * t, 2);
                if (x < 1060 && Math.abs(y - 1200) > tunnelWidth(x) - 4) return null;
                if (
                    !a.wind &&
                    !locked &&
                    this.veins.some((v) => v.state && DetMath.hypot(x - v.x, y - v.y) < v.size + 5 && z < v.height + 4)
                )
                    return null;
                if (
                    this.barriers.some(
                        (o) =>
                            !o.broken &&
                            o.r + 5 > DetMath.hypot(x - o.x, y - o.y) &&
                            z < o.r * (o.kind ? 0.52 : 0.68) + 4,
                    )
                )
                    return null;
            }
        }
        return { id, r, aim, dist, speed, flight, vz };
    }
    tacticalClear(a, x, y) {
        const rr = radius(a);
        const dx = x - a.x,
            dy = y - a.y,
            len2 = dx * dx + dy * dy || 1;
        if (x < 1060 && Math.abs(y - 1200) + rr > tunnelWidth(x)) return false;
        if (a.x < 1060 !== x < 1060 && Math.abs(a.y + (dy * (1060 - a.x)) / dx - 1200) + rr > tunnelWidth(1060))
            return false;
        const intersects = (o, r) => {
            const t = clamp(((o.x - a.x) * dx + (o.y - a.y) * dy) / len2, 0, 1);
            return DetMath.hypot(a.x + t * dx - o.x, a.y + t * dy - o.y) < r + rr;
        };
        return (
            !this.barriers.some((o) => !o.broken && (!o.kind || a.mass < o.need) && intersects(o, o.r)) &&
            !this.veins.some((v) => v.state && a.z < v.height && intersects(v, v.size))
        );
    }
    ironLaneIntent(a, b, home) {
        if (a.id <= 1 || a.form || a.escapeGoal || a.wind || a.repair < 2 || !b) return null;
        const id = this.projectile(a, b);
        if (
            id < 0 ||
            (this.rocks[id] ? this.rockMotion.k[id] : undefined) !== 1 ||
            (!a.cool && this.plan(a, b, id)) ||
            !this.tacticalClear(a, b.x, b.y)
        )
            return null;
        const clear = (x, y) =>
            (!a.territorial || d({ x, y }, home) <= a.territory - 55) && this.tacticalClear(a, x, y);
        return ironOreLane(a, b, this.veins, clear, attackRange(a), radius(b));
    }
    engageIntent(a, b) {
        if (!a.territorial) return true;
        const home = { x: a.hx, y: a.hy };
        return b.ids.length > 0 && d(a, home) < a.territory && d(b, home) < a.territory;
    }
    targetFor(a) {
        if (a.air || a.roll || a.rollAngle || a.recover || a.evade) return -1;
        let best = -1,
            score = Infinity;
        for (const b of this.actors) {
            if (a === b || !b.life || !this.engageIntent(a, b)) continue;
            const dist = d(a, b);
            if (!this.plan(a, b)) continue;
            const priority = dist - (b.id === a.aim ? 20 : 0);
            if (priority < score) {
                score = priority;
                best = b.id;
            }
        }
        return best;
    }
    shot(a, b) {
        const plan = this.plan(a, b, a.throwId >= 0 ? a.throwId : this.projectile(a));
        if (!plan) return false;
        const limb = a.attackLimb ?? -1;
        if (a.form && this.phase === 1) {
            const r = plan.r,
                v = DetMath.hypot(this.rockMotion.poseVX[r.id] || 0, this.rockMotion.poseVY[r.id] || 0),
                dx = plan.aim.x - this.rockMotion.x[r.id],
                dy = plan.aim.y - this.rockMotion.y[r.id];
            if (v < 8 || this.rockMotion.poseVX[r.id] * dx + this.rockMotion.poseVY[r.id] * dy <= 0) {
                a.cool = 8;
                return false;
            }
        }
        if ((a.form === 1 || a.form === 2) && this.phase === 1) {
            const f = a.rig?.legs[limb];
            if (
                !f ||
                f.planted ||
                DetMath.hypot(this.rockMotion.x[plan.r.id] - f.p.x, this.rockMotion.y[plan.r.id] - f.p.y) >
                    14 * scale(a.ids.length)
            ) {
                a.cool = 8;
                return false;
            }
        }
        const commitment = a.attackCommit,
            { id, aim, dist, speed, vz } = plan,
            r = this.detach(a, id),
            dx = aim.x - this.rockMotion.x[r.id],
            dy = aim.y - this.rockMotion.y[r.id];
        a.lastShotMat = this.rockMotion.k[r.id];
        r.hitActors = new Set();
        this.rockMotion.vx[r.id] = (dx / dist) * speed;
        this.rockMotion.vy[r.id] = (dy / dist) * speed;
        this.rockMotion.vz[r.id] = vz;
        if (a.form) {
            const mph = DetMath.hypot(this.rockMotion.poseVX[r.id] || 0, this.rockMotion.poseVY[r.id] || 0),
                dot =
                    ((this.rockMotion.poseVX[r.id] || 0) * this.rockMotion.vx[r.id] +
                        (this.rockMotion.poseVY[r.id] || 0) * this.rockMotion.vy[r.id]) /
                    (mph * speed || 1);
            if (dot > 0) {
                this.rockMotion.vx[r.id] += this.rockMotion.poseVX[r.id] * 0.23;
                this.rockMotion.vy[r.id] += this.rockMotion.poseVY[r.id] * 0.23;
            }
        }
        this.rockMotion.shot[r.id] = 32;
        this.rockMotion.grace[r.id] = 40;
        this.rockMotion.from[r.id] = a.id;
        r.power = 1 + Math.min(1.8, a.mass / 66) + (this.rockMotion.k[r.id] === 1 ? 0.15 : 0);
        a.cool = 40 + Math.floor(Math.sqrt(a.mass));
        this.event('shot', this.rockMotion.x[r.id], this.rockMotion.y[r.id], a.id, r.id);
        Object.assign(this.events.at(-1), {
            serial: r.serial,
            generation: r.generation,
            mat: this.rockMotion.k[r.id],
            form: a.form,
            limb,
            vx: this.rockMotion.vx[r.id],
            vy: this.rockMotion.vy[r.id],
            vz: this.rockMotion.vz[r.id],
            sourceVX: this.rockMotion.poseVX[r.id] || 0,
            sourceVY: this.rockMotion.poseVY[r.id] || 0,
            commitTick: commitment?.tick ?? -1,
            aimX: aim.x,
            aimY: aim.y,
            aimZ: aim.z,
        });
        return true;
    }
    impact(r, a, part, hit, dx, dy, t, secondary = false) {
        const mode = MINERAL[this.rockMotion.k[r.id]].mode,
            oldMass = a.mass,
            wasWinding = a.wind > 0;
        let gritApplied = false;
        // Snapshot only existing physical sockets, BEFORE hurt detaches/reflows.
        const releaseShape =
            mode === 'shove'
                ? new Map(
                      Array.from(a.ids, (id, i) => {
                          const q = this.rocks[id];
                          return [id, { radius: this.ownedPartRadius(a, id, i), region: this.rockMotion.region[q.id] }];
                      }),
                  )
                : null;
        const detached = this.hurt(
            a,
            dx,
            dy,
            secondary ? Math.max(0.5, r.power * 0.65) : r.power,
            this.rockMotion.from[r.id],
            part,
        );
        const hitEvent = this.events.at(-1);
        Object.assign(hitEvent, {
            toi: t,
            hitPart: part,
            rock: r.id,
            hitX: hit.x,
            hitY: hit.y,
            hitZ: hit.z,
            mat: this.rockMotion.k[r.id],
        });
        if (a.life && (mode === 'shove' || mode === 'burst')) {
            // The same impulse moves a light receiving shell farther. On a wall, contacts
            // constrain the actual trajectory; no cosmetic teleport or bonus movement charge.
            const j = mode === 'shove' ? ironShoveImpulse(oldMass) : (secondary ? 165 : 215) / (1 + oldMass * 0.035);
            a.vx += dx * j;
            a.vy += dy * j;
            a.recoilX += dx * j;
            a.recoilY += dy * j;
            if (this.phase === 1 && mode === 'shove' && detached?.length) {
                const credit = {
                    key: `${this.t}:${r.serial}:${r.generation}:${a.id}`,
                    source: this.rockMotion.from[r.id],
                    rock: r.id,
                    serial: r.serial,
                    generation: r.generation,
                    victim: a.id,
                    tick: this.t,
                    expiry: tickDeadline(this.t, 20),
                    used: false,
                };
                if (a.ids.length)
                    a.shoveImpact = {
                        x: dx * j,
                        y: dy * j,
                        source: this.rockMotion.from[r.id],
                        rock: r.id,
                        serial: r.serial,
                        generation: r.generation,
                        tick: this.t,
                        credit,
                    };
                for (const id of detached) {
                    const q = this.rocks[id],
                        shape = releaseShape.get(id);
                    if (
                        !shape ||
                        !q ||
                        this.rockMotion.owner[q.id] >= 0 ||
                        !!this.rockMotion.special[q.id] ||
                        !!this.rockMotion.spent[q.id]
                    )
                        continue;
                    setRockShedSize(this, q, shape.radius / 0.48);
                    setRockShedRegion(this, q, shape.region);
                    q.debrisImpact = {
                        credit,
                        radius: shape.radius,
                        serial: q.serial,
                        generation: q.generation,
                        witness: true,
                    };
                }
            }
        }
        if (a.life && mode === 'grit' && !a.gritResist) {
            gritApplied = true;
            a.grit = 22;
            a.gritResist = 62;
            a.gritX = dx;
            a.gritY = dy;
            this.cancelWind(a);
        }
        this.event('impact', hit.x, hit.y, this.rockMotion.from[r.id], a.id);
        Object.assign(this.events.at(-1), {
            rock: r.id,
            serial: r.serial,
            generation: r.generation,
            mat: this.rockMotion.k[r.id],
            mode,
            hitX: hit.x,
            hitY: hit.y,
            hitZ: hit.z,
            dx,
            dy,
            secondary,
            toi: t,
            gritApplied,
            windInterrupted: gritApplied && wasWinding,
        });
    }
    tick() {
        this.floorQueryScan = { veins: null, length: 0, supports: null };
        this.dryArticulatedOwners = new Set();
        try {
            return this.tickWithLiveFloor();
        } finally {
            this.floorQueryScan = null;
            this.dryArticulatedOwners = null;
        }
    }
    tickWithLiveFloor() {
        this.t++;
        this.events = [];
        if (this.phase === 2) return;
        const p = this.p,
            ra = this.rival;
        advanceAuthoredPrelude.call(this, p, ra);
        const oldActors = this.actors.map((a) => heartPose(a)),
            oldCenters = this.actors.map((a) => ({ x: a.x, y: a.y })),
            tickPoses = beginTickPoses(this, this.rocks.length),
            oldParts = tickPoses.prior,
            oldGalleryPoses = new Map();

        const priorAnchor = { x: 0, y: 0, z: 0 };
        for (const r of this.rocks)
            if (this.rockMotion.owner[r.id] >= 0) oldParts.set(r.id, rockPoint(this, r, priorAnchor));
        const actorContacts =
            this.phase === 1 ? createActorContactScene(this, { heartPose, coreRadius, partSize }) : null;
        const intent = { mx: 0, my: 0, routeSpeed: 1, routeUsed: false, actorContacts, oldGalleryPoses };
        for (const a of this.actors) {
            if (!a.life) continue;
            // An externally placed actor (setup/restart/editor) has no valid
            // world-foot history at the former pose center. Ordinary movement
            // is continuous and never enters this branch. Reinitialize actual
            // owned sockets around the authoritative new center instead of
            // letting stale planted anchors pull it back toward the old map.
            if (this.phase === 1 && a.poseReady && DetMath.hypot(a.x - a.poseCenterX, a.y - a.poseCenterY) > 80) {
                a.rig = null;
                a.gait = null;
                a.gaitFoot = -1;
                a.gaitPhase = 0;
                a.poseReady = false;
                a.contactCount = 0;
                a.supportCount = 0;
                a.traction = 0;
                for (let j = 0; j < a.ids.length; j++) {
                    const r = this.rocks[a.ids[j]];
                    assignRockPose(this, r, socket(a, j, !!this.rockMotion.special[r.id]));
                    setRockOffset(this, r, null);
                    this.rockMotion.planted[r.id] = 0;
                    this.rockMotion.setPose(r.id, 0, 0, 0);
                }
            }
            if (a.escapeGoal && (a.x >= a.escapeGoal.x || this.rockMotion.owner[this.wedge.id] !== a.id))
                a.escapeGoal = null;
            a.brace = 0;
            a.rigidChainStep = null;
            resolveActorIntent.call(this, a, p, intent, ACTOR_INTENT_API);
            let { mx, my, routeSpeed } = intent;
            if (a.ids.length >= 2 && !a.air && !a.roll && !a.rollAngle && !a.recover) {
                if (a.form && !a.rig) updateRig(this, a, 0, 0);
                if (!a.form && !a.gait) {
                    updateGait(a, 0, 0, this);
                    a.contactCount = a.gait
                        ? Math.min(2, idFilter(a.ids, (id) => !this.rockMotion.special[id]).length)
                        : 0;
                    a.traction = a.contactCount ? 1 : 0;
                }
            }
            const startedForced = !!(a.air || a.roll || a.rollAngle || a.recover || a.hit || a.evade),
                n = a.ids.length,
                tetherDrive = snakeGroundTraction(this, a),
                fluid = actorWaterState(this, a),
                drive = n >= 2 ? Math.max(0, Math.min(1, Math.max(a.traction, tetherDrive, fluid?.swimDrive ?? 0))) : 1,
                run =
                    (n < 2 || a.footIds?.every((id) => id < 0) ? 67 : 143 + Math.min(24, Math.sqrt(n) * 1.1)) *
                    (a.footIds?.every((id) => id < 0) ? 0.38 : drive) *
                    (a.wind && (a.form === 1 || a.form === 2) ? 0.12 : 1) *
                    (1 - (fluid?.immersion ?? 0) * 0.28),
                acc = n < 2 ? 370 : (520 / (1 + a.mass * 0.006)) * Math.max(0.22, drive),
                airborne =
                    a.air ||
                    a.recover > 0 ||
                    (a.faultMotion && !a.grounded && tetherDrive <= 0 && !(fluid?.swimDrive > 0));
            if (a.evade) {
                const max = a.form === 1 ? 20 : a.form === 2 ? 12 : SNAKE_SPRING_FRAMES,
                    phase = 1 - a.evade / max;
                const boost =
                    a.form === 1
                        ? 1 + 2.0 * DetMath.sin(Math.PI * phase)
                        : a.form === 2
                          ? 1 + 2.4 * DetMath.sin(Math.PI * phase)
                          : snakeSpringPhase(a.evade).boost;
                mx = a.evadeX;
                my = a.evadeY;
                const desired = (143 + Math.min(24, Math.sqrt(n) * 1.1)) * boost * drive,
                    force = (a.form === 1 ? 950 : 1150) * DT * drive;
                const tx = mx * desired - a.vx,
                    ty = my * desired - a.vy,
                    l = DetMath.hypot(tx, ty) || 1,
                    u = Math.min(1, force / l);
                a.vx += tx * u;
                a.vy += ty * u;
            } else if (!a.roll && !airborne) {
                const k = (a.wind && (a.form === 1 || a.form === 2) ? Math.max(acc, 1050) : acc) * DT,
                    dx = mx * run * routeSpeed - a.vx,
                    dy = my * run * routeSpeed - a.vy,
                    mag = DetMath.hypot(dx, dy) || 1,
                    m = Math.min(1, k / mag);
                a.vx += dx * m;
                a.vy += dy * m;
                a.recoilX *= 1 - m;
                a.recoilY *= 1 - m;
                if (a.shoveImpact) {
                    a.shoveImpact.x *= 1 - m;
                    a.shoveImpact.y *= 1 - m;
                }
            }
            if (a.roll) {
                a.vx *= timeRetain(0.964);
                a.vy *= timeRetain(0.964);
            }
            if (
                (n < 2 || a.footIds?.every((id) => id < 0)) &&
                Math.abs(a.z - (a.groundZ || 0)) < 0.015 &&
                !a.air &&
                (mx || my)
            )
                a.vz = 70;
            // Existing intent scratch is reused for the root proposal; no new per-actor result object.
            intent.mx = mx;
            intent.my = my;
            intent.tetherDrive = tetherDrive;
            intent.fluid = fluid;
            advanceActorRootMotion.call(this, a, intent, ACTOR_ROOT_MOTION_API);
            let { oldGalleryPose } = intent;
            const {
                dryContact,
                bodyContact,
                oldWalkingPose,
                oldReachPose,
                priorY,
                priorZ,
                requestedStep,
                rollStoppedAtVein,
            } = intent;
            // In a wet site's proximity band, defer recharge until this tick's
            // real root and owned rock pose has committed. Dry ordering is unchanged.
            const repairSite = this.water ? faultAt(this, a.x, a.y, REPAIR.near + 6) : null,
                deferredWetRepair = !!(
                    repairSite &&
                    (this.water.siteId === undefined || repairSite.id === this.water.siteId)
                );
            const repairBeforeTimers = dryContact
                ? { air: a.air, roll: a.roll, rollAngle: a.rollAngle, recover: a.recover, hit: a.hit }
                : null;
            if (!dryContact && !oldWalkingPose && !deferredWetRepair)
                advanceActorRepair.call(
                    this,
                    a,
                    a,
                    startedForced,
                    mx,
                    my,
                    run,
                    priorY,
                    deferredWetRepair,
                    ACTOR_REPAIR_API,
                );
            advanceActorTimers(a, priorY, rollStoppedAtVein, TAU);
            advanceActorCombat.call(this, a, baseSocket);
            let previewMine = null;
            if (!oldWalkingPose && !oldGalleryPose && this.phase === 1) {
                if (dryContact) {
                    previewMine = { ...a };
                    this.mineTick(previewMine, mx, my, true);
                } else this.mineTick(a, mx, my);
            }
            const target =
                a.wind > 0
                    ? a.attackCommit
                        ? { ...a.attackCommit, life: 1 }
                        : this.actors[a.target]
                    : this.veins[previewMine?.mineTarget ?? a.mineTarget];
            const yawBefore = a.bodyYaw;
            const spiderEnemy = a.form === 2 && this.phase === 1 && a.aim >= 0 ? this.actors[a.aim] : null,
                spiderStance = spiderEnemy?.life ? { x: spiderEnemy.x - a.x, y: spiderEnemy.y - a.y } : null;
            updateFacing(
                a,
                a.x - a.prevX,
                a.y - priorY,
                a.grit ? a.gritX : target?.life || target?.state === 1 ? target.x - a.x : 0,
                a.grit ? a.gritY : target?.life || target?.state === 1 ? target.y - a.y : 0,
                mx,
                my,
                spiderStance,
            );
            this.constrainHeartTurn(a, oldActors[a.id], yawBefore, mx, my);
            if (a.form && a.form !== 3) updateRig(this, a, a.x - a.prevX, a.y - priorY);
            else if (!a.form) {
                const previousGait = (oldWalkingPose ?? oldReachPose)?.gait;
                if (previousGait && !bipedGaitReach(a, previousGait)) a.bipedReachRejected = true;
                updateGait(a, a.x - a.prevX, a.y - priorY, this);
                if ((oldWalkingPose || oldReachPose) && !bipedGaitReach(a)) a.bipedReachRejected = true;
                a.contactCount = a.gait
                    ? a.gait.feet.filter(
                          (f, j) =>
                              f &&
                              !f.invalid &&
                              !(this.rocks[f.id] ? !!this.rockMotion.special[f.id] : undefined) &&
                              a.gait.swing?.i !== j,
                      ).length
                    : 0;
                a.supportCount = idSlice(a.ids, 0, 2).filter((id) => !this.rockMotion.special[id]).length;
                a.traction = a.contactCount ? 1 : 0;
            }
            const holdWalkingPose = a.snakeLoss
                ? false
                : this.coherentWalkingPose(
                      a,
                      oldWalkingPose ?? (a.rig?.kitReachRejected || a.bipedReachRejected ? oldReachPose : null),
                      mx,
                      my,
                      requestedStep,
                      bodyContact,
                      intent.bareRecovery,
                  );
            if (intent.bareRecovery) {
                a.vx = (a.x - intent.bareRecovery.from.x) / DT;
                a.vy = (a.y - intent.bareRecovery.from.y) / DT;
            }
            if (!dryContact && oldWalkingPose && this.phase === 1) this.mineTick(a, mx, my);
            if (!dryContact && oldWalkingPose && !deferredWetRepair)
                advanceActorRepair.call(
                    this,
                    a,
                    a,
                    startedForced,
                    mx,
                    my,
                    run,
                    priorY,
                    deferredWetRepair,
                    ACTOR_REPAIR_API,
                );
            if (a.faultMotion && !a.unifiedLocal) {
                const committed = { x: a.x, y: a.y, z: a.z };
                this.faultRecheck(a, a.prevX, priorY);
                // A final floor projection is another physical pose proposal.
                // Re-solve the actual articulated chain for this new root rather
                // than overwriting rig.bodyZ with an unattached height.
                if (
                    a.form === FORM.SNAKE &&
                    a.rig &&
                    DetMath.hypot(a.x - committed.x, a.y - committed.y, a.z - committed.z) > 0.001
                ) {
                    updateRig(this, a, a.x - committed.x, a.y - committed.y);
                    const f = this.groundSupportAt(a.x, a.y, a.z);
                    a.groundZ = f.z;
                    a.groundId = f.id;
                    a.grounded = +(Math.abs(a.z - f.z) < 0.015 && a.vz === 0);
                }
                if (!a.grounded) {
                    a.contactCount = 0;
                    a.traction = 0;
                    if (a.gait)
                        a.gait.feet.forEach((f) => {
                            if (f) f.invalid = true;
                        });
                }
            }
            let dryFailure = null;
            if (dryContact) {
                const retained = retainedDryArticulation(dryContact, a),
                    continuous =
                        (!a.poseReady && a.snakeReflow) ||
                        (a.poseReady && DetMath.hypot(a.prevX - a.poseCenterX, priorY - a.poseCenterY) < 80);
                dryFailure = dryLegacyContact(
                    this,
                    a,
                    retained,
                    { heartPose, coreRadius, socket },
                    continuous,
                    holdWalkingPose,
                );
                if (dryFailure || pendingArticulatedScale(a)) oldGalleryPose = retained;
            }
            if (oldGalleryPose?.fields?.articulatedPending && oldGalleryPose.ids.length !== a.ids.length)
                oldGalleryPose = retainedDryArticulation(oldGalleryPose, a);
            const nativeLinkMemo =
                this.canMemoInsertionGeometry === Valley.prototype.canMemoInsertionGeometry &&
                this.canMemoFlatRig === Valley.prototype.canMemoFlatRig &&
                this.canMemoInsertionGeometry() &&
                this.canMemoFlatRig();
            const galleryPose = solveGalleryArticulation(this, a, oldGalleryPose, requestedStep, {
                heartPose,
                coreRadius,
                socket,
                radius,
                scale,
                actorContact: bodyContact,
                nativeLinkMemo,
            });
            if (galleryPose) commitGalleryArticulation(a, galleryPose, oldGalleryPose);
            if (dryFailure && this.qaDryArticulatedContact)
                this.qaDryArticulatedContact.push({
                    tick: this.t,
                    id: a.id,
                    witness: dryFailure,
                    accepted: !!galleryPose && !galleryPose.held,
                    x: a.x,
                    y: a.y,
                    z: a.z,
                    reasons: structuredClone(galleryPose?.reasons),
                });
            if ((oldGalleryPose || dryContact) && this.phase === 1) this.mineTick(a, mx, my);
            if (dryContact && !deferredWetRepair)
                advanceActorRepair.call(
                    this,
                    a,
                    oldWalkingPose ? a : repairBeforeTimers,
                    startedForced,
                    mx,
                    my,
                    run,
                    priorY,
                    deferredWetRepair,
                    ACTOR_REPAIR_API,
                );
            if (galleryPose && this.qaGalleryArticulation)
                this.qaGalleryArticulation.push({
                    tick: this.t,
                    id: a.id,
                    held: !!galleryPose.held,
                    reasons: structuredClone(galleryPose.reasons),
                    x: a.x,
                    y: a.y,
                    z: a.z,
                });
            finalizeOwnedPose.call(
                this,
                a,
                priorY,
                priorZ,
                bodyContact,
                holdWalkingPose,
                galleryPose,
                oldGalleryPose,
                oldWalkingPose,
                OWNED_POSE_API,
            );
            if (deferredWetRepair)
                advanceActorRepair.call(
                    this,
                    a,
                    a,
                    startedForced,
                    mx,
                    my,
                    run,
                    priorY,
                    deferredWetRepair,
                    ACTOR_REPAIR_API,
                );
            if (this.phase === 1) this.shoveOreContact(a, requestedStep, a.prevX, priorY);
            if (!a.brace) {
                a.bracePart = -1;
                a.braceVein = -1;
                a.braceTick = -1;
                a.braceNX = a.braceNY = a.braceX = a.braceY = a.braceZ = 0;
            }
            // A real supported float can assemble without inventing a ground contact.
            // Recompute from the committed physical rock centers before pickup.
            if (this.water) a.waterborne = +(!a.grounded && supportedByWater(actorWaterState(this, a), a));
            a.poseReady = true;
            a.poseCenterX = a.x;
            a.poseCenterY = a.y;
            actorContacts?.update(a);
        }
        const looseContext = { oldActors, oldCenters, oldGalleryPoses, oldParts, priorAnchor, tickPoses };
        const loose = prepareLooseTick.call(this, looseContext, LOOSE_TICK_API);
        if (!loose) return;
        resolveLooseTickContacts.call(this, loose, looseContext, LOOSE_TICK_API);
        finishLooseTick.call(this, loose, LOOSE_TICK_API);
        finishAuthoredPrelude.call(this, p);
        if (this.phase === 1) this.respawnVeins();
        if (!this.surface && p.x >= 1062) {
            this.surface = true;
            this.event('surface', p.x, p.y, 0, 0);
            this.tryReclaimRelic();
        }
        this.best = Math.max(this.best, p.ids.length);
    }
}

// Internal, frozen references to the existing world geometry and eligibility SSOT.
const LOOSE_TICK_API = Object.freeze({
    BIPED_FIT_PASS,
    Valley,
    attractionRange,
    canAbsorb,
    canAbsorbRock,
    canRepair,
    coreStage,
    d,
    heartPose,
    radius,
    socket,
    actorWaterState,
    arcTOI,
    contactRadius,
    partSize,
});

const ACTOR_INTENT_API = Object.freeze({
    Valley,
    attackRange,
    canAbsorb,
    canAbsorbRock,
    canRoll,
    d,
    radius,
    sacrificeValue,
});

const OWNED_POSE_API = Object.freeze({ partSize, heartPose, socket, d, radius });

const ACTOR_REPAIR_API = Object.freeze({ REPAIR, repairMax, coreStage, dRock, heartPose, canAbsorbMaterial });

const ACTOR_ROOT_MOTION_API = Object.freeze({
    radius,
    heartPose,
    d,
    shortRampProposal,
    stepBodyMotion,
    baseSocket,
    rollClearance,
});
