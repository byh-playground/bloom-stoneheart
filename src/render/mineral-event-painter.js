import { pigment } from '../mineral-look.js';
import { clamp } from '../world-display-shared.js';
import { PROJECTION_Y as PY } from '../camera-depth.js';
import { paintMiningFace } from '../mining-vfx.js';
export function paintMineralEvent(
    e,
    age,
    { f, events, miningVfx, sceneMs, S, zoom, poly, stroke, ell, vis, ring, halo },
) {
    // Ordinary exact mine uses the source-bound face and actual emitted
    // fragments; do not layer the old generic spark/ring on top.
    const exactFace = findExactMine(e, events, miningVfx);
    if (exactFace?.cause === 'mine') {
        if (e.type === 'mine' && exactFace.hp === 0)
            paintMiningFace(exactFace, sceneMs, S, zoom, { poly, stroke, ell, vis }, true);
        return;
    }
    const col = pigment[e.mat] || pigment[0],
        v = f.veins?.find((v) => v.id === e.what),
        [x, y] = S(e.hitX ?? e.x, e.hitY ?? e.y, e.hitZ ?? (v ? v.size * 0.5 : 0));
    if (!vis(x, y)) return;
    const fade = 1 - age / 17,
        bodyImpact = e.cause === 'bodyImpact',
        debrisImpact = e.cause === 'debrisImpact',
        collision = bodyImpact || debrisImpact || e.cause === 'charge' || e.cause === 'projectile';
    if (collision && e.type === 'mine')
        paintMineralCollision({ e, age, x, y, v, bodyImpact, debrisImpact, S, zoom, fade, ring, halo, stroke, ell });
    for (let j = 0; j < (e.type === 'veinBreak' ? 13 : 6); j++) {
        const theta = j * 2.399 + e.tick * 0.73,
            s = (3 + age * 0.95) * zoom,
            px = x + Math.cos(theta) * s,
            py = y + Math.sin(theta) * s * 0.62 - age * (1 - age / 17) * zoom;
        ell(px, py, 1.6 * zoom, 1.05 * zoom, [...col, fade * 0.6]);
    }
    if (age < 5) {
        const r = (3 + age * 2.5) * zoom;
        ring(x, y, r, col, 0.85 * (1 - age / 5));
    }
    return;
}

function paintMineralCollision({ e, age, x, y, v, bodyImpact, debrisImpact, S, zoom, fade, ring, halo, stroke, ell }) {
    // Local dust/sparks are visual feedback from the same physical contact;
    // the actual mineral pieces remain separately simulated and countable.
    const k = clamp(age / 9, 0, 1),
        strength = bodyImpact ? 1.12 : debrisImpact ? 0.82 : e.cause === 'charge' ? 1 : 0.68;
    const [groundX, groundY] = S(e.hitX ?? e.x, e.hitY ?? e.y, 0);
    if (age < 9) {
        ring(groundX, groundY, (7 + age * 3.5) * zoom, [0.93, 0.83, 0.6], strength * (1 - k) * 0.82);
        halo(x, y, (12 + age * 1.6) * zoom, [1, 0.7, 0.32]);
    }
    if ((bodyImpact || debrisImpact) && age < 9 && v) {
        // A second, surface-bound impact after the iron shot. The
        // contact normal points away from the real mineral; a fan
        // of tiny highlights follows that surface rather than
        // impersonating extra inventory rocks or a fake actor strike.
        const nx = (e.hitX ?? e.x) - v.x,
            ny = ((e.hitY ?? e.y) - v.y) * PY,
            normal = Math.atan2(ny, nx),
            tone = pigment[1];
        for (let j = 0; j < 6; j++) {
            const theta = normal + (j - 2.5) * 0.34,
                dist = (3 + age * 2.4) * zoom,
                tail = (3 + (1 - k) * 7) * zoom,
                px = x + Math.cos(theta) * dist,
                py = y + Math.sin(theta) * dist;
            stroke(px - Math.cos(theta) * tail, py - Math.sin(theta) * tail, px, py, Math.max(0.8, 1.5 * zoom), [
                ...tone,
                (1 - k) * 0.92,
            ]);
        }
    }
    for (let j = 0; j < 9; j++) {
        const phi = j * 2.399 + e.tick * 0.47,
            len = (5 + age * 2.8) * zoom,
            ox = Math.cos(phi) * len,
            oy = Math.sin(phi) * len * 0.66,
            trail = (3 + (1 - k) * 9) * zoom;
        stroke(
            x + ox - Math.cos(phi) * trail,
            y + oy - Math.sin(phi) * trail * 0.66,
            x + ox,
            y + oy,
            Math.max(0.7, 1.85 * zoom),
            [1, 0.81, 0.48, strength * fade * 0.84],
        );
        ell(x + ox, y + oy, 1.5 * zoom, 1.1 * zoom, [1, 0.9, 0.66, strength * fade * 0.74]);
    }
    for (let j = 0; j < 4; j++) {
        const phi = j * 1.57 + e.tick * 0.28,
            r = (6 + age * 1.9) * zoom;
        ell(
            groundX + Math.cos(phi) * r,
            groundY + Math.sin(phi) * r * 0.5,
            (4 + age * 0.45) * zoom,
            (2 + age * 0.21) * zoom,
            [0.48, 0.4, 0.27, fade * 0.28 * strength],
        );
    }
}

function findExactMine(e, events, miningVfx) {
    const exactMine =
        e.type === 'mine'
            ? miningVfx.event(e)
            : events.findLast(
                  (q) =>
                      q.type === 'mine' &&
                      q.what === e.what &&
                      q.generation === e.generation &&
                      q.tick === e.tick &&
                      q.hp === 0 &&
                      q.cause === 'mine',
              );
    const exactFace = e.type === 'mine' ? exactMine : exactMine && miningVfx.event(exactMine);
    return exactFace;
}
