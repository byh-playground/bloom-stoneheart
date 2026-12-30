import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { fluidVelocity } from './water-physics.js';
export const LEGACY_FAULT_SITE = Object.freeze({
    x0: 1790,
    x1: 1910,
    y0: 1370,
    y1: 1570,
    northRampY: 1430,
    rampY: 1490,
    depth: 60,
    centers: Object.freeze([1810, 1850, 1890].map((x) => Object.freeze({ x, y: 1430, size: 24 }))),
});
// One continuous natural S fault. The section bounds, steep edges, ramps
// and mineral tops are shared between authoritative contact and rendering.
export const FAULT_SITE = Object.freeze({
    x0: 1780,
    x1: 2090,
    y0: 1200,
    y1: 1695,
    northRampY: 1315,
    rampY: 1580,
    depth: 66,
    sections: Object.freeze(
        [
            [1200, 1935],
            [1300, 1890],
            [1400, 1925],
            [1490, 1980],
            [1590, 1930],
            [1695, 1905],
        ].map(([y, x]) => Object.freeze({ y, x, half: 110 })),
    ),
    centers: Object.freeze(
        [
            [1848, 1441, 31],
            [1900, 1450, 34],
            [1953, 1441, 30],
            [2005, 1450, 34],
            [2057, 1443, 31],
        ].map(([x, y, size]) => Object.freeze({ x, y, size })),
    ),
});
// An independently authored flooded ore gallery: a hooked, widening basin,
// two isolated ore stacks, a dry north ramp and a broad southern ramp.
export const GALLERY_REEF = Object.freeze({ x: 2595, y: 1288, size: 34, height: -40, k: 0, hp: 18 });
export const GALLERY_SITE = Object.freeze({
    reef: GALLERY_REEF,
    id: 1,
    waterSurface: -18,
    x0: 2502,
    x1: 2755,
    y0: 980,
    y1: 1610,
    northRampY: 1110,
    rampY: 1420,
    depth: 66,
    sections: Object.freeze(
        [
            [980, 2600, 70],
            [1100, 2588, 86],
            [1190, 2625, 103],
            [1280, 2650, 105],
            [1380, 2648, 106],
            [1450, 2640, 96],
            [1535, 2660, 75],
            [1610, 2660, 82],
        ].map(([y, x, half]) => Object.freeze({ y, x, half })),
    ),
    centers: Object.freeze(
        [
            [2597, 1180, 28],
            [2676, 1250, 34],
        ].map(([x, y, size]) => Object.freeze({ x, y, size })),
    ),
});
export const frameTerrainSites = (frame) => (frame?.waterSiteId === 1 ? [FAULT_SITE, GALLERY_SITE] : [FAULT_SITE]);
export const terrainSites = (w) => w?.faultSites ?? (w?.fault ? [w.fault] : []);
export function faultAt(w, x, y, pad = 0) {
    if (!w?.faultSites) return inFault(w?.fault, x, y, pad) ? w.fault : null;
    for (const site of w.faultSites) if (inFault(site, x, y, pad)) return site;
    return null;
}
export function groundSupportWorld(w, x, y, zFrom = Infinity) {
    const site = faultAt(w, x, y);
    if (!site) return BANK;
    let veins = w.veins;
    const scan = w.floorQueryScan;
    // The cached list contains only actual support object references. Preserve
    // live state, height, base, radius, position and original enumeration order;
    // ordinary queries outside one synchronous tick retain the full list.
    if (scan && zFrom >= (site.reef?.height ?? 0) - 0.015) {
        if (scan.veins !== veins || scan.length !== veins.length) {
            scan.veins = veins;
            scan.length = veins.length;
            scan.supports = veins.filter((v) => v.support);
        }
        veins = scan.supports;
    }
    // The verified containing site is already known. Construct the final
    // descriptor directly; avoid cloning a second object at every gallery query.
    return groundSupportAt(site, veins, x, y, zFrom, true, site.id === 1, !!scan);
}
export function appendGallerySupports(w) {
    w.faultSites = [w.fault, GALLERY_SITE].filter(Boolean);
    for (const c of GALLERY_SITE.centers) {
        const v = w.vein(c.x, c.y, 1, 12);
        Object.assign(v, { support: 1, base: -GALLERY_SITE.depth, size: c.size, height: 0 });
    }
    if (w.reef) {
        const c = GALLERY_REEF,
            v = w.vein(c.x, c.y, c.k, c.hp);
        Object.assign(v, { support: 1, base: -GALLERY_SITE.depth, size: c.size, height: c.height });
    }
}
// Shared geometric contact skin, distinct from the exact grounded-state epsilon.
export const FAULT_CONTACT_SKIN = 0.25;
export const BANK = Object.freeze({ z: 0, id: -1, kind: 'bank' });
function boundsResult(left, right, test, x, pad) {
    return test ? x >= left - pad && x <= right + pad : { left, right };
}
// Same interpolation arithmetic and bounds for callers requiring extents and
// hot containment queries, with no temporary object on the boolean path.
function evaluateBounds(site, y, test = false, queryX = 0, pad = 0) {
    if (!site?.sections?.length) return boundsResult(site?.x0 ?? 0, site?.x1 ?? 0, test, queryX, pad);
    const s = site.sections;
    if (y <= s[0].y) return boundsResult(s[0].x - s[0].half, s[0].x + s[0].half, test, queryX, pad);
    for (let j = 1; j < s.length; j++)
        if (y <= s[j].y) {
            const a = s[j - 1],
                b = s[j],
                t = (y - a.y) / (b.y - a.y),
                x = a.x + (b.x - a.x) * t,
                h = a.half + (b.half - a.half) * t;
            return boundsResult(x - h, x + h, test, queryX, pad);
        }
    const a = s.at(-1);
    return boundsResult(a.x - a.half, a.x + a.half, test, queryX, pad);
}
export function faultBoundsAtY(site, y) {
    return evaluateBounds(site, y);
}
export function inFault(site, x, y, pad = 0) {
    if (!site || y < site.y0 - pad || y > site.y1 + pad || x < site.x0 - pad || x > site.x1 + pad) return false;
    return evaluateBounds(site, y, true, x, pad);
}
export function appendFaultSupports(w, site = FAULT_SITE) {
    w.fault = site;
    for (const c of site.centers) {
        const v = w.vein(c.x, c.y, 1, 12);
        Object.assign(v, { support: 1, base: -site.depth, size: c.size, height: 0 });
    }
    return w.veins.filter((v) => v.support);
}
// Floor descriptors are consumed read-only by every authoritative caller.
// Only an immutable authored basin has a constant descriptor and only a
// synchronous world-tick query opts into sharing it; external and fixture
// calls retain their ordinary fresh result. Ramp and live ore remain dynamic.
const basinPlain = new WeakMap(),
    basinWithSite = new WeakMap();
