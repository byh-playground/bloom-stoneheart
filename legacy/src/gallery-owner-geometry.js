import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { countSupportIds, idSlice } from './owner-id-table.js';
import { feetWanted, articulatedGeometryScale } from './rig.js';
import { floorSlope } from './snake-contact-solver.js';
import { ownerPoint, ownerOffsetSnapshot, ownerLinks, ownerLimb, setOwnerPlanted } from './owned-geometry-access.js';
const H = DetMath.hypot,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    dist = (a, b) => H(a.x - b.x, a.y - b.y, a.z - b.z);
// Only the native owner or an explicit owner-local geometry view can provide
// constituent sphere and link coordinates. Planting writes to this same source.
export function captureActualGeometry(w, a, heartPose, coreRadius, scale, view = null) {
    const rows = new Map([['core', { id: 'core', p: heartPose(a), r: coreRadius(a) }]]),
        links = new Map();
    for (let j = 0; j < a.ids.length; j++) {
        const r = w.rocks[a.ids[j]],
            p = ownerPoint(w, r, view);
        rows.set(r.id, {
            id: r.id,
            p,
            r: w.ownedPartRadius(a, r.id, j),
            offset: ownerOffsetSnapshot(w, r, view),
        });
        for (const link of ownerLinks(w, r, articulatedGeometryScale(a), view)) links.set(link.id, link);
    }
    return { rows, links, ids: idSlice(a.ids) };
}
function validPlant(a, f, point, gap) {
    return !!(
        f.planted &&
        !f.swing &&
        a.grounded &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        dist(f.p, point) <= 1e-6 &&
        Math.abs(gap) <= 0.2
    );
}
export function recomputeOwnerPlant(w, a, view) {
    let contacts = 0,
        span = 0;
    for (let j = 0; j < a.ids.length; j++) {
        const id = a.ids[j],
            r = w.rocks[id],
            li = a.footIds?.indexOf(id) ?? -1,
            f = li >= 0 ? a.rig?.legs?.[li] : null;
        if (!f || f.id !== id) {
            if (ownerLimb(w, r, view) >= 0) setOwnerPlanted(w, r, 0, view);
            continue;
        }
        const point = ownerPoint(w, r, view),
            rad = w.ownedPartRadius(a, id, j),
            g = w.groundSupportAt(point.x, point.y, point.z - rad + 0.03),
            gap = (point.z - g.z) / H(1, floorSlope(w, g)) - rad;
        const valid = validPlant(a, f, point, gap);
        f.planted = valid;
        setOwnerPlanted(w, r, +valid, view);
        contacts += +valid;
        span = Math.max(span, H(point.x - a.x, point.y - a.y));
    }
    const wanted = feetWanted(a),
        active = a.footIds ? countSupportIds(a.footIds) : Math.min(wanted, a.ids.length);
    a.contactCount = contacts;
    a.supportCount = active;
    a.rigSpan = span;
    a.traction =
        clamp(contacts / Math.max(1, Math.min(wanted * 0.5, a.ids.length * 0.28)), 0, 1) *
        (active / Math.max(2, Math.min(wanted, a.ids.length - 1)));
}
