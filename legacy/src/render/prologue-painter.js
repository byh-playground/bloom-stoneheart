import { clamp } from '../world-display-shared.js';
const rgb = (r, g, b, a = 1) => [r, g, b, a];
export function paintPrologue({ f, p, sceneMs, authoredMs, S, w, h, zoom, ell, draw, stroke, heart, ring }) {
    // Bespoke prologue tableau, integrated into the exact same projected scene.
    if (f.phase === 0 && sceneMs < 2000) {
        const crack = clamp((sceneMs - authoredMs(22)) / authoredMs(19), 0, 1),
            scatter = clamp((sceneMs - authoredMs(39)) / authoredMs(21), 0, 1),
            fade = 1 - scatter;
        const [gx, gy] = S(283, 1200, 5),
            g = Math.min(w * 0.42, h * 0.3, 190);
        // Stable torso, broad shoulders, upright head. Fragments break outward from the visible fissure.
        ell(gx, gy + 4, g * 0.79, g * 0.19, rgb(0.015, 0.025, 0.025, 0.51 * fade));
        const bones = [
            [-0.29, -0.18, 0.47, 'boot'],
            [0.29, -0.18, 0.47, 'boot'],
            [-0.23, -0.61, 0.57, 'chest'],
            [0.23, -0.61, 0.57, 'chest'],
            [-0.49, -1, 0.59, 'shoulder'],
            [0.49, -1, 0.59, 'shoulder'],
            [-0.74, -0.58, 0.48, 'arm'],
            [0.74, -0.58, 0.48, 'arm'],
            [-0.64, -0.28, 0.46, 'arm'],
            [0.64, -0.28, 0.46, 'arm'],
            [0, -1.08, 0.66, 'chest'],
            [0, -1.52, 0.62, 'chest'],
        ];
        const spread = crack * 0.08 + scatter * 0.72;
        for (let i = 0; i < bones.length; i++) {
            const [dx, dy, sz, pat] = bones[i];
            const dir = dx < 0 ? -1 : 1;
            draw(
                'body-' + (i % 4 === 0 ? 'ore' : 'stone') + '-' + pat,
                gx + (dx + dir * spread * (0.45 + Math.abs(dx))) * g,
                gy + (dy + scatter * (0.55 + 0.5 * Math.abs(dx))) * g,
                sz * g,
                sz * g,
                fade,
            );
        }
        paintSleepingCores({ sceneMs, authoredMs, gx, gy, g, crack, S, p, f, heart, zoom, ell, stroke });
    }
    // Keep the unique relic readable only when its real physical owner changes.
    if (f.phase === 0 && sceneMs >= authoredMs(50) && sceneMs < authoredMs(245)) {
        const r = f.rocks[0];
        if (r) {
            const [rx, ry] = S(r.x, r.y, r.z);
            ring(rx, ry, 19 * zoom, [0.23, 0.96, 0.98], 0.54 + 0.25 * Math.sin(sceneMs * 0.0066));
        }
    }
}

function paintSleepingCores({ sceneMs, authoredMs, gx, gy, g, crack, S, p, f, heart, zoom, ell, stroke }) {
    if (sceneMs < authoredMs(41)) {
        // Two sleeping eye grooves on the stone face, separate from the two luminous cores in its chest.
        const faceY = gy - g * 1.53;
        ell(gx, faceY, g * 0.19, g * 0.16, rgb(0.085, 0.127, 0.104, 0.86));
        stroke(
            gx - g * 0.15,
            faceY - g * 0.018,
            gx - g * 0.055,
            faceY + g * 0.003,
            1.9,
            rgb(0.023, 0.045, 0.034, 0.96),
        );
        stroke(
            gx + g * 0.055,
            faceY + g * 0.003,
            gx + g * 0.15,
            faceY - g * 0.018,
            1.9,
            rgb(0.023, 0.045, 0.034, 0.96),
        );
        stroke(
            gx - g * 0.015,
            faceY + g * 0.055,
            gx + g * 0.018,
            faceY + g * 0.052,
            1.1,
            rgb(0.044, 0.071, 0.039, 0.83),
        );
        const y = gy - g * 0.7;
        const gap = g * (0.14 + 0.14 * crack);
        stroke(gx - 0.02 * g, gy - 1.67 * g, gx - 0.09 * g, gy - 1.05 * g, 1.2, [1, 0.68, 0.19, 0.3 + 0.6 * crack]);
        stroke(gx - 0.09 * g, gy - 1.05 * g, gx + 0.095 * g, y, 1.1, [1, 0.72, 0.21, 0.3 + 0.6 * crack]);
        stroke(gx + 0.095 * g, y, gx - 0.04 * g, gy - 0.38 * g, 1.2, [1, 0.72, 0.21, 0.3 + 0.6 * crack]);
        const t = clamp((sceneMs - authoredMs(28)) / authoredMs(12), 0, 1),
            left = S(p.x, p.y, 42 + p.hz),
            right = S(f.actors[1].x, f.actors[1].y, 57 + f.actors[1].hz);
        heart(
            { ...p, faceX: 0.5, faceY: 0.866 },
            (gx - gap) * (1 - t) + left[0] * t,
            y * (1 - t) + left[1] * t,
            g * 0.2 * (1 - t) + 21 * zoom * t,
        );
        heart(
            { ...f.actors[1], faceX: -0.5, faceY: 0.866 },
            (gx + gap) * (1 - t) + right[0] * t,
            y * (1 - t) + right[1] * t,
            g * 0.2 * (1 - t) + 21 * zoom * t,
        );
    }
}
