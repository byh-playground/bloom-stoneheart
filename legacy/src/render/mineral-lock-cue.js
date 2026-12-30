import { barrierKey, barrierSprites } from '../barrier-look.js';
import { MINERAL } from '../world-display-shared.js';
import { pigment } from '../mineral-look.js';
import { looseSize, looseMaterialWidth, looseMaterialHeight, veinSpriteRect } from './mineral-sprite-layout.js';

function bounds(x, y, w, h, pad = 0) {
    return { l: x - w / 2 - pad, r: x + w / 2 + pad, t: y - h / 2 - pad, b: y + h / 2 + pad };
}
function crosses(a, b) {
    return a.l <= b.r && a.r >= b.l && a.t <= b.b && a.b >= b.t;
}
export function lockMarkerPose(r, S, zoom) {
    const [x, y] = S(r.x, r.y, r.z),
        q = Math.max(1, zoom),
        size = looseSize(r, zoom),
        width = looseMaterialWidth(r, size),
        height = looseMaterialHeight(r, size),
        halfX = Math.max(width / 2, 8 * q),
        halfY = Math.max(height / 2, 8 * q),
        badgeY = y - height / 2 - 6 * q;
    return {
        x,
        y,
        q,
        badgeY,
        area: { l: x - halfX - 1, r: x + halfX + 1, t: Math.min(y - halfY, badgeY - 7.1 * q) - 1, b: y + halfY + 1 },
    };
}
function veinOverlaps(v, area, S, zoom) {
    const [x, y] = S(v.x, v.y),
        r = v.size * zoom,
        height = v.height || v.size * 1.35,
        rect = veinSpriteRect(x, y, r, height, height > v.size * 1.8, zoom);
    // Conservative bound including all authored hit-face shifts.
    return crosses(area, bounds(...rect, 4.5 * zoom + 1));
}
function barrierOverlaps(a, area, S, zoom, layouts) {
    const [x, y] = S(a.x, a.y),
        k = a.r * zoom;
    return (layouts.get(barrierKey(a)) ?? barrierSprites(a)).some((sp) =>
        crosses(area, bounds(x + sp.x * k, y + sp.y * k, sp.w * k, sp.h * k, 1)),
    );
}
function unambiguous(r, view) {
    const { S, zoom, w, h, mobile, veins, barriers, barrierLayouts } = view,
        { area } = lockMarkerPose(r, S, zoom);
    if (area.l < 0 || area.r > w || area.t < (mobile ? 125 : 64) || area.b > h - (mobile ? 155 : 36)) return false;
    // Reject when the actual shard or its own badge overlaps a deposit or
    // barrier sprite, even in front of an unrelated visible material.
    return (
        !veins.some((v) => veinOverlaps(v, area, S, zoom)) &&
        !barriers.some((a) => !a.broken && barrierOverlaps(a, area, S, zoom, barrierLayouts))
    );
}
export function selectLockedMineral(view) {
    const { f, p, stones } = view,
        nextMat = MINERAL.findIndex((m) => m.stage === p.coreStage + 1);
    if (f.phase !== 1 || !p.life || nextMat < 0) return null;
    let lock = null,
        closest = 115 ** 2;
    for (const r of stones) {
        if (r.owner >= 0 || r.k !== nextMat || r.special || r.spent || r.shot || r.z > 12) continue;
        const distance = (r.x - p.x) ** 2 + (r.y - p.y) ** 2;
        if (distance < closest && unambiguous(r, view)) {
            closest = distance;
            lock = r;
        }
    }
    return lock;
}
// Paint with the selected real rock, not an after-all-actors overlay. A
// foreground loose stone or body may naturally occlude it with the shard.
export function paintLockedRockCue(r, { lock, S, zoom, ring, stroke, ell, poly }) {
    if (lock !== r) return;
    const { x, y, q, badgeY } = lockMarkerPose(r, S, zoom),
        c = [0.95, 0.9, 0.73, 1];
    ring(x, y, 8 * q, pigment[r.k], 0.75);
    ell(x, badgeY, 7.1 * q, 7.1 * q, [0.045, 0.06, 0.052, 0.92]);
    stroke(x - 2 * q, badgeY, x - 2 * q, badgeY - 3.2 * q, 0.7 * q, c);
    stroke(x - 2 * q, badgeY - 3.2 * q, x + 2 * q, badgeY - 3.2 * q, 0.7 * q, c);
    stroke(x + 2 * q, badgeY - 3.2 * q, x + 2 * q, badgeY, 0.7 * q, c);
    poly(
        [
            [x - 3.3 * q, badgeY - q],
            [x + 3.3 * q, badgeY - q],
            [x + 3.3 * q, badgeY + 3.3 * q],
            [x - 3.3 * q, badgeY + 3.3 * q],
        ],
        c,
    );
}
