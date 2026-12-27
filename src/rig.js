import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { countSupportIds, createSupportIds } from './owner-id-table.js';
import { idSlice, idFilter } from './owner-id-table.js';
import {
    rockX,
    rockY,
    rockZ,
    rockPoint,
    rockOwner,
    rockSlot,
    rockSpecial,
    hasRockOffset,
    rockOffsetComponent,
    addRockOffset,
} from './rock-motion-columns.js';
import { createGait as kitCreateGait } from './gamekit/procedural-motion.js';
import { legacyDurationMs } from './time.js';
import { solveTwoBone as kitSolveTwoBone } from './gamekit/kinematics.js';
import { updateSnakeMotion } from './rig-snake-motion.js';
import { updateArticulatedFeet } from './rig-articulated-feet.js';
import { timeTravel } from './time.js';
import { coreRadius as actualCoreRadius, bipedPartDiameter } from './world-display-shared.js';
import { pendingSnakePickup } from './snake-loss-reflow.js';
import { exactNativeTerrainKey, sameNativeValues } from './native-terrain-memo.js';
import {
    authoredFlatSolids,
    flatSphereSweep,
    prepareNativeFlatShellFailureMemo,
    registerNativeFlatShellCallbacks,
} from './authored-flat-transaction.js';
import { tiltPoint, CONTACT_SKIN } from './gallery-articulated-contact.js';
import {
    usesDryPrimaryAppend,
    usesLocalInsertion,
    createInsertionGeometry,
    chooseInsertion,
} from './snake-insertion.js';
import { physicalSnakeContact } from './snake-contact-solver.js';
import { snakeParentSource } from './owned-geometry-access.js';
// Shared articulated locomotion. Foot anchors and spine positions live in the
// simulation, not renderer time. Rock ownership is unchanged.
const hypot = DetMath.hypot,
    clamp = (x, l, h) => Math.max(l, Math.min(h, x));
export const FORM = { BIPED: 0, QUAD: 1, SPIDER: 2, SNAKE: 3 };
export const feetWanted = (a) => (a.form === 1 ? 4 : a.form === 2 ? 8 : 2);
export const footSlots = (a) => (a.form === 3 ? 2 : feetWanted(a));
// The same actual new rock ID receives the same anatomical role in preview,
// authorization and commit. No duplicated growth/foot assignment rules.
export function assignFootTopology(a, id, special, rocks, motion = null) {
    if (a.form !== 1 && a.form !== 2) return;
    a.footIds ??= a.ids instanceof Int32Array ? createSupportIds(feetWanted(a)) : Array(feetWanted(a)).fill(-1);
    const missing = a.footIds.indexOf(-1),
        support = countSupportIds(a.footIds);
    let body = 0;
    if (a.ids instanceof Int32Array) {
        for (const ownedId of a.ids)
            if (!a.footIds.includes(ownedId) && !(motion ? motion.special[ownedId] : rocks[ownedId]?.special)) body++;
    } else
        body = idFilter(
            a.ids,
            (id) => !a.footIds.includes(id) && !(motion ? motion.special[id] : rocks[id]?.special),
        ).length;
    if (missing >= 0 && !special && (support < 2 || body > 1)) a.footIds[missing] = id;
    // A prospective actor is a shallow clone of its real actor. Always create
    // a new assignment map here, so an unpaid preview cannot mutate the owner.
    syncArticulatedSlots(a, true);
}
// The first twelve real IDs anchor the spine; later IDs wrap along it.
const wrapOrder = [0, 1, 11, 6, 3, 8, 2, 10, 5, 9, 4, 7];
export const snakeSegment = (i) => (i < 12 ? i : wrapOrder[(i - 12) % 12]);
// A shell's parent is a real owned primary ID, not its inventory ordinal.
// The fallback is used only when creating the original distributed body.
export function snakeWrapRole(a, i) {
    if (i < 12) return { segment: i, rank: 0 };
    const role = a.snakeWrap?.[a.ids[i]],
        segment = role ? a.ids.indexOf(role.parent) : -1;
    return segment >= 0 && segment < 12
        ? { segment, rank: role.rank }
        : { segment: snakeSegment(i), rank: Math.floor((i - 12) / 12) };
}
export const snakeSegmentFor = (a, i) => snakeWrapRole(a, i).segment;
export function snakeFreeRank(a, parent) {
    const used = new Set();
    for (let j = 12; j < a.ids.length; j++) {
        const role = snakeWrapRole(a, j);
        if (a.ids[role.segment] === parent) used.add(role.rank);
    }
    let rank = 0;
    while (used.has(rank)) rank++;
    return rank;
}
// Only external geometry is solid here; plates that make up one mineral
// body intentionally overlap inside their own shell. Finite cylinder top
// and bottom match the actual world contact envelope.
export function snakeWrapClear(w, p, rad) {
    if (p.x - rad < 32 || p.x + rad > w.width - 32 || p.y - rad < 24 || p.y + rad > w.height - 24) return false;
    if (p.x < 1060 && Math.abs(p.y - 1200) + rad > w.tunnel(p.x)) return false;
    const floor = w.groundSupportAt?.(p.x, p.y, p.z - rad + 0.03);
    if (floor && p.z < floor.z + rad - 0.08) return false;
    const clear = (v, base, top, size) =>
        hypot(Math.max(0, hypot(p.x - v.x, p.y - v.y) - size), Math.max(0, base - p.z, p.z - top) / 0.95) >= rad - 0.08;
    return (
        w.veins.every((v) => !v.state || clear(v, v.base ?? 0, v.height, v.size)) &&
        w.barriers.every((v) => v.broken || clear(v, 0, v.r * (v.kind ? 0.52 : 0.68) + 4, v.r))
    );
}

const pos = (a, side, fore, z) =>
    tiltPoint(a, {
        x: a.x + side * a.bodyY + fore * a.bodyX,
        y: a.y - side * a.bodyX + fore * a.bodyY,
        z: a.z + z,
    });
// Actual committed quad upper body pose; every upper socket and heart uses this
// same translation. Feet remain at their actual support anchors. The candidate
// is subject to the existing complete sphere/link/actor contact transaction.
export function quadBodyLoad(a, p) {
    const q = a.form === 1 ? a.rig?.quadLoad : null;
    return q ? { x: p.x + q.x, y: p.y + q.y, z: p.z + q.z } : p;
}
const bodyPos = (a, side, fore, z) => quadBodyLoad(a, pos(a, side, fore, z));
// Wind releases on real forward payload velocity once reference timer <=5.
// The pose at wind=6 is therefore the final visible loaded stroke, not
// halfway through a twelve-unit timer. Keep attack authority unchanged.
export function quadKickPhase(wind) {
    const t = clamp((12 - wind) / 7.5, 0, 1),
        ease = (u) => u * u * (3 - 2 * u),
        pull = t < 0.4 ? -ease(t / 0.4) : -1 + 2 * ease((t - 0.4) / 0.6),
        lift = t < 0.4 ? ease(t / 0.4) : 1 - 0.65 * ease((t - 0.4) / 0.6),
        load = t < 0.4 ? ease(t / 0.4) : 1 - 0.45 * ease((t - 0.4) / 0.6);
    return { t, pull, lift, load };
}
const targetArtScale = (n) => 0.78 + Math.sqrt(n) * 0.17;
const targetMaturity = (n) => clamp((n - 2) / 8, 0, 1);
const targetFore = (n) => Math.min(1, n / 5);
export function articulatedGeometryScale(a, n = a.ids.length) {
    return (a.form === 1 || a.form === 2) && n === a.ids.length && Number.isFinite(a.rig?.artContactScale)
        ? a.rig.artContactScale
        : targetArtScale(n);
}
export function articulatedForeFactor(a) {
    return (a.form === 1 || a.form === 2) && Number.isFinite(a.rig?.artContactFore)
        ? a.rig.artContactFore
        : targetFore(a.ids.length);
}
export function pendingArticulatedScale(a) {
    return (a.form === 1 || a.form === 2) && Number.isFinite(a.rig?.artContactScale);
}
export function holdArticulatedScale(a) {
    if ((a.form !== 1 && a.form !== 2) || !a.rig || pendingArticulatedScale(a)) return;
    a.rig.artContactScale = targetArtScale(a.ids.length);
    a.rig.artContactMaturity = targetMaturity(a.ids.length);
    a.rig.artContactFore = targetFore(a.ids.length);
}
export function clearArticulatedScale(a) {
    if (!a.rig) return;
    delete a.rig.artContactScale;
    delete a.rig.artContactMaturity;
    delete a.rig.artContactFore;
}
// Pure prospective rig clone only. Actual shape scale is committed by the
// whole-pose caller after true sphere/capsule and anatomical length checks.
export function trialArticulatedScale(a, fraction = 1) {
    if (!pendingArticulatedScale(a)) return;
    if (fraction >= 1) {
        clearArticulatedScale(a);
        return;
    }
    const g = a.rig,
        n = a.ids.length;
    g.artContactScale += (targetArtScale(n) - g.artContactScale) * fraction;
    g.artContactMaturity += (targetMaturity(n) - g.artContactMaturity) * fraction;
    g.artContactFore += (targetFore(n) - g.artContactFore) * fraction;
}
const sz = (a) => articulatedGeometryScale(a);
// Committed articulated contact scale is shared by sockets and geometry;
// growth moves to the requested scale only through an accepted chain solve.
export const snakeContactScale = (a) => a.rig?.contactScale ?? sz(a);
// A newly assembled two-stone spider has a compact, low pair of legs, not
// the full eight-leg silhouette. Grow the same physical skeleton with its mass.
const spiderMaturity = (a) =>
    a.form === 2 && Number.isFinite(a.rig?.artContactMaturity)
        ? a.rig.artContactMaturity
        : targetMaturity(a.ids.length);
export const legLength = (a) => (a.form === 2 ? 13 + 6 * spiderMaturity(a) : 20) * sz(a);
export const rigHeight = (a) =>
    a.form === 3 ? 10 * snakeContactScale(a) : (a.form === 2 ? 16 + 8 * spiderMaturity(a) : 34) * sz(a);
// One authoritative local core location for the existing forward-centred
// articulated body. Head coverage is real paid stone geometry, not a painted
// bridge; the persistent core centre remains mathematically unchanged.
export function articulatedCoreLocal(a) {
    return {
        fore: articulatedForeFactor(a) * (a.form === 1 ? 32 : 27) * articulatedGeometryScale(a),
        height: rigHeight(a),
    };
}
export function articulatedCorePose(a) {
    const h = articulatedCoreLocal(a);
    return quadBodyLoad(a, tiltPoint(a, { x: a.x + a.bodyX * h.fore, y: a.y + a.bodyY * h.fore, z: a.z + h.height }));
}

export const REGION = {
    FOOT: 0,
    PELVIS: 1,
    CHEST: 2,
    SHOULDER: 3,
    UPPER_ARM: 4,
    FOREARM: 5,
    THIGH: 6,
    SHIN: 7,
    NECK: 8,
    HEAD: 9,
    ABDOMEN: 10,
    FLANK: 11,
    SPINE: 12,
};
const bipedRoles = [
    0, 0, 1, 2, 3, 3, 4, 4, 8, 9, 7, 7, 5, 5, 6, 6, 2, 2, 1, 1, 5, 5, 6, 6, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 7, 7, 6, 6, 5,
    5, 12, 12,
];
const cycle = bipedRoles.slice(2),
    roleCounts = new Map(),
    roleRanks = [];
