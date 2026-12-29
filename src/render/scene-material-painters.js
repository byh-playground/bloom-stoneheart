import { projectedRoll } from './actor-owned-painter.js';
import { PROJECTION_Y as PY } from '../camera-depth.js';
const rgb = (r, g, b, a = 1) => [r, g, b, a];
function heartPalette(a) {
    const k = a.id === 0 ? 0 : a.id === 1 ? 1 : a.rank >= 65 ? 3 : 2,
        c =
            a.id === 0
                ? [1, 0.67, 0.12]
                : a.id === 1
                  ? [0.86, 0.19, 0.82]
                  : a.rank >= 65
                    ? [0.91, 0.22, 0.14]
                    : [0.28, 0.52, 0.68];
    return { k, c };
}
function heartDirection(a) {
    const fx = a.faceX ?? a.fx,
        fy = a.faceY ?? a.fy;
    const roll = a.rollAngle || 0,
        axis = a.rollFX ?? a.fx,
        ay = a.rollFY ?? a.fy;
    // The face normal rolls with the same physical axis; on the upside-down/back half, hide the face.
    const direction = Math.atan2(fy, fx),
        parallel = fx * axis + fy * ay,
        croll = Math.cos(roll),
        sn = Math.sin(roll),
        nx = fx + (croll - 1) * parallel * axis,
        ny = fy + (croll - 1) * parallel * ay,
        nz = -parallel * sn;
    const d = (Math.round(Math.atan2(ny + nz * 0.65, nx) / (Math.PI / 4)) + 8) % 8;
    return { roll, directionIndex: roll ? d : (Math.round(direction / (Math.PI / 4)) + 8) % 8 };
}
function heartExpression(a, mining, contactCues, animationPhase) {
    return a.hit > 0
        ? 1
        : mining?.focus || (contactCues.get(a.id)?.amount ?? 0) > 0.3
          ? 2
          : +((Math.floor(animationPhase) + a.id * 23) % 117 < 4);
}
export function createMaterialPainters({
    ctx,
    drawWet,
    wetAlpha,
    zoom,
    halo,
    contactCues,
    animationPhase,
    headHosts,
    poly,
}) {
    const relic = (px, py, diam, r, a = null) => {
        // Actual published center and committed diameter. The same opaque
        // material cut survives loose→owned→detached, with body-axis rotation
        // only for the actual carrier. No separate halo or screen-facing sign.
        ctx.save();
        ctx.translate(px, py);
        if (a) {
            ctx.rotate(Math.atan2((a.bodyY ?? a.fy) * PY, a.bodyX ?? a.fx));
            if (a.rollAngle) ctx.rotate(projectedRoll(a));
        }
        drawWet('story-relic-jade', 0, 0, diam, diam, wetAlpha(r.x, r.y, r.z, (diam / zoom) * 0.5), 1, r, a);
        ctx.restore();
    };
    const heart = (a, x, y, z, mining = null) => {
        const { k, c } = heartPalette(a);
        const { roll, directionIndex } = heartDirection(a);
        const expr = heartExpression(a, mining, contactCues, animationPhase);
        const stage = Math.min(2, Math.max(0, a.coreStage || 0));
        z *= a.coreScale ?? 1;
        const assembled = (headHosts.get(a.id)?.hosts.length ?? 0) > 0;
        if (!assembled) halo(x, y, z * (0.74 + stage * 0.085), c);
        ctx.save();
        ctx.translate(x, y);
        if (roll) ctx.rotate(projectedRoll(a));
        else if (mining?.heartAngle) ctx.rotate(mining.heartAngle);
        drawWet(
            assembled
                ? 'stone-shell-' + (a.form || 0) + '-' + directionIndex
                : 'heart-' + k + '-' + stage + '-' + directionIndex + '-' + expr,
            0,
            0,
            z * (a.form === 3 ? 1.02 : 1),
            z * (a.form === 2 ? 0.9 : a.form === 3 ? 0.85 : 1),
            wetAlpha(a.coreX ?? a.x, a.coreY ?? a.y, a.hz, (z / zoom) * 0.5),
            1,
            a,
            a,
        );
        ctx.restore();
    };
    const sign = (x, y, z) =>
        poly(
            [
                [x, y - z],
                [x + z * 0.58, y],
                [x, y + z],
                [x - z * 0.58, y],
            ],
            rgb(0.16, 0.83, 0.94, 0.95),
        );

    return { relic, heart, sign };
}
