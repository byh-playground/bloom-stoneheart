import { deterministicMath as DetMath } from './gamekit/deterministic.js';
// Shared pure world geometry/catalog. No world instance, no authority.
export const W = 4100,
    H = 2400,
    CORE = 10,
    MAT = ['stone', 'ore', 'crystal', 'volcano', 'sand'];
export const clamp = (x, l, h) => Math.max(l, Math.min(h, x));

export function coreScale(a) {
    return 1 + 0.11 * Math.sqrt(Math.max(0, a.corePower || 0) / 8);
}

export function coreRadius(a) {
    return CORE * coreScale(a);
}

export function scale(n) {
    return 0.78 + Math.sqrt(n) * 0.17;
}

export function plateSize(slot, n, form = 0) {
    if (form === 3) return 13 * scale(n);
    if (form === 1 || form === 2) return (slot < (form === 1 ? 4 : 8) ? 10 : 14) * scale(n);
    let j = slot % 14;
    return (
        (j < 2 ? 14 : j === 4 || j === 5 ? 17 : j === 8 || j === 9 ? 16 : 11) *
        (n <= 14 || slot < 2 ? scale(n) : scale(14) * DetMath.pow(scale(n) / scale(14), 0.35))
    );
}

export function relicSize(n) {
    return 25 * scale(n);
}

export const MINERAL = Object.freeze(
    ['chip', 'shove', 'pierce', 'burst', 'grit'].map((mode, stage) => Object.freeze({ stage, mode })),
);

// Actual articulated owned mineral diameter in local scale units. Authority
// uses .48 of this diameter for its physical sphere; renderer derives the
// same committed body scale from the published pieceSize. Foot remains the
// existing physical sole size and special mineral contract.
export function articulatedPartNominal(role, limb, special = false) {
    if (special) return 25;
    if (limb >= 0) return 10;
    return { 1: 18, 2: 18, 3: 16, 6: 14, 7: 13, 10: 20, 11: 16, 12: 16 }[role] ?? 14;
}

// One actual ordinary biped role-diameter source; head adjacency uses the
// same authority as all physical contacts and published pieceSize.
export function bipedPartDiameter(role, n) {
    const nominal = [14, 15, 17, 15, 11, 12, 12, 10, 11, 12, 16, 12, 13][role] || 11;
    return nominal * (n <= 14 ? scale(n) : scale(14) * DetMath.pow(scale(n) / scale(14), 0.35));
}