for (let j = 0; j < cycle.length; j++) {
    const key = cycle[j] * 2 + (j % 2);
    roleRanks.push(roleCounts.get(key) || 0);
    roleCounts.set(key, (roleCounts.get(key) || 0) + 1);
}
const compactBodyOrdinal = (a, i) => {
    let count = 0;
    for (const id of a.footIds || []) {
        const j = id >= 0 ? a.ids.indexOf(id) : -1;
        if (j >= 0 && j < i) count++;
    }
    return Math.max(0, i - count);
};
function firstFreeOrdinal(slots, pending) {
    const used = new Set(Object.values(slots));
    if (pending) for (const q of Object.values(pending)) used.add(q.targetOrdinal);
    let i = 0;
    while (used.has(i)) i++;
    return i;
}
// Anatomical ordinals belong to real retained IDs, not inventory indices.
// A body slot lost to a hit/shot is vacant and can be reused by a later
// actual acquisition. Existing compact-order states migrate exactly once.
export function syncArticulatedSlots(a, copy = false) {
    if (a.form !== 1 && a.form !== 2) return;
    const body = idFilter(a.ids, (id) => !a.footIds?.includes(id));
    const prior = a.articulatedSlots;
    if (!copy && prior && Object.keys(prior).length === body.length && body.every((id) => Number.isInteger(prior[id])))
        return prior;
    const slots = {};
    if (prior) for (const id of body) if (Number.isInteger(prior[id]) && prior[id] >= 0) slots[id] = prior[id];
    for (const id of body)
        if (!Object.hasOwn(slots, id)) {
            const i = a.ids.indexOf(id),
                ordinal = compactBodyOrdinal(a, i);
            // Initial migration has identical ordinals; later growth uses first
            // vacant stable slot rather than moving all the surviving anatomy.
            slots[id] = prior ? firstFreeOrdinal(slots, a.articulatedPending) : ordinal;
        }
    a.articulatedSlots = slots;
    return slots;
}
export function releaseArticulatedSlot(a, id) {
    if (a.articulatedSlots) delete a.articulatedSlots[id];
    if (a.articulatedPending) {
        delete a.articulatedPending[id];
        if (!Object.keys(a.articulatedPending).length) delete a.articulatedPending;
    }
    if (!a.ids.length) {
        delete a.articulatedSlots;
        delete a.articulatedPending;
    }
}
export function bodyOrdinal(a, i) {
    if (a.articulatedSlots) {
        const id = a.ids[i],
            ordinal = a.articulatedSlots[id];
        if (Number.isInteger(ordinal)) return ordinal;
        if (i >= a.ids.length || !a.footIds?.includes(id))
            return firstFreeOrdinal(a.articulatedSlots, a.articulatedPending);
    }
    return compactBodyOrdinal(a, i);
}
// Early actual non-foot ordinals build the chest connection, neck and
// stone brow/cheek pair before adding the recurring limb armour. All prior
// role frequencies survive; the two additional HEAD slots are real paid IDs.
const quadRoles = [2, 8, 9, 1, 12, 9, 2, 1, 6, 7, 6, 7, 6, 7, 6, 7, 2, 1, 8, 11, 12, 11],
    // Real paid body stones give the arthropod a central chest/abdomen first,
    // followed by symmetric leg segments instead of seven piled torso slots.
    // Actual stable ordinals, collision radii, sockets, dependent armor and
    // prospective paid geometry all consume this one recurring role schedule.
    spiderRoles = [2, 9, 10, 9, 2, 6, 6, 10, 6, 6, 7, 7, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 10, 2, 10, 2, 10, 10];
const spiderArmorOrder = { 6: [0, 1, 6, 7, 2, 3, 4, 5], 7: [2, 3, 4, 5, 0, 1, 6, 7] };
export function articulatedSlotRole(a, ordinal) {
    const roles = a.form === 1 ? quadRoles : spiderRoles;
    return roles[ordinal % roles.length];
}
// Stable ordinal ranks, not the mutable inventory index. Natural paired brow
// then jaw plates accrete around the existing real core. Repeated cycles grow
// outward; a lost plate leaves its genuine vacant slot until a paid refill.
export function articulatedHeadLocal(a, ordinal) {
    const roles = a.form === 1 ? quadRoles : spiderRoles;
    const rank =
        Math.floor(ordinal / roles.length) * roles.filter((r) => r === REGION.HEAD).length +
        roles.slice(0, ordinal % roles.length).filter((r) => r === REGION.HEAD).length;
    const pair = Math.floor(rank / 2),
        jaw = pair % 2 === 1,
        layer = Math.floor(pair / 2),
        spread = Math.sqrt(layer) * 2.4,
        side = rank % 2 === 0 ? -1 : 1,
        k = articulatedGeometryScale(a),
        h = articulatedCoreLocal(a),
        quad = a.form === FORM.QUAD;
    return {
        side: side * ((quad ? 8.1 : 8.5) + spread) * k,
        fore: h.fore + ((jaw ? 0.8 : -3.2) - spread * 0.35) * k,
        z: h.height + (jaw ? -4.9 - spread * 0.35 : (quad ? 4.8 : 3.7) + spread * 0.7) * k,
    };
}
export function legArmorParent(a, i) {
    if (a.footIds?.includes(a.ids[i]) || a.articulatedPending?.[a.ids[i]]) return -1;
    let roles = a.form === 1 ? quadRoles : spiderRoles,
        j = bodyOrdinal(a, i),
        role = roles[j % roles.length];
    if (role !== 6 && role !== 7) return -1;
    let rank =
            Math.floor(j / roles.length) * roles.filter((r) => r === role).length +
            roles.slice(0, j % roles.length).filter((r) => r === role).length,
        limb = a.form === 2 ? spiderArmorOrder[role][rank % feetWanted(a)] : rank % feetWanted(a),
        id = a.footIds?.[limb];
    return id >= 0 ? a.ids.indexOf(id) : -1;
}
// Real non-foot socket ordinals survive removal of other paid stones.
// Feet retain the existing first-two-IDs support convention; a newly
// promoted physical foot vacates its old body ordinal. Actual new
// arrivals refill the lowest vacant body slot, no phantom role occupied.
export function syncBipedSlots(a) {
    if (a.form !== FORM.BIPED) return;
    const ids = idSlice(a.ids, 2),
        prior = a.bipedSlots,
        slots = {};
    if (prior) for (const id of ids) if (Number.isInteger(prior[id]) && prior[id] >= 2) slots[id] = prior[id];
    for (const id of ids)
        if (!Object.hasOwn(slots, id)) {
            let j = 2;
            while (Object.values(slots).includes(j)) j++;
            slots[id] = j;
        }
    if (ids.length) a.bipedSlots = Object.freeze(slots);
    else delete a.bipedSlots;
}
const bipedVacancyMemo = new WeakMap();
function bipedOrdinal(a, i) {
    if (i < 2) return i;
    const prior = a.bipedSlots;
    if (!prior) return i;
    const id = a.ids[i];
    if (Number.isInteger(prior[id])) return prior[id];
    const immutable = Object.isFrozen(prior);
    let j = immutable ? bipedVacancyMemo.get(prior) : undefined;
    if (j === undefined) {
        const used = new Set(Object.values(prior));
        j = 2;
        while (used.has(j)) j++;
        if (immutable) bipedVacancyMemo.set(prior, j);
    }
    return j;
}
function bipedRank(ordinal, role) {
    const ix = (ordinal - 2) % cycle.length;
    return (
        Math.floor((ordinal - 2) / cycle.length) * (roleCounts.get(role * 2 + (ordinal % 2)) || 0) +
        (roleRanks[ix] || 0)
    );
}
const bipedRoleCountMemo = new WeakMap();
function bipedActualRoleCount(a, role, side) {
    const map = a.bipedSlots,
        n = a.ids.length,
        ids = a.ids;
    // A prospective paid candidate has a new immutable ids array but often
    // the old committed map (one missing ordinal). Cache counts per actual
    // candidate object, with both identity dependencies and exact count.
    // Actual ownership mutations replace the slot map via syncBipedSlots.
    const immutable = !!map && Object.isFrozen(map),
        idsFrozen = Object.isFrozen(ids);
    let cached = immutable ? bipedRoleCountMemo.get(a) : null,
        m =
            cached?.map === map &&
            cached?.ids === ids &&
            cached?.n === n &&
            (idsFrozen || cached.idsValues.every((id, j) => id === ids[j]))
                ? cached.counts
                : null;
    if (!m) {
        m = new Map();
        for (let j = 2; j < n; j++) {
            const ordinal = bipedOrdinal(a, j),
                r = bipedRoles[2 + ((ordinal - 2) % cycle.length)],
                key = r * 2 + (ordinal % 2);
            m.set(key, (m.get(key) || 0) + 1);
        }
        if (immutable) bipedRoleCountMemo.set(a, { map, ids, n, counts: m, idsValues: idsFrozen ? null : ids.slice() });
    }
    return m.get(role * 2 + side) || 0;
}
export function stoneRegion(a, i, special = false) {
    if (special) return REGION.FLANK;
    if (!a.form) return i < 2 ? REGION.FOOT : bipedRoles[2 + ((bipedOrdinal(a, i) - 2) % (bipedRoles.length - 2))];
    if (a.form === 3)
        return snakeSegmentFor(a, i) === 0 ? REGION.HEAD : snakeSegmentFor(a, i) === 1 ? REGION.NECK : REGION.SPINE;
    const li = a.footIds?.indexOf(a.ids[i]) ?? i;
    if (li >= 0 && li < feetWanted(a)) return REGION.FOOT;
    const j = bodyOrdinal(a, i);
    return a.form === 1 ? quadRoles[j % quadRoles.length] : spiderRoles[j % spiderRoles.length];
}
const bipedParentMemo = new WeakMap();
export function bipedParent(a, i) {
    if (!a.bipedSlots || !Object.isFrozen(a.bipedSlots)) return computeBipedParent(a, i);
    let m = bipedParentMemo.get(a);
    if (
        !m ||
        m.slots !== a.bipedSlots ||
        m.ids !== a.ids ||
        m.n !== a.ids.length ||
        !m.idsValues.every((id, j) => id === a.ids[j])
    ) {
        m = {
            slots: a.bipedSlots,
            ids: a.ids,
            n: a.ids.length,
            idsValues: idSlice(a.ids),
            parents: Array.from({ length: a.ids.length }, (_, j) => computeBipedParent(a, j)),
        };
        bipedParentMemo.set(a, m);
    }
    return m.parents[i] ?? -1;
}
function computeBipedParent(a, i) {
    if (i < 2) return -1;
    const role = stoneRegion(a, i),
        ordinal = bipedOrdinal(a, i),
        rank = bipedRank(ordinal, role),
        same = (want, r) =>
            a.ids.findIndex(
                (id, j) =>
                    j >= 2 &&
                    j !== i &&
                    stoneRegion(a, j) === want &&
                    bipedOrdinal(a, j) % 2 === ordinal % 2 &&
                    bipedRank(bipedOrdinal(a, j), want) === r,
            );
    // At mature scale the same-side paid upper-arm rank1 is the distal
    // real bridge. Extra gauntlet stones attach to the actual first hand.
    // Prefer true serial anchors; no fictional beam spans an empty joint.
    if (bipedMature(a.ids.length) > 0.01) {
        let j = -1;
        if (role === REGION.UPPER_ARM && rank > 0) j = same(role, 0);
        if (role === REGION.FOREARM) j = rank > 0 ? same(role, 0) : same(REGION.UPPER_ARM, 1);
        if (j >= 0) return j;
    }
    const want =
        role === REGION.SHOULDER
            ? REGION.CHEST
            : role === REGION.UPPER_ARM
              ? REGION.SHOULDER
              : role === REGION.FOREARM
                ? REGION.UPPER_ARM
                : role === REGION.THIGH
                  ? REGION.PELVIS
                  : role === REGION.SHIN
                    ? REGION.THIGH
                    : role === REGION.CHEST
                      ? REGION.PELVIS
                      : role === REGION.HEAD
                        ? REGION.NECK
                        : role === REGION.NECK
                          ? REGION.CHEST
                          : role === REGION.SPINE
                            ? REGION.CHEST
                            : -1;
    if (want < 0) return -1;
    let fallback = -1;
    for (let j = 2; j < a.ids.length; j++) {
        if (j === i || stoneRegion(a, j) !== want) continue;
        fallback = j;
        if (bipedOrdinal(a, j) % 2 === bipedOrdinal(a, i) % 2) return j;
    }
    return fallback >= 0 ? fallback : Math.min(a.ids.length - 1, 2) === i ? -1 : Math.min(a.ids.length - 1, 2);
}
// Compact forward-leaning body: the persistent actual heart rests within
// the shoulder/chest mass rather than a tall unsupported neck stalk.
// A held elevation remains authoritative after damage; bare/short body
// always supports the same real core radius.
const bipedMature = (n) => {
    const t = clamp((n - 20) / 24, 0, 1);
    return t * t * (3 - 2 * t);
};
export const bipedHeartHeight = (a) =>
    a.ids.length && Number.isFinite(a.bipedContactHeartHeight)
        ? a.bipedContactHeartHeight
        : Math.max(
              actualCoreRadius(a),
              (11 +
                  Math.min(1, a.ids.length / 7) * 19 +
                  Math.max(0, Math.min(1, (a.ids.length - 4) / 9)) * 6 +
                  4 * bipedMature(a.ids.length)) *
                  sz(a),
          );
