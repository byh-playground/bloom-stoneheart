import {
    FAULT_SITE,
    frameTerrainSites,
    canAttractWorld,
    canAttractAcrossFault,
    groundSupportAt,
    groundSupportWorld,
} from './fault-site.js';
import { faultRouteIntent } from './fault-route-ai.js';
import { CORE, W, H } from './world-display-shared.js';
import { RK, ROCK_FIELDS as R, packedRockTable, rockAt } from './frame-read.js';

function eligibleFields(player, owner, spent, shot, special, z, k, claim) {
    return (
        !!player.life &&
        !player.n &&
        !player.air &&
        owner < 0 &&
        !spent &&
        !shot &&
        !special &&
        z <= 40 &&
        k <= player.coreStage &&
        (!Number.isFinite(claim) || claim < 0 || claim === player.id)
    );
}

export function isRecoveryEligible(player, r) {
    return !!r && eligibleFields(player, r.owner, r.spent, r.shot, r.special, r.z, r.k, r.claim);
}

function recoveryWorld(frame) {
    const veins = frame.veins ?? [],
        fault = veins.some((v) => v.support) ? FAULT_SITE : null;
    // No duplicate heightfield or terrain model: the same authoritative geometry
    // used by the worker is reconstructed from its published frame.
    return {
        veins,
        barriers: frame.barriers ?? [],
        fault: fault ?? FAULT_SITE,
        faultSites: frame.waterSiteId === 1 ? frameTerrainSites(frame) : undefined,
        width: W,
        height: H,
        groundSupportAt(x, y, z = Infinity) {
            return this.faultSites ? groundSupportWorld(this, x, y, z) : groundSupportAt(fault, veins, x, y, z);
        },
    };
}

function canGuideTo(w, p, r) {
    const rockFloor = w.groundSupportAt(r.x, r.y, r.z);
    // A fragment falling high over another layer is not a reachable ground
    // target yet. Rolling and small physical bounces follow their actual floor.
    if (r.z - rockFloor.z > 14) return false;
    const d = Math.hypot(r.x - p.x, r.y - p.y),
        reach = p.attractRange ?? 60;
    const safeOrigin = { ...p, z: p.groundZ ?? p.z ?? 0, grounded: 1 };
    const clear = (x, y) => {
        const g = w.groundSupportAt(x, y, rockFloor.z + 0.03);
        // A bare core may approach within its actual attraction range without
        // walking into the fragment/vein footprint. Keep the same layer gate.
        if (!canAttractWorld(w, { x, y, groundZ: g.z }, r, rockFloor.z)) return false;
        if (Math.hypot(x - r.x, y - r.y) > reach * 0.78) return false;
        const walk = faultRouteIntent(w, safeOrigin, { x, y, z: g.z }, CORE * (p.coreScale ?? 1), () => true, true);
        if (!walk) return false;
        return !!faultRouteIntent(
            w,
            { ...safeOrigin, x, y, z: g.z, groundZ: g.z },
            { x: r.x, y: r.y, z: rockFloor.z },
            3,
            () => true,
            true,
        );
    };
    if (d <= reach * 0.78 && clear(p.x, p.y)) return true;
    const stop = Math.min(d * 0.65, reach * 0.55);
    if (d > stop && clear(r.x + ((p.x - r.x) * stop) / d, r.y + ((p.y - r.y) * stop) / d)) return true;
    // Exact center is allowed only when the same shared cautious walk query
    // confirms that the live support and obstacles leave a legal direct path.
    return clear(r.x, r.y);
}

function recoveryScore(player, foes, x, y, z) {
    const distance = Math.hypot(x - player.x, y - player.y);
    let danger = 0;
    for (const a of foes) danger = Math.max(danger, Math.max(0, 135 - Math.hypot(a.x - x, a.y - y)));
    const uphill = Math.max(0, z - (player.groundZ ?? player.z ?? 0) - 15);
    return distance + danger * 1.8 + uphill * 2.2;
}

// Scratch is owned by one readout, never by a transported frame. Only its
// initialized prefix participates in sorting, so old frames cannot leak rows.
function createRankScratch() {
    return { order: new Uint32Array(0), scores: new Float64Array(0), ids: new Float64Array(0) };
}

