import { deterministicMath as DetMath } from './gamekit/deterministic.js';
/** Voluntary release of real compressed owned stone envelopes. No new
 * objects, positional correction, random scatter or added contact with active
 * minerals. Equal/opposite pair impulses conserve the body's local momentum.
 */
import { DT } from './time.js';
import { MATERIAL_MASS } from './mineral-material.js';
export const SPENT_GRAVITY = 400;
const H = DetMath.hypot;
export function spentReleaseImpulse(rows, root) {
    const out = new Map(),
        base = new Map();
    let energy = 0;
    for (const p of rows) {
        if (p.special) continue;
        out.set(p.id, { x: 0, y: 0 });
        const dx = p.x - root.x,
            dy = p.y - root.y,
            len = Math.max(1, H(dx, dy));
        base.set(p.id, { x: root.vx * 0.08 + (dx / len) * 12, y: root.vy * 0.08 + (dy / len) * 12 });
    }
    // Existing own armor is permitted to overlap. As its link constraint is
    // removed, use that actual compressed contact energy for local separation,
    // not a whole-body explosion or a simulated duplicate stone.
    for (let i = 0; i < rows.length; i++) {
        const a = rows[i];
        if (a.special) continue;
        for (let j = i + 1; j < rows.length; j++) {
            const b = rows[j];
            if (b.special) continue;
            const dx = b.x - a.x,
                dy = b.y - a.y,
                dz = b.z - a.z,
                L = H(dx, dy, dz),
                depth = (a.size + b.size) * 0.48 - L;
            if (!(depth > 0) || !(L > 1e-8)) continue;
            const ma = MATERIAL_MASS[a.k],
                mb = MATERIAL_MASS[b.k],
                mu = (ma * mb) / (ma + mb),
                impulse = mu * Math.sqrt(2 * SPENT_GRAVITY * depth),
                u = out.get(a.id),
                v = out.get(b.id);
            u.x -= (impulse * dx) / L / ma;
            u.y -= (impulse * dy) / L / ma;
            v.x += (impulse * dx) / L / mb;
            v.y += (impulse * dy) / L / mb;
            energy += mu * SPENT_GRAVITY * depth;
        }
    }
    let kinetic = 0,
        scale = 1;
    for (const p of rows) {
        if (p.special) continue;
        const v = out.get(p.id),
            b = base.get(p.id),
            speed = H(v.x, v.y);
        kinetic += 0.5 * MATERIAL_MASS[p.k] * speed * speed;
        // Stay within one actual sphere radius of additional horizontal travel
        // per fixed simulation step, including the pre-existing release velocity.
        // One common factor keeps the opposite pair momenta conserved.
        if (speed > 0) scale = Math.min(scale, Math.max(0, (p.size * 0.48) / DT - H(b.x, b.y)) / speed);
    }
    if (kinetic > 0) scale = Math.min(scale, Math.sqrt(energy / kinetic));
    for (const v of out.values()) {
        v.x *= scale;
        v.y *= scale;
    }
    return out;
}
