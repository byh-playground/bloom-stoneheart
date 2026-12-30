import { PROJECTION_Y as PY } from '../camera-depth.js';
import { faultRenderAtlas } from '../fault-render.js';
import { FAULT_SITE, GALLERY_SITE, faultBoundsAtY, groundSupportAt } from '../fault-site.js';
import { waterAtlasRows } from '../water-atlas.js';
import { ironNugget, ironPlateVein, veinSprite, tallVeinSprite } from '../mineral-look.js';
import { MAT } from '../world-display-shared.js';
import {
    NATURAL_ASPECT as regionAspect,
    naturalRockRole,
    naturalRockKey,
    nativeRockCanvas,
    naturalFaceFacet,
    relicMaterialCanvas,
} from '../native-rock-look.js';
import { appendCoreSprites } from './core-atlas-art.js';

export const TILE = 508,
    RES = 0.75;
const STARTX = -650,
    STARTY = -830,
    COLS = 8,
    ROWS = 5;

export function loadAtlasImages(imgs) {
    return Promise.all(
        Object.entries(globalThis.STONE_ASSETS).map(async ([k, url]) => {
            let im = new Image();
            im.src = url;
            await im.decode();
            imgs[k] = im;
        }),
    );
}
export function raster(w, h) {
    let c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}
function faultSprites(raster, imgs) {
    const pics = faultRenderAtlas(
        raster,
        FAULT_SITE,
        (y) => faultBoundsAtY(FAULT_SITE, y),
        (x, y, z) => groundSupportAt(FAULT_SITE, [], x, y, z).z,
        { top: imgs['fault-deck-art-top'], side: imgs['fault-deck-art-side'] },
    );
    if (globalThis.STONE_WATER_GALLERY === true)
        for (const pic of faultRenderAtlas(
            raster,
            GALLERY_SITE,
            (y) => faultBoundsAtY(GALLERY_SITE, y),
            (x, y, z) => groundSupportAt(GALLERY_SITE, [], x, y, z).z,
            {
                top: imgs['fault-deck-art-gallery-top'],
                side: imgs['fault-deck-art-gallery-side'],
                reefTop: imgs['fault-deck-art-gallery-reef-top'],
                reefSide: imgs['fault-deck-art-gallery-reef-side'],
            },
        ))
            pics.push({ ...pic, name: 'gallery-' + pic.name });
    if (globalThis.STONE_WATER_GALLERY === true)
        pics.push(...waterAtlasRows(raster, GALLERY_SITE, GALLERY_SITE.waterSurface));
    return pics;
}

function isAuthoringSource(name) {
    return ['fault-deck-art-', 'vein-art-', 'rockskin-', 'native-rock-', 'native-face-', 'bulk-rock-', 'body-'].some(
        (prefix) => name.startsWith(prefix),
    );
}

function opaqueBounds(r, dat) {
    let l = r.width,
        t = r.height,
        rr = 0,
        bb = 0;
    for (let y = 0; y < r.height; y++)
        for (let x = 0; x < r.width; x++)
            if (dat.data[(y * r.width + x) * 4 + 3] > 12) {
                l = Math.min(l, x);
                t = Math.min(t, y);
                rr = Math.max(rr, x);
                bb = Math.max(bb, y);
            }
    return { l, t, rr, bb };
}
function cropLegacySprite(raster, name, im) {
    let r = raster(im.width, im.height),
        g = r.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    const dat = g.getImageData(0, 0, r.width, r.height);
    const { l, t, rr, bb } = opaqueBounds(r, dat);
    let c = raster(rr - l + 1, bb - t + 1);
    c.getContext('2d').drawImage(im, l, t, c.width, c.height, 0, 0, c.width, c.height);
    if (name === 'material-ore') {
        c = ironNugget(raster);
        globalThis.STONE_ORE_ICON = c.toDataURL();
    } else if (name.startsWith('body-ore-')) ironPlateVein(c);
    return c;
}
function appendLegacySprites(pics, raster, imgs) {
    for (const [name, im] of Object.entries(imgs)) {
        // Source images consumed by real atlas generation do not get duplicate regions.
        if (isAuthoringSource(name)) continue;
        if (name.startsWith('land')) {
            pics.push({ name, linear: im, width: im.width, height: im.height });
            continue;
        }
        const c = cropLegacySprite(raster, name, im);
        pics.push({ name, source: c, width: c.width, height: c.height });
    }
}

