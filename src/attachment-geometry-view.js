import { attachmentActorContact } from './actor-contact.js';
import { stageSnakeWrap, stageDrySnakeAppend } from './snake-attachment-topology.js';
import { snakeIntake, FORM, legArmorParent, stoneRegion as actualRegion } from './rig.js';
import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { actualLegContactLinks } from './articulated-link-geometry.js';
import {
    recomputeGalleryPlant,
    articulatedReceivingTarget,
    snapshotArticulatedGrowthPose,
    prospectiveArticulatedState,
} from './gallery-articulation.js';
import { appendOwnerId } from './owner-id-table.js';
import {
    actualPieceSize,
    rockOwner,
    rockPoint,
    rockKind,
    rockOffset,
    rockOffsetMagnitude,
    rockSpecial,
    rockLimb,
} from './rock-motion-columns.js';
import { syncBipedSlots, rigMetadata } from './rig.js';

// Synchronous prospective ordinary-biped geometry. Immutable world terrain
// and other actors remain the actual sources; only staged new owner rows are
// shadowed, and no authoritative lane or object is writable through this view.
export class AttachmentGeometryView {
    #rows = new Map();
    #world;
    #authorityOwner;
    #actor;

    constructor(world, owner) {
        this.#world = world;
        this.#authorityOwner = owner;
        this.#actor = { ...owner, ids: owner.ids.slice(), gait: owner.gait ? structuredClone(owner.gait) : owner.gait };
        if (owner.form === FORM.SNAKE) {
            this.#actor.rig = structuredClone(owner.rig);
            this.#actor.snakeWrap = structuredClone(owner.snakeWrap);
        }
    }

    get authorityOwner() {
        return this.#authorityOwner;
    }

    matchesActor(actor) {
        return actor === this.#actor;
    }

    owner(rock) {
        return this.#rows.get(rock.id)?.owner ?? rockOwner(this.#world, rock);
    }

    pieceSize(rock) {
        return this.#rows.get(rock.id)?.pieceSize ?? actualPieceSize(this.#world, rock);
    }

