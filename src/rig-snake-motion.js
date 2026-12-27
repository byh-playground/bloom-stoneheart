import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { idSlice } from './owner-id-table.js';
import { poseX, poseY, poseZ, rockX, rockY, rockPoint } from './rock-motion-columns.js';
import { snakeSpringPhase } from './snake-spring.js';
import { DT, timeTravel } from './time.js';
import {
    authoredFlatSolids,
    flatNearSolids,
    flatSphereSweep,
    flatLinkSweep,
    flatPoint,
    flatShellTransaction,
} from './authored-flat-transaction.js';
import { updateCoupledSnakeContact } from './rig-snake-coupled.js';
import { BoundsIndex } from './gamekit/geometry.js';

const hypot = DetMath.hypot,
    clamp = (x, l, h) => Math.max(l, Math.min(h, x));
// Non-authoritative failed flat-trial memo, world and actor weak-scoped.
const failedFlatTrials = new WeakMap();

// Only the snake's committed chain transaction. Shared rig setup, ordinary
// articulated feet, and callback identities remain owned by rig.js. This
// synchronous solver mutates the same actor/rig and preserves ordered holds.
export function updateSnakeMotion(w, a, dx, dy, distance, k, g, previousBodyZ, floor, falling, geometry) {
    const {
        desiredFloor,
        faultFloor,
        free,
        snakeContact,
        snakePoint,
        prepareRigFlatFailureMemo,
        rigSocket,
        snakeSegmentFor,
        snakeWrapRole,
    } = geometry;
    const n = Math.min(12, a.ids.length),
        targetSpacing = 14 * k * (1 - snakeSpringPhase(a.evade).compression),
        old = g.segments.slice(0, n).map((p) => ({ ...p })),
        baseX = a.x - dx,
        baseY = a.y - dy,
        local = !!(
            !a.physicalFlat &&
            floor &&
            (floor.kind !== 'bank' ||
                a.groundZ < -0.001 ||
                a.z < -0.001 ||
                old.some(
                    (p) =>
                        desiredFloor(w, a, p.x, p.y)?.kind !== 'bank' ||
                        (g.heightAware && Math.abs(p.z - (a.z + 9 * k)) > 0.25),
                ))
        );
    // The existing articulated spine retains its actual link length when mass
    // changes. Shrink/grow finite links over time, not all twelve simultaneously.
    const previousSpacing = g.spacing ?? (old.length ? hypot(old[0].x - baseX, old[0].y - baseY) : targetSpacing);
    let spacing = previousSpacing + clamp(targetSpacing - previousSpacing, -timeTravel(0.15), timeTravel(0.15));
    const previousContactScale = g.contactScale ?? previousSpacing / 14,
        contactScale =
            local || g.authoredPhysical || a.physicalFlat
                ? previousContactScale + clamp(k - previousContactScale, -timeTravel(0.15) / 14, timeTravel(0.15) / 14)
                : k;
    const physicalFlat = !!a.physicalFlat,
        ordinaryPhysicalFlat = physicalFlat && !g.authoredPhysical,
        flatSolids = physicalFlat ? authoredFlatSolids(w) : null,
        oldRadii = physicalFlat ? Array.from(a.ids, (id, j) => w.ownedPartRadius(a, id, j)) : null,
        ratio = physicalFlat ? contactScale / previousContactScale : 1;
    const flatNearMemo =
        physicalFlat && w.canMemoInsertionGeometry?.() === true && w.canMemoFlatRig?.() === true ? new Map() : null;
    const flatFailureMemo = flatNearMemo ? prepareRigFlatFailureMemo(w, a, g, flatSolids) : null;
    const flatOldRoot = { x: baseX, y: baseY, z: previousBodyZ + 9 * previousContactScale };
    const flatCenters =
            physicalFlat && w.rockMotion ? Array.from({ length: n }, (_, i) => rockPoint(w, w.rocks[a.ids[i]])) : null,
        flatCenter = (i) => (flatCenters ? flatCenters[i] : w.rocks[a.ids[i]]);
    const flatNear = physicalFlat
        ? old.map((p, i) => {
              const r = flatCenter(i),
                  q = i ? flatCenter(i - 1) : flatOldRoot,
                  parentR = i ? oldRadii[i - 1] : 10 * (1 + 0.11 * Math.sqrt(Math.max(0, a.corePower || 0) / 8)),
                  pad =
                      Math.max(timeTravel(5.5), distance * 2.1 + timeTravel(2), distance) +
                      Math.max(oldRadii[i], parentR, oldRadii[i] * ratio, parentR * ratio) +
                      1e-8;
              return flatNearSolids(flatSolids, [r, q], pad);
          })
        : null;
    function flatPrimaryLegal(i, p, parent) {
        const oldPart = flatCenter(i),
            oldParent = i ? flatCenter(i - 1) : flatOldRoot,
            r = oldRadii[i] * ratio,
            parentR = i ? oldRadii[i - 1] * ratio : 10 * (1 + 0.11 * Math.sqrt(Math.max(0, a.corePower || 0) / 8)),
            linkR = Math.min(r, parentR) * 0.65;
        return (
            flatSphereSweep(w, oldPart, p, r, flatNear[i], oldRadii[i], ordinaryPhysicalFlat) &&
            flatLinkSweep(
                oldParent,
                oldPart,
                parent,
                p,
                linkR,
                flatNear[i],
                Math.min(oldRadii[i], i ? oldRadii[i - 1] : parentR) * 0.65,
            )
        );
    }
    if (g.authoredPhysical) {
        g.holdAuthoredPose = false;
        // The entire authored dry pose is already a committed, floor-valid
        // physical transaction. With no requested travel, scale change or attack
        // there is no integration to do; retain actual centers, never reset z=9*k.
        if (
            (a.unifiedLocal || a.physicalFlat) &&
            a.ids.every((id) => {
                const r = w.rocks[id];
                return DetMath.hypot(poseX(w, r) ?? 0, poseY(w, r) ?? 0, poseZ(w, r) ?? 0) < 0.01;
            }) &&
            distance < 1e-7 &&
            Math.abs(a.z - previousBodyZ) < 1e-7 &&
            Math.abs(k - previousContactScale) < 1e-7 &&
            !a.wind &&
            !a.hit &&
            !a.faultMotion &&
            floor?.kind === 'bank'
        ) {
            g.phase -= distance;
            g.blocked = false;
            g.bodyZ = a.z;
            g.holdAuthoredPose = true;
            g.shellTransaction = Object.fromEntries(idSlice(a.ids, n).map((id) => [id, rockPoint(w, w.rocks[id])]));
            if (physicalFlat)
                g.flatPhysicalPose = Object.fromEntries(Array.from(a.ids, (id) => [id, rockPoint(w, w.rocks[id])]));
            return;
        }
    }
    if (a.unifiedLocal && old.length === n && n >= 2)
        return updateCoupledSnakeContact(
            w,
            a,
            g,
            old,
            n,
            baseX,
            baseY,
            previousBodyZ,
            previousSpacing,
            previousContactScale,
            spacing,
            contactScale,
            distance,
            floor,
            rigSocket,
            snakeWrapRole,
        );
    const desiredHeading = DetMath.atan2(-a.bodyY, -a.bodyX),
        oldHeading = old[0] ? DetMath.atan2(old[0].y - baseY, old[0].x - baseX) : desiredHeading;
    // The two fixed dir±0.78 candidates recur throughout the same actor
    // search. Cache their exact floating inputs (never quantize angles).
    // Other angles keep the original trig operations and candidate scores.
    // Existing compact cache stays unchanged for ordinary or obstructed
    // chains. Only genuinely armored authored flat poses whose conservative
    // primary obstacle lists are empty can grow an exact scalar memo when
    // the existing compact cache has already saturated. This is a bounded
    // memory optimization, never a bound on the physical candidate budget.
    const memoOpenArmored = physicalFlat && g.authoredPhysical && a.ids.length > n && flatNear.every((l) => !l.length);
    let flatTrig = null;
    const fixedBends = new Map();
    const bend = (v) => {
        if (v === 0) return v; // preserves signed zero as atan2(sin, cos) does
        if (fixedBends.has(v)) return fixedBends.get(v);
        const r = DetMath.atan2(DetMath.sin(v), DetMath.cos(v));
        if (fixedBends.size < 1024 || (memoOpenArmored && fixedBends.size < 16384)) {
            fixedBends.set(v, r);
            if (memoOpenArmored && fixedBends.size === 1024) flatTrig = new Map();
        }
        return r;
    };
    function cachedFlatPoint(parent, angle, spacing, z) {
        if (!flatTrig) return flatPoint(parent, angle, spacing, z);
        const dz = z - parent.z;
        if (Math.abs(dz) >= spacing) return null;
        const h = Math.sqrt(spacing * spacing - dz * dz);
        // Preserve signed zero in the trigonometric result and do not round the
        // exact angle. The original flatPoint arithmetic is identical.
        let pair = Object.is(angle, -0) ? null : flatTrig.get(angle);
        if (!pair) {
            pair = [DetMath.cos(angle), DetMath.sin(angle)];
            if (!Object.is(angle, -0) && flatTrig.size < 16384) flatTrig.set(angle, pair);
        }
        return { x: parent.x + pair[0] * h, y: parent.y + pair[1] * h, z };
    }
    const oldTrail = g.trail || [],
        oldPhase = g.phase - distance;
    const oldValid =
        old.length === n &&
        old.every((p, i) => {
            let q = i ? old[i - 1] : { x: baseX, y: baseY };
            if (physicalFlat) {
                const p0 = i ? old[i - 1] : flatOldRoot;
                return (
                    Math.abs(hypot(p.x - p0.x, p.y - p0.y, p.z - p0.z) - previousSpacing) < 0.03 &&
                    flatSphereSweep(w, p, p, oldRadii[i], flatSolids)
                );
            }
            return (
                free(w, p.x, p.y, 7 * k, local ? p.z : 0) &&
                Math.abs(
                    hypot(p.x - q.x, p.y - q.y, local ? p.z - (q.z ?? previousBodyZ + 9 * k) : 0) - previousSpacing,
                ) < 0.03
            );
        });
    // One immutable actor-local broad phase for the bounded *flat* recursion.
    // Every candidate point is within maxTravel of its real prior anchor; the
    // parent and midpoint tests lie inside the union AABB of those anchors.
    // BoundsIndex is conservative XY only. Keep original exact narrow phase,
    // blocker type order, scores, candidate enumeration and search budget.
    // Rebuild locally (other actors may mine a vein between their updateRig calls).
    let flatTrialObstacles = null;
    function flatObstacles() {
        if (flatTrialObstacles) return flatTrialObstacles;
        if (local || physicalFlat || old.length !== n) return null;
        const items = [];
        for (const o of w.barriers)
            if (!o.broken)
                items.push({
                    minX: o.x - o.r,
                    minY: o.y - o.r,
                    maxX: o.x + o.r,
                    maxY: o.y + o.r,
                    item: o,
                    barrier: true,
                    ordinal: items.length,
                });
        for (const v of w.veins)
            if (v.state)
                items.push({
                    minX: v.x - v.size,
                    minY: v.y - v.size,
                    maxX: v.x + v.size,
                    maxY: v.y + v.size,
                    item: v,
                    barrier: false,
                    ordinal: items.length,
                });
        const index = new BoundsIndex(items, 128);
        // All trial head offsets have length <= distance. The whip may permit
        // 5.5wu even when ordinary travel is smaller.
        const pad = Math.max(timeTravel(5.5), distance * 2.1 + timeTravel(2), distance) + 7 * k + 1e-8;
        flatTrialObstacles = old.map((p, i) => {
            const q = i ? old[i - 1] : { x: baseX, y: baseY };
            const found = index
                .query(p.x, p.y, q.x, q.y, pad)
                .slice()
                .sort((a, b) => a.ordinal - b.ordinal);
            return {
                barriers: found.filter((v) => v.barrier).map((v) => v.item),
                veins: found.filter((v) => !v.barrier).map((v) => v.item),
            };
        });
        return flatTrialObstacles;
    }
    // Large flat chain trials are pure queries against exact old anchors,
    // trail, pose and the already-proven per-part obstacle sets. Cache only
    // a failed trial of an identical native context. Head checks, whole-pose
    // validation and subsequent physical recovery remain live; no TTL or cap
    // on body size/travel/recursive budget is changed.
    let failedMemo = null;
    if (!local && !physicalFlat && a.ids.length > 12 && old.length === n && w.canMemoFlatRig?.()) {
        const key = [
            baseX,
            baseY,
            a.x,
            a.y,
            a.z,
            dx,
            dy,
            distance,
            k,
            n,
            spacing,
            oldPhase,
            previousBodyZ,
            a.wind,
            a.throwId,
            a.attackTailX,
            a.attackTailY,
            a.attackX,
            a.attackY,
            a.attackDirX,
            a.attackDirY,
            a.attackSide,
            w.width,
            w.height,
            old.length,
            oldTrail.length,
        ];
        if (a.evade) key.push(a.evade, a.evadeX, a.evadeY);
        for (const p of old) key.push(p.x, p.y, p.z);
        for (const p of oldTrail) key.push(p.x, p.y);
        const nearby = flatObstacles();
        for (const l of nearby) {
            key.push(l.barriers.length, l.veins.length);
            for (const o of l.barriers) key.push(o.x, o.y, o.r, o.kind, o.broken);
            for (const v of l.veins) key.push(v.x, v.y, v.size, v.height, v.support, v.state);
        }
        let actors = failedFlatTrials.get(w);
        if (!actors) {
            actors = new WeakMap();
            failedFlatTrials.set(w, actors);
        }
        const prior = actors.get(a);
        if (prior?.key.length === key.length && key.every((v, i) => Object.is(v, prior.key[i]))) failedMemo = prior;
        else {
            failedMemo = { key, failed: new Set() };
            actors.set(a, failedMemo);
        }
    }
    // Trial each real head displacement as an atomic constrained chain. A failed
    // candidate changes neither the tail, its history nor the movement phase.
    function trial(x, y, heading) {
        const trialKey = failedMemo
            ? [x, y, heading].map((v) => (Object.is(v, -0) ? '-0' : String(v))).join(',')
            : null;
        if (failedMemo?.failed.has(trialKey)) return null;
        const step = hypot(x - baseX, y - baseY),
            phase = oldPhase + step,
            trail = oldTrail.slice();
        if (!trail.length || hypot(trail[0].x - x, trail[0].y - y) > 0.35) trail.unshift({ x, y });
        let length = 0;
        const segmentLengths = [];
        for (let i = 1; i < trail.length; i++) {
            const d = hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y);
            segmentLengths[i] = d;
            length += d;
            if (length > spacing * 14) {
                trail.length = i + 1;
                break;
            }
        }
        if (trail.length > 620) trail.length = 620;
        function sample(s) {
            for (let i = 1; i < trail.length; i++) {
                let u = trail[i - 1],
                    v = trail[i],
                    d = segmentLengths[i];
                if (s <= d && d)
                    return {
                        x: u.x + ((v.x - u.x) * s) / d,
                        y: u.y + ((v.y - u.y) * s) / d,
                    };
                s -= d;
            }
            const p = trail.at(-1) || { x, y };
            return {
                x: p.x + DetMath.cos(heading) * s,
                y: p.y + DetMath.sin(heading) * s,
            };
        }
        const parts = [],
            head = { x, y, z: a.z + 9 * (physicalFlat ? contactScale : k) },
            travelLimit = Math.max(
                timeTravel(2.2),
                (local ? DetMath.hypot(step, a.z - previousBodyZ) : step) * 2.1 + timeTravel(2),
            ),
            firstHeading = old[0] ? DetMath.atan2(old[0].y - y, old[0].x - x) : heading;
        const localObstacles = flatObstacles();
        let budget = 160;
        // Only exact primary contacts can guide the inner chain search.
        // Wrapped plates retain the outer atomic whole-pose validation;
        // rechecking all wraps at every recursive terminal explodes work.
        // Narrow-phase lists are derived from each real prior anchor and
        // its existing bounded travel, not the entire nominal chain span.
        // This inner solver augmentation is only needed for an unwrapped
        // primary chain. Larger armored chains already have the complete
        // outer atomic sweep and its existing bounded recovery.
        const tall =
            a.ids.length <= 12
                ? w.veins.filter(
                      (v) => v.state && v.height >= 72 && hypot(v.x - x, v.y - y) < v.size + spacing * (n + 3),
                  )
                : [];
        const nearByPart =
            tall.length && old.length === n
                ? old.map((p, i) => {
                      const id = a.ids[i],
                          r = w.rocks[id],
                          rad = w.ownedPartRadius?.(a, id, i) ?? 7 * k;
                      return r
                          ? tall.filter(
                                (v) =>
                                    hypot(v.x - rockX(w, r), v.y - rockY(w, r)) <
                                    v.size +
                                        rad +
                                        travelLimit +
                                        DetMath.hypot(rockX(w, r) - p.x, rockY(w, r) - p.y) +
                                        3,
                            )
                          : [];
                  })
                : null;
        const tallNearby = !!w.veinPartSweep && !!w.ownedPartRadius && tall.length > 0;
        const primaryClear = (i, p) => {
            if (!tallNearby) return true;
            const id = a.ids[i],
                r = w.rocks[id];
            if (!r) return true;
            const candidates = nearByPart
                ? nearByPart[i]
                : tall.filter(
                      (v) =>
                          hypot(v.x - rockX(w, r), v.y - rockY(w, r)) <
                          v.size + w.ownedPartRadius(a, id, i) + hypot(p.x - rockX(w, r), p.y - rockY(w, r)),
                  );
            return (
                !candidates.length ||
                !w.veinPartSweep(w.rockMotion ? rockPoint(w, r) : r, p, w.ownedPartRadius(a, id, i), true, candidates)
            );
        };
        // Backtrack only when the nearest physically continuous option would block
        // a downstream joint. Candidate angles are relative to the actual previous
        // segment and preserve real bend and travel limits, not decorative poses.
        // Per-depth inputs depend only on this immutable trial, not on the
        // recursive parent or candidates. Preserve exact float evaluation and
        // candidate traversal while avoiding repeated trail samples on backtrack.
        const depthGuide = [];
        function guideAt(i) {
            if (depthGuide[i]) return depthGuide[i];
            const whipping = a.wind > 0 && a.throwId >= 0 && i >= Math.max(0, n - 3);
            const spring = snakeSpringPhase(a.evade),
                springing = a.evadeKind === 3 && spring.compression > 0 && !whipping;
            const weight = (i - Math.max(0, n - 3) + 1) / Math.min(3, n),
                curl = a.wind > 6 ? DetMath.sin((((12 - a.wind) / 6) * Math.PI) / 2) : (a.wind - 1) / 5,
                tailGoal = {
                    x:
                        (a.attackTailX ?? a.attackX) -
                        (a.attackDirY || 0) * 38 * k * weight * curl * (a.attackSide || 1),
                    y:
                        (a.attackTailY ?? a.attackY) +
                        (a.attackDirX || 0) * 38 * k * weight * curl * (a.attackSide || 1),
                },
                trailGuide = whipping
                    ? a.wind > 6
                        ? tailGoal
                        : { x: a.attackX, y: a.attackY }
                    : sample((i + 1) * spacing),
                // A real lateral S-coil guides the already linked stones during
                // charge. Existing candidate angle, exact link, terrain/body
                // collision and per-part travel all remain the acceptance rules.
                u = (i + 1) / n,
                coil = spring.compression / 0.1,
                side = spacing * 1.5 * coil * DetMath.sin(2 * Math.PI * u),
                pull = spacing * 0.6 * coil * u,
                guide = springing
                    ? {
                          x: trailGuide.x - (a.evadeY || 0) * side + (a.evadeX || 0) * pull,
                          y: trailGuide.y + (a.evadeX || 0) * side + (a.evadeY || 0) * pull,
                      }
                    : trailGuide,
                wave = DetMath.sin(phase / (18 * k) - i * 0.58) * 0.2;
            return (depthGuide[i] = { whipping, springing, guide, wave });
        }
        function solve(i, parent, dir) {
            if (i === n) return true;
            if (--budget <= 0) return false;
            const { whipping, springing, guide, wave } = guideAt(i),
                raw = DetMath.atan2(guide.y - parent.y, guide.x - parent.x),
                want = dir + clamp(bend(raw - dir) + wave, -0.75, 0.75),
                prior = old[i] ? DetMath.atan2(old[i].y - parent.y, old[i].x - parent.x) : want;
            const opts = [
                    prior,
                    want,
                    dir,
                    prior + 0.06,
                    prior - 0.06,
                    prior + 0.14,
                    prior - 0.14,
                    prior + 0.28,
                    prior - 0.28,
                    prior + 0.48,
                    prior - 0.48,
                    dir + 0.78,
                    dir - 0.78,
                    want + 0.12,
                    want - 0.12,
                ],
                seen = new Set();
            const limit = i === 0 ? 0.85 : 0.78;
            let scored = [];
            for (const opt of opts) {
                const angle = dir + clamp(bend(opt - dir), -limit, limit),
                    key = Math.round(angle * 1000);
                if (seen.has(key)) continue;
                seen.add(key);
                const point = physicalFlat
                    ? cachedFlatPoint(
                          parent,
                          angle,
                          spacing,
                          ordinaryPhysicalFlat ? Math.max(9 * contactScale, oldRadii[i] * ratio) : oldRadii[i] * ratio,
                      )
                    : snakePoint(w, a, parent, angle, spacing, old[i], travelLimit, k, local);
                if (!point) continue;
                const { x: px, y: py, z: pz } = point,
                    move = old[i] ? hypot(px - old[i].x, py - old[i].y, local || physicalFlat ? pz - old[i].z : 0) : 0;
                if (
                    old.length === n &&
                    move > (whipping || springing ? Math.max(travelLimit, timeTravel(5.5)) : travelLimit)
                )
                    continue;
                if (
                    physicalFlat
                        ? !flatPrimaryLegal(i, point, parent)
                        : !free(w, px, py, 7 * k, local ? pz : 0, tallNearby, localObstacles?.[i]) ||
                          !primaryClear(i, point) ||
                          !free(
                              w,
                              (px + parent.x) / 2,
                              (py + parent.y) / 2,
                              5 * k,
                              local ? (pz + parent.z) / 2 : 0,
                              tallNearby,
                              localObstacles?.[i],
                          ) ||
                          (old[i] &&
                              !free(
                                  w,
                                  (px + old[i].x) / 2,
                                  (py + old[i].y) / 2,
                                  5 * k,
                                  local ? (pz + old[i].z) / 2 : 0,
                                  tallNearby,
                                  localObstacles?.[i],
                              ))
                )
                    continue; // Non-adjacent primary stones have a conservative physical exclusion diameter.
                // Adjacent links may touch as intended; the whole body may curve but cannot
                // fold through itself into a single overlapping pile.
                const sep = spacing * 0.72;
                if (i >= 2 && hypot(px - x, py - y) < sep) continue;
                let overlaps = false;
                for (let j = 0; j < Math.max(0, i - 1); j++) {
                    const q = parts[j];
                    if (hypot(px - q.x, py - q.y) < sep) {
                        overlaps = true;
                        break;
                    }
                }
                if (overlaps) continue;
                scored.push({
                    p: point,
                    dir: angle,
                    score: whipping
                        ? hypot(px - guide.x, py - guide.y) * 2 + move * 0.08
                        : springing
                          ? hypot(px - guide.x, py - guide.y) * 1.4 + move * 0.28
                          : old[i]
                            ? move * 0.8 + hypot(px - guide.x, py - guide.y) * 0.19
                            : hypot(px - guide.x, py - guide.y),
                });
            }
            scored.sort((a, b) => a.score - b.score);
            for (const c of scored) {
                parts[i] = c.p;
                if (solve(i + 1, c.p, c.dir)) return true;
            }
            parts.length = i;
            return false;
        }
        if (!solve(0, head, firstHeading)) {
            if (failedMemo) {
                if (failedMemo.failed.size >= 256) failedMemo.failed.clear();
                failedMemo.failed.add(trialKey);
            }
            return null;
        }
        const flatPose = physicalFlat
            ? flatShellTransaction(w, a, g, {
                  parts,
                  x,
                  y,
                  spacing,
                  contactScale,
                  previousContactScale,
                  solids: flatSolids,
                  rigSocket,
                  snakeSegmentFor,
                  nearMemo: flatNearMemo,
                  failureMemo: flatFailureMemo,
              })
            : null;
        if (physicalFlat && !flatPose) return null;
        return {
            ...(physicalFlat ? { flatPose, contactScale } : {}),
            parts,
            trail,
            phase,
            span: Math.max(...parts.map((p) => hypot(p.x - x, p.y - y)), 0),
            x,
            y,
        };
    }
    let result = null;
    if (
        !local &&
        !physicalFlat &&
        distance < 0.001 &&
        oldValid &&
        !a.wind &&
        !a.evade &&
        Math.abs(targetSpacing - previousSpacing) < 0.001
    ) {
        g.phase = oldPhase;
        g.spacing = previousSpacing;
        g.blocked = false;
        g.validContacts = Array(n).fill(true);
        a.contactCount = n;
        a.supportCount = n;
        a.rigSpan = Math.max(...old.map((p) => hypot(p.x - baseX, p.y - baseY)), 0);
        a.traction = clamp(n / 2, 0, 1);
        return;
    }
    const headLimit = Math.max(7 * k, 10 + Math.sqrt(a.mass) * 3.4),
        turn = clamp(bend(desiredHeading - oldHeading), -timeTravel(0.2), timeTravel(0.2));
    const candidates =
        distance > 0.001
            ? [
                  [dx, dy],
                  [dx * 0.55, dy * 0.55],
                  [dx * 0.25, dy * 0.25],
                  [dx * 0.7 - dy * 0.36, dy * 0.7 + dx * 0.36],
                  [dx * 0.7 + dy * 0.36, dy * 0.7 - dx * 0.36],
              ]
            : [[0, 0]];
    const useTensionFirst =
        local &&
        old.length === n &&
        (falling ||
            Math.abs(a.z - previousBodyZ) > 0.05 ||
            (g.heightAware && old.some((p) => !snakeContact(w, a, p, previousContactScale))));
    if (!useTensionFirst)
        for (const [mx, my] of candidates) {
            const x = baseX + mx,
                y = baseY + my;
            if (!free(w, x, y, headLimit, local ? a.z + 9 * k : 0) && distance > 0.001) continue;
            for (const h of [
                oldHeading + turn,
                oldHeading,
                oldHeading + 0.22,
                oldHeading - 0.22,
                ...(!old.length
                    ? [desiredHeading + Math.PI / 2, desiredHeading - Math.PI / 2, desiredHeading + Math.PI]
                    : []),
            ]) {
                result = trial(x, y, h);
                if (result) break;
            }
            if (result) break;
        }
    // A tightly folded but valid coil can defeat the finite articulated
    // search even when the entire shape has a legal small displacement.
    // Translate every real primary anchor by the same bounded movement;
    // neither bend/spacing nor self-separation changes. This is a physical
    // recovery motion, not a teleport or geometry relaxation.
    if (physicalFlat && !result && oldValid && distance > 0.001) {
        for (const [mx, my] of candidates) {
            const x = baseX + mx,
                y = baseY + my;
            if (!free(w, x, y, headLimit)) continue;
            const parts = old.map((p) => ({ x: p.x + mx, y: p.y + my, z: p.z }));
            if (
                !parts.every((p, i) => {
                    const q = i ? parts[i - 1] : { x, y, z: flatOldRoot.z },
                        o = flatCenter(i),
                        op = i ? flatCenter(i - 1) : flatOldRoot,
                        rr = oldRadii[i],
                        pr = i ? oldRadii[i - 1] : 10 * (1 + 0.11 * Math.sqrt(Math.max(0, a.corePower || 0) / 8));
                    return (
                        flatSphereSweep(w, o, p, rr, flatSolids) &&
                        flatLinkSweep(op, o, q, p, Math.min(rr, pr) * 0.65, flatSolids)
                    );
                })
            )
                continue;
            const flatPose = flatShellTransaction(w, a, g, {
                parts,
                x,
                y,
                spacing: previousSpacing,
                contactScale: previousContactScale,
                previousContactScale,
                solids: flatSolids,
                rigSocket,
                snakeSegmentFor,
                nearMemo: flatNearMemo,
                failureMemo: flatFailureMemo,
            });
            if (!flatPose) continue;
            spacing = previousSpacing;
            result = {
                parts,
                flatPose,
                contactScale: previousContactScale,
                trail: [{ x, y }, ...parts.map((p) => ({ x: p.x, y: p.y }))],
                phase: oldPhase + hypot(mx, my),
                span: Math.max(...parts.map((p) => hypot(p.x - x, p.y - y)), 0),
                x,
                y,
            };
            break;
        }
    }
    if (!local && !physicalFlat && !result && oldValid && distance > 0.001) {
        spacing = previousSpacing;
        const sep = spacing * 0.72;
        const selfClear = old.every(
            (p, i) =>
                (i < 2 || hypot(p.x - baseX, p.y - baseY) >= sep - 0.01) &&
                old.slice(0, Math.max(0, i - 1)).every((q) => hypot(p.x - q.x, p.y - q.y) >= sep - 0.01),
        );
        if (selfClear)
            for (const [mx, my] of candidates) {
                const x = baseX + mx,
                    y = baseY + my;
                if (!free(w, x, y, headLimit) || !free(w, baseX + mx * 0.5, baseY + my * 0.5, headLimit)) continue;
                const parts = old.map((p) => ({ x: p.x + mx, y: p.y + my, z: p.z }));
                const legal = parts.every((p, i) => {
                    const q = i ? parts[i - 1] : { x, y },
                        src = old[i],
                        srcQ = i ? old[i - 1] : { x: baseX, y: baseY };
                    return (
                        free(w, p.x, p.y, 7 * k) &&
                        free(w, (p.x + src.x) / 2, (p.y + src.y) / 2, 7 * k) &&
                        free(w, (p.x + q.x) / 2, (p.y + q.y) / 2, 5 * k) &&
                        free(w, (p.x + q.x + src.x + srcQ.x) / 4, (p.y + q.y + src.y + srcQ.y) / 4, 5 * k)
                    );
                });
                if (!legal) continue;
                // Recovery uses the actually translated spine as its path seed,
                // preventing stale previous head history from re-jamming it.
                result = {
                    parts,
                    trail: [{ x, y }, ...parts.map((p) => ({ x: p.x, y: p.y }))],
                    phase: oldPhase + hypot(mx, my),
                    span: Math.max(...parts.map((p) => hypot(p.x - x, p.y - y)), 0),
                    x,
                    y,
                };
                break;
            }
    }
    // A descending head can load a tail that is still on the upper bank.
    // Solve this local whole-chain tension against real floor heights; shorten
    // the integrated root step if necessary rather than dragging plates into
    // solid ground or stretching a link. No new drive or contact is invented.
    if (!result && local && old.length === n) {
        const rootZ = a.z,
            deltaZ = rootZ - previousBodyZ,
            limit = Math.max(timeTravel(6), Math.min(timeTravel(16), DetMath.hypot(dx, dy, deltaZ) + timeTravel(5)));
        // The local distance projection must solve solid contacts in-loop;
        // rejecting only at the end cannot resolve a chain caught against a pillar.
        // The same solid geometry used by free() must participate in the
        // iterative solver, including ordinary landscape boulders. Otherwise
        // a distant tail contact rejects every correct root/length candidate.
        const localSolids = [
            ...w.veins
                .filter((v) => v.state)
                .map((v) => ({
                    x: v.x,
                    y: v.y,
                    size: v.size,
                    top: v.support ? v.height : v.height >= 72 ? v.height : 20,
                })),
            ...w.barriers
                .filter((v) => !v.broken)
                .map((v) => ({
                    x: v.x,
                    y: v.y,
                    size: v.r,
                    top: v.r * (v.kind ? 0.52 : 0.68) + 4,
                })),
        ];
        const obstacles = old.map((p) =>
            localSolids.filter((v) => hypot(v.x - p.x, v.y - p.y) < v.size + 7 * k + limit + spacing),
        );
        for (const fraction of [1, 0.8, 0.6, 0.4, 0.2, 0]) {
            const x = baseX + dx * fraction,
                y = baseY + dy * fraction,
                candidateZ = previousBodyZ + deltaZ * fraction,
                priorFloor = faultFloor(w, baseX, baseY, previousBodyZ),
                candidateFloor = faultFloor(w, x, y, candidateZ),
                // A grounded ramp is a constraint on the root, not an
                // arbitrary point between two heights.
                rampFollow =
                    !a.air &&
                    priorFloor &&
                    candidateFloor &&
                    (priorFloor.kind === 'ramp' || candidateFloor.kind === 'ramp') &&
                    Math.abs(previousBodyZ - priorFloor.z) <= 0.25 &&
                    Math.abs(candidateFloor.z - priorFloor.z) <= 7.2 &&
                    Math.abs(rootZ - (faultFloor(w, a.x, a.y, rootZ)?.z ?? rootZ)) <= 0.25,
                z = rampFollow ? candidateFloor.z : candidateZ,
                head = { x, y, z: z + 9 * contactScale },
                parts = old.map((p, i) => ({
                    x: p.x + dx * fraction * (1 - i / n),
                    y: p.y + dy * fraction * (1 - i / n),
                    z: p.z,
                }));
            const floorFor = (p, i) =>
                faultFloor(w, p.x, p.y, Math.max(p.z, old[i].z) - 9 * contactScale + 0.03)?.z ?? 0;
            const limitPoint = (p, i) => {
                const target = floorFor(p, i) + 9 * contactScale;
                p.z = Math.max(p.z, target);
                const q = old[i];
                for (const v of obstacles[i]) {
                    if (p.z >= v.top) continue;
                    const px = p.x - v.x,
                        py = p.y - v.y,
                        len = hypot(px, py) || 1e-6,
                        required = v.size + 7 * k + 0.001;
                    if (len < required) {
                        const ox = q.x - v.x,
                            oy = q.y - v.y,
                            ol = hypot(ox, oy) || 1;
                        p.x = v.x + (len > 1e-5 ? px / len : ox / ol) * required;
                        p.y = v.y + (len > 1e-5 ? py / len : oy / ol) * required;
                    }
                }
                const dist = hypot(p.x - q.x, p.y - q.y, p.z - q.z);
                if (dist > limit) {
                    const t = limit / dist;
                    p.x = q.x + (p.x - q.x) * t;
                    p.y = q.y + (p.y - q.y) * t;
                    p.z = q.z + (p.z - q.z) * t;
                }
            };
            for (let i = 0; i < n; i++) {
                const p = parts[i],
                    target = floorFor(p, i) + 9 * contactScale;
                if (p.z > target) p.z = Math.max(target, p.z - Math.max(1, Math.abs(deltaZ) * fraction));
                limitPoint(p, i);
            }
            // Solve the collision of the connecting link and
            // non-adjacent links as constraints, not just reject a
            // converged length solution whose midpoint is obstructed.
            const projectContacts = () => {
                for (let i = 0; i < n; i++) {
                    const p = parts[i],
                        q = i ? parts[i - 1] : head;
                    let mx = (p.x + q.x) * 0.5,
                        my = (p.y + q.y) * 0.5,
                        mz = (p.z + q.z) * 0.5;
                    for (const v of obstacles[i]) {
                        if (mz >= v.top) continue;
                        const dx = mx - v.x,
                            dy = my - v.y,
                            d = hypot(dx, dy) || 1e-6,
                            R = v.size + 5 * k + 0.002;
                        if (d >= R) continue;
                        const ox = ((R - d) * dx) / d,
                            oy = ((R - d) * dy) / d;
                        p.x += ox * (i ? 1 : 2);
                        p.y += oy * (i ? 1 : 2);
                        if (i) {
                            q.x += ox;
                            q.y += oy;
                            limitPoint(q, i - 1);
                        }
                        limitPoint(p, i);
                        mx = (p.x + q.x) * 0.5;
                        my = (p.y + q.y) * 0.5;
                        mz = (p.z + q.z) * 0.5;
                    }
                }
                const sep = spacing * 0.72;
                for (let i = 2; i < n; i++)
                    for (let j = 0; j < i - 1; j++) {
                        const p = parts[i],
                            q = parts[j],
                            dx = p.x - q.x,
                            dy = p.y - q.y,
                            dz = p.z - q.z,
                            d = hypot(dx, dy, dz) || 1e-6;
                        if (d >= sep) continue;
                        const f = (sep - d) / (2 * d);
                        p.x += dx * f;
                        p.y += dy * f;
                        p.z += dz * f;
                        q.x -= dx * f;
                        q.y -= dy * f;
                        q.z -= dz * f;
                        limitPoint(p, i);
                        limitPoint(q, j);
                    }
            };
            for (let iter = 0; iter < 100; iter++) {
                for (let i = 0; i < n; i++) {
                    const p = parts[i],
                        q = i ? parts[i - 1] : head,
                        xx = p.x - q.x,
                        yy = p.y - q.y,
                        zz = p.z - q.z,
                        len = hypot(xx, yy, zz) || 1,
                        d = ((len - spacing) / len) * (i ? 0.5 : 1);
                    p.x -= xx * d;
                    p.y -= yy * d;
                    p.z -= zz * d;
                    if (i) {
                        q.x += xx * d;
                        q.y += yy * d;
                        q.z += zz * d;
                        limitPoint(q, i - 1);
                    }
                    limitPoint(p, i);
                }
                for (let i = n - 1; i >= 0; i--) {
                    const p = parts[i],
                        q = i ? parts[i - 1] : head,
                        xx = p.x - q.x,
                        yy = p.y - q.y,
                        zz = p.z - q.z,
                        len = hypot(xx, yy, zz) || 1,
                        d = ((len - spacing) / len) * (i ? 0.5 : 1);
                    p.x -= xx * d;
                    p.y -= yy * d;
                    p.z -= zz * d;
                    if (i) {
                        q.x += xx * d;
                        q.y += yy * d;
                        q.z += zz * d;
                        limitPoint(q, i - 1);
                    }
                    limitPoint(p, i);
                }
                projectContacts();
                if (
                    iter % 8 === 7 &&
                    parts.every((p, i) => {
                        const q = i ? parts[i - 1] : head;
                        return (
                            Math.abs(hypot(p.x - q.x, p.y - q.y, p.z - q.z) - spacing) < 0.04 &&
                            p.z >= floorFor(p, i) + 9 * contactScale - 0.01 &&
                            free(w, p.x, p.y, 7 * k, p.z) &&
                            free(w, (p.x + q.x) / 2, (p.y + q.y) / 2, 5 * k, (p.z + q.z) / 2) &&
                            parts
                                .slice(0, Math.max(0, i - 1))
                                .every((q) => hypot(p.x - q.x, p.y - q.y, p.z - q.z) >= spacing * 0.72 - 0.01)
                        );
                    })
                )
                    break;
            }
            const legal = parts.every((p, i) => {
                const q = i ? parts[i - 1] : head;
                return (
                    Math.abs(hypot(p.x - q.x, p.y - q.y, p.z - q.z) - spacing) < 0.08 &&
                    p.z >= floorFor(p, i) + 9 * contactScale - 0.03 &&
                    free(w, p.x, p.y, 7 * k, p.z) &&
                    free(w, (p.x + q.x) / 2, (p.y + q.y) / 2, 5 * k, (p.z + q.z) / 2) &&
                    parts
                        .slice(0, Math.max(0, i - 1))
                        .every((q) => hypot(p.x - q.x, p.y - q.y, p.z - q.z) >= spacing * 0.72 - 0.01)
                );
            });
            if (!legal) continue;
            const actualFloor = faultFloor(w, x, y, z);
            if (actualFloor && z < actualFloor.z - 0.015) continue;
            a.z = z;
            const rootFloor = faultFloor(w, x, y, z);
            if (rootFloor) {
                a.groundZ = rootFloor.z;
                a.groundId = rootFloor.id;
            }
            if (rampFollow) a.vz = 0;
            else if (fraction < 1) a.vz = Math.max(a.vz, (z - previousBodyZ) / DT);
            a.grounded = +(Math.abs(z - a.groundZ) < 0.015 && a.vz === 0);
            result = {
                x,
                y,
                parts,
                contactScale,
                span: Math.max(...parts.map((p) => hypot(p.x - x, p.y - y)), 0),
                phase: oldPhase + hypot(x - baseX, y - baseY),
                trail: [{ x, y }, ...parts.map((p) => ({ x: p.x, y: p.y }))],
            };
            g.bodyZ = z;
            break;
        }
    }
    if (result) {
        a.x = result.x;
        a.y = result.y;
        g.segments = result.parts;
        g.spacing = spacing;
        g.contactScale = result.contactScale ?? k;
        g.trail = result.trail;
        g.phase = result.phase;
        g.blocked = false;
        g.heightAware = local || physicalFlat;
        if (physicalFlat) g.flatPhysicalPose = result.flatPose;
        g.validContacts =
            falling || (a.faultMotion && !a.grounded)
                ? Array(n).fill(false)
                : local
                  ? g.segments.map((p) => snakeContact(w, a, p, g.contactScale))
                  : Array(n).fill(true);
        a.contactCount = g.validContacts.filter(Boolean).length;
        a.supportCount = n;
        a.rigSpan = result.span;
        a.traction = clamp(a.contactCount / 2, 0, 1);
        if (distance > 0.001 && hypot(a.x - baseX, a.y - baseY) < distance * 0.95) {
            a.vx = (a.x - baseX) / DT;
            a.vy = (a.y - baseY) / DT;
        }
        return;
    }
    if (physicalFlat)
        g.flatPhysicalPose = Object.fromEntries(Array.from(a.ids, (id) => [id, rockPoint(w, w.rocks[id])]));
    a.x = baseX;
    a.y = baseY;
    a.vx = a.vy = 0;
    // Reject a 3D chain transaction atomically. The root may not fall
    // independently of retained primary points after a failed solve.
    // Gravity is integrated again next tick from the committed height.
    if (local && old.length) {
        a.z = previousBodyZ;
        a.vz = 0;
        const f = faultFloor(w, baseX, baseY, a.z);
        if (f) {
            a.groundZ = f.z;
            a.groundId = f.id;
            a.grounded = +(Math.abs(a.z - f.z) < 0.015);
        }
        g.bodyZ = previousBodyZ;
    }
    g.phase = oldPhase;
    g.blocked = true;
    g.segments = old;
    g.spacing = previousSpacing;
    g.contactScale = previousContactScale;
    g.validContacts =
        a.faultMotion && !a.grounded
            ? Array(n).fill(false)
            : physicalFlat
              ? old.map((p, i) => flatSphereSweep(w, p, p, oldRadii[i], flatSolids))
              : old.map((p) => (local ? snakeContact(w, a, p, previousContactScale) : free(w, p.x, p.y, 7 * k)));
    const contacts = g.validContacts.filter(Boolean).length;
    a.contactCount = contacts;
    a.supportCount = n;
    a.rigSpan = Math.max(...old.map((p) => hypot(p.x - baseX, p.y - baseY)), 0);
    // Valid old contact patches remain real supports despite a rejected step.
    // A later user intent may therefore move away from the wall without rolling.
    a.traction = clamp(contacts / Math.max(2, n), 0, 1);
    return;
}
