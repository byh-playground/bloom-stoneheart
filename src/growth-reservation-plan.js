import { drySnakePreviewEligible } from './snake-attachment-topology.js';
import { usesDryPrimaryAppend } from './snake-insertion.js';
import { AttachmentGeometryView } from './attachment-geometry-view.js';
import { ownerTopologyRevision } from './owner-id-table.js';
import { nativeRock } from './rock-native-identity.js';
import {
    rockKind,
    rockSpecial,
    rockOwner,
    rockPoint,
    actualPieceSize,
    rockClaim,
    rockShot,
    rockSpent,
} from './rock-motion-columns.js';
import { articulatedGrowthZone } from './gallery-articulation.js';
import { FORM, stoneRegion } from './rig.js';
import { faultAt } from './fault-site.js';
import { waterAt } from './water-physics.js';

// Preview-only scoped reservation batch. No claim, motion or repair is
// written by this class; current native contact remains the only payment.
export class GrowthReservationPlan {
    static canPlan(w, a, radius) {
        return (
            (a.form === FORM.BIPED ||
                ([FORM.QUAD, FORM.SPIDER].includes(a.form) && articulatedGrowthZone(w, a, radius)) ||
                (a.form === FORM.SNAKE &&
                    drySnakePreviewEligible(a, usesDryPrimaryAppend(w, a) ? { dryAppend: true } : { wrap: true }))) &&
            a.life &&
            a.ids.length >= 2 &&
            a.poseReady &&
            a.grounded &&
            !faultAt(w, a.x, a.y, Math.max(radius(a) * 3, a.rigSpan || 0) + 64) &&
            !a.faultMotion &&
            Math.abs(a.z) <= 1e-6 &&
            !a.air &&
            !a.roll &&
            !a.rollAngle &&
            !a.recover &&
            !a.hit &&
            !a.wind &&
            !a.evade
        );
    }

    #view;
    #world;
    #owner;
    #api;
    #records = [];
    #revision;
    #tick;
    #repair;
    #root;
    #retained;
    #rigWitness;
    #sources = [];

    constructor(world, owner, api) {
        this.#world = world;
        this.#owner = owner;
        this.#api = api;
        this.#view = new AttachmentGeometryView(world, owner);
        this.#revision = ownerTopologyRevision(owner);
        this.#tick = world.t;
        this.#repair = owner.repair;
        this.#root = rootWitness(owner);
        this.#rigWitness = owner.form === FORM.BIPED ? null : structuredClone(articulatedWitness(owner));
        this.#retained = Array.from(owner.ids, (id) => rowWitness(world, world.rocks[id]));
    }

