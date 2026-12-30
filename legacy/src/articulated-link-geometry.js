import { deterministicMath as DetMath } from './gamekit/deterministic.js';
/* Authoritative committed hip/knee/foot collision links. Both gallery pose
 * validation and vein spawn occupancy use this exact existing contract. */
const dist = (a, b) => DetMath.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export function actualLegContactLinks(r, bodyScale, motion = null) {
    const p = { x: motion ? motion.x[r.id] : r.x, y: motion ? motion.y[r.id] : r.y, z: motion ? motion.z[r.id] : r.z },
        h = {
            x: motion ? motion.hipX[r.id] : r.hipX,
            y: motion ? motion.hipY[r.id] : r.hipY,
            z: motion ? motion.hipZ[r.id] : r.hipZ,
        },
        k = {
            x: motion ? motion.kneeX[r.id] : r.kneeX,
            y: motion ? motion.kneeY[r.id] : r.kneeY,
            z: motion ? motion.kneeZ[r.id] : r.kneeZ,
        },
        rad = 2 * bodyScale;
    if (
        (motion ? motion.limb[r.id] : r.limb) >= 0 &&
        Number.isFinite(h.x) &&
        Number.isFinite(k.x) &&
        dist(h, k) > 0.01 &&
        dist(k, p) > 0.01
    )
        return [
            { id: 'hip:' + r.id, a: h, b: k, r: rad },
            { id: 'foot:' + r.id, a: k, b: p, r: rad },
        ];
    return [];
}
