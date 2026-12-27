import { tickTime } from '../time.js';
import { clamp, MINERAL } from '../world-display-shared.js';
import { pigment } from '../mineral-look.js';
import { barrierKey, barrierSprites } from '../barrier-look.js';
import { paintMiningFace } from '../mining-vfx.js';
function veinState(a, { f, p, zoom, fadeById, events, sceneMs, ageMs, authoredMs, phaseAge, miningVfx }) {
    const r = a.size * zoom,
        opacity = fadeById.get(a.id) ?? 1,
        physicalHeight = a.height || a.size * 1.35,
        tall = physicalHeight > a.size * 1.8,
        col = pigment[a.k],
        fraction = clamp(a.hp / Math.max(1, a.maxHp), 0, 1),
        damage = tall
            ? fraction > 0.66
                ? 0
                : fraction > 0.33
                  ? 1
                  : 2
            : Math.min(5, Math.floor(((a.maxHp - a.hp) * 6) / Math.max(1, a.maxHp))) / 2,
        strike = events.findLast(
            (e) => e.type === 'mine' && e.what === a.id && sceneMs >= tickTime(e.tick) && ageMs(e) < authoredMs(7),
        ),
        age = strike ? phaseAge(strike) : 100,
        eligible = MINERAL[a.k].stage <= p.coreStage,
        working = f.actors.some((c) => c.mineTarget === a.id && c.mineWind > 0),
        mineFace = miningVfx.strike(a, sceneMs),
        actualMineFace = mineFace?.cause === 'mine' ? mineFace : null;
    return { r, opacity, physicalHeight, tall, col, fraction, damage, strike, age, eligible, working, actualMineFace };
}
function paintVeinBody(a, x, y, state, { ell, drawTallRelief, drawFracturedVein, zoom }) {
    const { r, opacity, physicalHeight, tall, damage, strike, age, actualMineFace } = state;
    // Grounded bedrock with visible strata. No decorative copy survives depletion.
    ell(x, y, r * 1.02, r * 0.45, [0.022, 0.042, 0.035, 0.48]);
    const bump = strike && !actualMineFace ? Math.sin(age * 1.2) * Math.max(0, 1 - age / 7) * 1.8 * zoom : 0;
    if (tall) {
        // Top = actual world height; bottom = projected ground footprint.
        const height = physicalHeight * zoom,
            foot = r * 0.66;
        drawTallRelief(
            'vein-tall-' + a.k + '-' + damage + '-' + (a.id % 2),
            x + bump,
            y + (foot - height) * 0.5,
            r * 2.18,
            height + foot,
            opacity,
        );
    } else
        drawFracturedVein(
            'vein-' + a.k + '-' + damage,
            x + bump,
            y - r * 0.55,
            r * 2.45,
            r * 2.08,
            opacity,
            actualMineFace,
        );
}
function paintVeinCracks(x, y, state, { zoom, stroke }) {
    const { r, opacity, physicalHeight, tall, fraction, col } = state;
    // A hit removes real HP on the mineral's surface, not only on the HUD.
    // Fine crack branches stay within its existing sprite silhouette.
    if (fraction < 0.999) {
        const count = Math.min(3, Math.max(1, Math.ceil((1 - fraction) * 3)));
        for (let n = 0; n < count; n++) {
            const sx = x + r * (-0.42 + n * 0.34),
                sy = y - r * (0.58 + n * 0.12) - (tall ? physicalHeight * zoom * 0.28 : 0);
            const pts = [
                [sx, sy - r * 0.3],
                [sx + r * 0.13, sy - r * 0.02],
                [sx - r * 0.03, sy + r * 0.13],
                [sx + r * 0.2, sy + r * 0.32],
            ];
            for (let j = 1; j < pts.length; j++) {
                stroke(...pts[j - 1], ...pts[j], Math.max(0.8, 1.8 * zoom), [0.07, 0.06, 0.05, 0.82 * opacity]);
                stroke(
                    pts[j - 1][0] + 0.8 * zoom,
                    pts[j - 1][1] + 0.6 * zoom,
                    pts[j][0] + 0.8 * zoom,
                    pts[j][1] + 0.6 * zoom,
                    Math.max(0.45, 0.7 * zoom),
                    [...col, 0.55 * opacity],
                );
            }
        }
    }
}
function paintIronWallCue(a, state, { p, S, zoom, sceneMs, halo, stroke, ell, w, h, f, markIronCue }) {
    const { opacity } = state;
    if (p.ironWall === a.id && p.ironVictim >= 0 && opacity > 0.45) {
        // One diegetic glint, only at the currently aligned physical
        // ore surface. No tutorial copy, full outline or guaranteed-hit badge.
        const [gx, gy] = S(p.ironWallX, p.ironWallY, p.ironWallZ),
            q = Math.max(0.8, zoom),
            pulse = 0.55 + 0.25 * Math.sin(sceneMs * 0.0126),
            c = pigment[1];
        halo(gx, gy, 7 * q, c);
        stroke(gx - 4 * q, gy + 2 * q, gx, gy, 0.8 * q, [...c, pulse]);
        stroke(gx, gy, gx + 3 * q, gy - 4 * q, 0.8 * q, [...c, pulse]);
        ell(gx, gy, 1.4 * q, 1.1 * q, [0.9, 0.96, 1, 0.85 * pulse]);
        // Diagnostics report the cue draw inside the usable viewport,
        // not merely a simulation flag or inferred player awareness.
        if (gx >= 8 && gx <= w - 8 && gy >= 125 && gy <= h - 155)
            markIronCue({
                tick: f.tick,
                timeMs: sceneMs,
                vein: a.id,
                victim: p.ironVictim,
                serial: p.ironShotSerial,
                mat: 1,
                x: gx,
                y: gy,
            });
    }
}
function paintMiningMeter(x, y, state, { ring, stroke, zoom }) {
    const { r, opacity, working, strike, col, age, fraction } = state;
    if (opacity < 0.85) ring(x, y, r, [0.66, 0.84, 0.79], (1 - opacity) * 0.9);
    if (working || strike) {
        ring(x, y, r * 1.08, col, working ? 0.62 : 0.44 * Math.max(0, 1 - age / 7));
        const bw = r * 0.9,
            lx = x - bw * 0.5,
            ly = y + r * 0.49;
        stroke(lx, ly, lx + bw, ly, 2 * zoom, [0.045, 0.075, 0.058, 0.85]);
        if (fraction > 0) stroke(lx, ly, lx + bw * fraction, ly, 1.05 * zoom, [...col, 0.94]);
    }
}
function paintLockedVein(a, x, y, state, { p, zoom, ell, stroke, poly }) {
    const { eligible, tall, physicalHeight, r } = state;
    if (!eligible && p.life && (a.x - p.x) ** 2 + (a.y - p.y) ** 2 < (a.size + 110) ** 2) {
        const q = Math.max(1, zoom),
            cy = tall ? y - physicalHeight * zoom - 9 * q : y - r * 1.48;
        ell(x, cy, 7 * q, 7 * q, [0.045, 0.06, 0.052, 0.88]);
        const c = [0.98, 0.9, 0.72, 0.95];
        stroke(x - 2 * q, cy, x - 2 * q, cy - 3 * q, 0.65 * q, c);
        stroke(x - 2 * q, cy - 3 * q, x + 2 * q, cy - 3 * q, 0.65 * q, c);
        stroke(x + 2 * q, cy - 3 * q, x + 2 * q, cy, 0.65 * q, c);
        poly(
            [
                [x - 3.3 * q, cy - q],
                [x + 3.3 * q, cy - q],
                [x + 3.3 * q, cy + 3 * q],
                [x - 3.3 * q, cy + 3 * q],
            ],
            c,
        );
    }
}
export function paintVein(a, x, y, view) {
    const { f, sceneMs, S, zoom, poly, stroke, ell, vis } = view;
    if (!f.phase) return;
    const state = veinState(a, view);
    paintVeinBody(a, x, y, state, view);
    paintVeinCracks(x, y, state, view);
    const { actualMineFace } = state;
    if (actualMineFace) paintMiningFace(actualMineFace, sceneMs, S, zoom, { poly, stroke, ell, vis });
    paintIronWallCue(a, state, view);
    paintMiningMeter(x, y, state, view);
    paintLockedVein(a, x, y, state, view);
}
export function paintBarrier(
    a,
    x,
    y,
    { zoom, ell, rgb, draw, drawTallRelief, poly, ring, barrierFades, barrierLayouts },
) {
    const k = a.r * zoom,
        key = barrierKey(a),
        opacity = barrierFades.get(key) ?? 1;
    if (a.kind) ell(x + 3 * zoom, y + 4 * zoom, k, k * 0.6, rgb(0.03, 0.044, 0.043, 0.61));
    else draw('barrier-contact-shadow', x + 3 * zoom, y + 4 * zoom, k * 2.08, k * 1.24);
    // Fade the opaque upper sprite mass only when the actual composite
    // occludes a living player part; preserve opaque base/shadow.
    for (const sp of barrierLayouts.get(key) ?? barrierSprites(a))
        drawTallRelief(sp.name, x + sp.x * k, y + sp.y * k, sp.w * k, sp.h * k, opacity);
    if (a.kind)
        poly(
            [
                [x - 0.31 * k, y - 0.38 * k],
                [x - 0.04 * k, y - 0.26 * k],
                [x - 0.09 * k, y - 0.12 * k],
                [x + 0.18 * k, y - 0.01 * k],
                [x - 0.01 * k, y - 0.16 * k],
                [x + 0.02 * k, y - 0.28 * k],
            ],
            rgb(0.84, 0.52, 0.19, 0.64 * opacity),
        );
    if (opacity < 0.85) ring(x, y, k, [0.66, 0.84, 0.79], (1 - opacity) * 0.9);
}
