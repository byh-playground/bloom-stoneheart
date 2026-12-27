import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint, rockOwner, rockSpent } from './rock-motion-columns.js';
import { idSlice } from './owner-id-table.js';
import { authoredFlatSolids, flatSphereSweep, flatLinkSweep } from './authored-flat-transaction.js';
import { cylinder, floorSlope } from './snake-contact-solver.js';
import { makeShellEnvironment, bankCorrections } from './snake-shell-contact.js';
const H = DetMath.hypot,
    dist = (p, q) => H(p.x - q.x, p.y - q.y, p.z - q.z),
    add = (p, q, s = 1) => ({ x: p.x + q.x * s, y: p.y + q.y * s, z: p.z + q.z * s }),
    sub = (p, q) => add(p, q, -1),
    mul = (v, s) => ({ x: v.x * s, y: v.y * s, z: v.z * s }),
    cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }),
    norm = (v) => mul(v, 1 / (H(v.x, v.y, v.z) || 1));
// Exact ring constants: every authored sample uses the same numeric angle.
const ringAngles = Array.from({ length: 12 }, (_, j) => {
    const t = (j * Math.PI) / 6;
    return { c: DetMath.cos(t), s: DetMath.sin(t) };
});
export function usesDryPrimaryAppend(w, a) {
    return !!(
        w.reef &&
        a.form === 3 &&
        !a.snakeLoss &&
        a.physicalFlat &&
        a.rig?.ordinaryPhysical &&
        a.ids.length >= 1 &&
        a.ids.length < 12 &&
        a.rig.segments.length === a.ids.length &&
        !a.faultMotion &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        Math.abs(a.z) < 1e-6
    );
}
export function usesLocalInsertion(w, a) {
    return !!(
        w.reef &&
        a.form === 3 &&
        a.ids.length >= 2 &&
        a.ids.length < 12 &&
        a.rig?.physicalContact &&
        a.rig.segments.length === a.ids.length &&
        (a.faultMotion || a.rig.heightAware)
    );
}
function clear(env, p, r) {
    const w = env.w;
    if (p.x - r < 32 || p.x + r > w.width - 32 || p.y - r < 24 || p.y + r > w.height - 24) return false;
    for (const v of env.solids) {
        const dx = p.x - v.x,
            dy = p.y - v.y,
            reach = v.size + r;
        if (Math.abs(dx) > reach || Math.abs(dy) > reach || p.z - r > v.top || p.z + r < v.base || H(dx, dy) > reach)
            continue;
        if (cylinder(p, v, r)) return false;
    }
    const f = w.groundSupportAt(p.x, p.y, p.z - r + 0.03);
    if (bankCorrections(w, p, r).length) return false;
    if (f.kind !== 'slab') {
        const slope = floorSlope(w, f);
        if ((p.z - f.z) / (slope === 0 ? 1 : H(1, slope)) < r - 0.02) return false;
    }
    return true;
}
function physicalState(w, a) {
    const n = a.ids.length,
        spacing = a.rig.spacing,
        k = a.rig.contactScale,
        pts = [{ x: a.x, y: a.y, z: a.z + 9 * k }, ...Array.from(a.ids, (id) => rockPoint(w, w.rocks[id]))];
    if (!spacing || pts.slice(1).some((p, i) => Math.abs(dist(p, pts[i]) - spacing) > 0.18)) return null;
    return { n, spacing, k, pts, env: makeShellEnvironment(w), radiusRows: w.canMemoInsertionGeometry?.() ? [] : null };
}
// Within a native immutable insertion proposal the exact prospective radius,
// adjacent radii and material roles depend only on the actual insertion index.
function candidateClear(w, a, s, p, index) {
    const { spacing, pts, env, radiusRows } = s,
        left = pts[index],
        right = pts[index + 1];
    let row = radiusRows?.[index];
    if (!row) {
        const proxy = { ...a, ids: [...a.ids, -1], relicSlot: a.relicSlot >= index ? a.relicSlot + 1 : a.relicSlot },
            rad = w.ownedPartRadius(proxy, -1, index),
            r0 =
                index === 0
                    ? 10 * (1 + 0.11 * Math.sqrt(Math.max(0, a.corePower || 0) / 8))
                    : w.ownedPartRadius(a, a.ids[index - 1], index - 1),
            r1 = right ? w.ownedPartRadius(a, a.ids[index], index + 1) : 0;
        row = { rad, r0, r1 };
        if (radiusRows) radiusRows[index] = row;
    }
    const { rad, r0, r1 } = row;
    if (
        !clear(env, p, rad) ||
        !clear(env, mul(add(left, p), 0.5), Math.min(rad, r0) * 0.65) ||
        (right && !clear(env, mul(add(right, p), 0.5), Math.min(rad, r1) * 0.65))
    )
        return false;
    const threshold = spacing * 0.72 + 0.08;
    return !pts.some((q, i) => {
        if (i === index || i === index + 1) return false;
        const dx = p.x - q.x,
            dy = p.y - q.y,
            dz = p.z - q.z;
        if (Math.abs(dx) > threshold || Math.abs(dy) > threshold || Math.abs(dz) > threshold) return false;
        return H(dx, dy, dz) < threshold;
    });
}
export function createInsertionGeometry(w, a, view = null) {
    if (usesDryPrimaryAppend(w, a)) return createDryAppendGeometry(w, a, view);
    const s = physicalState(w, a);
    if (!s) return { insertion: true, points: [] };
    const points = [];
    for (let index = 0; index <= s.n; index++) {
        const left = s.pts[index],
            right = s.pts[index + 1],
            axis = norm(right ? sub(right, left) : sub(left, s.pts[index - 1])),
            u = norm(cross(axis, Math.abs(axis.z) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 })),
            v = cross(axis, u),
            center = right ? mul(add(left, right), 0.5) : left,
            rad = right
                ? Math.sqrt(Math.max(0, s.spacing * s.spacing - DetMath.pow(dist(left, right), 2) / 4))
                : s.spacing;
        for (const tilt of right ? [0] : [0, 0.45, 0.9]) {
            const ring = right ? rad : rad * DetMath.sin(tilt),
                offset = right ? 0 : rad * DetMath.cos(tilt);
            for (let j = 0; j < (ring < 0.01 ? 1 : 12); j++) {
                const { c, s: sin } = ringAngles[j],
                    rc = ring * c,
                    rs = ring * sin,
                    p = {
                        x: center.x + axis.x * offset + u.x * rc + v.x * rs,
                        y: center.y + axis.y * offset + u.y * rc + v.y * rs,
                        z: center.z + axis.z * offset + u.z * rc + v.z * rs,
                    };
                if (candidateClear(w, a, s, p, index))
                    points.push({ ...p, index, tail: null, insertion: true, cell: `${tilt}/${j}` });
            }
        }
    }
    return { insertion: true, points };
}
export function chooseInsertion(w, a, r, g, view = null) {
    const pts = g?.points ?? createInsertionGeometry(w, a, view).points;
    if (!pts.length) return null;
    let best = null,
        score = Infinity;
    const point = w.rocks?.[r.id] === r ? rockPoint(w, r) : r;
    for (const p of pts) {
        const d = dist(p, point);
        if (d < score) {
            best = p;
            score = d;
        }
    }
    return best;
}
// The actual swept contact position must itself be valid. No snap to its target.
export function validateInsertion(w, a, hit, p) {
    if (!p?.insertion) return false;
    const s = physicalState(w, a);
    if (!s || p.index < 0 || p.index > s.n) return false;
    const left = s.pts[p.index],
        right = s.pts[p.index + 1];
    return (
        Math.abs(dist(hit, left) - s.spacing) < 0.18 &&
        (!right || Math.abs(dist(hit, right) - s.spacing) < 0.18) &&
        candidateClear(w, a, s, hit, p.index)
    );
}

