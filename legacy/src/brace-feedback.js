import {tickTime} from "./time.js";
/** Presents a real reported blocked-control witness. No simulated impulse,
 * movement, rock ownership, or fake contact events are produced here. */
export function braceVisual(a, tick, previous = 0, dt = 16.7, displayMs = tickTime(tick)) {
    const active =
        a.life &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        a.brace > 0 &&
        a.braceVein >= 0 &&
        Number.isFinite(a.braceTick) &&
        a.braceTick >= 0;
    const target = active ? Math.max(0, Math.min(1, a.brace)) : 0;
    const amount =
        target + (previous - target) * Math.exp(-Math.min(Math.max(dt, 0), 50) / (target > previous ? 65 : 125));
    const ageMs=active?Math.max(0,displayMs-tickTime(a.braceTick)):Infinity;
    return {
        amount,
        ageMs,
        active: !!active,
        birth: active && ageMs <= 233.333333333 ? Math.max(0, 1 - ageMs / 266.666666667) : 0,
        nx: active ? a.braceNX || 0 : 0,
        ny: active ? a.braceNY || 0 : 0,
    };
}
/** A short directional surface-dust puff derived from a witnessed contact. The
 * ages are elapsed milliseconds; no spawning every render, no false ore/loot particles. */
export function contactDust(a, cue) {
    if (!cue.active || cue.birth <= 0) return [];
    const u = cue.ageMs / 266.666666667,
        speed = Math.max(0.25, Math.min(1, a.brace)),
        result = [];
    for (let j = 0; j < 5; j++) {
        const h = (j - 2) * 0.48,
            reach = (2 + u * (8 + j * 0.8)) * speed;
        const dx = (cue.nx - cue.ny * h) * reach,
            dy = (cue.ny + cue.nx * h) * reach;
        result.push({
            x: a.braceX + dx,
            y: a.braceY + dy,
            z: Math.max(0, a.braceZ + (3 + j * 0.45) * 4 * u * (1 - u)),
            size: 1.4 + (1 - u) * 1.8,
            alpha: cue.birth * 0.4 * speed,
        });
    }
    return result;
}

// Pressure is presented only on a real planted leg. A snake never receives
// fictional foot contacts; its existing segment/ground effects remain separate.
export function supportPressure(actor, rock, cue) {
    if (!cue?.active || !rock.planted || actor.form === 3 || actor.air || actor.roll || actor.rollAngle) return 0;
    const isFoot = actor.form === 0 ? rock.slot < 2 && !rock.special : rock.limb >= 0;
    if (!isFoot) return 0;
    return Math.max(0, Math.min(1, cue.amount)) * Math.min(1, 2 / Math.max(1, actor.contactCount || 1));
}