// Same actual hip and foot endpoint is used by all real leg sockets,
// metadata and the GameFeel-style root reach transaction.
const bipedLegMemo = new WeakMap();
export function bipedLegGeometry(a, i, foot) {
    const k = sz(a),
        adult = bipedMature(a.ids.length),
        side = i === 0 ? -1 : 1,
        hip = pos(a, side * 7 * k, 0, (21 + 5 * adult) * k),
        L = 17 * k;
    const key = [hip.x, hip.y, hip.z, foot.x, foot.y, foot.z, L, side, a.bodyX, a.bodyY];
    let cache = bipedLegMemo.get(a);
    if (!cache) {
        cache = [];
        bipedLegMemo.set(a, cache);
    }
    const old = cache[i];
    if (old && key.every((v, j) => Object.is(v, old.key[j]))) return old.result;
    const knee = twoBone(hip, foot, L, L, side, a.bodyX, a.bodyY, 1),
        result = knee ? Object.freeze({ hip: Object.freeze(hip), knee: Object.freeze(knee), L }) : null;
    cache[i] = { key, result };
    return result;
}
function bipedReachRows(a, rows) {
    if (!rows.length) return true;
    const k = sz(a),
        maxReach = 34 * k,
        adult = bipedMature(a.ids.length);
    // GameKit's lab canMove treats each endpoint as y=0. Map each real
    // current/landing endpoint to its own local support plane so the same
    // 3D relative reach comparison is valid on slopes and during lift.
    // We never call flat-only step(), which would overwrite actual terrain Z.
    const feet = rows.map(({ i, p }, j) => ({
        team: j % 2,
        p: { x: p.x, y: 0, z: p.y },
        hip: pos(a, (i === 0 ? -7 : 7) * k, 0, (21 + 5 * adult) * k),
        z: p.z,
    }));
    const root = (f) => ({ x: f.hip.x, y: f.hip.z - f.z, z: f.hip.y });
    return kitCreateGait(feet, {
        periodMs: legacyDurationMs(5),
        lift: 6 * k,
        threshold: 9 * k,
        maxReach,
        stepReach: maxReach,
        root,
        home: (f) => f.p,
    }).canMove(root);
}
export function bipedFootReach(a, i, p) {
    return bipedReachRows(a, [{ i, p }]);
}
export function bipedGaitReach(a, g = a.gait) {
    if (a.form !== FORM.BIPED || a.ids.length < 2 || !g || a.air || a.roll || a.rollAngle || a.recover || a.hit)
        return true;
    const rows = [];
    for (let i = 0; i < 2; i++) {
        const f = g.feet?.[i];
        if (!f || f.id !== a.ids[i]) continue;
        rows.push({ i, p: f.pos });
        if (g.swing?.i === i) rows.push({ i, p: g.swing.end });
    }
    return bipedReachRows(a, rows);
}
export function bipedRestArm(maturity, adult = 0) {
    const shoulder = { side: 12 + 5 * maturity, fore: 2 * maturity, z: 20 + 10 * maturity + 4 * adult };
    // Existing hand/throw endpoint is deliberately preserved.
    const forearm = {
        side: 21 + 6 * maturity - 6 * adult,
        fore: 12 * maturity - 4 * adult,
        z: 15 + 8 * maturity - 10 * adult,
    };
    const upper = {
        side: (shoulder.side + forearm.side) * 0.5,
        fore: (shoulder.fore + forearm.fore) * 0.5,
        z: (shoulder.z + forearm.z) * 0.5,
    };
    return { shoulder, upper, forearm };
}
// A real HEAD stone follows the existing actual bounded face yaw rather
// than the independently moving body axis. Its local protrusion is
// constrained by the actual persistent core and actual owned head radii.
// No painter override, head always remains an ordinary physical socket.
function bipedFacePos(a, side, fore, z) {
    const fx = a.faceX ?? a.bodyX,
        fy = a.faceY ?? a.bodyY;
    return tiltPoint(a, { x: a.x + side * fy + fore * fx, y: a.y - side * fx + fore * fy, z: a.z + z });
}
function bipedHeadReach(a, n, k, maturity, side = 0, dz = -1.5 * k) {
    const core = actualCoreRadius(a),
        head = bipedPartDiameter(9, n) * 0.48;
    // Deliberate small physical overlap at the actual mineral joint.
    const contact = core + head - Math.min(core, head) * 0.15;
    return Math.max(0, Math.min(9 * maturity * k, Math.sqrt(Math.max(0, contact * contact - dz * dz - side * side))));
}
export function bipedAnatomy(a, i) {
    const n = a.ids.length,
        k = sz(a),
        role = stoneRegion(a, i),
        ordinal = bipedOrdinal(a, i),
        side = ordinal % 2 ? 1 : -1;
    const rank = bipedRank(ordinal, role);
    // Same anatomical region has repeatable, bounded cell packing. Sector angle
    // and shell rank are derived from role-local count, never world random.
    const sector = rank * 2.3999632297;
    let spread = rank ? Math.sqrt(rank) * 3.8 : 0;
    // Part centers follow the actual skeletal axes; extra elements reinforce the
    // same anatomical region, rather than growing independent random lumps.
    const maturity = clamp((n - 2) / 12, 0.1, 1),
        adult = bipedMature(n);
    let sx, fy, z;
    const heartLocal = bipedHeartHeight(a) / k;
    switch (role) {
        case 1:
            sx = ordinal === 2 ? 0 : side * 7;
            fy = -2;
            z = 12 + 5 * maturity + 4 * adult;
            break;
        case 2: {
            // The first actual chest has a central seat. Later real chest
            // stones fill paired rear/forward cells rather than hovering in
            // a vertical or coincident stack. Rank remains existing actual
            // ordinal packing; no synthesized plates or new owned IDs.
            if (ordinal === 3) {
                sx = 0;
                fy = 3 * maturity;
                z = Math.max(20 + 7 * maturity, heartLocal - 9);
                spread = 0;
            } else {
                const sideRank = Math.max(0, rank - (side > 0 ? 1 : 0));
                const front = sideRank % 2 === 1;
                sx = side * (front ? 8 : 9) * maturity;
                fy = (front ? 7 : -4) * maturity;
                z = Math.max(front ? 20 + 5 * maturity : 22 + 6 * maturity, heartLocal - (front ? 11 : 8));
                if (sideRank < 2) spread = 0;
                else spread = Math.sqrt(sideRank - 1) * 3.8;
            }
            break;
        }
        case 3: {
            const q = bipedRestArm(maturity, adult).shoulder;
            sx = side * q.side;
            fy = q.fore;
            z = q.z;
            break;
        }
        case 4: {
            const { shoulder, upper, forearm } = bipedRestArm(maturity, adult),
                along = rank === 0 ? 0.33 : rank === 1 ? 0.67 : 0.48 + 0.1 * DetMath.sin(rank * 1.7);
            const u = 0.5 + (along - 0.5) * adult;
            sx = side * (shoulder.side + (forearm.side - shoulder.side) * u);
            fy = shoulder.fore + (forearm.fore - shoulder.fore) * u;
            z = shoulder.z + (forearm.z - shoulder.z) * u;
            if (rank > 1) {
                sx += adult * side * 1.5 * DetMath.cos(sector);
                fy += adult * 1.5 * DetMath.sin(sector);
            }
            spread *= 1 - adult;
            break;
        }
        case 5: {
            const q = bipedRestArm(maturity, adult).forearm;
            sx = side * q.side;
            fy = q.fore;
            z = q.z;
            // A later actual forearm stone reinforces the wrist toward the
            // body and outward, not a new reach or fictitious attached fist.
            if (rank === 1) {
                sx += side * 2.8 * maturity * (1 - adult);
                fy -= 3.5 * maturity;
                z -= 2 * maturity * (1 - adult);
                spread = 0;
            }
            // Existing real rank layers fill the lower arm/knuckles vertically
            // instead of extending the widest horizontal shoulder fan.
            if (adult && rank > 0) {
                const layer = Math.floor((rank - 1) / 3),
                    cell = (rank - 1) % 3;
                sx += adult * side * (cell === 0 ? 2.2 : cell === 1 ? -1.7 : 0.6);
                fy += adult * (cell === 0 ? 0 : cell === 1 ? 3.6 : -3.6);
                z += adult * (cell === 0 ? 2.0 : cell === 1 ? 4.4 : 6.5) + adult * layer * 2.7;
                spread *= 1 - adult;
            }
            break;
        }
        case 6:
            sx = side * 8;
            fy = -1;
            z = 15 + 4 * adult;
            fy += 3 * adult;
            break;
        case 7:
            sx = side * 10;
            fy = 0;
            z = 10 + 2 * adult;
            fy += 2 * adult;
            break;
        case 11:
            sx = side * 12;
            fy = 0;
            z = 28;
            break;
        case 12:
            sx = side * 4;
            fy = -6;
            z = 28;
            break;
        case 8: {
            const fore = bipedHeadReach(a, n, k, maturity) * 0.35;
            return bipedFacePos(
                a,
                DetMath.cos(sector) * spread,
                fore + DetMath.sin(sector) * spread,
                (heartLocal - 7) * k + (rank ? DetMath.sin(rank * 1.7) * spread * 0.8 : 0),
            );
        }
        case 9: {
            const sideOffset = DetMath.cos(sector) * spread,
                dz = -1.5 * k + (rank ? DetMath.sin(rank * 1.7) * spread * 0.8 : 0),
                bound = bipedHeadReach(a, n, k, maturity, sideOffset, dz);
            return bipedFacePos(
                a,
                sideOffset,
                Math.max(0, Math.min(bound, bound + DetMath.sin(sector) * spread)),
                heartLocal * k + dz,
            );
        }
        default:
            sx = side * 11;
            fy = 0;
            z = 6.5;
    }
    if (role === 6 || role === 7) {
        const f = a.gait?.feet?.[ordinal % 2]?.pos;
        if (f) {
            const hip = pos(a, side * 7 * k, 0, (21 + 5 * adult) * k),
                reinforced = role === 6 && rank === 1,
                u = role === 6 ? (reinforced ? 0.45 : 0.3) : 0.73,
                lateral = reinforced ? side * 2 * k : 0,
                packing = reinforced ? 0 : spread;
            const ik = bipedLegGeometry(a, ordinal % 2, f);
            // Incomplete early limbs reflow into the true physical two-link
            // chain progressively; full anatomy uses the actual IK knee.
            // An unreachable ordinary candidate is rejected at the root.
            const growth = clamp((n - 14) / 10, 0, 1),
                coupled = growth * growth * (3 - 2 * growth),
                knee = ik?.knee ?? {
                    x: (hip.x + f.x) * 0.5 + a.bodyX * 3.8 * k,
                    y: (hip.y + f.y) * 0.5 + a.bodyY * 3.8 * k,
                    z: (hip.z + f.z) * 0.5,
                };
            const oneShin = bipedActualRoleCount(a, REGION.SHIN, ordinal % 2) === 1,
                twoThigh = bipedActualRoleCount(a, REGION.THIGH, ordinal % 2) >= 2;
            // A real single shin must bridge its actual knee and sole; two real
            // thigh rocks then fill the upper link. Later paid shin ranks can
            // occupy separate near-sole/near-knee cells of the same actual leg.
            const t =
                    role === 6
                        ? rank === 0
                            ? oneShin && twoThigh
                                ? 0.9
                                : 0.65
                            : rank === 1
                              ? oneShin
                                  ? 0.32
                                  : 0.24
                              : 0.35 + 0.13 * ((rank - 2) % 4)
                        : rank === 0
                          ? oneShin
                              ? 0.44
                              : 0.86
                          : rank === 1
                            ? 0.2
                            : 0.53 + 0.1 * ((rank - 2) % 3),
                start = role === 6 ? hip : knee,
                end = role === 6 ? knee : f;
            const packedLateral = rank < 2 ? 0 : side * 2.1 * k;
            const packed = {
                x: start.x + (end.x - start.x) * t + a.bodyY * packedLateral,
                y: start.y + (end.y - start.y) * t - a.bodyX * packedLateral,
                z: start.z + (end.z - start.z) * t,
            };
            if (rank > 1) {
                const phi = (rank - 2) * 2.3999632297,
                    rad = Math.min(3.2, 1.4 + Math.sqrt(rank - 1));
                packed.x += DetMath.cos(phi) * rad;
                packed.y += DetMath.sin(phi) * rad;
            }
            return {
                x:
                    (hip.x + (f.x - hip.x) * u + a.bodyY * lateral + DetMath.cos(sector) * packing) * (1 - coupled) +
                    packed.x * coupled,
                y:
                    (hip.y + (f.y - hip.y) * u - a.bodyX * lateral + DetMath.sin(sector) * packing) * (1 - coupled) +
                    packed.y * coupled,
                z:
                    (hip.z + (f.z - hip.z) * u + DetMath.sin(sector) * packing * 0.5) * (1 - coupled) +
                    packed.z * coupled,
            };
        }
    }
    // Scale the whole skeleton, but pack new stones at approximately mineral
    // radius; no layer-dependent ballooning or facial obstruction.
    return pos(
        a,
        sx * k + DetMath.cos(sector) * spread,
        fy * k + DetMath.sin(sector) * spread,
        z * k + (rank ? DetMath.sin(rank * 1.7) * spread * 0.8 : 0),
    );
}

