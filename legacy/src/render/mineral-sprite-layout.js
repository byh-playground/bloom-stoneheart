import { NATURAL_ASPECT as regionAspect } from '../native-rock-look.js';
// The same submitted sprite rectangle used by the mineral painter.
export function veinSpriteCenterY(y, r, physicalHeight, tall, zoom) {
    return tall ? y + (r * 0.66 - physicalHeight * zoom) * 0.5 : y - r * 0.55;
}
export function veinSpriteWidth(r, tall) {
    return tall ? r * 2.18 : r * 2.45;
}
export function veinSpriteHeight(r, physicalHeight, tall, zoom) {
    return tall ? physicalHeight * zoom + r * 0.66 : r * 2.08;
}
export function veinSpriteRect(x, y, r, physicalHeight, tall, zoom) {
    return [
        x,
        veinSpriteCenterY(y, r, physicalHeight, tall, zoom),
        veinSpriteWidth(r, tall),
        veinSpriteHeight(r, physicalHeight, tall, zoom),
    ];
}
export function looseSize(a, zoom) {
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
function shedAspect(a) {
    return a.shedSize > 0 && a.shedRegion >= 0 && !a.shot ? regionAspect[a.shedRegion] : null;
}
export function looseMaterialWidth(a, size) {
    return size * (a.shedSize > 0 && a.shedRegion >= 0 && !a.shot ? (shedAspect(a)?.[0] ?? 1) : a.k === 1 ? 1.36 : 1);
}
export function looseMaterialHeight(a, size) {
    return (
        size * (a.shedSize > 0 && a.shedRegion >= 0 && !a.shot ? (shedAspect(a)?.[1] ?? 0.93) : a.k === 1 ? 1.06 : 0.9)
    );
}