function floorResult(z, id, kind, site, includeSite) {
    return includeSite ? { z, id, kind, site } : { z, id, kind };
}
function basinResult(site, includeSite, reuseBasin) {
    if (!reuseBasin) return floorResult(-site.depth, -2, 'basin', site, includeSite);
    const cache = includeSite ? basinWithSite : basinPlain;
    let value = cache.get(site);
    if (!value) {
        if (!Object.isFrozen(site)) return floorResult(-site.depth, -2, 'basin', site, includeSite);
        value = Object.freeze(floorResult(-site.depth, -2, 'basin', site, includeSite));
        cache.set(site, value);
    }
    return value;
}
// A top is a support only when approached from above. The same XY below an
// outcrop remains in the lower basin: no phantom ascent through a solid slab.
export function groundSupportAt(
    site,
    veins,
    x,
    y,
    zFrom = Infinity,
    knownInside = false,
    includeSite = false,
    reuseBasin = false,
) {
    if (!knownInside && !inFault(site, x, y)) return BANK;
    if (zFrom >= (site.reef?.height ?? 0) - 0.015) {
        let best = null,
            near = Infinity;
        for (const v of veins)
            if (v.support && v.state && zFrom >= v.height - 0.015) {
                const dx = x - v.x,
                    dy = y - v.y;
                if (Math.abs(dx) > v.size || Math.abs(dy) > v.size) continue;
                const d = DetMath.hypot(dx, dy);
                if (d <= v.size && (!best || v.height > best.height || (v.height === best.height && d < near))) {
                    best = v;
                    near = d;
                }
            }
        if (best) return floorResult(best.height, best.id, 'slab', site, includeSite);
    }
    if (y <= site.northRampY)
        return floorResult((-site.depth * (y - site.y0)) / (site.northRampY - site.y0), -4, 'ramp', site, includeSite);
    if (y >= site.rampY)
        return floorResult((-site.depth * (site.y1 - y)) / (site.y1 - site.rampY), -3, 'ramp', site, includeSite);
    return basinResult(site, includeSite, reuseBasin);
}
/** Shared layer gate used by actual magnetic pickup and route guidance. */
function canAttractAcrossFaultXY(site, origin, x, y, rockGroundZ) {
    return !(
        (inFault(site, x, y, 8) || inFault(site, origin.x, origin.y, 8)) &&
        Math.abs(rockGroundZ - (origin.groundZ || 0)) > 28
    );
}
export function canAttractAcrossFault(site, origin, rock, rockGroundZ) {
    return canAttractAcrossFaultXY(site, origin, rock.x, rock.y, rockGroundZ);
}
export function canAttractWorld(w, origin, rock, rockGroundZ) {
    const m = w.rockMotion,
        native = m && w.rocks?.[rock.id] === rock,
        x = native ? m.x[rock.id] : rock.x,
        y = native ? m.y[rock.id] : rock.y;
    if (!w.faultSites) return canAttractAcrossFaultXY(w.fault, origin, x, y, rockGroundZ);
    for (const site of w.faultSites) if (!canAttractAcrossFaultXY(site, origin, x, y, rockGroundZ)) return false;
    return true;
}
export function reservedFault(site, x, y, r = 0) {
    return inFault(site, x, y, 60 + r);
}
// Shared floor integrator for player, AI and forecast. Free fall is continuous;
// shallow ramp steps follow the actual surface and sheer walls block sideways.
export function stepFaultBody(w, a, dt, fluid = null, articulatedRamp = false) {
    const x0 = a.x,
        y0 = a.y,
        z0 = a.z,
        old = w.groundSupportAt(x0, y0, z0);
    const wet = !!fluid?.immersion,
        waterArrival = wet && a.air && a.vz <= 0 && fluid.immersion > 0.08;
    if (wet) fluidVelocity(a, fluid, dt);
    const grounded = Math.abs(z0 - old.z) < 0.015 && a.vz <= 0 && !a.air;
    const nx = x0 + a.vx * dt,
        ny = y0 + a.vy * dt,
        nz = z0 + a.vz * dt,
        from = Math.max(z0, nz);
    let x = nx,
        y = ny,
        floor = w.groundSupportAt(x, y, from);
    const continuousTetherRamp = (f, x, y) => {
        if (!articulatedRamp || old.site?.id !== 1 || f.kind === 'slab') return false;
        if (f.kind === 'ramp' && f.site?.id === 1) return true;
        if (f.kind !== 'bank') return false;
        const q = old.site,
            edge = old.id === -4 ? q.y0 : q.y1;
        if (old.id === -4 ? y > edge : y < edge) return false;
        const b = faultBoundsAtY(q, edge);
        return x >= b.left && x <= b.right;
    };
    const legal = (f, x, y) =>
        f.z <= from + 0.015 ||
        ((grounded || wet || continuousTetherRamp(f, x, y)) &&
            (f.kind === 'ramp' || old.kind === 'ramp') &&
            f.z - old.z <= 7.2);
    if (!legal(floor, x, y)) {
        const xx = w.groundSupportAt(nx, y0, from),
            yy = w.groundSupportAt(x0, ny, from);
        if (legal(xx, nx, y0)) {
            y = y0;
            floor = xx;
            a.vy = 0;
        } else if (legal(yy, x0, ny)) {
            x = x0;
            floor = yy;
            a.vx = 0;
        } else {
            x = x0;
            y = y0;
            floor = old;
            a.vx = a.vy = 0;
        }
    }
    a.prevX = x0;
    a.prevY = y0;
    a.x = x;
    a.y = y;
    a.z = nz;
    if (!wet) a.vz -= 590 * dt;
    const followRamp = grounded && (old.kind === 'ramp' || floor.kind === 'ramp') && Math.abs(old.z - floor.z) <= 7.2;
    let landed = false;
    if (a.z <= floor.z || followRamp) {
        a.z = floor.z;
        a.vz = 0;
        if (a.air) {
            a.air = 0;
            a.vx *= 0.28;
            a.vy *= 0.28;
            a.recoilX = a.recoilY = 0;
            landed = true;
        }
    }
    if (waterArrival && a.air) {
        a.air = 0;
        a.vx *= 0.65;
        a.vy *= 0.65;
        a.recoilX = a.recoilY = 0;
        landed = true;
    }
    a.groundZ = floor.z;
    a.groundId = floor.id;
    a.grounded = +(Math.abs(a.z - floor.z) < 0.015 && a.vz === 0);
    a.faultMotion = true;
    return landed;
}

