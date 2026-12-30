import { cameraDepth as depthPoint } from '../camera-depth.js';
import { pigment } from '../mineral-look.js';
import { createJointEmitter } from './joint-facets.js';
function projectJointGeometry(a, hx, hy, partTopology, S) {
    const hpt = [hx, hy, depthPoint(a.coreY ?? a.y, a.hz)],
        P = (x, y, z) => {
            const p = S(x, y, z);
            return [p[0], p[1], depthPoint(y, z)];
        };
    const bySlot = { get: partTopology.slot };
    const anchor = (aId, bId) => {
        const parts = [bySlot.get(aId), bySlot.get(bId)].filter(Boolean);
        if (!parts.length) return hpt;
        const pts = parts.map((r) => P(r.x, r.y, r.z));
        return [
            pts.reduce((n, p) => n + p[0], 0) / pts.length,
            pts.reduce((n, p) => n + p[1], 0) / pts.length,
            pts.reduce((n, p) => n + p[2], 0) / pts.length,
        ];
    };
    const byRegion = partTopology.region,
        center = (rs) =>
            rs.length
                ? rs.reduce(
                      (acc, r) => {
                          const p = P(r.x, r.y, r.z);
                          acc[0] += p[0] / rs.length;
                          acc[1] += p[1] / rs.length;
                          acc[2] += p[2] / rs.length;
                          return acc;
                      },
                      [0, 0, 0],
                  )
                : null;
    const hipCenter = center(byRegion(1)),
        topCenter = center(byRegion(2));
    const hip = hipCenter || anchor(2, 3),
        top = topCenter || anchor(8, 9);
    return { hpt, P, bySlot, hipCenter, topCenter, hip, top };
}
function paintKnee(r, v, thick, poly) {
    const c = pigment[r.k],
        j = thick * 0.75,
        cx = v[0],
        cy = v[1];
    poly(
        [
            [cx - j, cy - j * 0.25],
            [cx - j * 0.55, cy - j * 0.85],
            [cx + j * 0.5, cy - j * 0.9],
            [cx + j, cy - j * 0.2],
            [cx + j * 0.48, cy + j * 0.75],
            [cx - j * 0.55, cy + j * 0.7],
        ],
        [c[0] * 0.1, c[1] * 0.1, c[2] * 0.1, 1],
    );
    poly(
        [
            [cx - j * 0.78, cy - j * 0.22],
            [cx - j * 0.4, cy - j * 0.65],
            [cx + j * 0.5, cy - j * 0.65],
            [cx + j * 0.68, cy - j * 0.2],
            [cx, cy + j * 0.08],
        ],
        [c[0] * 0.25, c[1] * 0.25, c[2] * 0.25, 1],
    );
}
function queueQuadrupedFeet(arr, s, P, jointHull, emit, poly) {
    // Connect the exact physics-driven foot stone and authoritative hip/knee.
    // No painted duplicate limbs: lost stones remove their limb entirely.
    for (const r of arr) {
        if (r.special || r.limb < 0 || r.jointValid === false || !Number.isFinite(r.kneeX) || !Number.isFinite(r.hipX))
            continue;
        const u = P(r.hipX, r.hipY, r.hipZ),
            v = P(r.kneeX, r.kneeY, r.kneeZ),
            q = P(r.x, r.y, r.z),
            // Existing actual physical link radius (2*committed scale),
            // actual paid mineral armour has its own real collider/centre.
            thick = 2 * s;
        jointHull(u, v, thick, thick, r.k);
        jointHull(v, q, thick, thick, r.k);
        // Rounded angular mineral joint joining the same two bone surfaces.
        // It is not a separate rock or collision part. The actual knee is its center.
        if (Math.hypot(v[0] - u[0], v[1] - u[1]) + Math.hypot(q[0] - v[0], q[1] - v[1]) > thick) {
            emit(v[2], () => paintKnee(r, v, thick, poly), 'joint');
        }
    }
}
function queueQuadrupedArmor(a, arr, { P, bySlot, hipCenter, topCenter, hpt }, jointHull, pieceSpan) {
    for (const r of arr) {
        if (r.special || r.limb >= 0) continue;
        const parent = bySlot.get(r.parent);
        if ((r.region === 6 || r.region === 7) && parent?.limb >= 0) continue;
        const q = P(r.x, r.y, r.z),
            anchorPt = parent
                ? P(parent.x, parent.y, parent.z)
                : (r.region === 1 || r.region === 10 ? hipCenter : topCenter) || hpt;
        jointHull(anchorPt, q, Math.max(2.3, pieceSpan(a, r) * 0.23), Math.max(1.9, pieceSpan(a, r) * 0.17), r.k);
    }
}
function queueSnakePending(a, arr, P, bySlot, jointHull, pieceSpan) {
    for (const r of arr)
        if (r.segment === -2 && r.parent >= 0 && !r.special) {
            const parent = bySlot.get(r.parent);
            if (parent && parent !== r) {
                const q = P(r.x, r.y, r.z),
                    from = P(parent.x, parent.y, parent.z),
                    size = pieceSpan(a, r);
                jointHull(from, q, size * 0.28, size * 0.25, r.k);
            }
        }
}
function queueSnake(a, arr, partTopology, { P, bySlot, hpt }, jointHull, pieceSpan) {
    queueSnakePending(a, arr, P, bySlot, jointHull, pieceSpan);
    const chain = partTopology.chain;
    let prev = hpt,
        segment = -1;
    for (const r of chain) {
        const q = P(r.x, r.y, r.z),
            actualParent = bySlot.get(r.parent),
            from =
                actualParent && actualParent !== r
                    ? P(actualParent.x, actualParent.y, actualParent.z)
                    : r.segment === 0
                      ? hpt
                      : prev,
            size = pieceSpan(a, r);
        jointHull(from, q, size * 0.28, size * 0.25, r.k);
        if (r.segment !== segment) {
            segment = r.segment;
            prev = q;
        }
    }
}
function queueBipedFeet(arr, s, P, jointHull) {
    const joints = new Map();
    for (const r of arr) {
        if (
            r.special ||
            r.limb < 0 ||
            r.jointValid === false ||
            !Number.isFinite(r.hipX) ||
            !Number.isFinite(r.kneeX) ||
            Math.hypot(r.hipX - r.x, r.hipY - r.y, r.hipZ - r.z) < 1
        )
            continue;
        const u = P(r.hipX, r.hipY, r.hipZ),
            v = P(r.kneeX, r.kneeY, r.kneeZ),
            q = P(r.x, r.y, r.z);
        joints.set(r.limb, v);
        jointHull(u, v, 2.95 * s, 2.45 * s, r.k);
        jointHull(v, q, 2.55 * s, 2.0 * s, r.k);
    }
    return joints;
}
function queueAnatomicalBipedPart(a, r, { P, bySlot, hpt, hip, top }, jointHull, pieceSpan) {
    if (r.special || r.region === 0) return;
    const to = P(r.x, r.y, r.z),
        p = bySlot.get(r.parent),
        fallback = r.region === 6 || r.region === 7 ? hip : r.region === 9 || r.region === 8 ? hpt : top,
        from = p ? P(p.x, p.y, p.z) : fallback;
    if (p === r) return;
    jointHull(from, to, Math.max(1.8, pieceSpan(a, r) * 0.21), Math.max(1.4, pieceSpan(a, r) * 0.15), r.k);
}
function queueLegacyBipedPart(r, joints, parents, s, { P, bySlot, hip, top }, beam, rgb) {
    if (r.slot >= 14) return;
    if (joints.has(r.slot) && r.slot < 2) return;
    if ((r.slot === 10 || r.slot === 11) && joints.has(r.slot - 10)) {
        const v = joints.get(r.slot - 10);
        beam(v, P(r.x, r.y, r.z), 1.8 * s, [0.1, 0.13, 0.11, 1]);
        return;
    }
    const idx = parents[r.slot],
        parent = bySlot.get(idx),
        from = parent ? P(parent.x, parent.y, parent.z) : idx === -2 ? top : hip,
        to = P(r.x, r.y, r.z);
    beam(from, to, (r.slot < 4 ? 2.8 : 2.1) * s, rgb(0.095, 0.114, 0.102));
    beam(from, to, 0.69 * s, rgb(0.26, 0.29, 0.22));
}
function queueBiped(a, arr, s, partTopology, g, beam, jointHull, pieceSpan, rgb) {
    const joints = queueBipedFeet(arr, s, g.P, jointHull);
    const anatomical = partTopology.anatomical,
        parents = [10, 11, -1, -1, 8, 9, 4, 5, -2, -2, 2, 3, 6, 7];
    for (const r of arr) {
        if (anatomical) queueAnatomicalBipedPart(a, r, g, jointHull, pieceSpan);
        else queueLegacyBipedPart(r, joints, parents, s, g, beam, rgb);
    }
}
export function queueActorJoints(a, arr, partTopology, hx, hy, s, view, emit) {
    if (!arr.length) return;
    const { S, rgb, pieceSpan, poly } = view;
    const g = projectJointGeometry(a, hx, hy, partTopology, S),
        { hip, top, hpt } = g;
    const { beam, jointHull } = createJointEmitter(emit, view);
    if (!a.form && a.n >= 4) {
        beam(hip, top, 7 * s, rgb(0.09, 0.105, 0.085));
        beam(top, hpt, 3.6 * s, rgb(0.24, 0.22, 0.14));
    }
    if (a.form === 1 || a.form === 2) {
        queueQuadrupedFeet(arr, s, g.P, jointHull, emit, poly);
        queueQuadrupedArmor(a, arr, g, jointHull, pieceSpan);
    } else if (a.form === 3) queueSnake(a, arr, partTopology, g, jointHull, pieceSpan);
    else queueBiped(a, arr, s, partTopology, g, beam, jointHull, pieceSpan, rgb);
}
