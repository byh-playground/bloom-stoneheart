import { GALLERY_SITE, inFault } from './fault-site.js';
// Finite eroded seams at the real shoreline. Loose exposed fragments are
// subtracted from their original deposit HP; the source later respawns using
// existing rules. The water/shape determines where each actual piece travels.
export const GALLERY_SHORE = Object.freeze([
    Object.freeze({
        x: 2480,
        y: 1135,
        k: 2,
        hp: 16,
        chips: Object.freeze([
            [2540, 1120],
            [2554, 1128],
            [2568, 1135],
            [2548, 1147],
            [2563, 1154],
            [2578, 1160],
            [2553, 1168],
            [2575, 1174],
        ]),
    }),
    Object.freeze({
        x: 2650,
        y: 1650,
        k: 0,
        hp: 12,
        chips: Object.freeze([
            [2682, 1565],
            [2695, 1584],
            [2708, 1592],
            [2720, 1569],
            [2675, 1619],
            [2680, 1625],
        ]),
    }),
]);
export function isGalleryShore(v, x, y, size) {
    return (
        !!v?.galleryShore &&
        v.generation === 0 &&
        GALLERY_SHORE.some((s) => s.x === x && s.y === y && s.k === v.k && size === v.size)
    );
}
export function appendGalleryShore(w) {
    const result = [];
    for (const s of GALLERY_SHORE) {
        const v = w.vein(s.x, s.y, s.k, s.hp);
        v.galleryShore = 1;
        const serials = [];
        for (const [x, y] of s.chips) {
            const r = w.rock(x, y, s.k);
            if (!r) break;
            const f = w.groundSupportAt(x, y, Infinity);
            if (w.rockMotion) w.rockMotion.z[r.id] = f.z + 3;
            else r.z = f.z + 3;
            v.hp--;
            serials.push(r.serial);
        }
        result.push({ v, serials });
    }
    return result;
}
