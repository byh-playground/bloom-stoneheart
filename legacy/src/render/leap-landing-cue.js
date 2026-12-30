import { clamp } from '../world-display-shared.js';
import { PROJECTION_Y as PY } from '../camera-depth.js';
export function paintLeapLandingCue({ f, p, S, zoom, mobile, w, h, ring, ell, poly }) {
    // Forecast comes from the same simulation as a real leap, including the post-sacrifice core.
    // A visible landing gets a small ground marker; outside view, one directional gemstone cue.
    if (
        !(
            f.phase === 1 &&
            p.life &&
            p.canLeap &&
            !p.air &&
            p.leapLandingTicks > 0 &&
            Number.isFinite(p.leapLandingX) &&
            Number.isFinite(p.leapLandingY) &&
            Number.isFinite(p.leapLandingZ) &&
            Number.isFinite(p.leapLandingOre)
        )
    )
        return;
    const [tx, ty] = S(p.leapLandingX, p.leapLandingY, p.leapLandingZ),
        rich = p.leapLandingOre > 0,
        usable = p.leapLandingBuild > 0,
        // Current nearby enemies, not a prediction that they will remain there.
        contested = f.actors.some(
            (a) =>
                a.id !== p.id &&
                a.life &&
                a.n > 2 &&
                Math.hypot(a.x - p.leapLandingX, a.y - p.leapLandingY) < 112 + Math.min(90, Math.sqrt(a.mass) * 4),
        ),
        col = contested ? [1, 0.34, 0.19] : rich ? (usable ? [1, 0.78, 0.34] : [0.82, 0.68, 0.44]) : [0.66, 0.69, 0.64],
        pad = 26,
        top = mobile ? 125 : 100,
        bottom = h - (mobile ? 155 : 34);
    const landingBadge = (x, y, edge = false) =>
        paintLandingBadge(x, y, edge, { p, contested, usable, col, ell, poly });
    paintLandingPlacement({
        bottom,
        top,
        tx,
        ty,
        pad,
        w,
        zoom,
        col,
        contested,
        rich,
        ring,
        ell,
        poly,
        p,
        S,
        landingBadge,
    });
}
function paintLandingPlacement({
    bottom,
    top,
    tx,
    ty,
    pad,
    w,
    zoom,
    col,
    contested,
    rich,
    ring,
    ell,
    poly,
    p,
    S,
    landingBadge,
}) {
    if (!(bottom > top + 20)) return;
    if (tx >= pad && tx <= w - pad && ty >= top && ty <= bottom) {
        const rr = 13 * zoom;
        ring(tx, ty, rr, col, contested || rich ? 0.86 : 0.43);
        if (contested) {
            // A broken double ring distinguishes contested landings without relying on color.
            for (let i = 0; i < 4; i++) {
                const q = (i * Math.PI) / 2,
                    x = tx + Math.cos(q) * (rr + 5 * zoom),
                    y = ty + Math.sin(q) * (rr * PY + 4 * zoom);
                ell(x, y, 2.2 * zoom, 1.5 * zoom, [...col, 0.86]);
            }
        }
        landingBadge(tx, ty - 16 >= top + 12 ? ty - 16 : ty + 16);
    } else paintEdgeLanding({ tx, ty, pad, w, top, bottom, p, S, landingBadge, poly, col });
}

function paintEdgeLanding({ tx, ty, pad, w, top, bottom, p, S, landingBadge, poly, col }) {
    const [px, py] = S(p.x, p.y, p.z),
        dx = tx - px,
        dy = ty - py,
        len = Math.hypot(dx, dy) || 1,
        ux = dx / len,
        uy = dy / len,
        t = Math.min(
            dx > 0 ? (w - pad - px) / dx : dx < 0 ? (pad - px) / dx : Infinity,
            dy > 0 ? (bottom - py) / dy : dy < 0 ? (top - py) / dy : Infinity,
        ),
        x = clamp(px + dx * t, pad, w - pad),
        y = clamp(py + dy * t, top, bottom);
    landingBadge(x, y, true);
    poly(
        [
            [x + ux * 20, y + uy * 20],
            [x + ux * 14 - uy * 4, y + uy * 14 + ux * 4],
            [x + ux * 14 + uy * 4, y + uy * 14 - ux * 4],
        ],
        [...col, 0.93],
    );
}
function paintLandingBadge(x, y, edge, { p, contested, usable, col, ell, poly }) {
    const dark = [0.08, 0.105, 0.07, 0.86],
        ink = contested ? [1, 0.56, 0.4, 0.97] : [1, 0.97, 0.84, 0.96];
    ell(x, y, 14, 12, dark);
    // At the screen edge, retain the same four-way broken-ring grammar
    // as a visible contested landing, within the existing badge silhouette.
    if (edge && contested) paintContestedBorder(x, y, poly);
    // Same northeast-pointing feathered arrow as the existing leap button.
    const ax = x - 4,
        ay = y - 1;
    poly(
        [
            [ax - 5, ay + 5],
            [ax - 5, ay + 1],
            [ax - 1, ay - 1],
            [ax + 2, ay - 4],
            [ax, ay - 6],
            [ax + 7, ay - 7],
            [ax + 6, ay],
            [ax + 4, ay - 2],
            [ax + 1, ay + 1],
            [ax - 1, ay + 5],
        ],
        ink,
    );
    // Actual usable forecast, not a quantity claim or safety prediction.
    const bx = x + 6,
        by = y + 4;
    if (usable) {
        const chip = (cx, cy, r) =>
            poly(
                [
                    [cx - r, cy - 1],
                    [cx - 1, cy - r],
                    [cx + r, cy - r * 0.3],
                    [cx + r * 0.6, cy + r],
                    [cx - r * 0.5, cy + r],
                ],
                [...col, 0.97],
            );
        if (p.leapLandingBuild === 1) chip(bx, by, 2.8);
        else {
            chip(bx - 3, by, 2.8);
            chip(bx + 3, by, 2.8);
            if (p.leapLandingBuild >= 3) chip(bx, by - 4, 2.8);
        }
    } else {
        poly(
            [
                [bx, by - 4],
                [bx + 4, by],
                [bx, by + 4],
                [bx - 4, by],
            ],
            [0.8, 0.82, 0.75, 0.9],
        );
        poly(
            [
                [bx, by - 2.2],
                [bx + 2.2, by],
                [bx, by + 2.2],
                [bx - 2.2, by],
            ],
            dark,
        );
    }
}
function paintContestedBorder(x, y, poly) {
    for (let i = 0; i < 4; i++) {
        const q = (i * Math.PI) / 2,
            pts = [];
        for (let j = 0; j <= 4; j++) {
            const a = q - 0.38 + 0.19 * j;
            pts.push([x + 13.8 * Math.cos(a), y + 11.8 * Math.sin(a)]);
        }
        for (let j = 4; j >= 0; j--) {
            const a = q - 0.38 + 0.19 * j;
            pts.push([x + 11.8 * Math.cos(a), y + 9.8 * Math.sin(a)]);
        }
        poly(pts, [1, 0.83, 0.7, 0.98]);
    }
}
