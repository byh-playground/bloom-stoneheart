import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { FORM, snakeSegment } from './rig.js';
import { idSlice } from './owner-id-table.js';
import { rockPoint } from './rock-motion-columns.js';
import { drySnakePreviewEligible } from './snake-attachment-topology.js';

// Owns synchronous native attachment feasibility, not ownership or repair.
// World holds one instance; actual public methods remain the override/trace
// boundaries for ordinary proposals, contacts and diagnostic callers.
export class AttachmentAuthority {
    #world;
    #api;
    constructor(world, api) {
        this.#world = world;
        this.#api = api;
    }
    canAttachSpace(a, r, at, pickup, fitScope, view) {
        const w = this.#world,
            { MASS, d, bodyRadius, pendingSnakeArrival, snakeIntake } = this.#api;
        if (w.phase !== 1) return true;
        if (a.snakeLoss) {
            pickup ??= snakeIntake(w, a, r);
            const next = bodyRadius(a, a.mass + MASS[w.rockMotion.k[r.id]], a.ids.length + 1);
            if (w.veins.some((v) => v.state && a.z < v.height && d(a, v) < v.size + next - 1e-5)) return false;
            return pendingSnakeArrival(w, a, r, pickup, at);
        }
        const receiver = this.#wrapReceiver(a, r, at, pickup);
        if (!receiver) return false;
        const next = bodyRadius(a, a.mass + MASS[w.rockMotion.k[r.id]], a.ids.length + 1);
        const fit = this.#fit(a, r, at, fitScope);
        const context = this.#nearbySolids(a, r, next, fit);
        if (!context) return false;
        if (!context.solids.length && !context.barriers.length) return true;
        if (context.cache?.retained === false) return false;
        const proxy = this.#spaceProxy(a, r, receiver.wrap);
        return this.#validateEnvelope(a, r, at, receiver.pickup, view, fit, context, proxy);
    }

