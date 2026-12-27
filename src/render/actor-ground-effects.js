import { PROJECTION_Y as PY } from '../camera-depth.js';
import { clamp } from '../world-display-shared.js';
import { supportPressure } from '../brace-feedback.js';
import { coreLandFx } from '../sacrifice-vfx.js';

function isSupportRock(a, r) {
    if (r.special) return false;
    if (a.form === 3) return !(r.segment < 0);
    if (a.form === 1 || a.form === 2) return !(r.limb < 0);
    return !(r.slot > 1);
}
function supportShadowStrength(a, r) {
    return a.form === 1 || a.form === 2 ? (r.planted ? 0.48 : 0.18) : 0.3;
}
function fallbackFootShadows(a, physicalVisualScale, { pieces, contactShadowIds, S, contactCues, pieceSpan, ell }) {
    if (!a.air && !a.rollAngle && a.n >= 1) {
        for (const r of pieces[a.id]) {
            if (!isSupportRock(a, r)) continue;
            if (contactShadowIds.has(r.id)) continue;
            const [sx, sy] = S(r.x, r.y),
                grip = supportPressure(a, r, contactCues.get(a.id)),
                size = pieceSpan(a, r),
                alt = Math.max(0, r.z - 6.5 * physicalVisualScale),
                strength = supportShadowStrength(a, r);
            ell(sx, sy, size * 0.45, size * 0.2, [0.035, 0.05, 0.035, (strength + grip * 0.22) / (1 + alt * 0.12)]);
        }
    }
}
function paintActorRings(a, x, { f, S, zoom, ring }) {
    if (a.id === 0 && f.phase === 1) {
        const rr = (a.form === 3 ? 18 : Math.max(12, 9 + Math.sqrt(a.mass) * 3.4)) * zoom;
        ring(x, S(a.x, a.y, a.groundZ || 0)[1], rr, [0.93, 0.82, 0.41], 0.62);
    }
    if (a.id === 0 && a.aim >= 0 && a.life && f.phase === 1) {
        const b = f.actors[a.aim];
        if (b?.life) {
            const [bx, by] = S(b.x, b.y);
            const r = Math.max(18, Math.sqrt(b.mass) * 4) * zoom;
            ring(bx, by, r, [1, 0.78, 0.22], a.wind ? 0.95 : 0.5);
        }
    }
}
function paintEvadeTrail(a, x, y, { zoom, ell }) {
    if (a.form && a.evade > 0) {
        const dx = a.evadeX ?? a.fx,
            dy = a.evadeY ?? a.fy,
            vel = Math.hypot(a.vx, a.vy),
            speed = clamp(vel / 120, 0, 1);
        if (speed > 0.08)
            for (let j = 1; j <= 3; j++) {
                const d = j * 5 * zoom * speed,
                    side = (j % 2 ? 1 : -1) * 4 * zoom;
                ell(x - dx * d - dy * side, y - (dy * d - dx * side) * PY, (4 + j) * zoom, (1.6 + j * 0.4) * zoom, [
                    0.55,
                    0.45,
                    0.3,
                    0.18 * (1 - j * 0.18) * speed,
                ]);
            }
    }
}
function paintRollTrail(a, x, y, { zoom, ell, rgb }) {
    if (a.roll) {
        const r = 13 + Math.sqrt(a.mass) * 3.4;
        for (let i = 1; i <= 4; i++) {
            const d = i * 7 * zoom;
            ell(
                x - (a.rollFX ?? a.fx) * d,
                y - (a.rollFY ?? a.fy) * d * PY,
                Math.max(2, r * zoom * (1 - i * 0.14)),
                Math.max(1, r * zoom * 0.18 * (1 - i * 0.13)),
                rgb(0.65, 0.54, 0.31, 0.12 * (1 - i * 0.13)),
            );
        }
    }
}
function paintCoreTrail(a, { coreTrails, f, sceneMs, authoredMs, S, zoom, poly }) {
    if (a.air && a.n === 0) {
        let trail = coreTrails.get(a.id);
        if (!trail) {
            trail = [];
            coreTrails.set(a.id, trail);
        }
        const point = {
            x: a.coreX ?? a.x,
            y: a.coreY ?? a.y,
            z: a.hz,
            tick: f.tick,
            timeMs: sceneMs,
        };
        if (!trail.length || trail.at(-1).tick !== point.tick) trail.push(point);
        else trail[trail.length - 1] = point;
        while (trail.length > 1 && sceneMs - trail[0].timeMs > authoredMs(7)) trail.shift();
        const col = a.id === 0 ? [1, 0.76, 0.3] : [0.83, 0.44, 0.95],
            size = (a.coreScale ?? 1) * zoom;
        const taper = (p, q, wa, wb, c) => {
            const [ax, ay] = S(p.x, p.y, p.z),
                [bx, by] = S(q.x, q.y, q.z),
                dx = bx - ax,
                dy = by - ay,
                len = Math.hypot(dx, dy) || 1,
                nx = -dy / len,
                ny = dx / len;
            poly(
                [
                    [ax + nx * wa, ay + ny * wa],
                    [bx + nx * wb, by + ny * wb],
                    [bx - nx * wb, by - ny * wb],
                    [ax - nx * wa, ay - ny * wa],
                ],
                c,
            );
        };
        for (let j = 1; j < trail.length; j++) {
            const u = (j - 1) / (trail.length - 1),
                v = j / (trail.length - 1);
            taper(trail[j - 1], trail[j], u * 4.5 * size, v * 4.5 * size, [0.09, 0.07, 0.045, 0.18 + 0.47 * v]);
            taper(trail[j - 1], trail[j], u * 3.2 * size, v * 3.2 * size, [...col, 0.13 + 0.68 * v]);
            taper(trail[j - 1], trail[j], u * 1.25 * size, v * 1.25 * size, [1, 0.96, 0.77, 0.16 + 0.76 * v]);
        }
    } else coreTrails.delete(a.id);
}
export function paintActorGround(a, x, y, physicalVisualScale, view) {
    const { sacrificeVfx, sceneMs, S, zoom, poly, stroke, ell, vis } = view;
    coreLandFx(sacrificeVfx.land(a), sceneMs, S, zoom, { poly, stroke, ell, vis });
    fallbackFootShadows(a, physicalVisualScale, view);
    paintActorRings(a, x, view);
    paintEvadeTrail(a, x, y, view);
    paintRollTrail(a, x, y, view);
    paintCoreTrail(a, view);
}
