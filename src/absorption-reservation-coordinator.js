import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { ownerTopologyRevision } from './owner-id-table.js';
import {
    receiverIdentity,
    releaseMagnet,
    rebaseMagnetArrival,
    promoteMagnetArrival,
    predictedArrivalTicks,
} from './magnetic-arrival.js';
import { reservationMayAcquire, rememberMagneticFailure } from './magnetic-reservation.js';
import { FORM } from './rig.js';
import { setRockClaim } from './rock-motion-columns.js';

function samePoint(a, b) {
    return a && b && Object.is(a.x, b.x) && Object.is(a.y, b.y) && Object.is(a.z, b.z);
}
function sameReceiver(a, b) {
    return (
        samePoint(a, b) &&
        sameSnakeReceiver(a, b) &&
        (!a.articulatedReceiver ||
            (b.articulatedReceiver &&
                a.role === b.role &&
                Object.is(a.radius, b.radius) &&
                samePoint(a.nominal, b.nominal)))
    );
}
function sameSnakeReceiver(a, b) {
    if (a.dryAppend || b.dryAppend) return !!a.dryAppend && !!b.dryAppend && a.index === b.index && a.cell === b.cell;
    if (a.wrap || b.wrap)
        return (
            !!a.wrap &&
            !!b.wrap &&
            a.wrap.parent === b.wrap.parent &&
            a.wrap.rank === b.wrap.rank &&
            Object.is(a.wrap.angle, b.wrap.angle)
        );
    return true;
}
function sameSerial(r, reference) {
    return (
        r &&
        reference &&
        r.id === reference.id &&
        r.serial === reference.serial &&
        r.generation === reference.generation
    );
}
function futureKey(w, a, r, pickup, future) {
    const prefix = future.prefix.map((q) => q.id + ':' + q.serial + ':' + q.generation).join(',');
    const logical = future.logical
        ? '|role:' + JSON.stringify([future.prefix.map((q) => q.logical ?? null), future.logical])
        : '';
    return receiverIdentity(a, pickup, r, w.rockMotion) + '|after:' + prefix + ':' + future.slot + logical;
}
function sameLogical(a, b) {
    return (
        !!a &&
        !!b &&
        Object.keys(a).length === Object.keys(b).length &&
        Object.keys(a).every((k) => Object.is(a[k], b[k]))
    );
}
function prefixRow(record) {
    const { id, serial, generation } = record.row;
    return Object.freeze({
        id,
        serial,
        generation,
        cost: record.repairBefore - record.repairAfter,
        revisionDelta: record.target.wrap ? 2 : 1,
        ...(record.logical ? { logical: Object.freeze({ ...record.logical }) } : {}),
    });
}
function nextFuture(a, records, record) {
    return Object.freeze({
        prefix: Object.freeze(records.map(prefixRow)),
        revision: ownerTopologyRevision(a),
        count: a.ids.length,
        slot: record.row.slot,
        requiredRepair: records[0].repairBefore - record.repairAfter,
        ...(record.logical ? { logical: Object.freeze({ ...record.logical }) } : {}),
    });
}
function continuingOrder(leader, q) {
    const f = q.r.magnetArrival?.future;
    return sameSerial(leader.r, f?.prefix[0]) ? f.slot : Infinity;
}

// Deterministic greedy prefix, bounded only by actual repair and physically
// distinct admissible receiver placements. No alternate subset search.
function eligible(w, a, canRepair) {
    return (
        w.growthPreviewAllowed(a) &&
        a.life &&
        canRepair(a) &&
        a.grounded &&
        !a.faultMotion &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        !a.recover &&
        !a.hit &&
        !a.wind &&
        !a.evade
    );
}
function prefixValid(w, a, f, paidCount) {
    const m = w.rockMotion;
    let required = f.requiredRepair;
    for (let i = 0; i < f.prefix.length; i++) {
        const q = f.prefix[i],
            r = w.rocks[q.id];
        if (!sameSerial(r, q) || m.spent[q.id] || m.shot[q.id]) return false;
        if (i < paidCount) {
            if (a.ids[f.count + i] !== q.id || m.owner[q.id] !== a.id || m.slot[q.id] !== f.count + i) return false;
            required -= q.cost;
        } else if (m.owner[q.id] >= 0 || m.claim[q.id] !== a.id) return false;
    }
    return a.repair >= required;
}