function packedRecovery(frame, player, previous, foes, table, scratch) {
    const { count, values, rows } = table;
    if (scratch.order.length < count) {
        const size = Math.max(count, scratch.order.length * 2);
        scratch.order = new Uint32Array(size);
        scratch.scores = new Float64Array(size);
        scratch.ids = new Float64Array(size);
    }
    const { order, scores, ids } = scratch,
        stride = RK.length;
    let n = 0;
    for (let i = 0, o = 0; i < count; i++, o += stride) {
        const r = rows[i];
        // Preserve existing read-only cached row identity if a prior consumer
        // materialized it. No complete object is needed for an unvisited row.
        if (r) {
            if (!isRecoveryEligible(player, r)) continue;
            scores[i] = recoveryScore(player, foes, r.x, r.y, r.z);
            ids[i] = r.id;
        } else {
            if (
                !eligibleFields(
                    player,
                    values[o + R.owner],
                    values[o + R.spent],
                    values[o + R.shot],
                    values[o + R.special],
                    values[o + R.z],
                    values[o + R.k],
                    values[o + R.claim],
                )
            )
                continue;
            scores[i] = recoveryScore(player, foes, values[o + R.x], values[o + R.y], values[o + R.z]);
            ids[i] = values[o + R.id];
        }
        order[n++] = i;
    }
    const ranked = order.subarray(0, n);
    // Typed-array sort is stable, matching the original score/id comparator.
    ranked.sort((a, b) => scores[a] - scores[b] || ids[a] - ids[b]);
    const w = frame.veins && frame.barriers ? recoveryWorld(frame) : null;
    let best = -1;
    for (const i of ranked) {
        if (!w || canGuideTo(w, player, rockAt(frame, i))) {
            best = i;
            break;
        }
    }
    if (best < 0) return null;
    for (const i of ranked) {
        const r = rows[i],
            o = i * stride;
        if (
            ids[i] !== previous?.id ||
            (r ? r.serial : values[o + R.serial]) !== previous?.serial ||
            (r ? r.generation : values[o + R.generation]) !== previous?.generation
        )
            continue;
        if (scores[i] <= scores[best] + 22 && (!w || canGuideTo(w, player, rockAt(frame, i)))) return rockAt(frame, i);
        break;
    }
    return rockAt(frame, best);
}

/** Presentation-only suggestion to an extant, eligible loose mineral.
 * No cue bypasses the worker's vertical attraction or ownership rules.
 * A far target with unknown route is not shown as a confident straight arrow.
 */
export function recoveryCue(frame, player, previous = null, scratch = null) {
    if (frame.phase !== 1 || !player.life || player.n || player.air) return null;
    const foes = frame.actors.filter((a) => a.id !== player.id && a.life && a.n > 2);
    const table = packedRockTable(frame);
    if (table) return packedRecovery(frame, player, previous, foes, table, scratch ?? createRankScratch());
    const ranked = [];
    for (const r of frame.rocks) {
        if (!isRecoveryEligible(player, r)) continue;
        ranked.push({ r, score: recoveryScore(player, foes, r.x, r.y, r.z) });
    }
    ranked.sort((a, b) => a.score - b.score || a.r.id - b.r.id);
    // Real transport always has the terrain arrays. Small pure unit fixtures
    // may omit them to verify ranking/identity independently of path geometry.
    const w = frame.veins && frame.barriers ? recoveryWorld(frame) : null;
    const eligible = (q) => !w || canGuideTo(w, player, q.r);
    let best = null;
    for (const q of ranked)
        if (eligible(q)) {
            best = q;
            break;
        }
    if (!best) return null;
    const retained = ranked.find(
        (q) => q.r.id === previous?.id && q.r.serial === previous?.serial && q.r.generation === previous?.generation,
    );
    return retained && retained.score <= best.score + 22 && eligible(retained) ? retained.r : best.r;
}
export function createRecoveryReadout() {
    const scratch = createRankScratch();
    let lastTick = -1,
        target = null;
    return {
        reset() {
            lastTick = -1;
            target = null;
        },
        update(frame, player) {
            if (frame.tick < lastTick) target = null;
            if (frame.tick !== lastTick) {
                lastTick = frame.tick;
                target = recoveryCue(frame, player, target, scratch);
            }
            return target;
        },
    };
}