// Dry post-reformation append targets do not renumber retained primary IDs.
// All real current link lengths and sphere radii are authoritative; no wet
// .18-length acceptance or midpoint-only capsule check is used here.
function dryAppendState(w, a, rockId = -1, view = null) {
    if (!usesDryPrimaryAppend(w, a)) return null;
    const n = a.ids.length,
        k = a.rig.contactScale,
        L = a.rig.spacing,
        root = { x: a.x, y: a.y, z: a.z + 9 * k },
        actual = Array.from(a.ids, (id, j) => ({
            id,
            p: view ? view.point(w.rocks[id]) : rockPoint(w, w.rocks[id]),
            rad: w.ownedPartRadius(a, id, j),
        })),
        pts = [root, ...actual.map((q) => q.p)],
        solids = authoredFlatSolids(w),
        proxy = { ...a, ids: [...a.ids, rockId] },
        rad = w.ownedPartRadius(proxy, rockId, n);
    if (!L || !Number.isFinite(rad)) return null;
    for (let j = 0; j < n; j++) {
        const p = pts[j + 1],
            parent = pts[j],
            rr = actual[j].rad,
            pr = j ? actual[j - 1].rad : 10 * (1 + 0.11 * Math.sqrt(Math.max(0, a.corePower || 0) / 8)),
            lr = Math.min(rr, pr) * 0.65;
        if (
            Math.abs(dist(p, parent) - L) > 1e-6 ||
            !flatSphereSweep(w, p, p, rr, solids) ||
            !flatLinkSweep(parent, p, parent, p, lr, solids)
        )
            return null;
    }
    return { n, k, L, root, actual, pts, solids, rad, left: pts.at(-1), leftRad: actual.at(-1).rad };
}
function dryAppendClear(w, s, p) {
    if (
        Math.abs(dist(p, s.left) - s.L) > 1e-6 ||
        !flatSphereSweep(w, p, p, s.rad, s.solids) ||
        !flatLinkSweep(s.left, p, s.left, p, Math.min(s.rad, s.leftRad) * 0.65, s.solids)
    )
        return false;
    const threshold = s.L * 0.72 + 0.08;
    return !s.pts.slice(0, -1).some((q) => dist(p, q) < threshold);
}
function createDryAppendGeometry(w, a, view = null) {
    const s = dryAppendState(w, a, -1, view);
    if (!s) return { dryAppend: true, insertion: true, points: [] };
    const axis = norm(sub(s.left, s.pts.at(-2))),
        u = norm(cross(axis, Math.abs(axis.z) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 })),
        v = cross(axis, u),
        points = [];
    for (const tilt of [0, 0.45, 0.9]) {
        const ring = s.L * DetMath.sin(tilt),
            offset = s.L * DetMath.cos(tilt);
        for (let j = 0; j < (ring < 0.01 ? 1 : 12); j++) {
            const { c, s: sin } = ringAngles[j],
                rc = ring * c,
                rs = ring * sin,
                p = {
                    x: s.left.x + axis.x * offset + u.x * rc + v.x * rs,
                    y: s.left.y + axis.y * offset + u.y * rc + v.y * rs,
                    z: s.left.z + axis.z * offset + u.z * rc + v.z * rs,
                };
            if (dryAppendClear(w, s, p))
                points.push({ ...p, index: s.n, tail: null, insertion: true, dryAppend: true, cell: `${tilt}/${j}` });
        }
    }
    return { dryAppend: true, insertion: true, points };
}
// Actual contact settles only along its own radial correction to exact L,
// using the existing <= .18 approach neighborhood as a movement bound,
// never as accepted link error. Sweep the true prospective sphere from actual
// hit to the committed point and prove every retained/new finite capsule.
// The real hit remains available separately; no target socket teleport.
export function planDryPrimaryAppend(w, a, rock, hit, pickup, view = null) {
    const s = dryAppendState(w, a, rock.id, view);
    if (!s || !pickup?.dryAppend || pickup.index !== s.n || !hit || rockOwner(w, rock) >= 0 || rockSpent(w, rock))
        return null;
    const d = dist(hit, s.left);
    if (!d || Math.abs(d - s.L) >= 0.18) return null;
    const p = add(s.left, mul(sub(hit, s.left), s.L / d));
    if (!dryAppendClear(w, s, p) || !flatSphereSweep(w, hit, p, s.rad, s.solids)) return null;
    // Target place itself must still be the same feasible advertised cell.
    if (!dryAppendClear(w, s, pickup)) return null;
    return {
        actor: a.id,
        id: rock.id,
        serial: rock.serial,
        generation: rock.generation,
        ids: idSlice(a.ids),
        repair: a.repair,
        k: s.k,
        L: s.L,
        root: s.root,
        retained: s.actual.map((q) => ({ id: q.id, x: q.p.x, y: q.p.y, z: q.p.z, rad: q.rad })),
        hit: { x: hit.x, y: hit.y, z: hit.z },
        p,
        rad: s.rad,
        correction: dist(hit, p),
    };
}
export function validDryAppendPlan(w, a, rock, plan, pickup) {
    if (
        !plan ||
        plan.actor !== a.id ||
        plan.id !== rock.id ||
        plan.serial !== rock.serial ||
        plan.generation !== rock.generation ||
        plan.repair !== a.repair ||
        plan.ids.length !== a.ids.length ||
        !plan.ids.every((id, i) => id === a.ids[i])
    )
        return false;
    const s = dryAppendState(w, a, rock.id);
    if (
        !s ||
        s.k !== plan.k ||
        s.L !== plan.L ||
        s.rad !== plan.rad ||
        dist(s.root, plan.root) !== 0 ||
        !plan.retained.every((q, j) => {
            const actual = s.actual[j];
            return (
                actual.id === q.id &&
                actual.p.x === q.x &&
                actual.p.y === q.y &&
                actual.p.z === q.z &&
                actual.rad === q.rad
            );
        })
    )
        return false;
    return (
        pickup?.dryAppend &&
        pickup.index === s.n &&
        dryAppendClear(w, s, pickup) &&
        dryAppendClear(w, s, plan.p) &&
        plan.correction < 0.18 &&
        flatSphereSweep(w, plan.hit, plan.p, s.rad, s.solids)
    );
}