function terrainRows() {
    const terrain = [];
    for (let ry = 0; ry < ROWS; ry++)
        for (let cx = 0; cx < COLS; cx++) {
            const x = STARTX + (cx * TILE) / RES,
                y = (STARTY + (ry * TILE) / RES) / PY,
                name = 'land' + cx + '_' + ry;
            terrain.push({ x, y, name });
        }
    return terrain;
}
function appendNativeSprites(pics, raster, imgs, seatFacets) {
    for (const [name, img] of Object.entries(imgs))
        if (name.startsWith('native-rock-') || name.startsWith('native-face-') || name.startsWith('bulk-rock-')) {
            const source = nativeRockCanvas(raster, img);
            const facet = naturalFaceFacet(source);
            if (facet) seatFacets.set(name, facet);
            pics.push({ name, source, width: source.width, height: source.height });
        }
    const relicMaterial = relicMaterialCanvas(raster, imgs[naturalRockKey(2, 'chunk')]);
    pics.push({
        name: 'story-relic-jade',
        source: relicMaterial,
        width: relicMaterial.width,
        height: relicMaterial.height,
    });
}
function appendMaterialAliases(naturalAliases) {
    for (let k = 0; k < MAT.length; k++) {
        for (let r = 0; r < regionAspect.length; r++)
            naturalAliases.set('anatomy-' + MAT[k] + '-' + r, naturalRockKey(k, naturalRockRole(k, r)));
        naturalAliases.set('material-' + MAT[k], naturalRockKey(k, k === 0 ? 'block' : 'chunk'));
        for (const [part, r] of Object.entries({ boot: 0, shoulder: 3, arm: 5, chest: 2 }))
            naturalAliases.set('body-' + MAT[k] + '-' + part, naturalRockKey(k, naturalRockRole(k, r)));
    }
    // Existing vein stages still use their original material source for exact
}
function appendSpentSprites(pics, raster, imgs) {
    // visual erosion and terrain compatibility. Old material images are not
    // packed into GPU atlas after vein generation. HUD uses native loose cut.
    globalThis.STONE_ORE_ICON = nativeRockCanvas(raster, imgs[naturalRockKey(1, 'chunk')]).toDataURL();
    for (const v of pics.filter(
        (v) => (v.name.startsWith('native-rock-') || v.name.startsWith('bulk-rock-')) && v.source,
    )) {
        const source = raster(v.width, v.height),
            g = source.getContext('2d', { willReadFrequently: true });
        g.drawImage(v.source, 0, 0);
        const data = g.getImageData(0, 0, v.width, v.height);
        for (let i = 0; i < data.data.length; i += 4) {
            const l = 0.25 * data.data[i] + 0.55 * data.data[i + 1] + 0.2 * data.data[i + 2];
            data.data[i] = 0.25 * data.data[i] + 0.56 * l;
            data.data[i + 1] = 0.23 * data.data[i + 1] + 0.56 * l;
            data.data[i + 2] = 0.25 * data.data[i + 2] + 0.51 * l;
        }
        g.putImageData(data, 0, 0);
        pics.push({
            name: 'spent-' + v.name,
            source,
            width: v.width,
            height: v.height,
        });
    }
}
function oreSourceParts(pics, imgs) {
    const oreParts = Object.fromEntries(
        pics.filter((v) => v.name.startsWith('material-') && v.source).map((v) => [v.name, v.source]),
    );
    for (const [name, im] of Object.entries(imgs)) if (name.startsWith('vein-art-')) oreParts[name] = im;
    return oreParts;
}
function appendTallVeins(pics, raster, oreParts, k, damage) {
    if (k !== 0)
        for (let variant = 0; variant < 2; variant++) {
            const tier = k === 1 ? 1 : 2,
                tall = tallVeinSprite(raster, k, damage, tier, oreParts, variant);
            pics.push({
                name: 'vein-tall-' + k + '-' + damage + '-' + variant,
                source: tall,
                width: tall.width,
                height: tall.height,
            });
        }
}
function appendVeinSprites(pics, raster, oreParts) {
    // Existing integer variants retain their exact size. Three interstitial
    // actual material erosion views complete six low-vein HP bands in the
    // same shared atlas, without a new renderer pass or collision shape.
    for (let k = 0; k < MAT.length; k++)
        for (const damage of [0.5, 1.5, 2.5]) {
            const source = veinSprite(raster, k, damage, oreParts);
            pics.push({ name: 'vein-' + k + '-' + damage, source, width: source.width, height: source.height });
        }
    for (let k = 0; k < MAT.length; k++)
        for (let damage = 0; damage < 3; damage++) {
            const source = veinSprite(raster, k, damage, oreParts);
            pics.push({
                name: 'vein-' + k + '-' + damage,
                source,
                width: source.width,
                height: source.height,
            });
            appendTallVeins(pics, raster, oreParts, k, damage);
        }
}
function appendShellAliases(naturalAliases) {
    // Neutral actual core envelope only under a real contacting HEAD host.
    // No second face, no new armor: same persistent core position and radius.
    for (let form = 0; form < 4; form++)
        for (let dir = 0; dir < 8; dir++)
            naturalAliases.set(
                'stone-shell-' + form + '-' + dir,
                naturalRockKey(0, ['block', 'muzzle', 'carapace', 'snakehead'][form]),
            );
}
function removeConsumedMaterialSources(pics) {
    // Legacy material source was consumed by the unchanged vein generator.
    for (let i = pics.length - 1; i >= 0; i--) if (pics[i].name.startsWith('material-')) pics.splice(i, 1);
}
export function prepareAtlasSources(imgs) {
    const pics = faultSprites(raster, imgs);
    appendLegacySprites(pics, raster, imgs);
    const terrain = terrainRows();
    const seatFacets = new Map(),
        naturalAliases = new Map();
    appendNativeSprites(pics, raster, imgs, seatFacets);
    appendMaterialAliases(naturalAliases);
    appendSpentSprites(pics, raster, imgs);
    appendVeinSprites(pics, raster, oreSourceParts(pics, imgs));
    appendCoreSprites(pics, raster);
    appendShellAliases(naturalAliases);
    removeConsumedMaterialSources(pics);
    return { pics, terrain, seatFacets, naturalAliases };
}
