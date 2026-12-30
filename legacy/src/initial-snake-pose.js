import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import {
    rockPoint,
    assignRockPose,
    rockOwner,
    rockSpecial,
    setRockParent,
    setRockRegion,
    setRockOffset,
} from './rock-motion-columns.js';
import { idSlice, idFilter } from './owner-id-table.js';
import { setPoseMotion, setLinearMotion, setPieceSize } from './rock-motion-columns.js';
import { FORM, snakeSegmentFor, snakeWrapRole, rigSocket, rigMetadata, stoneRegion } from './rig.js';
import { sphereOccupiesCylinder, linkOccupiesCylinder } from './vein-spawn-occupancy.js';
const H = DetMath.hypot,
    TAU = Math.PI * 2,
    xyz = (p) => ({ x: p.x, y: p.y, z: p.z }),
    dist = (a, b) => H(a.x - b.x, a.y - b.y, a.z - b.z);
const dirs = [0, 1, -1, 2, -2, 3, -3, 4].map((i) => (i * Math.PI) / 4);
function primaryCount(a) {
    let n = 0;
    while (n < a.ids.length && snakeSegmentFor(a, n) === n) n++;
    return n;
}
function groundBank(w, p) {
    const f = w.groundSupportAt(p.x, p.y, Infinity);
    return f.kind === 'bank' && Math.abs(f.z) < 1e-6;
}
function sphereClear(w, p, r, solids, others) {
    if (
        !Number.isFinite(p.x + p.y + p.z + r) ||
        p.x - r < 32 ||
        p.x + r > w.width - 32 ||
        p.y - r < 24 ||
        p.y + r > w.height - 24 ||
        p.x - r <= 1075 ||
        !groundBank(w, p) ||
        p.z < r - 1e-6
    )
        return false;
    if (solids.some((v) => sphereOccupiesCylinder(p, r, v))) return false;
    return !others.some(
        (q) => Math.abs(p.x - q.x) < r + q.r && Math.abs(p.y - q.y) < r + q.r && dist(p, q) < r + q.r - 1e-6,
    );
}
function linkClear(p, q, r, solids) {
    return !solids.some((v) => linkOccupiesCylinder(p, q, r, v));
}
function actualSolids(w) {
    return [
        ...w.veins
            .filter((v) => v.state)
            .map((v) => ({ x: v.x, y: v.y, size: v.size, base: v.base ?? 0, top: v.height })),
        ...w.barriers
            .filter((v) => !v.broken)
            .map((v) => ({ x: v.x, y: v.y, size: v.r, base: 0, top: v.r * (v.kind ? 0.52 : 0.68) + 4 })),
    ];
}
function otherBodyRows(w, a, api) {
    const rows = [];
    for (const b of w.actors) {
        if (b === a || b.id === a.id || !b.life) continue;
        rows.push({ ...api.heartPose(b), r: api.coreRadius(b) });
        for (let j = 0; j < b.ids.length; j++) {
            const id = b.ids[j],
                p = w.rocks[id];
            if (rockOwner(w, p) === b.id) rows.push({ ...rockPoint(w, p), r: w.ownedPartRadius(b, id, j) });
        }
    }
    return rows;
}
// All poses are authored before simulation. A rejected proposal cannot
// modify the real root, material serials, owner, mass, or body topology.
export function preflightInitialSnake(w, a, api, { allowRelocation = true } = {}) {
    if (a.form !== FORM.SNAKE || !a.ids.length || !a.ids.every((id) => rockOwner(w, w.rocks[id]) === a.id)) return null;
    const n = primaryCount(a),
        k = api.scale(a.ids.length),
        spacing = 14 * k,
        solids = actualSolids(w),
        others = otherBodyRows(w, a, api),
        origin = { x: a.x, y: a.y },
        yaw = a.bodyYaw ?? a.yaw ?? 0;
    const offsets = [{ x: 0, y: 0 }];
    if (allowRelocation)
        for (const r of [24, 48, 72, 96])
            for (const d of dirs) offsets.push({ x: DetMath.cos(d) * r, y: DetMath.sin(d) * r });
    for (const off of offsets)
        for (const d of dirs) {
            const angle = yaw + d,
                fx = DetMath.cos(angle),
                fy = DetMath.sin(angle),
                x = origin.x + off.x,
                y = origin.y + off.y,
                z = 0,
                rig = {
                    legs: [],
                    segments: [],
                    phase: 0,
                    group: 0,
                    blocked: false,
                    bodyZ: z,
                    spacing,
                    contactScale: k,
                    physicalContact: true,
                    heightAware: true,
                    authoredPhysical: true,
                    validContacts: [],
                    wrapArc: {},
                    wrapLocal: {},
                    pointVelocity: {},
                },
                proxy = {
                    ...a,
                    x,
                    y,
                    z,
                    bodyYaw: angle,
                    yaw: angle,
                    bodyX: fx,
                    bodyY: fy,
                    fx,
                    fy,
                    faceX: fx,
                    faceY: fy,
                    rig,
                };
            const heart = api.heartPose(proxy),
                heartR = api.coreRadius(proxy),
                bodyR = api.radius(proxy);
            if (
                !sphereClear(w, heart, heartR, solids, others) ||
                x - bodyR < 32 ||
                x + bodyR > w.width - 32 ||
                y - bodyR < 24 ||
                y + bodyR > w.height - 24 ||
                solids.some((v) => z < v.top && H(x - v.x, y - v.y) < bodyR + v.size - 1e-6)
            )
                continue;
            const positions = new Map(),
                root = { x, y, z: z + 9 * k };
            let previous = root,
                previousR = heartR,
                ok = true;
            for (let j = 0; j < n; j++) {
                const id = a.ids[j],
                    r = w.ownedPartRadius(proxy, id, j),
                    dz = r - previous.z;
                if (Math.abs(dz) >= spacing) {
                    ok = false;
                    break;
                }
                const step = Math.sqrt(spacing * spacing - dz * dz),
                    p = { x: previous.x - fx * step, y: previous.y - fy * step, z: r };
                if (
                    !sphereClear(w, p, r, solids, others) ||
                    !linkClear(previous, p, Math.min(previousR, r) * 0.65, solids)
                ) {
                    ok = false;
                    break;
                }
                rig.segments.push(p);
                positions.set(id, p);
                rig.validContacts.push(true);
                previous = p;
                previousR = r;
            }
            if (!ok) continue;
            // Exact existing socket function, real parent and rank. Choose legal
            // angular/local shell packing before publication, never move a retained
            // shell after it has become visible. Same topology and real material IDs.
            const axes = [0, spacing * 0.275, -spacing * 0.275, spacing * 0.55, -spacing * 0.55],
                radii = [1, 0.78, 0.56, 0.42],
                angles = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((v) => (v * Math.PI) / 6);
            for (let j = n; j < a.ids.length; j++) {
                const id = a.ids[j],
                    parentIndex = snakeSegmentFor(a, j),
                    parent = rig.segments[parentIndex],
                    parentR = w.ownedPartRadius(proxy, a.ids[parentIndex], parentIndex),
                    r = w.ownedPartRadius(proxy, id, j),
                    nominal = snakeWrapRole(a, j).rank * 2.39996;
                let chosen = null;
                for (const radial of radii) {
                    if (chosen) break;
                    for (const axis of axes) {
                        if (chosen) break;
                        for (const da of angles) {
                            rig.wrapArc[id] = nominal + da;
                            rig.wrapLocal[id] = { axis, radial };
                            const p = rigSocket(proxy, j, rockSpecial(w, w.rocks[id]));
                            if (!p || !sphereClear(w, p, r, solids, others)) continue;
                            const reach = Math.max(dist(p, parent), parentR + r * 0.45) + 2;
                            if (dist(p, parent) > reach + 1e-6) continue;
                            chosen = p;
                            break;
                        }
                    }
                }
                if (!chosen) {
                    ok = false;
                    break;
                }
                positions.set(id, chosen);
            }
            if (!ok) continue;
            rig.trail = [{ x, y }, ...rig.segments.map((p) => ({ x: p.x, y: p.y }))];
            rig.shellTransaction = Object.fromEntries(idSlice(a.ids, n).map((id) => [id, positions.get(id)]));
            return { proxy, positions, primaryCount: n, origin, offset: off };
        }
    return null;
}
export function commitInitialSnake(w, a, plan, api) {
    if (
        w.t !== 0 ||
        w.phase !== 0 ||
        !plan ||
        a.form !== FORM.SNAKE ||
        plan.positions.size !== a.ids.length ||
        a.ids.some((id) => !plan.positions.has(id) || rockOwner(w, w.rocks[id]) !== a.id)
    )
        return false;
    const p = plan.proxy;
    Object.assign(a, {
        x: p.x,
        y: p.y,
        z: p.z,
        hx: p.x,
        hy: p.y,
        bodyYaw: p.bodyYaw,
        yaw: p.yaw,
        bodyX: p.bodyX,
        bodyY: p.bodyY,
        fx: p.fx,
        fy: p.fy,
        faceX: p.faceX,
        faceY: p.faceY,
        rig: p.rig,
        grounded: 1,
        groundZ: 0,
        groundId: -1,
        poseReady: true,
        poseCenterX: p.x,
        poseCenterY: p.y,
        contactCount: plan.primaryCount,
        supportCount: plan.primaryCount,
        traction: Math.min(1, plan.primaryCount / 2),
        rigSpan: Math.max(...p.rig.segments.map((q) => H(q.x - p.x, q.y - p.y)), 0),
    });
    for (let j = 0; j < a.ids.length; j++) {
        const id = a.ids[j],
            r = w.rocks[id];
        assignRockPose(w, r, plan.positions.get(id));
        setRockOffset(w, r, null);
        setRockParent(w, r, snakeSegmentFor(a, j) === j ? (j ? j - 1 : -1) : snakeSegmentFor(a, j));
        setPieceSize(w, r, api.partSize(a, id, j));
        setLinearMotion(w, r, 0, 0, 0);
        setPoseMotion(w, r, 0, 0, 0);
        rigMetadata(a, j, r, w.rockMotion);
        setRockRegion(w, r, stoneRegion(a, j, rockSpecial(w, r)));
    }
    return true;
}
