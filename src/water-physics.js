import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { nativeRock, rockOwner, rockKind, rockSpent, rockSpentSize, rockShedSize } from './rock-motion-columns.js';
import { mineralMaterial } from './mineral-material.js';
import { inFault, faultAt, terrainSites } from './fault-site.js';
// Opt-in physical flood lab. Existing dry terrain never changes height or
// support identity. Water is a volume, not a floor or an invisible bridge.
export const FLOOD_WATER = Object.freeze({ surface: -22, density: 1 });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function waterAt(w, x, y, zFrom = Infinity) {
    const site = faultAt(w, x, y);
    if (!w?.water || !site || (w.water.siteId !== undefined && site.id !== w.water.siteId)) return null;
    const bottom = w.groundSupportAt(x, y, zFrom).z,
        surface = w.water.surface;
    return Number.isFinite(surface) && bottom < surface
        ? { surface, bottom, depth: surface - bottom, density: w.water.density ?? 1 }
        : null;
}
// Exact sphere-cap fraction, with no discontinuity at the real surface.
export function submergedFraction(z, r, surface) {
    if (!(r > 0)) return 0;
    const h = clamp(surface - z + r, 0, 2 * r);
    return (h * h * (3 * r - h)) / (4 * r * r * r);
}
export const sphereVolumeUnits = (r, reference = 8) => DetMath.pow(Math.max(0, r) / reference, 3);
// The physical envelope determines the *fraction* submerged; the conserved
// solid volume determines the displaced mass. Empty stylized envelope space
// and overlaps between enlarged plates do not create more mineral material.
// The persistent core separately grows a real sphere volume at density .55.
function sphereWaterStateXYZ(w, x, y, z, r, mass, volume) {
    const water = waterAt(w, x, y, z - r + 0.03);
    if (!water) return { volume, displaced: 0, buoyantMass: 0, immersion: 0, ratio: 0 };
    const immersion = submergedFraction(z, r, water.surface),
        displaced = volume * immersion,
        buoyantMass = water.density * displaced;
    return { volume, displaced, buoyantMass, immersion, ratio: buoyantMass / Math.max(0.001, mass) };
}
export function sphereWaterState(w, p, r, mass, volume) {
    return sphereWaterStateXYZ(w, p.x, p.y, p.z, r, mass, volume);
}
function rockWaterState(w, rock, r, k) {
    const m = mineralMaterial(k),
        motion = nativeRock(w, rock) ? w.rockMotion : null,
        id = rock.id;
    return motion
        ? sphereWaterStateXYZ(w, motion.x[id], motion.y[id], motion.z[id], r, m.mass, m.solidVolume)
        : sphereWaterState(w, rock, r, m.mass, m.solidVolume);
}
export function mineralWaterState(w, p, r, k) {
    const m = mineralMaterial(k);
    return sphereWaterState(w, p, r, m.mass, m.solidVolume);
}
export function bodyWaterState(w, a, heart, heartRadius, partRadius) {
    if (!w?.water || !w.fault) return null;
    // A tail/arm may be over the water even while a heart is on the dry bank.
    if (
        !terrainSites(w).some(
            (s) =>
                (w.water.siteId === undefined || s.id === w.water.siteId) &&
                inFault(s, a.x, a.y, Math.max(120, a.rigSpan ?? 0)),
        )
    )
        return null;
    const hv = sphereVolumeUnits(heartRadius),
        hm = hv * 0.55,
        c = sphereWaterState(w, heart, heartRadius, hm, hv);
    let volume = hv,
        displaced = c.displaced,
        buoyantMass = c.buoyantMass,
        mass = hm;
    for (let i = 0; i < a.ids.length; i++) {
        const r = w.rocks[a.ids[i]];
        if (!r || rockOwner(w, r) !== a.id) continue;
        const radius = partRadius(a, r.id, i),
            k = rockKind(w, r),
            m = mineralMaterial(k).mass,
            p = rockWaterState(w, r, radius, k);
        volume += p.volume;
        displaced += p.displaced;
        buoyantMass += p.buoyantMass;
        mass += m;
    }
    if (!displaced) return null;
    const immersion = clamp(displaced / volume, 0, 1),
        ratio = buoyantMass / Math.max(0.001, mass);
    // A floating actor moves by displacing water, not fake foot traction. The
    // grounded heavy body retains real foot support, but fluid resists motion.
    return { immersion, ratio, mass, volume, displaced, swimDrive: Math.min(0.75, immersion * 1.2) };
}
export function looseWaterState(w, r) {
    if (!w?.water) return null;
    const expanded = rockSpent(w, r) ? rockSpentSize(w, r) : rockShedSize(w, r),
        rad = expanded ? Math.max(3, expanded * 0.48) : 3,
        s = rockWaterState(w, r, rad, rockKind(w, r));
    return s.immersion > 0 ? s : null;
}
export function fluidVelocity(v, fluid, dt, gravity = 590, gravityAlreadyApplied = false, motion = null) {
    if (!fluid?.immersion) return;
    // Linear medium drag plus Archimedes' force. The same force acts on player,
    // NPC, limb and loose mineral; dry integration retains its original path.
    const zDrag = DetMath.exp(-fluid.immersion * 4.2 * dt),
        xyDrag = DetMath.exp(-fluid.immersion * 2.3 * dt);
    if (motion) {
        const id = v.id;
        motion.vx[id] *= xyDrag;
        motion.vy[id] *= xyDrag;
        motion.vz[id] = (motion.vz[id] + gravity * (fluid.ratio - (gravityAlreadyApplied ? 0 : 1)) * dt) * zDrag;
    } else {
        v.vx *= xyDrag;
        v.vy *= xyDrag;
        v.vz = (v.vz + gravity * (fluid.ratio - (gravityAlreadyApplied ? 0 : 1)) * dt) * zDrag;
    }
}

// Real buoyant support is distinct from feet on terrain. Once the actual
// displaced mass approximately bears the actor and vertical motion settles,
// magnetic assembly has the same physical support as walking. Never claim
// grounded/foot traction and never waive repair cost or material unlock.
export function supportedByWater(fluid, a) {
    return !!(fluid?.immersion > 0 && fluid.ratio >= 0.88 && Math.abs(a.vz) <= 45 && !a.air);
}
