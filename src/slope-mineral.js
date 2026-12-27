import {
    nativeRock,
    rockOwner,
    rockSpecial,
    rockClaim,
    rockSpent,
    rockShot,
    rockSpentSize,
    rockShedSize,
} from './rock-motion-columns.js';
import { faultBoundsAtY, inFault } from './fault-site.js';
/** Same authored height field used by player/AI and rendering. A loose
 * mineral resting on a slope receives gravity resolved along its tangent.
 * No change to ballistic attack, attraction, ownership or ore inventory. */
export function rampRockAcceleration(w, rock, surface) {
    if (
        !w.fault ||
        surface.kind !== 'ramp' ||
        rockOwner(w, rock) >= 0 ||
        rockShot(w, rock) ||
        rock.debrisImpact ||
        rockSpecial(w, rock) ||
        rockClaim(w, rock) >= 0
    )
        return 0;
    const offset = rockSpent(w, rock)
        ? Math.max(3, rockSpentSize(w, rock) * 0.456)
        : rockShedSize(w, rock)
          ? Math.max(3, rockShedSize(w, rock) * 0.456)
          : 3;
    const motion = nativeRock(w, rock) ? w.rockMotion : null,
        gap = (motion ? motion.z[rock.id] : rock.z) - surface.z - offset;
    if (gap > 0.5 || gap < -0.3 || (motion ? motion.vz[rock.id] : rock.vz) > 9) return 0;
    const f = surface.site ?? w.fault,
        slope = surface.id === -4 ? -f.depth / (f.northRampY - f.y0) : f.depth / (f.y1 - f.rampY);
    // Horizontal component of tangent gravity. Existing floor friction
    // dissipates momentum; no accelerations on level ground.
    return (-400 * slope) / (1 + slope * slope);
}
export const SLOPE_SEAM = Object.freeze({ x: 1935, y: 1174, k: 1, hp: 18 });
export function appendSlopeSeam(w) {
    const s = SLOPE_SEAM,
        v = w.vein(s.x, s.y, s.k, s.hp);
    v.slopeSource = 1;
    return v;
}
export function isAuthoredSlopeSource(v, x, y, size) {
    return v?.slopeSource === 1 && v.generation === 0 && x === SLOPE_SEAM.x && y === SLOPE_SEAM.y && size === v.size;
}

/** Geological density band, derived from the actual ramp mouths. The rock
 * footprint remains on bank, with a physically open fall route alongside it. */
export function isSlopeShoulder(site, x, y, size) {
    if (!site || inFault(site, x, y, size - 0.01)) return false;
    const lip = y < site.y0 ? site.y0 : y > site.y1 ? site.y1 : null;
    if (lip === null) return false;
    const gap = Math.abs(y - lip),
        b = faultBoundsAtY(site, lip);
    return gap >= size + 2 - 1e-6 && gap <= size + 18 + 1e-6 && x >= b.left + size + 25 && x <= b.right - size - 25;
}
export function sampleSlopeShoulder(site, size, u, v, t) {
    const north = u < 0.5,
        lip = north ? site.y0 : site.y1,
        b = faultBoundsAtY(site, lip),
        lo = b.left + size + 25,
        hi = b.right - size - 25;
    if (hi < lo) return null;
    return { x: lo + v * (hi - lo), y: lip + (north ? -1 : 1) * (size + 2 + 16 * t) };
}