// Only the actual already-paid prefix can make a future slot a current
// receiving socket. Intermediate progress cannot authorize a terminal hit.
function futureReceiverStatus(w, a, r, state, pickup, socket, canRepair) {
    const f = state.future;
    if (!f || !eligible(w, a, canRepair)) return 'invalid';
    const paid = a.ids.length - f.count,
        revision = ownerTopologyRevision(a);
    if (
        paid < 0 ||
        paid > f.prefix.length ||
        revision !== f.revision + f.prefix.slice(0, paid).reduce((sum, q) => sum + q.revisionDelta, 0) ||
        !prefixValid(w, a, f, paid)
    )
        return 'invalid';
    if (paid === f.prefix.length)
        return sameReceiver(
            a.form === FORM.BIPED ? socket(a, a.ids.length, false) : w.growthReceivingTarget(a, r),
            pickup,
        )
            ? 'ready'
            : 'invalid';
    if (paid > 0) return 'progress';
    return state.key === futureKey(w, a, r, pickup, f) ? 'waiting' : 'invalid';
}

function pending(w, m) {
    return w.rockMotion.owner[m.r.id] < 0 && m.r.magnetArrival === m.magnetic && m.magnetic.future;
}

export class AbsorptionReservationCoordinator {
    #world;
    #context;
    #admitted = new Map();
    #additionalWork = new Map();

    // Eight extra full articulated stages per tick, allocated round-robin.
    // Ordinary admission and terminal physics are never budgeted.
    #schedule(reservations) {
        const ids = [...reservations]
            .filter(([, list]) => this.#articulated(list[0]?.to))
            .map(([id]) => id)
            .sort((a, b) => a - b);
        if (!ids.length) return;
        for (let j = 0; j < 8; j++) {
            const id = ids[(this.#world.t + j) % ids.length];
            this.#additionalWork.set(id, (this.#additionalWork.get(id) ?? 0) + 1);
        }
    }
    #articulated(a) {
        return a && (a.form === FORM.QUAD || a.form === FORM.SPIDER);
    }
    #extra(a, plan, rock, entryWindow = null) {
        if (this.#articulated(a)) {
            const remaining = this.#additionalWork.get(a.id) ?? 0;
            if (!remaining) return null;
            this.#additionalWork.set(a.id, remaining - 1);
        }
        return plan.reserve(rock, entryWindow);
    }

    constructor(world, context) {
        this.#world = world;
        this.#context = context;
    }

    admit(reservations) {
        const w = this.#world,
            { oldGalleryPoses } = this.#context;
        if (w.phase !== 1) return;
        this.#schedule(reservations);
        for (const [id, list] of reservations) {
            list.sort((a, b) => +b.continuing - +a.continuing || a.distance - b.distance || a.r.id - b.r.id);
            for (const q of list) {
                const continuing = q.continuing && q.r.magnetArrival?.reservation;
                const batch = this.#preview(q, list, oldGalleryPoses.get(id));
                const accepted =
                    continuing ||
                    (batch?.checked
                        ? batch.accepted
                        : w.magneticAdmission(q.to, q.r, q.pickup, q.pickup, oldGalleryPoses.get(id), true));
                if (!accepted) continue;
                this.#admitted.set(id, batch?.followers ? { ...q, followers: batch.followers } : q);
                break;
            }
        }
    }

    reservationFor(owner, rock) {
        const lead = this.#admitted.get(owner.id);
        return lead?.r === rock ? lead : (lead?.followers?.get(rock.id) ?? null);
    }

    contactStatus(motion) {
        const { socket, canRepair } = this.#context;
        return futureReceiverStatus(
            this.#world,
            motion.to,
            motion.r,
            motion.magnetic,
            motion.pickup,
            socket,
            canRepair,
        );
    }

    invalidateContact(motion) {
        setRockClaim(this.#world, motion.r, -1);
    }

    #preview(leader, list, priorTickPose) {
        const w = this.#world;
        const a = leader.to;
        if (list.length < 2 || !w.growthPreviewAllowed(a)) return null;
        if (a.form === FORM.SNAKE && !w.previewSnakeBatchEntry(a, leader.r, leader.pickup, leader.window)) return null;
        if (this.#articulated(a) && leader.continuing) {
            const advisory = this.#advisory(leader, list);
            if (advisory) return advisory;
        }
        const plan = w.createGrowthReservationPlan(a);
        const native = a.form === FORM.BIPED ? plan.reserveNativeFirst(leader.r, leader.pickup, priorTickPose) : null;
        if (native && !native.checked) return null;
        const first = native ? native.record : plan.reserve(leader.r);
        if (!first || !sameReceiver(first.target, leader.pickup))
            return native ? { checked: true, accepted: false, followers: null } : null;
        const followers = this.#followers(leader, list, plan, first);
        return { checked: !!native, accepted: true, followers: followers.size ? followers : null };
    }