    active() {
        const world = this.#world,
            a = this.#owner;
        return (
            world.phase === 1 &&
            world.t === this.#tick &&
            world.actors[a.id] === a &&
            ownerTopologyRevision(a) === this.#revision &&
            a.repair === this.#repair &&
            rootWitness(a).every((v, i) => Object.is(v, this.#root[i])) &&
            (this.#rigWitness === null || sameGeometryValue(articulatedWitness(a), this.#rigWitness)) &&
            a.ids.length === this.#retained.length &&
            this.#retained.every((q, i) => a.ids[i] === q.id && sameRow(world, q)) &&
            this.#sources.every((q) => sameRow(world, q)) &&
            GrowthReservationPlan.canPlan(world, a, this.#api.radius)
        );
    }

    nextTarget(rock = null) {
        return this.#view.nextTarget(this.#api, rock);
    }
    #eligibleRock(rock) {
        const world = this.#world;
        if (!this.active() || !nativeRock(world, rock) || rockSpecial(world, rock)) return false;
        const claim = rockClaim(world, rock);
        if (claim >= 0 && claim !== this.#owner.id) return false;
        const p = rockPoint(world, rock);
        return !waterAt(world, p.x, p.y, p.z);
    }

    #remember(rock, record) {
        if (!record) return null;
        this.#sources.push(rowWitness(this.#world, rock));
        this.#records.push(record);
        return record;
    }

    reserveNativeFirst(rock, pickup, priorTickPose) {
        if (this.#records.length || !this.#eligibleRock(rock)) return { checked: false, record: null };
        const result = this.#view.reserveNativeFirst(rock, pickup, priorTickPose, { ...this.#api, stoneRegion });
        return { checked: result.checked, record: this.#remember(rock, result.record) };
    }

    reserveAdvisory(rock) {
        if (!this.#eligibleRock(rock) || ![FORM.QUAD, FORM.SPIDER].includes(this.#owner.form)) return null;
        const result = this.#view.reserveAdvisoryArticulated(rock, this.#api);
        return this.#remember(rock, result);
    }

    reserve(rock, entryWindow = null) {
        const world = this.#world;
        if (!this.active() || !nativeRock(world, rock) || rockSpecial(world, rock)) return null;
        const claim = rockClaim(world, rock);
        if (claim >= 0 && claim !== this.#owner.id) return null;
        const p = rockPoint(world, rock);
        if (waterAt(world, p.x, p.y, p.z)) return null;
        const record =
            this.#owner.form === FORM.BIPED
                ? this.#view.reserveOrdinaryBiped(rock, { ...this.#api, stoneRegion })
                : this.#owner.form === FORM.SNAKE
                  ? this.#view.reserveDrySnake(rock, { ...this.#api, stoneRegion }, entryWindow)
                  : this.#view.reserveArticulated(rock, { ...this.#api, stoneRegion });
        if (!record) return null;
        this.#sources.push(rowWitness(world, rock));
        this.#records.push(record);
        return structuredClone(record);
    }

    get records() {
        return structuredClone(this.#records);
    }
}

function rootWitness(a) {
    return [
        a.x,
        a.y,
        a.z,
        a.bodyYaw,
        a.yaw,
        a.mass,
        a.bodyX,
        a.bodyY,
        a.faceX,
        a.faceY,
        a.corePower,
        a.gait,
        a.gaitFoot,
        a.gaitPhase,
        a.bipedSlots,
        a.bipedContactHeartHeight,
        a.relicSlot,
    ];
}

function rowWitness(w, r) {
    return {
        id: r.id,
        rock: r,
        serial: r.serial,
        generation: r.generation,
        p: rockPoint(w, r),
        size: actualPieceSize(w, r),
        owner: rockOwner(w, r),
        claim: rockClaim(w, r),
        shot: rockShot(w, r),
        spent: rockSpent(w, r),
        kind: rockKind(w, r),
        special: rockSpecial(w, r),
        geometry: articulatedRowWitness(w, r.id),
    };
}

function sameRow(w, q) {
    const r = w.rocks[q.id];
    if (r !== q.rock || !nativeRock(w, r) || r.serial !== q.serial || r.generation !== q.generation) return false;
    const p = rockPoint(w, r);
    return (
        Object.is(p.x, q.p.x) &&
        Object.is(p.y, q.p.y) &&
        Object.is(p.z, q.p.z) &&
        Object.is(actualPieceSize(w, r), q.size) &&
        rockOwner(w, r) === q.owner &&
        rockClaim(w, r) === q.claim &&
        rockShot(w, r) === q.shot &&
        rockSpent(w, r) === q.spent &&
        rockKind(w, r) === q.kind &&
        rockSpecial(w, r) === q.special &&
        articulatedRowWitness(w, r.id).every((v, i) => Object.is(v, q.geometry[i]))
    );
}

function articulatedWitness(a) {
    return {
        rig: a.rig,
        snakeWrap: a.snakeWrap,
        snakeReflow: a.snakeReflow,
        physicalFlat: a.physicalFlat,
        snakeLoss: a.snakeLoss,
        footIds: a.footIds,
        articulatedSlots: a.articulatedSlots,
        articulatedPending: a.articulatedPending,
        galleryPitch: a.galleryPitch,
        rigSpan: a.rigSpan,
        traction: a.traction,
        contactCount: a.contactCount,
        supportCount: a.supportCount,
    };
}
function sameGeometryValue(a, b) {
    if (Object.is(a, b)) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const ka = Object.keys(a),
        kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && sameGeometryValue(a[k], b[k]));
}
function articulatedRowWitness(w, id) {
    const m = w.rockMotion;
    return [
        m.limb[id],
        m.planted[id],
        m.hipX[id],
        m.hipY[id],
        m.hipZ[id],
        m.kneeX[id],
        m.kneeY[id],
        m.kneeZ[id],
        m.offsetState[id],
        m.offsetX[id],
        m.offsetY[id],
        m.offsetZ[id],
    ];
}
