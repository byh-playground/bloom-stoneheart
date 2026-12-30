import { deterministicMath as DetMath } from './gamekit/deterministic.js';
// Pure steering: requested poses/footwork only. The simulation still owns traction,
// collision, resources, release sockets, damage and contact resolution.
export function combatIntent(a, b, clear, reach, ranged = false) {
    if (!b || a.air || a.recover || a.evade || a.roll || a.ids.length < 4) return null;
    const dx = b.x - a.x,
        dy = b.y - a.y,
        dist = DetMath.hypot(dx, dy);
    if (dist < 1 || dist >= 260 || !clear(b.x, b.y)) return null;
    const nx = dx / dist,
        ny = dy / dist,
        side = (a.id + b.id) % 2 ? 1 : -1;
    const goal = (radial, lateral, evade = false) => ({
        x: a.x + nx * radial - ny * lateral,
        y: a.y + ny * radial + nx * lateral,
        evade,
    });
    const radial = (target, deadband) => (Math.abs(dist - target) < deadband ? 0 : dist - target);
    if (!a.form) return goal(radial(reach * 0.66, 24), 0);
    if (a.wind) return goal(0, 0);
    return approach(a, b, clear, ranged, { dist, nx, ny, radial, goal, side });
}
function approach(a, b, clear, ranged, { dist, nx, ny, radial, goal, side }) {
    if (a.form === 1) {
        const rush = dist >= 68 && dist <= 125 && a.bodyX * nx + a.bodyY * ny > 0.85 && a.contactCount >= 3;
        if (rush && !a.rollCd) return goal(dist, 0, true);
        return goal(ranged ? radial(90, 12) : radial(54, 6), 0);
    }
    if (a.form === 2) {
        const dodge = b.wind && b.target === a.id && !a.rollCd && sidestep(a, clear, nx, ny, side);
        if (dodge) return dodge;
        return ranged ? goal(radial(107, 10), side * 40) : goal(radial(62, 7), side * 18);
    }
    return ranged ? goal(radial(59, 4), side * 59) : goal(radial(40, 4), side * 8);
}
function sidestep(a, clear, nx, ny, side) {
    const sx = a.bodyY,
        sy = -a.bodyX,
        sign = sx * (-ny * side) + sy * nx * side >= 0 ? 1 : -1;
    for (const s of [sign, -sign]) {
        const x = a.x + sx * s * 80,
            y = a.y + sy * s * 80;
        if (clear(x, y)) return { x, y, evade: true };
    }
    return null;
}
// A biped with a drawable iron plate can spend its *existing* reload time
// circling toward the open side of a nearby target-backed mineral column.
// This is only a requested walking pose: real shot, contact and ore damage
// still belong to the ordinary simulation path.
export function ironOreLane(a, b, veins, clear, reach, targetRadius) {
    if (
        !b ||
        a.form ||
        a.wind ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        a.recover ||
        a.evade ||
        a.hit ||
        a.ids.length < 4 ||
        b.air ||
        b.ids.length < 6
    )
        return null;
    const dx = a.x - b.x,
        dy = a.y - b.y,
        dist = DetMath.hypot(dx, dy);
    if (dist < 65 || dist >= 260) return null;
    const angle = DetMath.atan2(dy, dx),
        targetDist = Math.max(100, Math.min(reach * 0.66, dist));
    let best = null;
    for (const v of veins) {
        if (!v.state || v.height < 72) continue;
        const vx = b.x - v.x,
            vy = b.y - v.y,
            wallDist = DetMath.hypot(vx, vy),
            gap = wallDist - v.size - targetRadius;
        if (wallDist < 1 || gap < -8 || gap > 65) continue;
        const desired = DetMath.atan2(vy, vx),
            delta = DetMath.atan2(DetMath.sin(desired - angle), DetMath.cos(desired - angle));
        // Already backed by ore: do not orbit endlessly or override normal range.
        if (Math.abs(delta) < 0.22) continue;
        const turn = Math.sign(delta) * Math.min(Math.abs(delta), 0.48),
            theta = angle + turn,
            x = b.x + DetMath.cos(theta) * targetDist,
            y = b.y + DetMath.sin(theta) * targetDist;
        if (!clear(x, y)) continue;
        const cost = Math.abs(delta) + Math.max(0, gap) * 0.007;
        if (!best || cost < best.cost || (cost === best.cost && v.id < best.vein)) best = { x, y, cost, vein: v.id };
    }
    return best;
}

export const ironShoveImpulse = (mass) => 380 / (1 + mass * 0.035);
