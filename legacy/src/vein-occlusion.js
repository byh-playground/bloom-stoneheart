/** Presentation-only foreground cutaway. The same authoritative height and footprint
 * used for drawing remain solid in simulation. Never fade something behind the player.
 * All coordinates are world units so camera zoom/viewport cannot change the decision. */
export function veinOcclusion(vein, player, pieces, py = 0.62) {
    if (!player.life || !vein.state || vein.height <= vein.size * 1.8 || vein.y <= player.y) return 0;
    const half = vein.size * 1.09,
        top = vein.y * py - vein.height,
        bottom = vein.y * py + vein.size * 0.66;
    const coverage = (x, y, z, radius) => {
        const sy = y * py - z;
        const ox = Math.max(0, Math.min(x + radius, vein.x + half) - Math.max(x - radius, vein.x - half));
        const oy = Math.max(0, Math.min(sy + radius, bottom) - Math.max(sy - radius, top));
        return (ox * oy) / (4 * radius * radius);
    };
    const core = coverage(player.coreX ?? player.x, player.coreY ?? player.y, player.hz, 10 * (player.coreScale ?? 1));
    if (core >= 0.2) return Math.min(1, core * 2);
    let partial = 0;
    for (const part of pieces) {
        const radius = Math.max(4, (part.pieceSize || 12) / 2);
        partial = Math.max(partial, coverage(part.x, part.y, part.z, radius));
    }
    return Math.max(core * 2, partial * 0.7);
}
export function fadeOcclusion(previous, coverage, dt) {
    const desired = 1 - 0.68 * Math.min(1, Math.max(0, coverage));
    const time = desired < previous ? 70 : 190;
    return desired + (previous - desired) * Math.exp(-Math.min(Math.max(dt, 0), 50) / time);
}