export function legHome(a, i) {
    const k = sz(a),
        n = feetWanted(a),
        side = i % 2 ? 1 : -1,
        row = Math.floor(i / 2),
        mature = a.form === 2 ? spiderMaturity(a) : 1,
        f = (n === 4 ? (row === 0 ? 20 : -20) : [20, 7, -7, -20][row] * mature) * k;
    return {
        hip: bodyPos(a, side * (n === 4 ? 11 : 5 + 4 * mature) * k, f * (n === 4 ? 0.93 : 0.68), rigHeight(a) - 5 * k),
        foot: pos(a, side * (n === 8 ? 14 + 15 * mature : 14) * k, f, 6 * k),
        side,
    };
}
// Local height support is authoritative in the fault only. Existing flat
// locomotion deliberately retains its former z offsets and anchor behavior.
const faultFloor = (w, x, y, from = Infinity) => (w.fault && w.groundSupportAt ? w.groundSupportAt(x, y, from) : null);
const desiredFloor = (w, a, x, y) => faultFloor(w, x, y, a.z >= -0.5 ? Infinity : a.z + 0.01);
const localHeight = (w, a, x, y) => {
    const f = desiredFloor(w, a, x, y);
    return f && (f.kind !== 'bank' || a.groundZ < -0.001 || a.z < -0.001) ? f.z : null;
};
const plantedOnFloor = (w, a, p, offset) => {
    const f = faultFloor(w, p.x, p.y, p.z - offset + 0.03);
    if (!f || (f.kind === 'bank' && a.groundZ >= -0.001 && a.z >= -0.001)) return true;
    return Math.abs(p.z - offset - f.z) <= 0.25;
};
const snakeContact = (w, a, p, k) => {
    const f = faultFloor(w, p.x, p.y, p.z - 9 * k + 0.03);
    return !!f && Math.abs(p.z - f.z - 9 * k) <= 0.25 && free(w, p.x, p.y, 7 * k, p.z);
};
// Real post-reflow plate, not a proposed socket. The contact predicate uses
// the same committed scale as the chain and the authoritative floor.
export function actualSnakeSupport(w, a, r) {
    if (a.form !== FORM.SNAKE || rockOwner(w, r) !== a.id || rockSlot(w, r) < 0 || rockSlot(w, r) >= 12) return false;
    if (a.rig?.physicalContact) return physicalSnakeContact(w, a, r);
    const p = w.rocks?.[r.id] === r ? rockPoint(w, r) : r;
    if (!w.fault || !w.groundSupportAt)
        return (
            Math.abs(p.z - (a.z + 9 * snakeContactScale(a))) <= 0.25 && free(w, p.x, p.y, 7 * snakeContactScale(a), p.z)
        );
    return snakeContact(w, a, p, snakeContactScale(a));
}
// A suspended head can still steer from real grounded rear body plates.
// This is separate from planted locomotion metadata (which stays false during
// the fall). Never grant drive from a proposed rig socket or a wrapped plate.
export function snakeGroundTraction(w, a) {
    if (
        a.form !== FORM.SNAKE ||
        !a.faultMotion ||
        a.grounded ||
        a.air ||
        a.recover ||
        a.roll ||
        !a.rig?.segments?.length
    )
        return 0;
    const n = Math.min(12, a.ids.length, a.rig.segments.length);
    let contacts = 0;
    for (let i = 0; i < n; i++) {
        const r = w.rocks[a.ids[i]];
        if (r && actualSnakeSupport(w, a, r)) contacts++;
    }
    return Math.min(1, contacts / Math.max(2, n));
}
// A bounded 3D chain candidate. Its length stays constant as it hangs down a
// lip; contact is assigned separately only when the actual segment reaches floor.
function snakePoint(w, a, parent, angle, spacing, previous, budget, k, local) {
    const cos = DetMath.cos(angle),
        sin = DetMath.sin(angle);
    let x = parent.x + cos * spacing,
        y = parent.y + sin * spacing;
    if (!local) return { x, y, z: a.z + 9 * k };
    let z = parent.z;
    const chainFloor = () => faultFloor(w, x, y, (previous?.z ?? parent.z) - 9 * k + 0.03);
    for (let i = 0; i < 3; i++) {
        const floor = chainFloor(),
            want = (floor?.z ?? 0) + 9 * k,
            lo = parent.z - spacing * 0.82,
            hi = parent.z + spacing * 0.82;
        z = clamp(want, lo, hi);
        if (previous) z = clamp(z, previous.z - budget, previous.z + budget);
        if (z < lo - 1e-6 || z > hi + 1e-6) return null;
        const h = Math.sqrt(Math.max(0, spacing * spacing - DetMath.pow(z - parent.z, 2)));
        x = parent.x + cos * h;
        y = parent.y + sin * h;
    }
    const floor = chainFloor();
    if (floor && z < floor.z + 9 * k - 0.25) return null;
    return { x, y, z };
}
function free(w, x, y, r, z = 0, skipTall = false, near = null) {
    if (x - r < 32 || x + r > w.width - 32 || y - r < 24 || y + r > w.height - 24) return false;
    if (x < 1060 && Math.abs(y - 1200) + r > w.tunnel(x)) return false;
    return (
        !(near?.barriers ?? w.barriers).some(
            (o) =>
                !o.broken &&
                z < o.r * (o.kind ? 0.52 : 0.68) + 4 &&
                Math.abs(x - o.x) <= o.r + r + 1e-8 &&
                Math.abs(y - o.y) <= o.r + r + 1e-8 &&
                hypot(x - o.x, y - o.y) < o.r + r,
        ) &&
        !(near?.veins ?? w.veins).some(
            (v) =>
                v.state &&
                (!skipTall || v.height < 72) &&
                z < (v.support ? v.height : v.height >= 72 ? v.height : 20) &&
                Math.abs(x - v.x) <= v.size + r + 1e-8 &&
                Math.abs(y - v.y) <= v.size + r + 1e-8 &&
                hypot(x - v.x, y - v.y) < v.size + r,
        )
    );
}
function landing(w, a, p, hip, len, from = null) {
    const rad = 5 * sz(a),
        dx = p.x - hip.x,
        dy = p.y - hip.y,
        h = hypot(dx, dy),
        max = Math.sqrt(Math.max(1, len * len - DetMath.pow(hip.z - p.z, 2))),
        scale = h > max ? max / h : 1;
    const x = hip.x + dx * scale,
        y = hip.y + dy * scale;
    for (const [j, k] of [
        [0, 0],
        [10, 0],
        [-10, 0],
        [0, 10],
        [0, -10],
        [10, -10],
        [-10, 10],
        [-15, 0],
        [0, -15],
    ]) {
        const h = localHeight(w, a, x + j, y + k),
            foot = { x: x + j, y: y + k, z: h == null ? p.z : h + 6 * sz(a) };
        if (
            !free(w, foot.x, foot.y, rad, h == null ? 0 : foot.z) ||
            hypot(foot.x - hip.x, foot.y - hip.y, foot.z - hip.z) > len + 0.001
        )
            continue;
        if (from && w.veinPartSweep?.(from, foot, rad)) continue;
        const L = legLength(a),
            side = (hip.x - a.x) * a.bodyY - (hip.y - a.y) * a.bodyX >= 0 ? 1 : -1,
            sag = (hip.x - a.x) * a.bodyX + (hip.y - a.y) * a.bodyY >= 0 ? -1 : 1,
            knee = twoBone(hip, foot, L, L, side, a.bodyX, a.bodyY, a.form === 1 ? sag : 0);
        if (!knee) continue;
        const mid = (u, v) => ({
            x: (u.x + v.x) / 2,
            y: (u.y + v.y) / 2,
            z: (u.z + v.z) / 2,
        });
        if ([knee, mid(hip, knee), mid(knee, foot)].every((q) => free(w, q.x, q.y, 2 * sz(a), q.z))) return foot;
    }
    return null;
}
export function twoBone(hip, foot, L1, L2, side, fx, fy, sagittal = 0, previous = null) {
    // GameFeel Lab uses the pinned GameKit preferred IK solution.
    // StoneHeart world Z is GameKit Y; pole is a direction, not a point.
    const kit = (p) => ({ x: p.x, y: p.z, z: p.y }),
        stone = (p) => ({ x: p.x, y: p.z, z: p.y });
    const pole = {
        x: sagittal ? fx * sagittal : fy * side,
        y: sagittal ? fy * sagittal : -fx * side,
        z: sagittal ? -0.48 : 0.65,
    };
    const solved = kitSolveTwoBone(kit(hip), kit(foot), kit(pole), L1, L2);
    if (!solved.reachable) return null; // Never commit a clamped end.
    const preferred = stone(solved.joint);
    // Preserve StoneHeart's real mammalian lower-hemisphere/previous knee
    // constraint on the same two-bone intersection circle.
    let dx = foot.x - hip.x,
        dy = foot.y - hip.y,
        dz = foot.z - hip.z,
        d = hypot(dx, dy, dz) || 0.001;
    const ux = dx / d,
        uy = dy / d,
        uz = dz / d,
        along = (L1 * L1 - L2 * L2 + d * d) / (2 * d),
        height = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    let nx = preferred.x - (hip.x + ux * along),
        ny = preferred.y - (hip.y + uy * along),
        nz = preferred.z - (hip.z + uz * along),
        l = hypot(nx, ny, nz) || 1;
    if (!sagittal || foot.z >= hip.z || preferred.z <= hip.z) return preferred;
    // A mammal's lifted hoof remains below its shoulder. Find the nearest
    // actual point on the SAME two-bone intersection circle in its lower
    // hemisphere; never clamp a knee coordinate or shorten either link.
    const cx = hip.x + ux * along,
        cy = hip.y + uy * along,
        cz = hip.z + uz * along,
        ex = nx / l,
        ey = ny / l,
        ez = nz / l,
        bx = uy * ez - uz * ey,
        by = uz * ex - ux * ez,
        bz = ux * ey - uy * ex,
        A = height * ez,
        B = height * bz,
        amp = hypot(A, B);
    if (amp < 1e-9) return preferred;
    const cap = hip.z - Math.min(L1 * 0.08, (hip.z - foot.z) * 0.2, (preferred.z - hip.z) * 0.6) - cz,
        alpha = DetMath.atan2(B, A),
        edge = DetMath.acos(clamp(cap / amp, -1, 1)),
        point = (t) => ({
            x: cx + height * (ex * DetMath.cos(t) + bx * DetMath.sin(t)),
            y: cy + height * (ey * DetMath.cos(t) + by * DetMath.sin(t)),
            z: cz + height * (ez * DetMath.cos(t) + bz * DetMath.sin(t)),
        });
    const candidates = [point(alpha - edge), point(alpha + edge), point(alpha + Math.PI)].filter(
        (q) => q.z <= hip.z + 1e-6,
    );
    const kneeDistance = (q) => hypot(q.x - preferred.x, q.y - preferred.y, q.z - preferred.z);
    return (
        candidates.sort((a, b) => {
            const delta = previous
                ? hypot(a.x - previous.x, a.y - previous.y, a.z - previous.z) -
                  hypot(b.x - previous.x, b.y - previous.y, b.z - previous.z)
                : kneeDistance(a) - kneeDistance(b);
            return Math.abs(delta) > 1e-7 ? delta : kneeDistance(a) - kneeDistance(b);
        })[0] ?? preferred
    );
}
export const quadKneeAnatomy = (a, hip, foot, knee) => a.form !== 1 || foot.z >= hip.z || knee.z <= hip.z + 1e-6;
// Wrapped minerals have a bounded angular degree of freedom on their actual
// primary stone. Contact may rotate a plate around its parent; no world-space
// displacement or ownership change is introduced outside that same socket.
const wrapClearMemoByWorld = new WeakMap();
function nativeWrapMemo(w) {
    const key = exactNativeTerrainKey(w);
    if (!key) return null;
    let m = wrapClearMemoByWorld.get(w);
    if (!m) {
        m = { key, actors: new Map(), clear: new Map(), wrapHits: 0, wrapMisses: 0, clearHits: 0, clearMisses: 0 };
        wrapClearMemoByWorld.set(w, m);
    } else if (!sameNativeValues(m.key, key)) {
        m.key = key;
        m.actors.clear();
        m.clear.clear();
    }
    return m;
}
function actorWrapRows(m, id) {
    if (!m) return null;
    let rows = m.actors.get(id);
    if (rows) m.actors.delete(id);
    else rows = new Map();
    m.actors.set(id, rows);
    if (m.actors.size > 32) m.actors.delete(m.actors.keys().next().value);
    return rows;
}
function nativeClearMemo(w, m, p, rad) {
    if (!m || ![p.x, p.y, p.z, rad].every(Number.isFinite)) return snakeWrapClear(w, p, rad);
    const num = (v) => (Object.is(v, -0) ? '-0' : String(v)),
        key = [p.x, p.y, p.z, rad].map(num).join('/');
    if (m.clear.has(key)) {
        m.clearHits++;
        return m.clear.get(key);
    }
    m.clearMisses++;
    const result = snakeWrapClear(w, p, rad);
    if (m.clear.size >= 8192) m.clear.clear();
    m.clear.set(key, result);
    return result;
}
export function snakeWrapMemoStats(w) {
    const m = wrapClearMemoByWorld.get(w);
    return {
        wrapHits: m?.wrapHits ?? 0,
        wrapMisses: m?.wrapMisses ?? 0,
        clearHits: m?.clearHits ?? 0,
        clearMisses: m?.clearMisses ?? 0,
        wrapEntries: m ? [...m.actors.values()].reduce((n, r) => n + r.size, 0) : 0,
        clearEntries: m?.clear.size ?? 0,
    };
}
export function resolveSnakeWrapAngles(w, a, poseContinuous, travel) {
    if (a.form !== FORM.SNAKE || !a.rig || a.ids.length <= 12 || a.air || a.roll || a.rollAngle || a.recover) return;
    if (!a.faultMotion && !a.rig.heightAware && !a.rig.wrapArc) return;
    const wrapMemo = nativeWrapMemo(w),
        wrapRows = actorWrapRows(wrapMemo, a.id);
    const solids = [
        ...w.veins
            .filter((v) => v.state && (v.support || v.height >= 72))
            .map((v) => ({
                x: v.x,
                y: v.y,
                size: v.size,
                base: v.base ?? 0,
                height: v.height,
                support: !!v.support,
            })),
        ...w.barriers
            .filter((v) => !v.broken)
            .map((v) => ({
                x: v.x,
                y: v.y,
                size: v.r,
                base: 0,
                height: v.r * (v.kind ? 0.52 : 0.68) + 4,
                support: false,
            })),
    ];
    const old = a.rig.wrapArc || {},
        oldLocal = a.rig.wrapLocal || {},
        angles = {},
        local = {};
    a.rig.wrapArc = angles;
    a.rig.wrapLocal = local;
    const k = snakeContactScale(a),
        limit = a.snakeReflow
            ? Math.max(timeTravel(7), travel + timeTravel(5))
            : Math.max(timeTravel(16), travel + timeTravel(9));
    const gap = (p, v, rad) => {
        const side = hypot(p.x - v.x, p.y - v.y) - v.size,
            vert = Math.max(v.base - p.z, p.z - v.height);
        return hypot(Math.max(0, side), Math.max(0, vert)) + Math.min(Math.max(side, vert), 0) - rad;
    };
    const depth = (p, v, rad) => Math.max(0, -gap(p, v, rad));
    const angleDelta = (from, to) => DetMath.atan2(DetMath.sin(to - from), DetMath.cos(to - from));
    for (let i = 12; i < a.ids.length; i++) {
        const id = a.ids[i],
            r = w.rocks[id],
            rank = snakeWrapRole(a, i).rank,
            nominal = rank * 2.39996,
            prior = old[id] ?? nominal,
            priorLocal = oldLocal[id] ?? { axis: 0, radial: 1 };
        if (!r || rockOwner(w, r) !== a.id) continue;
        const actualPoint = w.rockMotion ? rockPoint(w, r) : r;
        const parent = a.rig.segments[snakeSegmentFor(a, i)];
        if (!parent) {
            angles[id] = prior;
            continue;
        }
        const rr = (4.6 + Math.sqrt(rank) * 3.8) * k,
            rad = w.ownedPartRadius(a, id, i),
            priorParentRock = w.rocks[a.ids[snakeSegmentFor(a, i)]],
            priorParent = priorParentRock ? (w.rockMotion ? rockPoint(w, priorParentRock) : priorParentRock) : null,
            motion = priorParent
                ? {
                      x: parent.x - priorParent.x,
                      y: parent.y - priorParent.y,
                      z: parent.z - priorParent.z,
                  }
                : { x: 0, y: 0, z: 0 };
        // A migrating retained plate may be far from its next parent; broadphase
        // must include the actual starting center and all bounded travel, not only destination.
        const nearby = solids.filter(
            (v) =>
                hypot(parent.x - v.x, parent.y - v.y) < v.size + rr + rad + limit + 3 ||
                hypot(actualPoint.x - v.x, actualPoint.y - v.y) < v.size + rad + limit + 3,
        );
        const step = Math.min(timeTravel(a.rig.physicalContact ? 1.15 : 0.7), (limit / Math.max(1, rr)) * 0.8);
        const options = [
            prior,
            prior + clamp(angleDelta(prior, nominal), -step, step),
            prior + step * 0.33,
            prior - step * 0.33,
            prior + step * 0.67,
            prior - step * 0.67,
            prior + step,
            prior - step,
        ];
        // Retained source plate and live terrain do not mutate inside the
        // candidate loop. Cache starting distances; preserve exact sample order.
        const floorDepth = (p) => {
            if (!a.rig.physicalContact) return Math.max(0, (w.groundSupportAt?.(p.x, p.y, p.z)?.z ?? 0) + rad - p.z);
            const f = w.groundSupportAt(p.x, p.y, p.z - rad + 0.03);
            const slope =
                f.kind === 'ramp' && w.fault
                    ? f.id === -4
                        ? -(f.site ?? w.fault).depth / ((f.site ?? w.fault).northRampY - (f.site ?? w.fault).y0)
                        : (f.site ?? w.fault).depth / ((f.site ?? w.fault).y1 - (f.site ?? w.fault).rampY)
                    : 0;
            return Math.max(0, rad - (p.z - f.z) / hypot(1, slope));
        };
        // All scalar inputs consumed by this shell's candidate scores, including
        // the actual old/parent geometry and exact ordered nearby solids. Native
        // floor queries are read-only here because the support scan is populated.
        let memoKey = null,
            preBasis = null;
        if (wrapRows) {
            preBasis = snakeWrapBasis(a, snakeSegmentFor(a, i), parent, rank, k);
            memoKey = [
                i,
                id,
                a.ids[snakeSegmentFor(a, i)],
                rank,
                nominal,
                prior,
                priorLocal.axis,
                priorLocal.radial,
                poseContinuous,
                !!a.rig.physicalContact,
                limit,
                step,
                k,
                a.rig.spacing,
                rad,
                actualPoint.x,
                actualPoint.y,
                actualPoint.z,
                hasRockOffset(w, r),
                rockOffsetComponent(w, r, 'x'),
                rockOffsetComponent(w, r, 'y'),
                rockOffsetComponent(w, r, 'z'),
                parent.x,
                parent.y,
                parent.z,
                !!priorParent,
                priorParent?.x,
                priorParent?.y,
                priorParent?.z,
                motion.x,
                motion.y,
                motion.z,
                preBasis.dx,
                preBasis.dy,
                preBasis.L,
                preBasis.base,
                preBasis.dz,
                preBasis.len3,
                nearby.length,
            ];
            for (const v of nearby) memoKey.push(v.x, v.y, v.size, v.base, v.height, v.support);
            const cached = wrapRows.get(id);
            if (cached && sameNativeValues(cached.key, memoKey)) {
                wrapMemo.wrapHits++;
                if (cached.hasAngle) angles[id] = cached.angle;
                if (cached.hasLocal) local[id] = { axis: cached.axis, radial: cached.radial };
                continue;
            }
            wrapMemo.wrapMisses++;
        }
        const floorBefore = floorDepth(actualPoint);
        const beforeDepth = nearby.map((v) => depth(actualPoint, v, rad));
        const basis = preBasis ?? snakeWrapBasis(a, snakeSegmentFor(a, i), parent, rank, k),
            negativeZero = Symbol(),
            key = (v) => (Object.is(v, -0) ? negativeZero : v),
            seen = new Map();
        let best = null;
        function evaluate(angle, axis, radial) {
            // Preserve the old writes before deduplication. The score and every
            // queried center are identical for an identical finite tuple, so the
            // existing strict '<' winner can never change on the repeated trial.
            angles[id] = angle;
            local[id] = { axis, radial };
            const ka = key(angle),
                kx = key(axis),
                kr = key(radial);
            let byAxis = seen.get(ka);
            if (!byAxis) {
                byAxis = new Map();
                seen.set(ka, byAxis);
            }
            let byRadius = byAxis.get(kx);
            if (!byRadius) {
                byRadius = new Set();
                byAxis.set(kx, byRadius);
            }
            if (byRadius.has(kr)) return;
            byRadius.add(kr);
            const q = snakeWrapPoint(basis, angle ?? nominal, axis ?? 0, radial ?? 1);
            // Match the actual world socket path, including retained inventory reflow
            // and its existing finite travel budget. Do not score an unrendered target.
            if (hasRockOffset(w, r)) addRockOffset(w, r, q);
            let move = hypot(q.x - actualPoint.x, q.y - actualPoint.y, q.z - actualPoint.z);
            if (poseContinuous && move > limit) {
                const u = limit / move;
                q.x = actualPoint.x + (q.x - actualPoint.x) * u;
                q.y = actualPoint.y + (q.y - actualPoint.y) * u;
                q.z = actualPoint.z + (q.z - actualPoint.z) * u;
                move = limit;
            }
            let peak = 0,
                end = 0,
                added = 0,
                near = 0,
                hardAdded = 0;
            const floorEnd = floorDepth(q);
            hardAdded += Math.max(0, floorEnd - floorBefore);
            const next = { x: q.x + motion.x, y: q.y + motion.y, z: q.z + motion.z };
            const samples = [0.25, 0.5, 0.75].map((t) => ({
                x: actualPoint.x + (q.x - actualPoint.x) * t,
                y: actualPoint.y + (q.y - actualPoint.y) * t,
                z: actualPoint.z + (q.z - actualPoint.z) * t,
            }));
            for (let j = 0; j < nearby.length; j++) {
                const v = nearby[j],
                    before = beforeDepth[j],
                    after = depth(q, v, rad);
                end += after;
                peak = Math.max(peak, after);
                added += Math.max(0, after - before);
                if (!v.support) hardAdded += Math.max(0, after - before);
                near += Math.max(0, 6 - gap(q, v, rad)) + Math.max(0, 6 - gap(next, v, rad));
                for (const m of samples) {
                    const inc = Math.max(0, depth(m, v, rad) - before);
                    added += inc;
                    if (!v.support) hardAdded += inc;
                }
            }
            for (const m of samples) hardAdded += Math.max(0, floorDepth(m) - floorBefore);
            const score =
                hardAdded * 1e9 +
                (a.rig.physicalContact ? floorEnd * 1e7 : 0) +
                added * 1e5 +
                peak * 1e3 +
                end * 100 +
                near * 4 +
                Math.abs(angleDelta(nominal, angle)) * 0.05 +
                move * 0.002 +
                (a.rig.physicalContact ? Math.max(0, move - timeTravel(11.8)) * 0.05 : 0);
            const shapeCost = Math.abs(axis) * 0.07 + Math.abs(1 - radial) * 0.5;
            if (!best || score + shapeCost < best.score)
                best = {
                    angle,
                    axis,
                    radial,
                    score: score + shapeCost,
                    peak,
                    near,
                    added,
                    hardAdded,
                    floorEnd,
                };
        }
        const axialStep = Math.min(3.5, limit * 0.5),
            axialMax = (a.rig.spacing ?? 14 * k) * 0.55;
        const normalAxis = priorLocal.axis + clamp(-priorLocal.axis, -axialStep, axialStep);
        const normalRadial = priorLocal.radial + clamp(1 - priorLocal.radial, -0.18, 0.18);
        for (const angle of options) {
            evaluate(angle, normalAxis, normalRadial);
            evaluate(angle, priorLocal.axis, priorLocal.radial);
        }
        // A wrap plate has a short local slide and elastic shell packing
        // degree of freedom along its parent. It cannot switch parent or
        // move farther than its real bounded plate movement in this tick.
        if (best && (best.peak > 0.02 || best.near > 5 || best.hardAdded > 0.001 || best.added > 0.001)) {
            const axes = [
                priorLocal.axis,
                clamp(priorLocal.axis + axialStep, -axialMax, axialMax),
                clamp(priorLocal.axis - axialStep, -axialMax, axialMax),
                normalAxis,
                ...(a.rig.physicalContact
                    ? [
                          clamp(priorLocal.axis + axialStep * 0.5, -axialMax, axialMax),
                          clamp(priorLocal.axis - axialStep * 0.5, -axialMax, axialMax),
                      ]
                    : []),
            ];
            const radii = [
                priorLocal.radial,
                Math.max(0.42, priorLocal.radial - 0.22),
                ...(a.rig.physicalContact ? [Math.max(0.42, priorLocal.radial - 0.11)] : []),
                Math.min(1, priorLocal.radial + 0.22),
            ];
            for (const angle of options)
                for (const axis of axes) for (const radial of radii) evaluate(angle, axis, radial);
        }
        // When one narrow local-step cell still intersects the actual boundary,
        // sample alternate packing cells. Actual traveled centers remain clamped.
        if (a.rig.physicalContact && best && (best.floorEnd > 0.02 || best.peak > 0.2 || best.hardAdded > 0.001)) {
            const baseAngle = best.angle,
                baseAxis = best.axis,
                baseRadial = best.radial;
            for (const delta of [
                Math.PI / 3,
                -Math.PI / 3,
                (2 * Math.PI) / 3,
                (-2 * Math.PI) / 3,
                Math.PI,
                Math.PI / 2,
                -Math.PI / 2,
            ])
                for (const axis of [baseAxis, 0, -axialMax, axialMax])
                    for (const radial of [baseRadial, 0.42, 0.78, 1]) evaluate(baseAngle + delta, axis, radial);
        }
        // Coordinate refinement is local to the selected parent's continuous shell.
        // No change to actor or primary pose and no new world-travel allowance.
        if (a.rig.physicalContact && best && (best.floorEnd > 0.01 || best.peak > 0.07 || best.hardAdded > 0.0001)) {
            for (const s of [0.5, 0.25, 0.125, 0.0625, 0.03125]) {
                const ba = best.angle,
                    bx = best.axis,
                    br = best.radial;
                for (const d of [-1, 1]) {
                    evaluate(ba + d * s, bx, br);
                    evaluate(ba, clamp(bx + d * s * 4, -axialMax, axialMax), br);
                    evaluate(ba, bx, clamp(br + d * s * 0.25, 0.42, 1));
                }
                if (best.floorEnd <= 0.01 && best.peak <= 0.07 && best.hardAdded <= 0.0001) break;
            }
        }
        angles[id] = best?.angle ?? prior;
        local[id] = {
            axis: best?.axis ?? priorLocal.axis,
            radial: best?.radial ?? priorLocal.radial,
        };
        if (
            !nearby.length &&
            Math.abs(angleDelta(nominal, angles[id])) < 0.0001 &&
            Math.abs(local[id].axis) < 0.001 &&
            Math.abs(local[id].radial - 1) < 0.001
        ) {
            delete angles[id];
            delete local[id];
        }
        if (wrapRows) {
            if (wrapRows.has(id)) wrapRows.delete(id);
            wrapRows.set(id, {
                key: memoKey,
                hasAngle: Object.hasOwn(angles, id),
                angle: angles[id],
                hasLocal: Object.hasOwn(local, id),
                axis: local[id]?.axis,
                radial: local[id]?.radial,
            });
            if (wrapRows.size > 2048) wrapRows.delete(wrapRows.keys().next().value);
        }
    }
    if (!Object.keys(angles).length) delete a.rig.wrapArc;
    if (!Object.keys(local).length) delete a.rig.wrapLocal;
}
// One immutable parent/trail basis per wrap plate while candidate tuples are
// evaluated. The same coordinate function is used by normal rigSocket and
// contact search; no duplicate implementation or changed floating grouping.
function snakeWrapBasis(a, j, p, rank, k) {
    const prev = a.rig?.segments?.[j - 1] || a,
        next = a.rig?.segments?.[j + 1] || p,
        dx = next.x - prev.x,
        dy = next.y - prev.y,
        L = hypot(dx, dy) || 1,
        base = (4.6 + Math.sqrt(rank) * 3.8) * k,
        dz = (next.z ?? p.z) - (prev.z ?? p.z),
        len3 = hypot(dx, dy, dz) || 1;
    return { p, dx, dy, L, base, dz, len3 };
}
function snakeWrapPoint(b, arc, axis, radial) {
    const { p, dx, dy, L, base, dz, len3 } = b,
        rad = base * radial;
    return {
        x: p.x - (dy / L) * DetMath.cos(arc) * rad + (dx / len3) * axis,
        y: p.y + (dx / L) * DetMath.cos(arc) * rad + (dy / len3) * axis,
        z: p.z + DetMath.sin(arc) * rad * 0.65 + rad * 0.45 + (dz / len3) * axis,
    };
}
// Inverse of the authoritative root-local socket transform. Pending
// material remains attached to the real core at its actual inherited
// physical location, without borrowing a destroyed distal foot.
export function articulatedLocalOffset(a, p) {
    const q = a.form === 1 ? a.rig?.quadLoad : null,
        t = a.galleryPitch || 0,
        c = DetMath.cos(t),
        s = DetMath.sin(t),
        dx = p.x - a.x - (q?.x ?? 0),
        dy = p.y - a.y - (q?.y ?? 0),
        dz = p.z - a.z - (q?.z ?? 0),
        y = dy * c + dz * s,
        z = -dy * s + dz * c;
    return { side: dx * a.bodyY - y * a.bodyX, fore: dx * a.bodyX + y * a.bodyY, z };
}
export function rigSocket(a, i, special) {
    if (!a.form) return null;
    const pending = a.articulatedPending?.[a.ids[i]];
    if (pending && !special && (a.form === 1 || a.form === 2))
        return bodyPos(a, pending.local.side, pending.local.fore, pending.local.z);
    const k = a.form === FORM.SNAKE ? snakeContactScale(a) : sz(a),
        n = a.ids.length;
    if (a.form === 3) {
        let j = snakeSegmentFor(a, i),
            p = a.rig?.segments?.[j];
        if (!p) {
            const q = pos(a, 0, -(j + 1) * 15 * k, 9 * k);
            p = q;
        }
        if (i < 12) return { ...p };
        const rank = snakeWrapRole(a, i).rank,
            arc = a.rig?.wrapArc?.[a.ids[i]] ?? rank * 2.39996,
            adjust = a.rig?.wrapLocal?.[a.ids[i]];
        return snakeWrapPoint(snakeWrapBasis(a, j, p, rank, k), arc, adjust?.axis ?? 0, adjust?.radial ?? 1);
    }
    const li = a.footIds ? (i === a.ids.length ? a.footIds.indexOf(-1) : a.footIds.indexOf(a.ids[i])) : i;
    if (li >= 0 && li < feetWanted(a) && !special) {
        const f = a.rig?.legs?.[li];
        // Socket consumers may offset/limit a proposed rock center. Never lend
        // them the authoritative foot anchor; collision trials must be pure.
        return f && f.id === a.ids[i] ? { ...f.p } : legHome(a, li).foot;
    }
    const j = bodyOrdinal(a, i),
        ang = j * 2.39996;
    let side, fore, height;
    const parent = legArmorParent(a, i),
        role = stoneRegion(a, i, special);
    if (parent >= 0 && !special) {
        const li = a.footIds.indexOf(a.ids[parent]),
            f = a.rig?.legs?.[li];
        if (f?.hip && f.knee) {
            const u = role === 6 ? f.hip : f.knee,
                v = role === 6 ? f.knee : f.p,
                t = 0.42 + 0.12 * (Math.floor(j / (a.form === 1 ? quadRoles.length : spiderRoles.length)) % 3);
            return {
                x: u.x + (v.x - u.x) * t,
                y: u.y + (v.y - u.y) * t,
                z: u.z + (v.z - u.z) * t,
            };
        }
    }

    if (role === REGION.HEAD && !special) {
        const h = articulatedHeadLocal(a, j);
        return bodyPos(a, h.side, h.fore, h.z);
    }
    // Real central mass, stable role-local ordinal rather than random gaps.
    // Connect head/neck/chest/spine/rump (mammal), or chest/abdomen (spider)
    // using only occupied actual spheres. Later stones build outward in pairs.
    if (!special) {
        const roles = a.form === FORM.QUAD ? quadRoles : spiderRoles,
            rank =
                Math.floor(j / roles.length) * roles.filter((q) => q === role).length +
                roles.slice(0, j % roles.length).filter((q) => q === role).length,
            pair = Math.floor(Math.max(0, rank - 1) / 2),
            sign = rank % 2 === 1 ? -1 : 1,
            side = rank === 0 ? 0 : sign * (7.2 + Math.sqrt(pair) * 3) * k;
        if (a.form === FORM.QUAD) {
            if (role === REGION.CHEST)
                return bodyPos(a, side, (16 - Math.sqrt(pair) * 1.6) * k, (28 + Math.sqrt(pair) * 2) * k);
            if (role === REGION.PELVIS)
                return bodyPos(a, side, (-16 + Math.sqrt(pair) * 1.1) * k, (25 + Math.sqrt(pair) * 2) * k);
            if (role === REGION.SPINE)
                return bodyPos(a, side, ((rank % 3) - 1) * Math.sqrt(rank) * 2 * k, (27 + Math.sqrt(pair) * 2) * k);
            if (role === REGION.NECK)
                return bodyPos(
                    a,
                    side * 0.55,
                    articulatedCoreLocal(a).fore - 6 * k,
                    articulatedCoreLocal(a).height - 4 * k,
                );
        } else {
            if (role === REGION.CHEST) {
                if (rank === 0) return bodyPos(a, 0, 14 * k, 20 * k);
                if (rank === 1) return bodyPos(a, 0, 0, 22 * k);
                const m = rank - 2;
                return bodyPos(
                    a,
                    (m % 2 === 0 ? -1 : 1) * (7.5 + Math.sqrt(Math.floor(m / 2)) * 3) * k,
                    (3 - Math.sqrt(Math.floor(m / 2)) * 2) * k,
                    (22 + Math.sqrt(Math.floor(m / 2)) * 2) * k,
                );
            }
            if (role === REGION.ABDOMEN)
                return bodyPos(a, side, (-9 - Math.sqrt(pair) * 2.3) * k, (24 + Math.sqrt(pair) * 2) * k);
        }
    }
    if (a.form === 1) {
        const rank = Math.floor(j / 12),
            spread = Math.sqrt(rank) * 3;
        side = DetMath.sin(ang) * (role === 8 ? 3 : 8) * k + DetMath.sin(ang) * spread;
        fore =
            (role === 1 ? -23 : role === 8 ? 28 : role === 12 ? -1 : role === 11 ? 0 : 20) * k +
            DetMath.cos(ang) * (role === 8 ? 3 : 6) * k +
            DetMath.cos(ang) * spread;
        height =
            (role === 8 ? 29 : role === 1 ? 25 : role === 12 ? 30 : role === 11 ? 24 : 27) * k +
            DetMath.sin(j * 0.9) * 2 * k;
    } else {
        const front = role === REGION.CHEST,
            rank = Math.floor(j / 4),
            spread = rank ? Math.sqrt(rank) * 3.5 : 0;
        side = DetMath.sin(ang) * (front ? 6 + spread : 14 + spread) * k;
        fore = ((front ? 14 : -16) + DetMath.cos(ang) * (front ? 4 + spread : 9 + spread)) * k;
        height = ((front ? 19 : 24) + Math.floor(rank / 3) * 3 + DetMath.sin(j * 0.7) * 4) * k;
    }
    return bodyPos(a, side, fore, height + (special ? 5 * k : 0));
}
function invalidate(a) {
    a.rig = null;
    a.contactCount = 0;
    a.supportCount = Math.min(a.ids.length, footSlots(a));
    a.traction = 0;
    a.rigSpan = 0;
}
// On a proven flat support, both endpoints of each capsule must clear
// the same real plane. A two-bone knee lies on an exact circle; changing its
// bend angle preserves both lengths instead of clamping its Z coordinate.
export function flatKneePlane(hip, foot, preferred, oldKnee, L, r, maxMove, clear) {
    const dx = foot.x - hip.x,
        dy = foot.y - hip.y,
        dz = foot.z - hip.z,
        D = hypot(dx, dy, dz);
    if (D < 1e-8 || D > 2 * L + 1e-8) return null;
    const ux = dx / D,
        uy = dy / D,
        uz = dz / D,
        c = { x: (hip.x + foot.x) / 2, y: (hip.y + foot.y) / 2, z: (hip.z + foot.z) / 2 },
        rr = Math.sqrt(Math.max(0, L * L - (D * D) / 4));
    const want = preferred,
        prior = oldKnee ?? preferred,
        legal = (q) =>
            q.z >= r - CONTACT_SKIN && hypot(q.x - prior.x, q.y - prior.y, q.z - prior.z) <= maxMove + 1e-7 && clear(q);
    if (legal(want)) return want;
    if (rr < 1e-8) return legal(c) ? c : null;
    let vx = want.x - c.x,
        vy = want.y - c.y,
        vz = want.z - c.z,
        dot = vx * ux + vy * uy + vz * uz;
    vx -= dot * ux;
    vy -= dot * uy;
    vz -= dot * uz;
    const vm = hypot(vx, vy, vz);
    if (vm < 1e-8) return null;
    vx /= vm;
    vy /= vm;
    vz /= vm;
    const bx = uy * vz - uz * vy,
        by = uz * vx - ux * vz,
        bz = ux * vy - uy * vx,
        A = rr * vz,
        B = rr * bz,
        amp = hypot(A, B),
        alpha = DetMath.atan2(B, A);
    if (amp < 1e-8) return null;
    const point = (t) => ({
        x: c.x + rr * (vx * DetMath.cos(t) + bx * DetMath.sin(t)),
        y: c.y + rr * (vy * DetMath.cos(t) + by * DetMath.sin(t)),
        z: c.z + rr * (vz * DetMath.cos(t) + bz * DetMath.sin(t)),
    });
    // Nearest actual crossing of the circle with the floor halfspace, then
    // nearby interior bends if the first boundary is obstructed by a solid.
    const threshold = Math.min(c.z + amp, r + 1e-6),
        edge = DetMath.acos(clamp((threshold - c.z) / amp, -1, 1));
    const angles = [alpha - edge, alpha + edge, alpha, alpha - edge * 0.5, alpha + edge * 0.5]
        .map((t) => DetMath.atan2(DetMath.sin(t), DetMath.cos(t)))
        .sort((a, b) => Math.abs(a) - Math.abs(b));
    for (const t of angles) {
        const q = point(t);
        if (legal(q)) return q;
    }
    return null;
}
export function prepareRigFlatFailureMemo(w, a, g, solids) {
    registerNativeFlatShellCallbacks(rigSocket, snakeSegmentFor);
    return prepareNativeFlatShellFailureMemo(w, a, g, solids, rigSocket, snakeSegmentFor);
}
// Stable original geometry callbacks; no per-tick adapter allocation and no
// import cycle from the chain solver back into the shared anatomy module.
const snakeMotionGeometry = Object.freeze({
    desiredFloor,
    faultFloor,
    free,
    snakeContact,
    snakePoint,
    prepareRigFlatFailureMemo,
    rigSocket,
    snakeSegmentFor,
    snakeWrapRole,
});
// Stable shared geometry functions; their actual scope and identities stay
// with the common rig. No per-update adapter object or solver import cycle.
const articulatedFeetGeometry = Object.freeze({
    FORM,
    hypot,
    clamp,
    feetWanted,
    legLength,
    legHome,
    plantedOnFloor,
    landing,
    quadKickPhase,
    localHeight,
    free,
    twoBone,
    quadKneeAnatomy,
    legArmorParent,
    rigSocket,
    flatKneePlane,
});
export function updateRig(w, a, dx, dy, holdFeet = false, retainDryHop = false) {
    if (!a.form) return;
    const floor = desiredFloor(w, a, a.x, a.y),
        falling =
            !a.air &&
            (a.grounded === false || a.grounded === 0) &&
            floor &&
            (floor.kind !== 'bank' ||
                a.groundZ < -0.001 ||
                a.z < -0.001 ||
                // Pure articulated trial only: the real one-piece hopping core may
                // briefly exceed the ordinary gait's five-unit height. Preserve its
                // actual retained foot as unsupported; the complete pose still has
                // to pass the caller's sphere and both bone collision constraints.
                (retainDryHop &&
                    floor.kind === 'bank' &&
                    a.z > 0 &&
                    !a.recover &&
                    !a.roll &&
                    !a.rollAngle &&
                    (a.form === 1 || a.form === 2) &&
                    a.ids.length === 1 &&
                    rockOwner(w, w.rocks[a.ids[0]]) === a.id &&
                    a.rig?.legs?.some((f) => f?.id === a.ids[0])));
    if (
        falling &&
        a.form !== 3 &&
        a.rig &&
        a.ids.length &&
        (!(a.galleryPitch !== undefined) ||
            (a.footIds ?? []).every((id, i) => (id < 0 ? !a.rig.legs[i] : a.rig.legs[i]?.id === id)))
    ) {
        const g = a.rig,
            dz = a.z - (g.bodyZ ?? a.z);
        const carry = (p) => {
            if (p) {
                p.x += dx;
                p.y += dy;
                p.z += dz;
            }
        };
        for (const f of g.legs || [])
            if (f) {
                carry(f.p);
                carry(f.hip);
                carry(f.knee);
                f.planted = false;
                f.swing = null;
            }
        for (const p of g.segments || []) carry(p);
        for (const p of g.trail || []) {
            p.x += dx;
            p.y += dy;
        }
        g.validContacts = (g.segments || []).map(() => false);
        g.bodyZ = a.z;
        g.heightAware = true;
        a.contactCount = 0;
        a.traction = 0;
        return;
    }
    if (!a.ids.length || a.air || a.recover || (a.z > 5 && a.form !== 3)) {
        invalidate(a);
        return;
    }
    // A snake's chain is real state. During recoil keep captured anchors; during
    // roll preserve the unrotated rest shape and translate by actual body motion.
    // Clearing it here would replace a curved body with a straight fallback.
    if (a.form === 3 && (a.roll || a.rollAngle)) {
        const g = a.rig;
        if (g) {
            for (const p of g.segments) {
                p.x += dx;
                p.y += dy;
            }
            for (const p of g.trail || []) {
                p.x += dx;
                p.y += dy;
            }
            g.validContacts = g.segments.map(() => false);
        }
        a.contactCount = 0;
        a.traction = 0;
        return;
    }
    if (a.form !== 3 && (a.roll || a.rollAngle)) {
        invalidate(a);
        return;
    }
    const distance = hypot(dx, dy),
        k = sz(a),
        g = (a.rig ??= {
            legs: [],
            segments: [],
            phase: 0,
            group: 0,
            blocked: false,
        });
    const previousBodyZ = g.bodyZ ?? a.z;
    g.phase += distance;
    g.blocked = false;
    if (g.kitReachRejected) delete g.kitReachRejected;
    g.bodyZ = a.z;
    if (a.form === 3)
        return updateSnakeMotion(w, a, dx, dy, distance, k, g, previousBodyZ, floor, falling, snakeMotionGeometry);

    return updateArticulatedFeet(w, a, dx, dy, holdFeet, distance, k, g, floor, articulatedFeetGeometry);
}
export function rigMetadata(a, i, r, motion = null) {
    const id = r.id;
    if (motion) {
        motion.limb[id] = -1;
        motion.planted[id] = 0;
        motion.segment[id] = -1;
    } else {
        r.limb = -1;
        r.planted = 0;
        r.segment = -1;
    }
    if (motion) {
        const x = motion.x[r.id],
            y = motion.y[r.id],
            z = motion.z[r.id];
        motion.setJoints(r.id, x, y, z, x, y, z);
    } else {
        r.hipX = r.kneeX = r.x;
        r.hipY = r.kneeY = r.y;
        r.hipZ = r.kneeZ = r.z;
    }
    if (!a.form && i < 2 && !(motion ? motion.special[r.id] : r.special)) {
        if (motion) motion.limb[id] = i;
        else r.limb = i;
        const foot = a.gait?.feet?.[i];
        if (foot?.id === r.id && !a.air && !a.roll && !a.rollAngle) {
            const planted = +(a.gait.swing?.i !== i && !foot.invalid && !(a.faultMotion && !a.grounded));
            if (motion) motion.planted[id] = planted;
            else r.planted = planted;
            const ik = bipedLegGeometry(a, i, motion ? { x: motion.x[r.id], y: motion.y[r.id], z: motion.z[r.id] } : r);
            if (!ik) return; // No fake clamped knee; ordinary gait transaction rejects invalid actual reach.
            const { hip, knee } = ik;
            if (motion) motion.setJoints(r.id, hip.x, hip.y, hip.z, knee.x, knee.y, knee.z);
            else
                Object.assign(r, {
                    hipX: hip.x,
                    hipY: hip.y,
                    hipZ: hip.z,
                    kneeX: knee.x,
                    kneeY: knee.y,
                    kneeZ: knee.z,
                });
        }
        return;
    }
    if (a.form === 3) {
        const segment = snakeSegmentFor(a, i),
            planted = +(
                i < 12 &&
                a.z < 5 &&
                !a.air &&
                !a.roll &&
                !(a.faultMotion && !a.grounded) &&
                !!a.rig?.validContacts?.[segment]
            );
        if (motion) {
            motion.segment[id] = segment;
            motion.planted[id] = planted;
        } else {
            r.segment = segment;
            r.planted = planted;
        }
        return;
    }
    const li = a.footIds?.indexOf(r.id) ?? i,
        f = a.rig?.legs?.[li];
    if (a.form && li >= 0 && li < feetWanted(a) && !(motion ? motion.special[r.id] : r.special)) {
        if (motion) motion.limb[id] = li;
        else r.limb = li;
    }
    if (a.form && f?.id === r.id && f.hip && f.knee) {
        if (motion) {
            motion.limb[id] = li;
            motion.planted[id] = +f.planted;
        } else {
            r.limb = li;
            r.planted = +f.planted;
        }
        if (motion) motion.setJoints(r.id, f.hip.x, f.hip.y, f.hip.z, f.knee.x, f.knee.y, f.knee.z);
        else
            Object.assign(r, {
                hipX: f.hip.x,
                hipY: f.hip.y,
                hipZ: f.hip.z,
                kneeX: f.knee.x,
                kneeY: f.knee.y,
                kneeZ: f.knee.z,
            });
    }
}

