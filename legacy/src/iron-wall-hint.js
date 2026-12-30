import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint, rockX, rockY, rockOwner, rockKind, rockSpecial } from './rock-motion-columns.js';
import { ironShoveImpulse } from './combat-intent.js';
// Read-only projection of a currently available iron strike. This is a spatial
// opportunity cue, not a promise of a hit: the rival may move or lose a plate.
// The production collision solver remains the sole authority for fracture.
export function ironWallCue(w, a) {
    if (w.phase !== 1 || !a.life || a.air || a.roll || a.rollAngle || a.evade || a.recover || (!a.wind && a.cool > 6))
        return null;
    const target = w.actors[a.wind ? a.target : a.aim];
    if (!target?.life || target.ids.length < 4) return null;
    const id = a.wind ? a.throwId : w.projectile(a, target),
        rock = w.rocks[id];
    if (!rock || rockOwner(w, rock) !== a.id || rockKind(w, rock) !== 1 || rockSpecial(w, rock)) return null;
    const plan = w.plan(a, target, id);
    if (!plan) return null;
    const dx = plan.aim.x - rockX(w, rock),
        dy = plan.aim.y - rockY(w, rock),
        len = DetMath.hypot(dx, dy);
    if (len < 1) return null;
    const ux = dx / len,
        uy = dy / len;
    // A short geometric sweep of currently retained, far-side plates. This
    // intentionally does not forecast damage, AI decisions or future body size.
    const impulse = ironShoveImpulse(target.mass),
        extent = Math.min(36, impulse * 0.18);
    const solids = w.veins.filter(
        (v) =>
            v.state &&
            v.height >= 72 &&
            DetMath.hypot(v.x - target.x, v.y - target.y) < v.size + Math.max(110, target.rigSpan || 0),
    );
    if (!solids.length) return null;
    let best = null;
    for (let i = 0; i < target.ids.length; i++) {
        const r = w.rocks[target.ids[i]];
        if (!r || rockOwner(w, r) !== target.id) continue;
        const p = rockPoint(w, r);
        if ((p.x - target.x) * ux + (p.y - target.y) * uy < 0) continue;
        const rad = w.ownedPartRadius(target, r.id, i),
            to = { x: p.x + ux * extent, y: p.y + uy * extent, z: p.z };
        const h = w.veinPartSweep(p, to, rad, false, solids);
        if (!h || -impulse * (ux * h.nx + uy * h.ny) < 48 || -(ux * h.nx + uy * h.ny) < 0.65 || h.t < 0.0001) continue;
        if (!best || h.t < best.t) best = h;
    }
    if (!best) return null;
    return {
        vein: best.v.id,
        victim: target.id,
        shot: rock.id,
        serial: rock.serial,
        x: best.v.x + best.nx * best.v.size,
        y: best.v.y + best.ny * best.v.size,
        z: Math.max(0, Math.min(best.p.z, best.v.height)),
    };
}
