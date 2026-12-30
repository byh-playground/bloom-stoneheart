import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { W, H, clamp, scale, coreRadius } from './world-display-shared.js';
import { advanceReference, tickDeadline } from './time.js';
import { countSupportIds } from './owner-id-table.js';
import { footSlots } from './rig.js';
import { tunnelWidth } from './bare-core-clearance.js';
import { FAULT_SITE, GALLERY_SITE, GALLERY_REEF, faultAt, reservedFault } from './fault-site.js';
import { actualVeinSpawnOccupied } from './vein-spawn-occupancy.js';
import { isGalleryShore } from './gallery-shore.js';
import { isAuthoredSlopeSource, isSlopeShoulder, sampleSlopeShoulder } from './slope-mineral.js';
import { isAuthoredScreeSource } from './fault-scree.js';

// Native vein lifecycle: physical deposits, mining wind/contact, actual rock
// emission, depleted support invalidation and deterministic reserve respawn.
// All state stays on the same current world/actor/typed rock owner.
// Physical deposit footprint and height. The starter passage retains low seams
// regardless of material; deep-field pillars are tall enough to create cover
// against full-grown golems. A respawn preserves the original deposit geometry.
export function veinGeometry(k, x) {
    return { size: 24, height: x <= 1100 || k === 0 ? 32.4 : k === 1 ? 72 : 108 };
}
export function createVein(w, x, y, k, hp = 16) {
    const v = {
        id: w.veins.length,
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
    w.veins.push(v);
    return v;
}
function validSupportVein(w, x, y, size, self, d) {
    return (
        ([FAULT_SITE, ...(w.gallery ? [GALLERY_SITE] : [])].some((s) =>
            s.centers.some((c) => c.x === x && c.y === y && c.size === size),
        ) ||
            (w.reef &&
                x === GALLERY_REEF.x &&
                y === GALLERY_REEF.y &&
                size === GALLERY_REEF.size &&
                self.height === GALLERY_REEF.height)) &&
        w.barriers.every((b) => b.broken || d(b, { x, y }) >= b.r + size) &&
        w.veins.every((v) => v === self || v.support || !v.state || d(v, { x, y }) >= v.size + size)
    );
}
function validOrdinaryVeinSite(x, y, size, self, allowSlope) {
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
    return true;
}
export function validVein(w, x, y, size, self, avoidActors, allowSlope, api) {
    const { d, radius, heartPose } = api;
    if (w.gallery && !self?.support && reservedFault(GALLERY_SITE, x, y, size) && !isGalleryShore(self, x, y, size))
        return false;
    if (self?.support) return validSupportVein(w, x, y, size, self, d);
    if (!validOrdinaryVeinSite(x, y, size, self, allowSlope)) return false;
    if (
        x - size < 55 ||
        x + size > W - 55 ||
        y - size < 55 ||
        y + size > H - 55 ||
        (x < 1100 && Math.abs(y - 1200) + size + 8 > tunnelWidth(x))
    )
        return false;
    return (
        !w.barriers.some((b) => !b.broken && DetMath.hypot(x - b.x, y - b.y) < b.r + size + 12) &&
        !w.veins.some((v) => v !== self && v.state && DetMath.hypot(x - v.x, y - v.y) < v.size + size + 22) &&
        (!avoidActors ||
            (w.actors.every((a) => !a.life || DetMath.hypot(x - a.x, y - a.y) > radius(a) + size + 180) &&
                (!self || !actualVeinSpawnOccupied(w, x, y, size, self, heartPose, coreRadius, scale))))
    );
}
function clearMining(a) {
    a.mineTarget = -1;
    a.mineWind = 0;
    a.mineHitZ = 18;
}
function tallMineReach(w, a, { partSize, dRock }) {
    // Mining contact considers the actual owned pose, not the nominal actor
    // radius. Its geometry is immutable throughout this target scan. Cache
    // exact per-part radius lazily, and reject only fully disjoint XY bounds.
    let mineralParts = null,
        minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
    return (v) => {
        if (mineralParts === null) {
            mineralParts = [];
            for (let j = 0; j < a.ids.length; j++) {
                const id = a.ids[j],
                    r = w.rocks[id],
                    rad = partSize(a, id, j) * 0.48;
                if (w.rockMotion.owner[r.id] !== a.id) continue;
                mineralParts.push({ r, rad });
                const pad = rad + 8 + 1e-7;
                minX = Math.min(minX, w.rockMotion.x[r.id] - pad);
                minY = Math.min(minY, w.rockMotion.y[r.id] - pad);
                maxX = Math.max(maxX, w.rockMotion.x[r.id] + pad);
                maxY = Math.max(maxY, w.rockMotion.y[r.id] + pad);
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
                    Math.max(0, dRock(w, r, v) - v.size),
                    Math.max(0, -w.rockMotion.z[r.id], w.rockMotion.z[r.id] - v.height) / 0.95,
                ) <=
                rad + 8,
        );
    };
}
function supportMineReach(a, v, mx, my, dd, radius) {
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
        return false;
    return true;
}
function noticeLockedVein(w, a, v, preview) {
    if (!preview && !a.id && !(a.seenLocks & (1 << v.k))) {
        a.seenLocks |= 1 << v.k;
        w.event('locked', v.x, v.y, a.id, v.k);
        Object.assign(w.events.at(-1), { vein: v.id, rock: -1 });
    }
}
function scanMineTarget(w, a, mx, my, preview, api) {
    const { d, radius, canAbsorb } = api;
    let best = null,
        dist = Infinity;
    const reachesTall = tallMineReach(w, a, api);
    for (const v of w.veins) {
        if (!v.state) continue;
        let dd = d(a, v);
        // A walkable support is also a finite ore source. Only deliberate lower
        // side approach against its physical wall invokes existing auto-mining;
        // pausing on a bridge does not silently eat the route under the player.
        // AI shares the same intent/contact test. Ordinary auto-mining unchanged.
        if (v.support && !supportMineReach(a, v, mx, my, dd, radius)) continue;
        if (dd > radius(a) + v.size + 12 && (v.height < 72 || !reachesTall(v))) continue;
        if (!canAbsorb(a, v)) {
            noticeLockedVein(w, a, v, preview);
            continue;
        }
        if (dd < dist) {
            dist = dd;
            best = v;
        }
    }
    advanceMining(w, a, best, dist, preview);
}
function advanceMining(w, a, best, dist, preview) {
    if (!best) {
        clearMining(a);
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
        if (best.hp <= n) clearMining(a);
        return;
    }
    if (!w.fractureVein(best, a.id, n, dx, dy, 'mine', a.mineHitZ)) return;
    if (!best.state) clearMining(a);
}
export function mineTick(w, a, mx, my, preview, api) {
    if (
        !a.life ||
        (a.footIds
            ? countSupportIds(a.footIds) < 2 || w.projectile(a) < 0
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
        clearMining(a);
        return;
    }
    scanMineTarget(w, a, mx, my, preview, api);
}
function emitFractureRocks(w, v, n, dx, dy, hitZ, ids, serials) {
    for (let i = 0; i < n; i++) {
        const phi = (i - (n - 1) / 2) * 0.46 + (w.phase === 1 ? DetMath.sin((v.maxHp - v.hp) * 1.21) * 0.37 : 0),
            ux = dx * DetMath.cos(phi) - dy * DetMath.sin(phi),
            uy = dy * DetMath.cos(phi) + dx * DetMath.sin(phi),
            r = w.rock(v.x + ux * v.size, v.y + uy * v.size, v.k);
        if (!r) break;
        w.rockMotion.z[r.id] = v.support
            ? Math.max(v.base + 8, Math.min(8, hitZ))
            : Math.min(v.height, Math.max(14, hitZ - 4) + (i % 2) * 4);
        const impulse = 55 + (w.phase === 1 ? 13 * DetMath.sin((v.maxHp - v.hp + i) * 2.39996) : 0);
        w.rockMotion.vx[r.id] = ux * impulse;
        w.rockMotion.vy[r.id] = uy * impulse;
        w.rockMotion.vz[r.id] = 76 + i * 7;
        ids.push(r.id);
        serials.push(r.serial);
    }
}
function invalidateLostSupportFoot(w, a, v, id) {
    const r = w.rocks[id];
    if (
        r &&
        w.rockMotion.planted[r.id] &&
        w.groundSupportAt(w.rockMotion.x[r.id], w.rockMotion.y[r.id], w.rockMotion.z[r.id]).id !== v.id &&
        DetMath.hypot(w.rockMotion.x[r.id] - v.x, w.rockMotion.y[r.id] - v.y) <= v.size
    ) {
        const q = w.groundSupportAt(w.rockMotion.x[r.id], w.rockMotion.y[r.id], w.rockMotion.z[r.id]);
        if (q.z < a.z - 8) {
            w.rockMotion.planted[r.id] = 0;
            const f = a.gait?.feet?.find((f) => f?.id === id);
            if (f) f.invalid = true;
            const f2 = a.rig?.legs?.find((f) => f?.id === id);
            if (f2) f2.planted = false;
        }
    }
}
function invalidateLostSupportActor(w, a, v) {
    const floor = w.groundSupportAt(a.x, a.y, a.z);
    a.groundZ = floor.z;
    a.groundId = floor.id;
    if (a.z > floor.z + 0.015) {
        a.grounded = 0;
        a.contactCount = 0;
        a.traction = 0;
    }
    for (const id of a.ids) invalidateLostSupportFoot(w, a, v, id);
}
function breakVein(w, v, cause, api) {
    v.state = 0;
    if (v.support)
        for (const a of w.actors) {
            if (a.faultMotion || faultAt(w, a.x, a.y, 30)) invalidateLostSupportActor(w, a, v);
        }
    v.respawnAt = v.support ? Number.MAX_SAFE_INTEGER : tickDeadline(w.t, 150 + Math.floor(api.rnd(w) * 151));
    w.event('veinBreak', v.x, v.y, -1, v.id);
    Object.assign(w.events.at(-1), {
        mat: v.k,
        generation: v.generation,
        cause,
    });
}
export function fractureVein(w, v, who, requested, dx, dy, cause, hitZ, api) {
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
    emitFractureRocks(w, v, n, dx, dy, hitZ, ids, serials);
    if (!ids.length) return 0;
    v.hp -= ids.length;
    w.event('mine', v.x, v.y, who, v.id);
    Object.assign(w.events.at(-1), {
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
    if (v.hp <= 0) breakVein(w, v, cause, api);
    return ids.length;
}
function findVeinRespawn(w, v, api) {
    for (let attempt = 0; attempt < 32; attempt++) {
        // One finite slope resource population, no special spawn timer or
        // player-interaction trigger. The existing world RNG picks the site;
        // ordinary world candidates and existing safety checks still apply.
        const vacancy = w.phase === 1 && v.k === 1 && !w.veins.some((s) => s !== v && s.state && s.slopeSource);
        const shoulder =
            attempt < 3 && vacancy && api.rnd(w) < 0.35
                ? sampleSlopeShoulder(FAULT_SITE, v.size, api.rnd(w), api.rnd(w), api.rnd(w))
                : null;
        const x = shoulder?.x ?? 1130 + api.rnd(w) * (W - 1260),
            y = shoulder?.y ?? 150 + api.rnd(w) * (H - 300);
        if (api.d(v, { x, y }) < 350 || !w.validVein(x, y, v.size, v, true, !!shoulder)) continue;
        v.x = x;
        v.y = y;
        v.slopeSource = +!!shoulder;
        return true;
    }
    return false;
}
function shedOrdinaryVein(w, v, api) {
    const ids = [];
    for (let i = 0; i < 4 && v.hp > 1; i++) {
        const phi = (i * api.TAU) / 4,
            r = w.rock(v.x + DetMath.cos(phi) * (v.size + 20), v.y + DetMath.sin(phi) * (v.size + 20), 0);
        if (!r) break;
        v.hp--;
        ids.push(r.id);
    }
    if (ids.length) {
        w.event('veinShed', v.x, v.y, -1, v.id);
        Object.assign(w.events.at(-1), {
            mat: 0,
            generation: v.generation,
            hp: v.hp,
            rockIds: ids,
        });
    }
}
export function respawnVeins(w, api) {
    for (const v of w.veins) {
        if (v.support || v.state || w.t < v.respawnAt) continue;
        if (!findVeinRespawn(w, v, api)) {
            v.respawnAt = tickDeadline(w.t, 60);
            continue;
        }
        v.state = 1;
        v.hp = v.maxHp;
        v.generation++;
        v.respawnAt = 0;
        // A newly exposed ordinary vein has loose rubble at its edges. Debit actual
        // stored rock from the new source so bare travelers always have a recovery route.
        if (v.k === 0) shedOrdinaryVein(w, v, api);
        w.event('veinSpawn', v.x, v.y, -1, v.id);
        Object.assign(w.events.at(-1), { mat: v.k, generation: v.generation });
    }
}