export function constrainRigSupport(a, mx = 0, my = 0, w = null) {
    if (!a.form || a.form === 3 || !a.rig || a.air || a.roll || a.rollAngle || a.recover || a.hit) return;
    if (
        w &&
        (a.grounded === false || a.grounded === 0) &&
        (a.z < -0.001 || (desiredFloor(w, a, a.x, a.y)?.kind !== 'bank' && w.fault))
    )
        return;
    const k = sz(a),
        max = 2 * legLength(a) - k;
    for (let pass = 0; pass < 2; pass++)
        for (let i = 0; i < a.rig.legs.length; i++) {
            const f = a.rig.legs[i];
            if (!f?.planted || f.id !== (a.footIds?.[i] ?? a.ids[i])) continue;
            if (w && !plantedOnFloor(w, a, f.p, 6 * k)) {
                f.planted = false;
                f.swing = null;
                continue;
            }
            const hip = legHome(a, i).hip,
                dx = f.p.x - hip.x,
                dy = f.p.y - hip.y,
                dz = f.p.z - hip.z,
                dist = hypot(dx, dy),
                limit = Math.sqrt(Math.max(0, max * max - dz * dz));
            if (dist > limit && dist) {
                // Releasing an overextended support when intent points away
                // is a normal foot lift, not a pull of the body toward a wall.
                if (mx * dx + my * dy < -0.35 * dist && a.rig.legs.some((q) => q && q !== f && q.planted)) {
                    f.planted = false;
                    f.swing = null;
                    continue;
                }
                let shift = dist - limit;
                a.x += (dx / dist) * shift;
                a.y += (dy / dist) * shift;
                const vx = (a.vx * dx) / dist + (a.vy * dy) / dist;
                if (vx < 0) {
                    a.vx -= (vx * dx) / dist;
                    a.vy -= (vx * dy) / dist;
                }
            }
        }
}

