import { PROJECTION_Y as PY, cameraDepth as depthPoint } from '../camera-depth.js';
import { MAT, relicSize } from '../world-display-shared.js';
import { NATURAL_ASPECT as regionAspect, naturalRockKey, naturalRockRole } from '../native-rock-look.js';
import { naturalFaceChoice } from '../sculpted-face-look.js';
import { bulkBipedKey, projectedSphereAspect } from '../bulk-biped-look.js';
import { miningRockAngle } from '../mining-motion.js';
import { paintOwnedHeadEye } from '../head-look.js';
import { coreLaunchFx, rebuildMaterialFx } from '../sacrifice-vfx.js';
import { attachCue } from '../combat-vfx.js';
export function projectedRoll(a) {
    const theta = a.rollAngle || 0,
        dx = a.rollFX ?? a.fx,
        dy = a.rollFY ?? a.fy;
    return Math.atan2(dx * Math.sin(theta), Math.cos(theta) - dy * Math.sin(theta) * PY);
}
function applyRockRotation(a, r, partTopology, hx, hy, px, py, oreTorque, bulk, { ctx, S, contactCues }) {
    ctx.save();
    ctx.translate(px, py);
    if (bulk) ctx.scale(1, projectedSphereAspect(PY));
    if (a.form === 3 && r.segment >= 0) {
        const parent = partTopology.parent(r.parent),
            [bx, by] = parent ? S(parent.x, parent.y, parent.z) : [hx, hy];
        ctx.rotate(Math.atan2(by - py, bx - px) * 0.4);
    }
    if (r.region >= 0 && [4, 5, 6, 7, 8].includes(r.region) && !a.rollAngle) {
        const parent = partTopology.parent(r.parent);
        if (parent) {
            const [bx, by] = S(parent.x, parent.y, parent.z);
            ctx.rotate(Math.atan2(px - bx, by - py) * 0.77);
        }
    }
    if (oreTorque) ctx.rotate(oreTorque);
    const cue = contactCues.get(a.id);
    if (
        cue?.active &&
        !a.wind &&
        !a.mineWind &&
        !r.planted &&
        [2, 3, 8, 9, 10, 11, 12].includes(r.region) &&
        !a.rollAngle
    ) {
        const tension = -cue.nx * cue.amount * 0.12;
        ctx.rotate(tension);
    }
    if (a.rollAngle) ctx.rotate(projectedRoll(a));
}
function applyRockMirror(a, r, j, face, ctx) {
    const lower = r.region >= 0 ? [0, 1, 6, 7].includes(r.region) : [0, 1, 2, 3, 10, 11].includes(j),
        faceY = lower ? (a.bodyY ?? a.fy) : (a.faceY ?? a.fy);
    if (face) {
        if (face.flip) ctx.scale(-1, 1);
    } else if (a.form === 1 || a.form === 2) {
        if (r.limb >= 0 && r.limb % 2 === 0) ctx.scale(-1, 1);
    } else if (!a.form && (j % 2 === 0) !== faceY < 0) ctx.scale(-1, 1);
}
function paintRockSeat(
    a,
    r,
    sz,
    dims,
    texture,
    face,
    { sculptedMain, headHosts, wetAlpha, zoom, poly, stroke, ell, sacrificeVfx, combatVfx, sceneMs, seatFacets },
) {
    // A single sculpted ordinary HEAD carries the whole face: never
    // duplicate eyes on a second actual plate. If the elected real
    // head is another mineral, retain that material's true cut + slit.
    const main = sculptedMain.get(a.id);
    if (!face && main?.k !== 0 && r.id === main?.id)
        paintOwnedHeadEye(
            headHosts.get(a.id)?.visible.get(r.id),
            a,
            sz * dims[0],
            sz * dims[1],
            wetAlpha(r.x, r.y, r.z, (sz / zoom) * 0.5),
            poly,
        );
    const rebuiltSeat = sacrificeVfx.seatForRock(r);
    if (rebuiltSeat)
        rebuildMaterialFx(rebuiltSeat, r, sceneMs, sz, dims, seatFacets.get(texture), { poly, stroke, ell });
    else {
        const paidSeat = combatVfx.seatForRock(r);
        if (paidSeat)
            attachCue(
                paidSeat.event,
                r,
                sceneMs,
                () => [0, 0],
                zoom,
                { poly, vis: () => true },
                combatVfx,
                seatFacets.get(texture),
                [sz * dims[0], sz * dims[1]],
            );
    }
}
function paintOwnedRock(a, r, partTopology, hx, hy, minePose, lastSegment, view) {
    const { S, formPart, pieceSpan, sculptedMain, relic, zoom, ctx, combatVfx, sceneMs, drawWet, wetAlpha } = view;
    const [px, py] = S(r.x, r.y, r.z);
    const j = r.slot % 14,
        part = formPart(a, r),
        sz = pieceSpan(a, r),
        face = naturalFaceChoice(a, r, sculptedMain.get(a.id)),
        bulk = bulkBipedKey(a.form, r);
    if (r.special) {
        relic(px, py, (r.pieceSize > 0 ? r.pieceSize : relicSize(a.n)) * zoom, r, a);
        return;
    }
    const miningParent = a.form === 3 && r.segment < 0 ? partTopology.parent(r.parent) : null,
        oreTorque = miningRockAngle(a, r, minePose, miningParent);
    applyRockRotation(a, r, partTopology, hx, hy, px, py, oreTorque, bulk, view);
    applyRockMirror(a, r, j, face, ctx);
    ctx.whiteFlash = combatVfx.flash(a, r, sceneMs);
    const dims = r.region >= 0 ? regionAspect[r.region] || [1, 0.93] : [1, 0.93],
        texture =
            face?.key ??
            bulk ??
            (r.region >= 0
                ? naturalRockKey(r.k, naturalRockRole(r.k, r.region, a.form, r.segment, lastSegment))
                : 'body-' + MAT[r.k] + '-' + part);
    drawWet(texture, 0, 0, sz * dims[0], sz * dims[1], wetAlpha(r.x, r.y, r.z, (sz / zoom) * 0.5), 1, r, a);
    ctx.whiteFlash = false;
    paintRockSeat(a, r, sz, dims, texture, face, view);
    ctx.restore();
}
function paintActorSurface(a, r, partTopology, hx, hy, minePose, lastSegment, view) {
    const { heart, sacrificeVfx, sceneMs, S, zoom, poly, stroke, vis } = view;
    if (!r) {
        heart(a, hx, hy, (a.n ? 20 : 21) * zoom, minePose);
        coreLaunchFx(sacrificeVfx.leap(a), a, sceneMs, S, zoom, { poly, stroke, vis });
        return;
    }
    paintOwnedRock(a, r, partTopology, hx, hy, minePose, lastSegment, view);
}
export function queueActorSurfaces(a, arr, partTopology, hx, hy, minePose, view, emit) {
    const lastSegment = a.form === 3 ? partTopology.lastSegment : -1;
    const depths = arr.map((r) => ({ r, depth: depthPoint(r.y, r.z) }));
    depths.push({ r: null, depth: depthPoint(a.coreY ?? a.y, a.hz) });
    depths.sort((u, v) => u.depth - v.depth);
    for (const { r } of depths) {
        emit(r ? depthPoint(r.y, r.z) : depthPoint(a.coreY ?? a.y, a.hz), () =>
            paintActorSurface(a, r, partTopology, hx, hy, minePose, lastSegment, view),
        );
    }
}