    #wrapReceiver(a, r, at, pickup) {
        const w = this.#world,
            { snakeIntake, snakeFreeRank, partSize, snakeWrapClear, validJointShellArrival } = this.#api;
        let wrap = null;
        if (
            a.form === FORM.SNAKE &&
            a.ids.length >= 12 &&
            a.rig?.segments.length >= 12 &&
            !w.rockMotion.special[r.id]
        ) {
            pickup ??= snakeIntake(w, a, r);
            wrap = pickup?.wrap;
            if (
                !wrap ||
                a.ids.indexOf(wrap.parent) < 0 ||
                a.ids.indexOf(wrap.parent) >= 12 ||
                snakeFreeRank(a, wrap.parent) !== wrap.rank
            )
                return null;
            const proxy = {
                ...a,
                ids: [...a.ids, r.id],
                snakeWrap: { ...a.snakeWrap, [r.id]: wrap },
            };
            const rad = partSize(proxy, r.id, a.ids.length) * 0.48;
            if (!snakeWrapClear(w, pickup, rad) || (at && !snakeWrapClear(w, at, rad))) return null;
            if (
                a.physicalFlat &&
                !a.rig?.authoredPhysical &&
                (!validJointShellArrival(w, a, pickup, pickup) || (at && !validJointShellArrival(w, a, at, pickup)))
            )
                return null;
        }
        return { pickup, wrap };
    }

    #fitEligible(a, r, at, fitScope) {
        const w = this.#world,
            { BIPED_FIT_PASS } = this.#api;
        return (
            !at &&
            fitScope?.[BIPED_FIT_PASS] === w &&
            fitScope.open &&
            a.form === FORM.BIPED &&
            a.ids.length >= 2 &&
            !w.rockMotion.special[r.id] &&
            w.rockMotion.owner[r.id] < 0 &&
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
        );
    }

    #fit(a, r, at, fitScope) {
        if (!this.#fitEligible(a, r, at, fitScope)) return null;
        let fit;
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
        return fit;
    }

    #nearbySolids(a, r, next, fit) {
        const w = this.#world,
            { MASS, d } = this.#api;
        let cache = fit?.byMass.get(a.mass + MASS[w.rockMotion.k[r.id]]) ?? null;
        let solids, barriers;
        if (cache) {
            if (cache.rootBlocked) return null;
            ({ solids, barriers } = cache);
        } else {
            const nearby = w.veins.filter((v) => v.state && d(a, v) < v.size + Math.max(next * 3, a.rigSpan || 0) + 64);
            const rootBlocked = nearby.some((v) => a.z < v.height && d(a, v) < v.size + next - 1e-5);
            if (rootBlocked) {
                if (fit) fit.byMass.set(a.mass + MASS[w.rockMotion.k[r.id]], { rootBlocked: true });
                return null;
            }
            solids = nearby.filter((v) => v.height >= 72);
            barriers =
                a.form === FORM.BIPED
                    ? w.barriers.filter((v) => !v.broken && d(a, v) < v.r + Math.max(next * 3, a.rigSpan || 0) + 64)
                    : [];
            if (fit) {
                cache = { rootBlocked: false, solids, barriers, retained: null };
                fit.byMass.set(a.mass + MASS[w.rockMotion.k[r.id]], cache);
            }
        }
        return { cache, solids, barriers };
    }

    #spaceProxy(a, r, wrap) {
        const w = this.#world,
            { MASS, assignFootTopology } = this.#api;
        const proxy = {
            ...a,
            mass: a.mass + MASS[w.rockMotion.k[r.id]],
            ids: [...a.ids, r.id],
            snakeWrap: wrap ? { ...a.snakeWrap, [r.id]: wrap } : a.snakeWrap,
            footIds: a.footIds?.slice(),
            relicSlot: w.rockMotion.special[r.id] ? a.ids.length : a.relicSlot,
            supportKey: null,
            clearCount: -1,
        };
        if (proxy.form === FORM.BIPED) Object.freeze(proxy.ids);
        assignFootTopology(proxy, r.id, !!w.rockMotion.special[r.id], w.rocks, w.rockMotion);
        return proxy;
    }

    #validateEnvelope(a, r, at, pickup, view, fit, { cache, solids, barriers }, proxy) {
        const { d, partSize } = this.#api;
        const free = (p, rad) =>
            solids.every(
                (v) =>
                    DetMath.hypot(Math.max(0, d(p, v) - v.size), Math.max(0, -p.z, p.z - v.height) / 0.95) >=
                    rad - 1e-5,
            );
        if (cache?.retained !== true && !this.#coreClear(a, proxy, fit, cache, barriers, free)) return false;
        for (let i = cache?.retained === true ? a.ids.length : 0; i < proxy.ids.length; i++) {
            if (fit && i === a.ids.length) cache.retained = true;
            if (!this.#partClear(a, r, at, pickup, view, fit, cache, barriers, proxy, i, free)) return false;
        }
        return !at || free(at, partSize(proxy, r.id, proxy.ids.length - 1) * 0.48);
    }

    #coreClear(a, proxy, fit, cache, barriers, free) {
        const { heartPose, coreRadius, barrierPartSweep } = this.#api;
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
        return true;
    }

    #partTarget(a, r, pickup, proxy, i, center) {
        const w = this.#world,
            { snakeIntake, socket } = this.#api,
            id = proxy.ids[i];
        if (a.form !== 3) return socket(proxy, i, !!w.rockMotion.special[id]);
        if (id !== r.id) return center;
        return pickup ?? snakeIntake(w, a, r) ?? socket(proxy, i, !!w.rockMotion.special[id]);
    }

    #partClear(a, r, at, pickup, view, fit, cache, barriers, proxy, i, free) {
        const w = this.#world,
            { partSize } = this.#api;
        const id = proxy.ids[i],
            rock = w.rocks[id],
            center = view ? view.point(rock) : rockPoint(w, rock);
        const p = this.#partTarget(a, r, pickup, proxy, i, center),
            rad = partSize(proxy, id, i) * 0.48;
        if (!free(p, rad)) {
            if (fit && i < a.ids.length) cache.retained = false;
            return false;
        }
        return (
            !barriers.length || this.#partBarrierClear(a, r, at, view, fit, cache, barriers, i, center, p, rad, rock)
        );
    }

    #partBarrierClear(a, r, at, view, fit, cache, barriers, i, center, p, rad, rock) {
        const w = this.#world,
            { partSize, barrierPartSweep } = this.#api,
            id = rock.id,
            fresh = id === r.id;
        const size = view ? view.pieceSize(rock) : w.rockMotion.pieceSize[rock.id];
        const oldRadius = fresh ? rad : (size > 0 ? size : partSize(a, id, i)) * 0.48;
        if (!fresh && barrierPartSweep(center, center, oldRadius, rad, barriers)) {
            if (fit) cache.retained = false;
            return false;
        }
        if (barrierPartSweep(fresh ? (at ?? center) : center, p, oldRadius, rad, barriers)) {
            if (fit && !fresh) cache.retained = false;
            return false;
        }
        return true;
    }

    attachmentForeignContact(a, r, pickup, galleryPlan, arrival, dryAppendPlan, pendingArrival, view) {
        const w = this.#world,
            { attachmentActorContact, heartPose, coreRadius, partSize } = this.#api;
        const authorityOwner = view ? view.authorityOwner : a;
        if (w.phase !== 1 || !w.actors.some((b) => b !== authorityOwner && b.life)) return null;
        const proxy = this.#foreignProxy(a, r, pickup, galleryPlan);
        const rows = this.#foreignRows(a, r, galleryPlan, arrival, dryAppendPlan, pendingArrival, view, proxy);
        return attachmentActorContact(w, authorityOwner, rows, { heartPose, coreRadius, partSize });
    }

    #foreignProxy(a, r, pickup, galleryPlan) {
        const w = this.#world,
            { MASS, assignFootTopology } = this.#api;
        const slot = a.ids.length,
            proxy = galleryPlan?.p ?? {
                ...a,
                ids: [...a.ids, r.id],
                mass: a.mass + MASS[w.rockMotion.k[r.id]],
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
            assignFootTopology(proxy, r.id, !!w.rockMotion.special[r.id], w.rocks, w.rockMotion);
            if (w.rockMotion.special[r.id]) proxy.relicSlot = slot;
        }
        return proxy;
    }

    #foreignRows(a, r, galleryPlan, arrival, dryAppendPlan, pendingArrival, view, proxy) {
        const { heartPose, coreRadius } = this.#api;
        const rows = [{ id: -1, start: heartPose(a), end: heartPose(proxy), r0: coreRadius(a), r1: coreRadius(proxy) }];
        for (let j = 0; j < proxy.ids.length; j++)
            rows.push(this.#foreignRow(a, r, galleryPlan, arrival, dryAppendPlan, pendingArrival, view, proxy, j));
        return rows;
    }

    #foreignRow(a, r, galleryPlan, arrival, dryAppendPlan, pendingArrival, view, proxy, j) {
        const w = this.#world,
            { partSize, socket } = this.#api;
        const id = proxy.ids[j],
            q = w.rocks[id],
            fresh = id === r.id,
            rad = partSize(proxy, id, j) * 0.48,
            center = view ? view.point(q) : rockPoint(w, q),
            size = view ? view.pieceSize(q) : w.rockMotion.pieceSize[q.id],
            start = fresh ? (arrival ?? center) : center,
            end =
                galleryPlan?.coords.get(id) ??
                (fresh
                    ? (dryAppendPlan?.p ?? pendingArrival ?? socket(proxy, j, !!w.rockMotion.special[q.id]))
                    : center);
        return {
            id,
            start,
            end,
            r0: fresh ? rad : (size > 0 ? size : partSize(a, id, j)) * 0.48,
            r1: rad,
            fresh,
        };
    }

    #admissionEligible(a, r, pickup, preview, view) {
        const w = this.#world,
            { canReceiveStone, canAbsorbMaterial } = this.#api;
        if (
            view &&
            (!preview ||
                !view.matchesActor(a) ||
                (![FORM.BIPED, FORM.QUAD, FORM.SPIDER].includes(a.form) &&
                    (w.rockMotion.special[r.id] || !drySnakePreviewEligible(a, pickup))))
        )
            return false;
        return (
            a.life &&
            !((view ? view.owner(r) : w.rockMotion.owner[r.id]) >= 0) &&
            !w.rockMotion.spent[r.id] &&
            !w.rockMotion.shot[r.id] &&
            canReceiveStone(a) &&
            canAbsorbMaterial(a, w.rockMotion.k[r.id], w.rockMotion.special[r.id])
        );
    }

    magneticAdmission(a, r, hit, pickup, priorTickPose, preview, view) {
        const w = this.#world,
            {
                planDryPrimaryAppend,
                articulatedGrowthZone,
                radius,
                planGalleryAttachment,
                heartPose,
                coreRadius,
                socket,
                scale,
                MASS,
            } = this.#api;
        if (!this.#admissionEligible(a, r, pickup, preview, view)) return null;
        const dryAppendPlan = pickup?.dryAppend ? planDryPrimaryAppend(w, a, r, hit, pickup, view) : null;
        if (pickup?.dryAppend && !dryAppendPlan) return null;
        if (!this.#validReceiverHit(a, hit, pickup)) return null;
        if (!(view ? w.canAttachSpace(a, r, hit, pickup, null, view) : w.canAttachSpace(a, r, hit, pickup)))
            return null;
        const localGrowth = articulatedGrowthZone(w, a, radius),
            galleryPlan = localGrowth
                ? planGalleryAttachment(w, a, r, hit, {
                      heartPose,
                      coreRadius,
                      socket,
                      radius,
                      scale,
                      materialMass: (k) => MASS[k],
                      priorTickPose,
                      view,
                  })
                : null;
        if (localGrowth && !galleryPlan) return null;
        const pendingArrival = a.snakeLoss ? { x: hit.x, y: hit.y, z: hit.z } : null;
        if (preview && this.#foreignDenied(a, r, pickup, galleryPlan, hit, dryAppendPlan, pendingArrival, view))
            return null;
        return { dryAppendPlan, galleryPlan };
    }
    #foreignDenied(a, r, pickup, galleryPlan, hit, dryAppendPlan, pendingArrival, view) {
        const w = this.#world;
        return view
            ? w.attachmentForeignContact(a, r, pickup, galleryPlan, hit, dryAppendPlan, pendingArrival, view)
            : w.attachmentForeignContact(a, r, pickup, galleryPlan, hit, dryAppendPlan, pendingArrival);
    }

    #validReceiverHit(a, hit, pickup) {
        const w = this.#world,
            { validateInsertion, validJointShellArrival } = this.#api;
        if (pickup?.insertion && !pickup?.dryAppend && !validateInsertion(w, a, hit, pickup)) return false;
        return !!(pickup?.pending || !pickup?.wrap || validJointShellArrival(w, a, hit, pickup));
    }
}
