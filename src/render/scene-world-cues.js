import { tickTime } from '../time.js';
import { MAT, clamp } from '../world-display-shared.js';
import { pigment } from '../mineral-look.js';
import { isRecoveryEligible } from '../recovery-cue.js';
import { threatMark } from '../combat-vfx.js';
const rgb = (r, g, b, a = 1) => [r, g, b, a];
function edgeIntersection(dx, dy, px, py, left, right, top, bottom) {
    return Math.min(
        dx > 0 ? (right - px) / dx : dx < 0 ? (left - px) / dx : Infinity,
        dy > 0 ? (bottom - py) / dy : dy < 0 ? (top - py) / dy : Infinity,
    );
}
export function paintLockCue({ lock, S, p, zoom, ring, stroke, ell, poly }) {
    // Paint the seal after the actor layer: the player can stand on this exact rock.
    if (lock) {
        const [rx, ry] = S(lock.x, lock.y, lock.z),
            q = Math.max(1, zoom),
            dx = rx < S(p.x, p.y)[0] ? -1 : 1,
            x = rx + dx * 16 * q,
            y = ry - 12 * q,
            c = [0.95, 0.9, 0.73, 1];
        ring(rx, ry, 8 * q, pigment[lock.k], 0.75);
        stroke(rx + dx * 3 * q, ry - 3 * q, x - dx * 4 * q, y + 2 * q, 0.7 * q, [0.9, 0.83, 0.62, 0.78]);
        ell(x, y, 7.1 * q, 7.1 * q, [0.045, 0.06, 0.052, 0.92]);
        stroke(x - 2 * q, y, x - 2 * q, y - 3.2 * q, 0.7 * q, c);
        stroke(x - 2 * q, y - 3.2 * q, x + 2 * q, y - 3.2 * q, 0.7 * q, c);
        stroke(x + 2 * q, y - 3.2 * q, x + 2 * q, y, 0.7 * q, c);
        poly(
            [
                [x - 3.3 * q, y - q],
                [x + 3.3 * q, y - q],
                [x + 3.3 * q, y + 3.3 * q],
                [x - 3.3 * q, y + 3.3 * q],
            ],
            c,
        );
    }
}
export function paintUnlockCue({ f, unlocked, events, phaseAge, sceneMs, S, zoom, w, ell, ring, draw, stroke, poly }) {
    // In the prequel there is no HUD. Show the very same mineral that the rival
    // actually unlocked beside its living core, then let the real first pickup
    // confirm it. Badge does not change world state or create a mineral.
    if (f.phase === 0 && unlocked) {
        const a = f.actors[unlocked.who],
            age = phaseAge(unlocked),
            attached = events.find(
                (e) =>
                    e.type === 'attach' &&
                    e.who === a.id &&
                    e.mat === unlocked.what &&
                    e.tick >= unlocked.tick &&
                    tickTime(e.tick) <= sceneMs &&
                    !f.rocks[e.what]?.special,
            );
        const since = attached ? phaseAge(attached) : 0,
            opacity = clamp(Math.min(age / 4, attached ? (20 - since) / 8 : 1), 0, 1);
        if (opacity > 0 && a.life) {
            const [hx, hy] = S(a.coreX ?? a.x, a.coreY ?? a.y, a.hz),
                q = Math.max(0.8, Math.min(1.2, zoom)),
                x = clamp(hx + 26 * q, 20, w - 20),
                y = hy - 28 * q - 4 * Math.sin(Math.min(age, 15) * 0.21),
                col = pigment[unlocked.what];
            ell(x, y, 15 * q, 15 * q, [0.035, 0.06, 0.05, 0.79 * opacity]);
            ring(x, y, 15 * q, col, 0.8 * opacity);
            draw('material-' + MAT[unlocked.what], x, y, 22 * q, 22 * q, opacity);
            const lx = x + 11 * q,
                ly = y + 9 * q;
            if (!attached) {
                const c = [1, 0.89, 0.61, 0.96 * opacity];
                stroke(lx - 3 * q, ly, lx - 3 * q, ly - 4 * q, 0.65 * q, c);
                stroke(lx - 3 * q, ly - 4 * q, lx + 2 * q, ly - 4 * q, 0.65 * q, c);
                stroke(lx + 2 * q, ly - 4 * q, lx + 3 * q, ly - 7 * q, 0.65 * q, c);
                poly(
                    [
                        [lx - 4 * q, ly - q],
                        [lx + 3 * q, ly - q],
                        [lx + 3 * q, ly + 4 * q],
                        [lx - 4 * q, ly + 4 * q],
                    ],
                    c,
                );
            } else {
                const c = [0.65, 0.98, 0.75, 0.96 * opacity];
                stroke(lx - 3 * q, ly, lx - q, ly + 2 * q, 0.85 * q, c);
                stroke(lx - q, ly + 2 * q, lx + 4 * q, ly - 4 * q, 0.85 * q, c);
            }
        }
    }
}
export function paintAimCue({ f, p, S, w, h, mobile, ell, poly }) {
    // Mobile aspect ratio never changes simulation range. Show an edge cue only for the actual authoritative target outside the visible area.
    if (!(f.phase === 1 && p.life && p.aim >= 0)) return;
    const enemy = f.actors[p.aim];
    if (!enemy?.life) return;
    const [ex, ey] = S(enemy.coreX ?? enemy.x, enemy.coreY ?? enemy.y, enemy.hz);
    const pad = 30,
        top = 64,
        bottom = h - (mobile ? 142 : 36);
    if (ex < pad || ex > w - pad || ey < top || ey > bottom) {
        const [px, py] = S(p.coreX ?? p.x, p.coreY ?? p.y, p.hz),
            dx = ex - px,
            dy = ey - py;
        const t = edgeIntersection(dx, dy, px, py, pad, w - pad, top, bottom);
        const cx = clamp(px + dx * t, pad, w - pad),
            cy = clamp(py + dy * t, top, bottom),
            m = Math.hypot(dx, dy) || 1,
            ux = dx / m,
            uy = dy / m;
        ell(cx, cy, 12, 12, rgb(0.035, 0.055, 0.048, 0.78));
        poly(
            [
                [cx + ux * 8, cy + uy * 8],
                [cx - ux * 4 - uy * 5, cy - uy * 4 + ux * 5],
                [cx - ux * 4 + uy * 5, cy - uy * 4 - ux * 5],
            ],
            rgb(1, 0.76, 0.23, 0.95),
        );
    }
}
export function paintRecoveryCue({ recoveryTarget, f, p, S, zoom, mobile, h, w, ell, poly, ring }) {
    const rebuild =
        recoveryTarget &&
        f.rocks.find(
            (r) =>
                r.id === recoveryTarget.id &&
                r.serial === recoveryTarget.serial &&
                r.generation === recoveryTarget.generation &&
                isRecoveryEligible(p, r),
        );
    if (!rebuild) return null;
    const [rx, ry] = S(rebuild.x, rebuild.y, rebuild.z),
        [px, py] = S(p.coreX ?? p.x, p.coreY ?? p.y, p.hz ?? p.z ?? 0),
        col = [0.96, 0.79, 0.35, 0.85],
        pad = 26,
        top = mobile ? 125 : 100,
        bottom = h - (mobile ? 155 : 34);
    const recoveryCueRendered = {
        id: rebuild.id,
        serial: rebuild.serial,
        generation: rebuild.generation,
        x: rebuild.x,
        y: rebuild.y,
        z: rebuild.z,
        screenX: rx,
        screenY: ry,
    };
    if (rx > pad && rx < w - pad && ry > top && ry < bottom) {
        const r = Math.max(mobile ? 13 : 10, 13 * zoom);
        poly(
            [
                [rx, ry - r - 5],
                [rx + 4 * zoom, ry - r - 10],
                [rx, ry - r - 15],
                [rx - 4 * zoom, ry - r - 10],
            ],
            col,
        );
        ring(rx, ry, r, col.slice(0, 3), 0.85);
        ring(rx, ry, r + 4, col.slice(0, 3), 0.28);
    } else if (bottom > top + 20) {
        const dx = rx - px,
            dy = ry - py,
            len = Math.hypot(dx, dy) || 1,
            ux = dx / len,
            uy = dy / len;
        const t = edgeIntersection(dx, dy, px, py, pad, w - pad, top, bottom);
        const x = clamp(px + dx * t, pad, w - pad),
            y = clamp(py + dy * t, top, bottom);
        ell(x, y, 11, 11, [0.04, 0.06, 0.04, 0.78]);
        poly(
            [
                [x + ux * 12, y + uy * 12],
                [x - ux * 5 - uy * 6, y - uy * 5 + ux * 6],
                [x - ux * 5 + uy * 6, y - uy * 5 - ux * 6],
            ],
            col,
        );
        ell(x, y, 3, 3, [...col.slice(0, 3), 0.94]);
    }
    return recoveryCueRendered;
}
export function paintThreatCues({ f, p, S, zoom, vis, stroke, poly, mobile, w, h, ell }) {
    // Threat affordance: a small directional warning from each real attacker winding on the player.
    // It announces an intent, not a guaranteed hit or a synthetic damage zone.
    if (!(f.phase === 1 && p.life)) return;
    const [px, py] = S(p.x, p.y, 0);
    for (const a of f.actors) {
        if (!a.life || a.id === p.id || a.target !== p.id || a.wind <= 0) continue;
        const held = f.rocks[a.throwId];
        if (!held || held.owner !== a.id || held.spent) continue;
        paintThreatSource(a, held, px, py, { S, zoom, vis, stroke, poly, mobile, w, h, ell });
    }
}

