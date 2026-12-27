import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint, rockOwner, rockKind, rockSpecial } from './rock-motion-columns.js';
import { authoredFlatSolids, flatSphereSweep } from './authored-flat-transaction.js';
import { faultAt } from './fault-site.js';
import { MATERIAL_MASS } from './mineral-material.js';
import { bankContacts, galleryBankSite } from './terrain-bank-contact.js';
const H = DetMath.hypot,
    dist = (a, b) => H(a.x - b.x, a.y - b.y, a.z - b.z),
    xyz = (p) => ({ x: p.x, y: p.y, z: p.z });
export function usesGalleryShellJoint(w, a) {
    return !!(
        w.reef &&
        a.form === 3 &&
        a.ids.length >= 12 &&
        a.rig?.segments?.length === 12 &&
        faultAt(w, a.x, a.y, Math.max(a.rigSpan || 0, 100) + 90)?.id === 1
    );
}
export function usesPhysicalShellJoint(w, a) {
    return (
        usesGalleryShellJoint(w, a) ||
        !!(a.form === 3 && a.rig?.authoredPhysical && a.ids.length >= 12 && a.rig.segments?.length === 12)
    );
}
export function shellJointRows(w, a, ratio, socket, role) {
    if (!usesPhysicalShellJoint(w, a)) return [];
    const out = [];
    for (let j = 12; j < a.ids.length; j++) {
        const id = a.ids[j],
            r = w.rocks[id],
            parentIndex = role(a, j).segment,
            parent = w.rocks[a.ids[parentIndex]],
            target = socket(a, j, rockSpecial(w, r));
        if (!parent || rockOwner(w, parent) !== a.id || rockOwner(w, r) !== a.id || !target) continue;
        const rad = w.ownedPartRadius(a, id, j) * ratio,
            parentRad = w.ownedPartRadius(a, parent.id, parentIndex) * ratio,
            anchor = a.rig.segments[parentIndex] ?? rockPoint(w, parent),
            offset = { x: target.x - anchor.x, y: target.y - anchor.y, z: target.z - anchor.z },
            span = H(offset.x, offset.y, offset.z) * ratio;
        for (const key of ['x', 'y', 'z']) offset[key] *= ratio;
        out.push({
            id,
            parent: parentIndex + 1,
            old: rockPoint(w, r),
            radius: rad,
            offset,
            reach: Math.max(span, parentRad + rad * 0.45) + 2,
            mass: MATERIAL_MASS[rockKind(w, r)],
            parentMass: MATERIAL_MASS[rockKind(w, parent)],
        });
    }
    return out;
}
// Same actual capture as primary insertion; shell birth cannot start with a
// large physically detached bond. No new ownership or energy changes.
export function validJointShellArrival(w, a, hit, p) {
    if (!p?.wrap || !(a.physicalFlat || usesPhysicalShellJoint(w, a))) return true;
    const i = a.ids.indexOf(p.wrap.parent),
        parent = w.rocks[p.wrap.parent];
    if (i < 0 || i >= 12 || !parent || rockOwner(w, parent) !== a.id) return false;
    const proxy = { ...a, ids: [...a.ids, -1], snakeWrap: { ...a.snakeWrap, [-1]: p.wrap } },
        rad = w.ownedPartRadius(proxy, -1, a.ids.length),
        parentRad = w.ownedPartRadius(a, parent.id, i),
        parentPoint = rockPoint(w, parent),
        span = dist(p, parentPoint),
        reach = Math.max(span, parentRad + rad * 0.45) + 2; // Authored flat bodies must be born inside the same exact parent bond
    // as every subsequent swept flat-body transaction. A loose rock that first
    // touches outside the physical bond has not attached; let actual attraction
    // continue until the arrival is valid, without spending repair or snapping.
    if (dist(hit, parentPoint) > reach + (a.physicalFlat ? 0.001 : 0.12)) return false;
    if (a.physicalFlat && !flatSphereSweep(w, hit, hit, rad, authoredFlatSolids(w))) return false;
    const site = galleryBankSite(w, hit, rad, 0);
    return !bankContacts(site, hit, rad).length;
}