// A lower-trench body must satisfy the bank and the live pillar solids together.
// A sequential cylinder push outside a sheer wall followed by restoring the
// whole old pose traps large bodies. Choose joint feasible contact candidates;
// if a falling body starts interpenetrating, recover continuously, not by teleport.
export function resolveFaultLower(w, a, r) {
    const q = faultAt(w, a.x, a.y, r + 2) ?? faultAt(w, a.prevX ?? a.x, a.prevY ?? a.y, r + 2);
    if (!q || a.z >= -0.015 || !inFault(q, a.x, a.y, r + 2)) return false;
    const start = { x: a.prevX ?? a.x, y: a.prevY ?? a.y },
        want = { x: a.x, y: a.y };
    const margin = 0.015;
    const wb = faultBoundsAtY(q, want.y),
        x0 = wb.left + margin,
        x1 = wb.right - margin;
    // Use actual ramp height to bound the center, permitting one ordinary upward
    // ramp step. An overhead deck is not a floor for a body underneath it.
    const h = Math.min(0, a.z + 7.2),
        y0 = q.y0 + Math.max(0, -h / q.depth) * (q.northRampY - q.y0),
        y1 = q.y1 - Math.max(0, -h / q.depth) * (q.y1 - q.rampY);
    const clamp = (x, l, h) => Math.max(l, Math.min(h, x)),
        dist = (a, b) => DetMath.hypot(a.x - b.x, a.y - b.y);
    const solids = w.veins.filter((v) => v.support && v.state && a.z < v.height && dist(want, v) < v.size + r + 90);
    const bound = (p) => {
        const y = clamp(p.y, y0, y1),
            b = faultBoundsAtY(q, y);
        return { x: clamp(p.x, b.left + margin, b.right - margin), y };
    };
    const cost = (p) =>
        Math.max(0, faultBoundsAtY(q, p.y).left + margin - p.x, p.x - faultBoundsAtY(q, p.y).right + margin) +
        Math.max(0, y0 - p.y, p.y - y1) +
        solids.reduce((s, v) => s + Math.max(0, v.size + r - dist(p, v)), 0);
    const legal = (p) => cost(p) < 0.0001,
        candidates = [bound(want), bound(start), start];
    for (const v of solids) {
        const R = v.size + r,
            dx = want.x - v.x,
            dy = want.y - v.y,
            L = DetMath.hypot(dx, dy) || 1;
        candidates.push({ x: v.x + (dx / L) * R, y: v.y + (dy / L) * R });
        for (const x of [x0, x1]) {
            const d = x - v.x;
            if (Math.abs(d) <= R) {
                const h = Math.sqrt(Math.max(0, R * R - d * d));
                candidates.push({ x, y: v.y + h }, { x, y: v.y - h });
            }
        }
        if (q.sections)
            for (let k = 1; k < q.sections.length; k++)
                for (const side of [-1, 1]) {
                    const A = q.sections[k - 1],
                        B = q.sections[k],
                        ax = A.x + side * (A.half - margin),
                        ay = A.y,
                        bx = B.x + side * (B.half - margin),
                        by = B.y;
                    const dx = bx - ax,
                        dy = by - ay,
                        ux = ax - v.x,
                        uy = ay - v.y,
                        aa = dx * dx + dy * dy,
                        bb = 2 * (ux * dx + uy * dy),
                        cc = ux * ux + uy * uy - R * R,
                        disc = bb * bb - 4 * aa * cc;
                    if (disc >= 0 && aa > 0)
                        for (const sign of [-1, 1]) {
                            const t = (-bb + sign * Math.sqrt(disc)) / (2 * aa);
                            if (t >= 0 && t <= 1) candidates.push({ x: ax + dx * t, y: ay + dy * t });
                        }
                }
        for (const y of [y0, y1]) {
            const d = y - v.y;
            if (Math.abs(d) <= R) {
                const h = Math.sqrt(Math.max(0, R * R - d * d));
                candidates.push({ x: v.x + h, y }, { x: v.x - h, y });
            }
        }
    }
    for (let i = 0; i < solids.length; i++)
        for (let j = i + 1; j < solids.length; j++) {
            const v = solids[i],
                u = solids[j],
                R = v.size + r,
                S = u.size + r,
                L = dist(v, u);
            if (L < 1e-6 || L > R + S || L < Math.abs(R - S)) continue;
            const s = (R * R - S * S + L * L) / (2 * L),
                h = Math.sqrt(Math.max(0, R * R - s * s)),
                nx = (u.x - v.x) / L,
                ny = (u.y - v.y) / L;
            for (const f of [-1, 1]) candidates.push({ x: v.x + nx * s - ny * h * f, y: v.y + ny * s + nx * h * f });
        }
    for (const y of [y0, (y0 + y1) / 2, y1]) {
        const b = faultBoundsAtY(q, y);
        for (const x of [b.left + margin, (b.left + b.right) / 2, b.right - margin]) candidates.push({ x, y });
    }
    const budget = Math.max(0.015, dist(start, want) + 0.01),
        oldLegal = legal(start);
    if (oldLegal) {
        // Search tangent alternatives within the requested motion distance.
        for (let i = 0; i < 24; i++) {
            const ang = (i * Math.PI) / 12;
            candidates.push({ x: start.x + DetMath.cos(ang) * budget, y: start.y + DetMath.sin(ang) * budget });
        }
    }
    const valid = candidates
        .filter((p) => legal(p) && (!oldLegal || dist(start, p) <= budget))
        .sort((a, b) => dist(a, want) - dist(b, want));
    let target = valid[0];
    if (!target && !oldLegal) {
        target = candidates.map(bound).sort((a, b) => cost(a) - cost(b) || dist(a, want) - dist(b, want))[0];
    }
    if (!target) target = start;
    if (!oldLegal) {
        const len = dist(start, target),
            limit = Math.max(6, Math.min(9, budget + 3));
        if (len > limit)
            target = {
                x: start.x + ((target.x - start.x) * limit) / len,
                y: start.y + ((target.y - start.y) * limit) / len,
            };
    }
    a.x = target.x;
    a.y = target.y;
    // Only rejected displacement loses velocity; preserve legal tangential motion.
    if (Math.abs(a.x - want.x) > 0.02 && a.vx * (want.x - a.x) > 0) a.vx = 0;
    if (Math.abs(a.y - want.y) > 0.02 && a.vy * (want.y - a.y) > 0) a.vy = 0;
    return dist(target, want) > 0.001;
}