    #continuingFuture(a, q, leader) {
        const w = this.#world,
            st = q.r.magnetArrival,
            f = st?.future;
        return (
            f?.logical &&
            st.reservation &&
            st.tick === w.t - 1 &&
            st.owner === a.id &&
            w.rockMotion.claim[q.r.id] === a.id &&
            sameSerial(leader.r, f.prefix[0]) &&
            f.count === a.ids.length &&
            f.revision === ownerTopologyRevision(a) &&
            prefixValid(w, a, f, 0)
        );
    }

    #advisory(leader, list) {
        const w = this.#world,
            a = leader.to;
        const candidates = list
            .filter((q) => q !== leader && this.#continuingFuture(a, q, leader))
            .sort((p, q) => p.r.magnetArrival.future.slot - q.r.magnetArrival.future.slot);
        if (!candidates.length) return null;
        const plan = w.createGrowthReservationPlan(a),
            first = plan.reserveAdvisory(leader.r);
        const records = first ? [first] : [],
            followers = new Map();
        if (first && sameReceiver(first.target, leader.pickup)) {
            for (const q of candidates) {
                const next = this.#advisoryStage(a, q, plan, records);
                if (!next) break;
                records.push(next.record);
                followers.set(q.r.id, next.reservation);
            }
        }
        // Existing authoritative lead survives; unknown/invalid suffix
        // falls out of claims in normal integration. Re-acquisition of the
        // same failed key needs normal physical approach or true role change.
        for (const q of candidates)
            if (!followers.has(q.r.id)) {
                const state = q.r.magnetArrival;
                rememberMagneticFailure(q.r, a.id, state.key, state.target, 'advisory-target-invalid', w.rockMotion);
            }
        return { checked: false, accepted: true, followers: followers.size ? followers : null };
    }

    #advisoryStage(a, q, plan, records) {
        const w = this.#world,
            st = q.r.magnetArrival,
            f = st.future;
        if (f.prefix.length !== records.length || f.slot !== a.ids.length + records.length) return null;
        if (!records.every((r, i) => sameSerial(r.row, f.prefix[i]) && sameLogical(r.logical, f.prefix[i].logical)))
            return null;
        const record = plan.reserveAdvisory(q.r);
        if (
            !record ||
            !sameLogical(record.logical, f.logical) ||
            records.some((r) => samePoint(r.target, record.target))
        )
            return null;
        const pickup = record.target,
            key = futureKey(w, a, q.r, pickup, f);
        if (st.key !== key || !reservationMayAcquire(q.r, a.id, key, pickup, q.window, w.rockMotion)) return null;
        return { record, reservation: { ...q, pickup, key, future: f } };
    }

    #followers(leader, list, plan, first) {
        const { oldActors, heartPose, coreStage } = this.#context;
        const w = this.#world,
            a = leader.to;
        const candidates = list.filter((q) => q !== leader);
        candidates.sort(
            (p, q) =>
                continuingOrder(leader, p) - continuingOrder(leader, q) || p.distance - q.distance || p.r.id - q.r.id,
        );
        const records = [first],
            followers = new Map();
        const old = oldActors[a.id],
            current = heartPose(a),
            anchorDelta = old ? { x: current.x - old.x, y: current.y - old.y, z: current.z - old.z } : null,
            common = { owner: a.id, tick: w.t, f: 13 + coreStage(a) * 0.75, anchorDelta, motion: w.rockMotion };
        let arrival = predictedArrivalTicks(leader.r, leader.pickup, {
            ...common,
            key: leader.key,
            window: leader.window,
        });
        for (const q of candidates) {
            const proposal = this.#nextFollower(a, plan, q, records, common, arrival);
            if (proposal === null) break;
            if (proposal === false) continue;
            followers.set(q.r.id, proposal.reservation);
            records.push(proposal.next);
            arrival = proposal.estimate;
        }
        return followers;
    }

    #nextFollower(a, plan, q, records, common, arrival) {
        const w = this.#world,
            target = plan.nextTarget(q.r);
        if (!target || records.some((record) => samePoint(record.target, target))) return null;
        const dependency = { prefix: records.map(prefixRow), slot: a.ids.length + records.length };
        if (q.r.magnetArrival?.future?.logical) dependency.logical = q.r.magnetArrival.future.logical;
        const keyGuess = futureKey(w, a, q.r, target, dependency);
        const estimate = predictedArrivalTicks(q.r, target, { ...common, key: keyGuess, window: q.window });
        if (a.form !== FORM.SNAKE && (!Number.isFinite(estimate) || estimate < arrival)) return false;
        if (a.form === FORM.SNAKE && target.wrap && !sameReceiver(target, q.pickup)) return false;
        const next = this.#extra(a, plan, q.r, a.form === FORM.SNAKE ? q.window : null);
        if (!next || !sameReceiver(next.target, target)) return null;
        const future = nextFuture(a, records, next),
            pickup = next.target,
            key = futureKey(w, a, q.r, pickup, future);
        if (!reservationMayAcquire(q.r, a.id, key, pickup, q.window, w.rockMotion)) return null;
        return { next, estimate, reservation: { ...q, pickup, key, future } };
    }

    #release(r, a, state, pickup, why) {
        const w = this.#world;
        rememberMagneticFailure(r, a.id, state.key, pickup, why, w.rockMotion);
        releaseMagnet(r, state, w.rockMotion);
        setRockClaim(w, r, -1);
    }
    #finishOne(motion) {
        const w = this.#world,
            { socket, canRepair } = this.#context;
        const { r, to, magnetic, pickup } = motion,
            m = w.rockMotion;
        if (!pending(w, motion)) return;
        if (m.claim[r.id] !== to.id) {
            this.#release(r, to, magnetic, pickup, 'future-prefix-invalid');
            return;
        }
        const status = futureReceiverStatus(w, to, r, magnetic, pickup, socket, canRepair);
        if (status === 'waiting') {
            const window = magnetic.reservation.window;
            if (
                DetMath.hypot(m.x[r.id] - pickup.x, m.y[r.id] - pickup.y) <= window &&
                Math.abs(m.z[r.id] - pickup.z) <= window
            )
                this.#release(r, to, magnetic, pickup, 'future-arrived-before-prefix');
            return;
        }
        if (status === 'ready' && w.magneticAdmission(to, r, pickup, pickup, null, true)) {
            const key = receiverIdentity(to, pickup, r, m);
            if (promoteMagnetArrival(r, magnetic, key)) return;
        }
        this.#release(r, to, magnetic, pickup, 'future-prefix-invalid');
    }

    // One actual prefix payment may shift retained contact centers. Rebase the
    // remaining ordered reservation plan ONCE against that actual committed state.
    // Any first infeasible prefix cancels everything depending on it. No teleport,
    // no terminal authorization and no repair debit occurs in this function.
    #revalidate(a, motions) {
        const w = this.#world,
            plan = w.createGrowthReservationPlan(a),
            records = [];
        let failed = false;
        for (const m of motions) {
            if (!pending(w, m)) continue;
            const next = failed ? null : this.#revalidateStage(a, m, plan, records);
            if (!next) {
                failed = true;
                this.#release(m.r, a, m.magnetic, m.pickup, 'future-prefix-invalid');
                continue;
            }
            records.push(next);
        }
    }

    #revalidateStage(a, m, plan, records) {
        const w = this.#world,
            { socket, canRepair } = this.#context,
            { r, magnetic, pickup } = m;
        const status = futureReceiverStatus(w, a, r, magnetic, pickup, socket, canRepair);
        const expectedSlot = a.ids.length + records.length;
        if (
            w.rockMotion.claim[r.id] !== a.id ||
            (status !== 'ready' && status !== 'progress') ||
            magnetic.future.slot !== expectedSlot
        )
            return null;
        const window = a.form === FORM.SNAKE ? magnetic.reservation.window : null;
        const next = records.length ? this.#extra(a, plan, r, window) : plan.reserve(r, window);
        if (!next || !sameReceiver(next.target, pickup)) return null;
        if (!records.length) {
            promoteMagnetArrival(r, magnetic, receiverIdentity(a, pickup, r, w.rockMotion));
            return next;
        }
        const future = nextFuture(a, records, next),
            key = futureKey(w, a, r, pickup, future);
        return rebaseMagnetArrival(r, magnetic, key, future) ? next : null;
    }

    finish(motions) {
        const w = this.#world,
            { socket, canRepair } = this.#context;
        const groups = new Map();
        for (const m of motions)
            if (m.magnetic?.future && pending(w, m)) {
                const list = groups.get(m.to.id) ?? [];
                list.push(m);
                groups.set(m.to.id, list);
            }
        for (const list of groups.values()) {
            list.sort((a, b) => a.magnetic.future.slot - b.magnetic.future.slot);
            const a = list[0].to;
            if (
                list.some(
                    (m) => futureReceiverStatus(w, a, m.r, m.magnetic, m.pickup, socket, canRepair) === 'progress',
                )
            )
                this.#revalidate(a, list);
            for (const m of list) this.#finishOne(m);
        }
    }
}