function paintThreatSource(a, held, px, py, { S, zoom, vis, stroke, poly, mobile, w, h, ell }) {
    // The on-screen winding source is drawn once, at its ordinary owned
    // stone depth. Only an actual committed endpoint gets an open marker.
    const [sx, sy] = S(held.x, held.y, held.z);
    if (a.attackCommitted) {
        const [tx, ty] = S(a.attackCommitX, a.attackCommitY, a.attackCommitZ);
        if (vis(tx, ty)) threatMark(tx, ty, zoom, true, { stroke, poly });
    }
    // Preserve compact off-screen affordance, now aimed at actual source
    // projection instead of a ground/root approximation. No on-screen
    // root arrow competing with the real threatened body part.
    if (mobile && (sx < 22 || sx > w - 22 || sy < 125 || sy > h - 155)) {
        const dx = sx - px,
            dy = sy - py,
            L = Math.hypot(dx, dy) || 1,
            ux = dx / L,
            uy = dy / L,
            q = edgeIntersection(dx, dy, px, py, 22, w - 22, 125, h - 155),
            ex = clamp(px + dx * q, 22, w - 22),
            ey = clamp(py + dy * q, 125, h - 155);
        ell(ex, ey, 10, 10, [0.06, 0.035, 0.025, 0.7]);
        poly(
            [
                [ex + ux * 9, ey + uy * 9],
                [ex - ux * 4 - uy * 5, ey - uy * 4 + ux * 5],
                [ex - ux * 4 + uy * 5, ey - uy * 4 - ux * 5],
            ],
            [1, 0.69, 0.24, 0.95],
        );
    }
}
