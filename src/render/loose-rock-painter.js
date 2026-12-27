import { PROJECTION_Y as PY } from '../camera-depth.js';
import { MAT } from '../world-display-shared.js';
import { pigment } from '../mineral-look.js';
import { NATURAL_ASPECT as regionAspect } from '../native-rock-look.js';
import { bulkBipedKey, projectedSphereAspect } from '../bulk-biped-look.js';
import { spentFx } from '../sacrifice-vfx.js';
import { rockMotionFx, claimLocalFx, looseBodyCue } from '../combat-vfx.js';
import { paintMinedFragment } from '../mining-vfx.js';
function looseSize(a, zoom) {
    return (
        (a.spent && a.spentSize > 0
            ? a.spentSize
            : a.shot
              ? 10
              : a.shedSize > 0
                ? a.shedSize
                : a.special
                  ? 18
                  : 11 + 2 * (a.id % 3)) * zoom
    );
}
function spentPart(a, j) {
    if (j < 0) return null;
    if (a.spentForm === 3) return a.spentSlot < 2 ? 'shoulder' : 'chest';
    if (a.spentForm === 1 || a.spentForm === 2) {
        if (a.spentLimb >= 0) return 'boot';
        return a.spentSlot % 3 === 0 ? 'shoulder' : 'chest';
    }
    if (j < 2) return 'boot';
    if (j === 4 || j === 5) return 'shoulder';
    if (j === 6 || j === 7 || j >= 12) return 'arm';
    return 'chest';
}
function paintSpent(
    a,
    x,
    y,
    z,
    sz,
    { ctx, drawWet, wetAlpha, S, sceneMs, zoom, sacrificeVfx, poly, stroke, ell, vis },
) {
    const j = (a.spentSlot ?? -1) % 14,
        part = spentPart(a, j);
    const bulk = bulkBipedKey(a.spentForm, a, a.spentRegion);
    const material =
            bulk ??
            (a.spentRegion >= 0
                ? 'anatomy-' + MAT[a.k] + '-' + a.spentRegion
                : part
                  ? 'body-' + MAT[a.k] + '-' + part
                  : 'material-' + MAT[a.k]),
        q = sacrificeVfx.spent(a),
        age = q ? sceneMs - q.at : Infinity;
    ctx.save();
    ctx.translate(x, y - z);
    if (bulk) ctx.scale(1, projectedSphereAspect(PY));
    if (j % 2 === 0) ctx.scale(-1, 1);
    const dims = a.spentRegion >= 0 ? regionAspect[a.spentRegion] || [1, 0.93] : [1, 0.93];
    drawWet('spent-' + material, 0, 0, sz * dims[0], sz * dims[1], wetAlpha(a.x, a.y, a.z, (sz / zoom) * 0.5));
    if (age < 95)
        drawWet(
            material,
            0,
            0,
            sz * dims[0],
            sz * dims[1],
            wetAlpha(a.x, a.y, a.z, (sz / zoom) * 0.5),
            Math.max(0, 1 - age / 95),
        );
    ctx.restore();
    spentFx(q, a, sceneMs, S, zoom, { poly, stroke, ell, vis });
}
function paintUnlockRock(a, x, y, sz, { unlockMap, revealActor, ring, phaseAge }) {
    const raised = unlockMap.get(a.k) && !a.shot && (a.x - revealActor.x) ** 2 + (a.y - revealActor.y) ** 2 < 110 ** 2;
    if (raised) {
        ring(x, y, sz * 0.68, pigment[a.k], 0.52 * (1 - phaseAge(unlockMap.get(a.k)) / 95));
    }
}
function paintShedMaterial(a, x, y, z, sz, { wetAlpha, zoom, drawWet }) {
    const dims = regionAspect[a.shedRegion] || [1, 0.93],
        texture = 'anatomy-' + MAT[a.k] + '-' + a.shedRegion,
        wet = wetAlpha(a.x, a.y, a.z, (sz / zoom) * 0.5);
    drawWet(texture, x, y - z, sz * dims[0], sz * dims[1], wet);
    return { fractureTexture: texture, fractureExtent: [sz * dims[0], sz * dims[1]], fractureAlpha: wet };
}
function paintDetachedMaterial(a, x, y, z, sz, { combatVfx, f, sceneMs, wetAlpha, zoom, drawWet }) {
    let fractureTexture = null,
        fractureExtent = null,
        fractureAlpha = 0;
    const old = combatVfx.getDetach(a),
        age = old ? sceneMs - old.at : Infinity,
        alpha = old?.region >= 0 && age >= 0 && age < 135 ? 1 - age / 135 : 0,
        wet = wetAlpha(a.x, a.y, a.z, (sz / zoom) * 0.5);
    if (alpha > 0) {
        const dims = regionAspect[old.region] || [1, 0.93],
            bulk = bulkBipedKey(f.actors[old.owner]?.form, a, old.region),
            texture = bulk ?? 'anatomy-' + MAT[a.k] + '-' + old.region,
            width = sz * dims[0],
            height = sz * dims[1] * (bulk ? projectedSphereAspect(PY) : 1);
        drawWet(texture, x, y - z, width, height, wet, alpha);
        if (alpha >= 0.5) {
            fractureTexture = texture;
            fractureExtent = [width, height];
            fractureAlpha = wet * alpha;
        }
    }
    if (alpha < 1) {
        const texture = 'material-' + MAT[a.k],
            width = sz * (a.k === 1 ? 1.36 : 1),
            height = sz * (a.k === 1 ? 1.06 : 0.9);
        drawWet(texture, x, y - z, width, height, wet, 1 - alpha);
        if (alpha < 0.5) {
            fractureTexture = texture;
            fractureExtent = [width, height];
            fractureAlpha = wet * (1 - alpha);
        }
    }
    return { fractureTexture, fractureExtent, fractureAlpha };
}
function paintLooseMaterial(a, x, y, z, sz, view) {
    if (a.shedSize > 0 && a.shedRegion >= 0 && !a.shot) return paintShedMaterial(a, x, y, z, sz, view);
    return paintDetachedMaterial(a, x, y, z, sz, view);
}
export function paintLooseRock(a, x, y, view) {
    const { zoom, S, floorAt, ell, rgb, relic, miningVfx, combatVfx, sceneMs, poly, stroke, vis, seatFacets } = view;
    const z = a.z * zoom;
    let sz = looseSize(a, zoom);
    const gy = S(a.x, a.y, floorAt(a.x, a.y, a.z))[1];
    ell(x, gy, sz * 0.49, sz * 0.18, rgb(0.025, 0.038, 0.033, 0.31));
    if (a.spent) {
        paintSpent(a, x, y, z, sz, view);
        return;
    }
    if (a.special) {
        relic(x, y - z, 25 * zoom, a);
        return;
    }
    if (a.shot) sz *= a.k === 1 ? 1.52 : a.k === 2 ? 1.12 : 1;
    const minedBirth = miningVfx.fragment(a);
    if (minedBirth) paintMinedFragment(minedBirth, a, sceneMs, S, zoom, { poly, stroke, ell, vis });
    rockMotionFx(combatVfx, a, sceneMs, S, zoom, { poly, stroke, ell, vis });
    paintUnlockRock(a, x, y, sz, view);
    const { fractureTexture, fractureExtent, fractureAlpha } = paintLooseMaterial(a, x, y, z, sz, view);
    claimLocalFx(combatVfx, a, sceneMs, S, sz, zoom, { poly, vis });
    if (minedBirth) paintMinedFragment(minedBirth, a, sceneMs, S, zoom, { poly, stroke, ell, vis }, true);
    if (fractureTexture)
        looseBodyCue(combatVfx, a, sceneMs, S, fractureExtent, seatFacets.get(fractureTexture), fractureAlpha, {
            poly,
            vis,
        });
}