// Geometry is independent of which real loose serial approaches it.
// Caller may keep this only during the same immutable loose-motion pass;
// ownership and terrain changes after contact must create a new plan.
export function createSnakeIntakeGeometry(w, a, view = null) {
    if (a.snakeLoss) return null;
    if (usesDryPrimaryAppend(w, a) || usesLocalInsertion(w, a)) return createInsertionGeometry(w, a, view);
    const n = a.ids.length,
        k = snakeContactScale(a),
        segments = a.rig?.segments || [],
        spacing = a.rig?.spacing ?? 14 * k,
        byParent = new Map();
    const entries = segments.map((p, j) => ({ j, p: snakeParentSource(w, a.ids[j], p, view) }));
    function candidates(j) {
        if (byParent.has(j)) return byParent.get(j);
        const result = [];
        byParent.set(j, result);
        const c = entries[j],
            parent = a.ids[j],
            rank = snakeFreeRank(a, parent),
            nominal = rank * 2.39996;
        if (rank > Math.max(1, Math.ceil((n - 12) / 12))) return result;
        // A prospective ordinary shell cell has size from its parent and
        // physical shell scale, not the unrelated incoming material/ID.
        const placeholder = -1;
        const proxy = {
            ...a,
            ids: [...a.ids, placeholder],
            snakeWrap: { ...a.snakeWrap, [placeholder]: { parent, rank } },
            rig: { ...a.rig, wrapArc: { ...a.rig.wrapArc } },
        };
        const rad = w.ownedPartRadius?.(proxy, placeholder, n) ?? 7 * k,
            base = segments[j];
        // One exact current geometry context for this synchronous candidate
        // generation. No cache on an uninitialized support scan or callbacks.
        const clearMemo = nativeWrapMemo(w),
            ordinaryFlat = !!(a.physicalFlat && !a.rig?.authoredPhysical),
            solids = ordinaryFlat ? authoredFlatSolids(w) : null;
        for (const shift of [0, 0.52, -0.52, 1.04, -1.04, 1.57, -1.57, 2.09, -2.09, 3.14159]) {
            const angle = nominal + shift;
            proxy.rig.wrapArc[placeholder] = angle;
            const q = rigSocket(proxy, n, false);
            const actual = w.rocks[c.p.id] === c.p;
            q.x += (actual ? rockX(w, c.p) : c.p.x) - base.x;
            q.y += (actual ? rockY(w, c.p) : c.p.y) - base.y;
            q.z += (actual ? rockZ(w, c.p) : c.p.z) - base.z;
            if (!nativeClearMemo(w, clearMemo, q, rad)) continue;
            // The receiving socket is the actual paid shell center. It must be
            // legal at its real committed radius before magnet attraction begins.
            if (ordinaryFlat && !flatSphereSweep(w, q, q, rad, solids)) continue;
            result.push({ point: q, parent, rank, angle, shift });
        }
        return result;
    }
    return { entries, candidates, spacing };
}
export function snakeIntake(w, a, rock, geometry = null, view = null) {
    if (a.snakeLoss && !rockSpecial(w, rock)) return pendingSnakePickup(w, a, rock, snakeFreeRank);
    if (!rockSpecial(w, rock) && (usesDryPrimaryAppend(w, a) || usesLocalInsertion(w, a)))
        return chooseInsertion(w, a, rock, geometry, view);
    const n = a.ids.length,
        k = snakeContactScale(a),
        segments = a.rig?.segments || [];
    const point = w.rocks?.[rock.id] === rock ? rockPoint(w, rock) : rock,
        rx = point.x,
        ry = point.y,
        rz = point.z;
    if (!n || !segments.length)
        return {
            x: a.x,
            y: a.y,
            z: a.z + Math.max(5, 9 * k),
            index: 0,
            tail: null,
        };
    let tailPoint = null;
    const tail = segments.at(-1),
        prev = segments.length > 1 ? segments.at(-2) : a,
        heading = DetMath.atan2(tail.y - prev.y, tail.x - prev.x),
        spacing = a.rig?.spacing ?? 14 * k;
    if (n < 12) {
        for (const delta of [0, 0.22, -0.22, 0.44, -0.44, 0.65, -0.65, 0.78, -0.78]) {
            const ang = heading + delta,
                px = tail.x + DetMath.cos(ang) * spacing,
                py = tail.y + DetMath.sin(ang) * spacing,
                floor = desiredFloor(w, a, px, py),
                local = !!(floor && (floor.kind !== 'bank' || a.rig?.heightAware || a.groundZ < -0.001)),
                p = local ? snakePoint(w, a, tail, ang, spacing, null, spacing, k, true) : { x: px, y: py, z: tail.z };
            if (!p) continue;
            const { x, y, z } = p;
            if (
                free(w, x, y, 7 * k, local ? z : 0) &&
                free(w, (x + tail.x) / 2, (y + tail.y) / 2, 5 * k, local ? (z + tail.z) / 2 : 0) &&
                !segments.slice(0, -1).some((p) => hypot(x - p.x, y - p.y) < spacing * 0.72)
            ) {
                tailPoint = { x, y, z };
                break;
            }
        }
        if (!tailPoint) return null;
    }
    // Pull toward the nearest actual entry, never a remote trailing fallback.
    // At TOI insert at this physical socket; existing serials reflow one slot
    // down the continuous chain and the legal terminal segment is extended.
    let index = 0,
        best = Infinity;
    // During growth the real paid plates are not yet at their proposed
    // rig sockets. Local attraction/contact must follow the real serial,
    // otherwise a second pickup can attach into an empty future segment.
    const entries = n < 12 ? segments.map((p, i) => w.rocks[a.ids[i]] ?? p) : segments;
    for (let i = 0; i < entries.length; i++) {
        const p = entries[i],
            actual = w.rocks[p.id] === p,
            dist = hypot((actual ? rockX(w, p) : p.x) - rx, (actual ? rockY(w, p) : p.y) - ry);
        if (dist < best) {
            index = i;
            best = dist;
        }
    }
    const entry = entries[index];
    if (n >= 12 && segments.length >= 12 && !rockSpecial(w, rock)) {
        // Choose from the local receiving link and its immediate neighbours.
        // A far-tail spare slot is not a valid magnetic destination.
        const g = geometry ?? createSnakeIntakeGeometry(w, a, view);
        const nearby = g.entries
            .map((v) => {
                const actual = w.rocks[v.p.id] === v.p,
                    p = actual ? rockPoint(w, v.p) : v.p;
                return { ...v, d: hypot(p.x - rx, p.y - ry, p.z - rz) };
            })
            .sort((a, b) => a.d - b.d || a.j - b.j);
        const reach = nearby[0].d + spacing * 2.0;
        let chosen = null;
        for (const c of nearby.filter((v) => v.d <= reach).slice(0, 5)) {
            for (const candidate of g.candidates(c.j)) {
                const { point: q, parent, rank, angle, shift } = candidate;
                const score = hypot(q.x - rx, q.y - ry, q.z - rz) + rank * spacing * 1.1 + Math.abs(shift) * 0.8;
                if (!chosen || score < chosen.score)
                    chosen = { ...q, index: c.j, tail: null, wrap: { parent, rank, angle }, score };
            }
        }
        return chosen;
    }
    const entryPoint = w.rocks[entry.id] === entry ? rockPoint(w, entry) : entry;
    return { x: entryPoint.x, y: entryPoint.y, z: entryPoint.z, index, tail: tailPoint };
}