    point(rock) {
        const row = this.#rows.get(rock.id);
        return row ? { ...row.center } : rockPoint(this.#world, rock);
    }

    offset(rock) {
        const row = this.#rows.get(rock.id);
        return row ? row.offset : rockOffset(this.#world, rock);
    }

    offsetMagnitude(rock) {
        const row = this.#rows.get(rock.id);
        return row
            ? row.offset
                ? DetMath.hypot(row.offset.x, row.offset.y, row.offset.z)
                : 0
            : rockOffsetMagnitude(this.#world, rock);
    }

    links(rock, scale) {
        const row = this.#rows.get(rock.id);
        return row
            ? actualLegContactLinks({ ...row, ...row.center }, scale)
            : actualLegContactLinks(rock, scale, this.#world.rockMotion);
    }

    limb(rock) {
        return this.#rows.get(rock.id)?.limb ?? rockLimb(this.#world, rock);
    }

    setPlanted(rock, value) {
        const row = this.#rows.get(rock.id);
        if (!row) throw Error('Missing staged articulated row');
        row.planted = value;
    }

    #stageArticulated(rock, plan, { mass, cost, partSize, stoneRegion, radius }) {
        const a = this.#actor,
            p = plan.p;
        a.repair = Math.max(0, a.repair - cost);
        appendOwnerId(a, rock.id);
        a.mass += mass;
        a.supportKey = null;
        a.clearCount = -1;
        for (const k of ['rig', 'footIds', 'articulatedSlots', 'contactCount', 'supportCount', 'traction', 'rigSpan'])
            a[k] = p[k];
        for (let j = 0; j < a.ids.length; j++) {
            const q = this.#world.rocks[a.ids[j]],
                hit = plan.coords.get(q.id),
                offset = plan.offsets.get(q.id);
            const row = {
                id: q.id,
                serial: q.serial,
                generation: q.generation,
                owner: a.id,
                slot: j,
                pieceSize: partSize(a, q.id, j),
                region: stoneRegion(a, j, rockSpecial(this.#world, q)),
                center: { ...hit },
                offset: offset && DetMath.hypot(offset.x, offset.y, offset.z) > 0.0001 ? { ...offset } : null,
                special: rockSpecial(this.#world, q),
            };
            const geometry = { id: row.id, ...row.center, special: row.special };
            rigMetadata(a, j, geometry);
            for (const k of ['limb', 'planted', 'segment', 'hipX', 'hipY', 'hipZ', 'kneeX', 'kneeY', 'kneeZ'])
                row[k] = geometry[k];
            this.#rows.set(q.id, row);
        }
        recomputeGalleryPlant(this.#world, a, radius, this);
        return structuredClone(this.#rows.get(rock.id));
    }

    reserveArticulated(rock, api) {
        const a = this.#actor,
            w = this.#world;
        if (!api.canRepair(a)) return null;
        const target = articulatedReceivingTarget(w, a, rock, {
            socket: api.socket,
            radius: api.radius,
            materialMass: (k) => api.MASS[k],
        });
        if (!target) return null;
        const prior = snapshotArticulatedGrowthPose(w, a, api.radius, api.heartPose, api.coreRadius, api.scale, this);
        const admitted = w.magneticAdmission(a, rock, target, target, prior, true, this);
        if (!admitted?.galleryPlan || admitted.dryAppendPlan) return null;
        const repairBefore = a.repair;
        const row = this.#stageArticulated(rock, admitted.galleryPlan, {
            mass: api.MASS[rockKind(w, rock)],
            cost: api.REPAIR.cost,
            partSize: api.partSize,
            stoneRegion: api.stoneRegion,
            radius: api.radius,
        });
        return {
            row,
            target: { ...target },
            repairBefore,
            repairAfter: a.repair,
            logical: this.#articulatedLogical(a, rock),
        };
    }
    #articulatedLogical(a, rock) {
        const slot = a.ids.indexOf(rock.id),
            parent = legArmorParent(a, slot);
        const parentId = parent >= 0 ? a.ids[parent] : -1;
        return {
            slot,
            ordinal: a.articulatedSlots?.[rock.id] ?? -1,
            foot: a.footIds?.indexOf(rock.id) ?? -1,
            region: actualRegion(a, slot, false),
            parent: parentId,
            parentSerial: parentId >= 0 ? this.#world.rocks[parentId].serial : -1,
            parentGeneration: parentId >= 0 ? this.#world.rocks[parentId].generation : -1,
        };
    }

    // Advisory only: exact current local receiver from true live rig and
    // projected ordered role/mass, never a retained-body feasibility claim.
    // A newly projected foot would require a new solved joint; do not lend
    // an invented anchor to any continuation after that stage.
    reserveAdvisoryArticulated(rock, api) {
        const a = this.#actor,
            w = this.#world;
        if (!api.canRepair(a)) return null;
        const target = this.nextTarget(api, rock);
        if (!target?.articulatedReceiver || target.role === 'foot') return null;
        const p = prospectiveArticulatedState(w, a, rock, (k) => api.MASS[k]);
        const logical = this.#articulatedLogical(p, rock);
        if (logical.foot >= 0 || (logical.parent >= 0 && !this.#authorityOwner.ids.includes(logical.parent)))
            return null;
        if (logical.parent >= 0) {
            const f = p.rig?.legs?.find((q) => q?.id === logical.parent);
            if (!f?.hip || !f.knee || !f.p) return null;
        }
        const foreign = attachmentActorContact(
            w,
            this.#authorityOwner,
            [{ id: rock.id, start: target, end: target, r0: target.radius, r1: target.radius, fresh: true }],
            { heartPose: api.heartPose, coreRadius: api.coreRadius, partSize: api.partSize },
        );
        if (foreign) return null;
        p.repair = Math.max(0, a.repair - api.REPAIR.cost);
        this.#actor = p;
        return {
            row: { id: rock.id, serial: rock.serial, generation: rock.generation, slot: logical.slot },
            target,
            logical,
            repairBefore: a.repair,
            repairAfter: p.repair,
        };
    }

    nextTarget({ canRepair, socket, radius, MASS }, rock = null) {
        if (!canRepair(this.#actor)) return null;
        const a = this.#actor;
        if (a.form === FORM.BIPED) return socket(a, a.ids.length, false);
        if (!rock) return null;
        if (a.form === FORM.SNAKE) return snakeIntake(this.#world, a, rock, null, this);
        return articulatedReceivingTarget(this.#world, a, rock, { socket, radius, materialMass: (k) => MASS[k] });
    }

    reserveNativeFirst(rock, pickup, priorTickPose, api) {
        const target = this.nextTarget(api);
        if (!target || !samePoint(target, pickup)) return { checked: false, record: null };
        const admitted = this.#world.magneticAdmission(this.#authorityOwner, rock, pickup, pickup, priorTickPose, true);
        return {
            checked: true,
            record:
                admitted && !admitted.galleryPlan && !admitted.dryAppendPlan
                    ? this.#stageRecord(rock, target, api)
                    : null,
        };
    }

    reserveOrdinaryBiped(rock, api) {
        const a = this.#actor,
            target = this.nextTarget(api);
        if (!target) return null;
        const admitted = this.#world.magneticAdmission(a, rock, target, target, null, true, this);
        return admitted && !admitted.galleryPlan && !admitted.dryAppendPlan
            ? this.#stageRecord(rock, target, api)
            : null;
    }

    #stageRecord(rock, target, { MASS, REPAIR, socket, partSize, stoneRegion }) {
        const repairBefore = this.#actor.repair;
        const row = this.#stageOrdinaryBiped(rock, target, {
            mass: MASS[rockKind(this.#world, rock)],
            cost: REPAIR.cost,
            socket,
            partSize,
            stoneRegion,
        });
        return Object.freeze({
            row,
            target: Object.freeze({ ...target }),
            repairBefore,
            repairAfter: this.#actor.repair,
        });
    }

    #stageOrdinaryBiped(rock, hit, { mass, cost, socket, partSize, stoneRegion }) {
        const a = this.#actor;
        const slot = a.ids.length;
        a.repair = Math.max(0, a.repair - cost);
        appendOwnerId(a, rock.id);
        syncBipedSlots(a);
        a.supportKey = null;
        a.clearCount = -1;
        a.mass += mass;
        const target = socket(a, slot, false);
        // The actual contact coordinator retains the physical hit as center
        // even when the new count moves the nominal socket. Same offset rule.
        const row = Object.freeze({
            id: rock.id,
            serial: rock.serial,
            generation: rock.generation,
            owner: a.id,
            slot,
            pieceSize: partSize(a, rock.id, slot),
            region: stoneRegion(a, slot, false),
            center: Object.freeze({ x: hit.x, y: hit.y, z: hit.z }),
            offset: Object.freeze({ x: hit.x - target.x, y: hit.y - target.y, z: hit.z - target.z }),
        });
        a.snakeReflow = true;
        this.#rows.set(rock.id, row);
        return row;
    }
    reserveDrySnake(rock, api, entryWindow = null) {
        const a = this.#actor,
            w = this.#world;
        if (!api.canRepair(a)) return null;
        const target = snakeIntake(w, a, rock, null, this);
        if (!target) return null;
        // This candidate proves only homogeneous dry primary pairs or
        // mature shell pairs. Do not cross a physical topology boundary.
        if (this.#authorityOwner.ids.length < 12 ? !target.dryAppend : !target.wrap) return null;
        if (entryWindow !== null && !w.previewSnakeBatchEntry(a, rock, target, entryWindow, this)) return null;
        const admitted = w.magneticAdmission(a, rock, target, target, null, true, this);
        if (!admitted || admitted.galleryPlan || !!target.dryAppend !== !!admitted.dryAppendPlan) return null;
        const repairBefore = a.repair;
        const row = this.#stageDrySnake(rock, target, target, admitted.dryAppendPlan, {
            mass: api.MASS[rockKind(w, rock)],
            cost: api.REPAIR.cost,
            socket: api.socket,
            partSize: api.partSize,
            stoneRegion: api.stoneRegion,
            d: api.d,
        });
        return { row, target: { ...target }, repairBefore, repairAfter: a.repair };
    }
    #stageDrySnake(rock, hit, pickup, appendPlan, { mass, cost, socket, partSize, stoneRegion, d }) {
        const a = this.#actor,
            slot = a.ids.length;
        a.repair = Math.max(0, a.repair - cost);
        appendOwnerId(a, rock.id);
        stageSnakeWrap(a, rock.id, slot, pickup);
        a.supportKey = null;
        a.clearCount = -1;
        a.mass += mass;
        const nominal = socket(a, slot, false);
        const center = appendPlan?.p ?? hit;
        if (appendPlan) stageDrySnakeAppend(a, appendPlan, d);
        else a.snakeReflow = true;
        const row = {
            id: rock.id,
            serial: rock.serial,
            generation: rock.generation,
            owner: a.id,
            slot,
            pieceSize: partSize(a, rock.id, slot),
            region: stoneRegion(a, slot, false),
            center: { x: center.x, y: center.y, z: center.z },
            offset: appendPlan ? null : { x: hit.x - nominal.x, y: hit.y - nominal.y, z: hit.z - nominal.z },
        };
        this.#rows.set(rock.id, row);
        return structuredClone(row);
    }
}

function samePoint(a, b) {
    return a && b && Object.is(a.x, b.x) && Object.is(a.y, b.y) && Object.is(a.z, b.z);
}
