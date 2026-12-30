import { actualLegContactLinks } from './articulated-link-geometry.js';
import { validateArticulatedPose, validateArticulatedLinks } from './gallery-articulated-contact.js';
import { articulatedGeometryScale } from './rig.js';
// A legal current growth shape is insufficient when any retained constituent
// sweeps through a finite surface on its actual previous-tick chord.
export function growthPriorSweepFailure(env, priorTickPose, rows, coords, p) {
    const retainedRows = rows.filter((q) => priorTickPose.rows.has(q.id)),
        whole = validateArticulatedPose(env, priorTickPose.rows, retainedRows);
    if (!whole.valid) return { reason: 'growth-full-tick-sphere', witness: whole.witness };
    const retainedLinks = [];
    for (const f of p.rig.legs) {
        if (!f || !priorTickPose.rows.has(f.id) || !f.hip || !f.knee) continue;
        const q = coords.get(f.id);
        if (!q) continue;
        retainedLinks.push(
            ...actualLegContactLinks(
                {
                    id: f.id,
                    limb: 0,
                    x: q.x,
                    y: q.y,
                    z: q.z,
                    hipX: f.hip.x,
                    hipY: f.hip.y,
                    hipZ: f.hip.z,
                    kneeX: f.knee.x,
                    kneeY: f.knee.y,
                    kneeZ: f.knee.z,
                },
                articulatedGeometryScale(p),
            ).filter((k) => priorTickPose.links.has(k.id)),
        );
    }
    const linkFit = validateArticulatedLinks(env, priorTickPose.links, retainedLinks);
    if (!linkFit.valid) return { reason: 'growth-full-tick-link', witness: linkFit.witness };
    return null;
}
