import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { countSupportIds } from './owner-id-table.js';
import { idSlice, idFilter } from './owner-id-table.js';
import {
    setPieceSize,
    rockX,
    rockY,
    rockZ,
    rockPoint,
    rockOwner,
    rockKind,
    rockSpecial,
    rockGeometry,
    rockLimb,
    setRockRegion,
    setRockParent,
    setRockPlanted,
    rockOffset,
    rockOffsetMagnitude,
    hasRockOffset,
    setRockOffset,
    addRockOffset,
} from './rock-motion-columns.js';
import { quadKneeAnatomy } from './rig.js';
import { sweepActorPart } from './actor-contact.js';
import { DT, timeTravel, timeRetain } from './time.js';
import { actualLegContactLinks } from './articulated-link-geometry.js';
import {
    contactEnvironment,
    sphereSurfaceDepths,
    contactNormal,
    validateArticulatedPose,
    validateArticulatedLinks,
    terrainTilt,
    CONTACT_SKIN,
} from './gallery-articulated-contact.js';
import { faultAt } from './fault-site.js';
import { floorSlope } from './snake-contact-solver.js';
import {
    legHome,
    legLength,
    twoBone,
    updateRig,
    feetWanted,
    assignFootTopology,
    legArmorParent,
    articulatedGeometryScale,
    pendingArticulatedScale,
    trialArticulatedScale,
    holdArticulatedScale,
    rigMetadata,
    articulatedLocalOffset,
    articulatedSlotRole,
    stoneRegion,
    syncArticulatedSlots,
} from './rig.js';
const H = DetMath.hypot,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    xyz = (p) => ({ x: p.x, y: p.y, z: p.z }),
    dist = (a, b) => H(a.x - b.x, a.y - b.y, a.z - b.z),
    mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const FIELDS = [
    'x',
    'y',
    'z',
    'bodyYaw',
    'bodyX',
    'bodyY',
    'yaw',
    'faceX',
    'faceY',
    'galleryPitch',
    'grounded',
    'groundZ',
    'groundId',
    'faultMotion',
    'waterborne',
    'rig',
    'contactCount',
    'supportCount',
    'rigSpan',
    'traction',
    'articulatedPending',
    'articulatedSlots',
];
export function galleryArticulationZone(w, a, radius) {
    return !!(
        w.reef &&
        (a.form === 1 || a.form === 2) &&
        (pendingArticulatedScale(a) ||
            (a.articulatedPending && Object.keys(a.articulatedPending).length) ||
            a.galleryPitch ||
            faultAt(w, a.x, a.y, Math.max(radius(a) * 3, a.rigSpan || 0) + 90)?.id === 1)
    );
}
export function snapshotGalleryArticulation(w, a, radius, heartPose, coreRadius, scale) {
    if (
        !galleryArticulationZone(w, a, radius) ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        a.recover ||
        !a.ids.length ||
        !a.poseReady
    )
        return null;
    return captureGalleryPose(w, a, heartPose, coreRadius, scale);
}
// Paid articulated growth uses the same actual target pose even after
// walking out onto dry ground. No special dry socket snap after payment.
// Keep the original gallery behavior for bare/initial forms.
export function articulatedGrowthZone(w, a, radius) {
    return (
        galleryArticulationZone(w, a, radius) ||
        !!(w.reef && (a.form === 1 || a.form === 2) && a.ids.length && a.poseReady && a.rig?.legs?.some(Boolean))
    );
}
export function snapshotArticulatedGrowthPose(w, a, radius, heartPose, coreRadius, scale) {
    if (
        !articulatedGrowthZone(w, a, radius) ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        a.recover ||
        !a.ids.length ||
        !a.poseReady
    )
        return null;
    return captureActualGeometry(w, a, heartPose, coreRadius, scale);
}
// Dry fallback has no blanket height threshold. The old actual shape,
// anatomical maximum link reach and raw root motion conservatively identify
// possible contact before the ordinary legacy pose is proposed.
export function snapshotDryArticulatedContact(w, a, old) {
    if (!old || !a.grounded || a.faultMotion || Math.abs(a.z) > 1e-6 || a.air || a.roll || a.rollAngle || a.recover)
        return null;
    let span = 0;
    for (const q of old.rows.values()) span = Math.max(span, H(q.p.x - a.x, q.p.y - a.y) + q.r);
    for (const q of old.links.values())
        for (const p of [q.a, q.b]) span = Math.max(span, H(p.x - a.x, p.y - a.y) + q.r);
    const k = articulatedGeometryScale(a),
        L = legLength(a);
    for (let i = 0; i < feetWanted(a); i++) {
        const h = legHome(a, i).hip;
        span = Math.max(span, H(h.x - a.x, h.y - a.y) + 2 * L + 2 * k);
    }
    const raw = H(a.vx, a.vy) * DT,
        pad = span + raw + Math.max(timeTravel(16), raw + timeTravel(9));
    const near =
        w.veins.some((v) => v.state && Math.abs(a.x - v.x) <= v.size + pad && Math.abs(a.y - v.y) <= v.size + pad) ||
        w.barriers.some((v) => !v.broken && Math.abs(a.x - v.x) <= v.r + pad && Math.abs(a.y - v.y) <= v.r + pad);
    // A flat knee can cross the plane only if its anatomical lowest
    // possible endpoint reaches it. This is independent of any ore height.
    const floorRisk =
        !faultAt(w, a.x, a.y, pad) &&
        Array.from({ length: feetWanted(a) }, (_, i) => i).some(
            (i) => a.footIds?.[i] >= 0 && legHome(a, i).hip.z - L < 2 * k - CONTACT_SKIN,
        );
    if (!near && !floorRisk) return null;
    return {
        ...old,
        fields: Object.fromEntries(
            FIELDS.map((k) => [
                k,
                k === 'rig' || (a.articulatedPending && (k === 'articulatedPending' || k === 'articulatedSlots'))
                    ? structuredClone(a[k])
                    : a[k],
            ]),
        ),
    };
}
export function retainedDryArticulation(old, a) {
    if (!old || (old.ids.length === a.ids.length && old.ids.every((id, i) => id === a.ids[i]))) return old;
    const retained = new Set(a.ids);
    if (a.ids.some((id) => !old.rows.has(id))) return null;
    const fields = { ...old.fields, rig: structuredClone(old.fields.rig) };
    if (old.fields.articulatedPending) {
        fields.articulatedPending = Object.fromEntries(
            Object.entries(a.articulatedPending ?? {}).filter(([id]) => retained.has(Number(id))),
        );
        fields.articulatedSlots = { ...a.articulatedSlots };
    }
    // A real shot may remove a body plate between root proposal and final rig.
    // Its surviving old actual geometry still owns the old committed scale.
    if (pendingArticulatedScale(a)) holdArticulatedScale({ ...a, ids: old.ids, rig: fields.rig });
    return {
        ...old,
        fields,
        ids: idSlice(a.ids),
        rows: new Map([...old.rows].filter(([id]) => id === 'core' || retained.has(id))),
        links: new Map([...old.links].filter(([id]) => retained.has(Number(String(id).split(':').at(-1))))),
    };
}
// Exact legacy proposal: same actual socket, existing offset, actual foot
// metadata and final continuity limit as native commit. The broadphase
// includes the old and proposed sphere/capsule endpoints on every axis.
export function dryLegacyContact(w, a, old, api, continuous, hold) {
    if (!old || !a.ids.length) return null;
    const { heartPose, coreRadius, socket } = api,
        rows = [{ id: 'core', p: heartPose(a), r: coreRadius(a) }],
        links = [];
    const limit = Math.max(timeTravel(16), H(a.x - old.fields.x, a.y - old.fields.y) + timeTravel(9));
    for (let j = 0; j < a.ids.length; j++) {
        const id = a.ids[j],
            r = w.rocks[id],
            prior = old.rows.get(id);
        if (!prior) return null;
        const nominal = socket(a, j, rockSpecial(w, r)),
            q = { ...rockGeometry(w, r), ...nominal };
        rigMetadata(a, j, q);
        if (q.limb < 0 && hasRockOffset(w, r)) addRockOffset(w, r, q);
        if (continuous) {
            const len = dist(q, prior.p);
            if (len > limit) Object.assign(q, mix(prior.p, q, limit / len));
        }
        if (hold) Object.assign(q, prior.p);
        const rad = w.ownedPartRadius(a, id, j),
            role = stoneRegion(a, j, rockSpecial(w, r));
        // The actual legacy-capped torso center must still satisfy its existing
        // local slot bond. Test exactly the position that would be committed, not
        // the unbounded nominal socket. A genuine inherited/overlong reflow is
        // handed to the same full coupled pose solver; never invent terrain contact.
        if (
            !rockSpecial(w, r) &&
            q.limb < 0 &&
            role !== 6 &&
            role !== 7 &&
            legArmorParent(a, j) < 0 &&
            !a.articulatedPending?.[id]
        ) {
            const oldOffset = rockOffsetMagnitude(w, r),
                bound = Math.max(rad * 0.6, oldOffset * timeRetain(0.98)),
                gap = dist(q, nominal);
            if (gap > bound + 0.001)
                return {
                    sphere: { valid: true },
                    capsule: { valid: true },
                    bond: { valid: false, id, gap, bound, nominal: xyz(nominal), actual: xyz(q), prior: xyz(prior.p) },
                    source: { kind: 'body-reflow', id },
                };
        }
        rows.push({ id, p: xyz(q), r: rad });
        links.push(...actualLegContactLinks(q, articulatedGeometryScale(a)));
    }
    // The actual foot motion budget may constrain a nominal foot after the
    // ordinary hip-reach projection. Both real link lengths still have to
    // hold for the committed pose; terrain clearance alone cannot certify it.
    const L = legLength(a);
    for (const link of links) {
        const actual = dist(link.a, link.b),
            error = Math.abs(actual - L);
        if (error > 1e-7) {
            const witness = { id: link.id, surface: 'bone', depth: error, actual, target: L, t: 1, p: link.b };
            return {
                sphere: { valid: true },
                capsule: { valid: false, peak: error, witness },
                source: { kind: 'bone', id: link.id },
            };
        }
    }
    let minX = Infinity,
        minY = Infinity,
        minZ = Infinity,
        maxX = -Infinity,
        maxY = -Infinity,
        maxZ = -Infinity;
    const expand = (p, r) => {
        minX = Math.min(minX, p.x - r);
        minY = Math.min(minY, p.y - r);
        minZ = Math.min(minZ, p.z - r);
        maxX = Math.max(maxX, p.x + r);
        maxY = Math.max(maxY, p.y + r);
        maxZ = Math.max(maxZ, p.z + r);
    };
    for (const q of [...old.rows.values(), ...rows]) expand(q.p, q.r);
    for (const q of [...old.links.values(), ...links]) {
        expand(q.a, q.r);
        expand(q.b, q.r);
    }
    const near = (v, r, base, top) =>
        v.x + r >= minX && v.x - r <= maxX && v.y + r >= minY && v.y - r <= maxY && top >= minZ && base <= maxZ;
    // Exact flat-plane capsule check: each endpoint's Z and capsule radius
    // interpolate affinely. No recursive samples are needed when the entire
    // old/new swept envelope is outside every authored height field.
    const cx = (minX + maxX) / 2,
        cy = (minY + maxY) / 2,
        pad = H(maxX - minX, maxY - minY) / 2;
    if (!faultAt(w, cx, cy, pad)) {
        // A flat plane has affine sphere depth before max(0,...); the exact
        // old/new endpoint maximum therefore certifies the full linear sweep.
        // Bone clearance alone cannot certify larger physical shin/leg armor.
        for (const q of rows) {
            const before = old.rows.get(q.id),
                depth = Math.max(0, q.r - q.p.z),
                previous = before ? Math.max(0, before.r - before.p.z) : 0;
            if (depth > Math.max(CONTACT_SKIN, previous + 1e-6)) {
                const witness = { id: q.id, surface: 'floor:0:-1', depth, previous, t: 1, p: q.p };
                return {
                    sphere: {
                        valid: false,
                        peak: depth,
                        existing: previous,
                        maxNew: depth - Math.max(CONTACT_SKIN, previous + 1e-6),
                        witness,
                    },
                    capsule: { valid: true },
                    source: { kind: 'floor', z: 0 },
                };
            }
        }
        for (const q of links) {
            const before = old.links.get(q.id),
                p = q.a.z < q.b.z ? q.a : q.b,
                depth = Math.max(0, q.r - p.z),
                previous = before ? Math.max(0, before.r - Math.min(before.a.z, before.b.z)) : 0;
            if (depth > Math.max(CONTACT_SKIN, previous + 1e-6)) {
                const witness = { id: q.id, surface: 'floor:0:-1', depth, previous, t: 1, p, along: p === q.a ? 0 : 1 };
                return {
                    sphere: { valid: true },
                    capsule: { valid: false, peak: depth, witness },
                    source: { kind: 'floor', z: 0 },
                };
            }
        }
    }
    if (
        !w.veins.some((v) => v.state && near(v, v.size, v.base ?? 0, v.height)) &&
        !w.barriers.some((v) => !v.broken && near(v, v.r, 0, v.r * (v.kind ? 0.52 : 0.68) + 4))
    )
        return null;
    const env = contactEnvironment(w, { memo: true, solidOnly: true }),
        sphere = validateArticulatedPose(env, old.rows, rows),
        capsule = validateArticulatedLinks(env, old.links, links);
    if (sphere.valid && capsule.valid) return null;
    const key = sphere.valid ? capsule.witness?.surface : sphere.witness?.surface,
        index = Number(key?.split(':')[1]);
    const source = [
        ...w.veins.filter((v) => v.state).map((v) => ({ kind: 'vein', id: v.id, generation: v.generation, hp: v.hp })),
        ...w.barriers.filter((v) => !v.broken).map((v) => ({ kind: 'barrier', id: v.id })),
    ][index];
    return { sphere, capsule, solid: env.solids[index], source };
}
function captureGalleryPose(w, a, heartPose, coreRadius, scale) {
    const fields = Object.fromEntries(
        FIELDS.map((k) => [
            k,
            k === 'rig' || (a.articulatedPending && (k === 'articulatedPending' || k === 'articulatedSlots'))
                ? structuredClone(a[k])
                : a[k],
        ]),
    );
    return { fields, ...captureActualGeometry(w, a, heartPose, coreRadius, scale) };
}
function captureActualGeometry(w, a, heartPose, coreRadius, scale) {
    const rows = new Map([['core', { id: 'core', p: heartPose(a), r: coreRadius(a) }]]),
        links = new Map();
    for (let j = 0; j < a.ids.length; j++) {
        const r = w.rocks[a.ids[j]],
            p = rockPoint(w, r);
        rows.set(r.id, {
            id: r.id,
            p,
            r: w.ownedPartRadius(a, r.id, j),
            offset: hasRockOffset(w, r) ? { ...rockOffset(w, r) } : null,
        });
        for (const link of actualLegContactLinks(r, articulatedGeometryScale(a), w.rockMotion))
            links.set(link.id, link);
    }
    return { rows, links, ids: idSlice(a.ids) };
}
function fixSphere(env, p, r, old, maxMove) {
    const q = xyz(p);
    for (let step = 0; step < 5; step++) {
        const contacts = sphereSurfaceDepths(env, q, r);
        let shifted = false;
        for (const [surface, depth] of contacts) {
            const allowed = 0.03;
            if (depth <= allowed) continue;
            const n = contactNormal(env, { surface, p: q }, r);
            if (!n) continue;
            for (const k of ['x', 'y', 'z']) q[k] += n[k] * (depth - allowed + 0.001);
            shifted = true;
        }
        if (old && dist(q, old.p) > maxMove) {
            const f = maxMove / dist(q, old.p);
            Object.assign(q, mix(old.p, q, f));
        }
        if (!shifted) break;
    }
    return q;
}
// Exact intersection of the actual support plane's offset halfspace and
// the joint reach ball. Sequential "repair floor then cap hip reach" can
// reintroduce penetration on a descending ramp. Work on the same physical
// center, not a separate animation target. The caller rechecks real geometry
// after projection because a section/edge may change.
function soleReach(w, hip, p, r, max) {
    const f = w.groundSupportAt(p.x, p.y, p.z - r + 0.03),
        s = floorSlope(w, f),
        norm = H(1, s);
    const n = { x: 0, y: -s / norm, z: 1 / norm },
        gap = (p.z - f.z) / norm - r;
    if (dist(hip, p) <= max && gap >= -0.000001) return p;
    const capped = dist(hip, p) > max ? mix(hip, p, max / dist(hip, p)) : xyz(p);
    const capGap = (capped.z - (f.z + s * (capped.y - p.y))) / norm - r;
    if (capGap >= 0) return capped;
    const hipGap = (hip.z - (f.z + s * (hip.y - p.y))) / norm - r;
    if (hipGap < -max) return null;
    const projected = { x: p.x, y: p.y - gap * n.y, z: p.z - gap * n.z };
    if (dist(hip, projected) <= max) return projected;
    if (Math.abs(hipGap) > max) return null;
    const center = { x: hip.x, y: hip.y - hipGap * n.y, z: hip.z - hipGap * n.z },
        R = Math.sqrt(Math.max(0, max * max - hipGap * hipGap)),
        L = dist(center, projected);
    return L > R && L > 0 ? mix(center, projected, R / L) : projected;
}
function coupledFoot(w, env, hip, target, r, max, prior, maxMove) {
    let p = xyz(target);
    // Bounded alternating physical constraints: sphere contact normals,
    // exact sole/reach intersection, and prior real endpoint travel.
    for (let iter = 0; iter < 5; iter++) {
        p = fixSphere(env, p, r, prior, maxMove);
        const q = soleReach(w, hip, p, r, max);
        if (!q) return null;
        p = q;
        if (prior && dist(p, prior.p) > maxMove + 0.001) p = mix(prior.p, p, maxMove / dist(p, prior.p));
        const f = w.groundSupportAt(p.x, p.y, p.z - r + 0.03),
            gap = (p.z - f.z) / H(1, floorSlope(w, f)) - r;
        if (gap >= -0.00001 && dist(hip, p) <= max + 0.00001 && (!prior || dist(p, prior.p) <= maxMove + 0.001)) break;
    }
    return dist(hip, p) <= max + 0.00001 ? p : null;
}
// If a legal endpoint's linear swept sphere intersects the convex ramp
// lip, solve a real lifted endpoint, not a hidden curved interpolation.
// A witness at u responds to endpoint displacement scaled by u. Recheck
// the complete actual segment and the true hip reach after every correction.
function recoverSweptFoot(w, env, hip, foot, rad, max, prior, maxMove, rows, id, first) {
    if (!prior || !first?.witness || first.witness.t <= 1e-5 || first.witness.t >= 1) return null;
    const origin = prior.p,
        constraints = [],
        initial = first.witness;
    let q = xyz(foot),
        check = first;
    function projectHalfspaces(target) {
        const p = xyz(target);
        for (let iter = 0; iter < 3; iter++)
            for (const c of constraints) {
                const dot = p.x * c.n.x + p.y * c.n.y + p.z * c.n.z,
                    d = c.limit - dot;
                if (d > 0) {
                    p.x += c.n.x * d;
                    p.y += c.n.y * d;
                    p.z += c.n.z * d;
                }
            }
        return p;
    }
    function addWitness(witness, endpoint) {
        if (witness.t <= 1e-5) return false;
        const n = contactNormal(env, witness, rad);
        if (!n) return false;
        const allowed = Math.max(CONTACT_SKIN, witness.previous + 1e-6),
            push = (Math.max(0, witness.depth - allowed) + 0.03) / witness.t;
        constraints.push({ n, limit: endpoint.x * n.x + endpoint.y * n.y + endpoint.z * n.z + push });
        return true;
    }
    for (let i = 0; i < 5; i++) {
        if (check.valid && dist(q, origin) > 1e-4) return { foot: q, witness: initial, path: 'same-segment' };
        if (!check.witness || !addWitness(check.witness, q)) break;
        const target = projectHalfspaces(q),
            p = coupledFoot(w, env, hip, target, rad, max, prior, maxMove);
        if (!p) break;
        // Actual constraint and cap are both checked again. If projecting reach
        // undoes the lift, the swept witness will reject it rather than hide it.
        q = p;
        check = validateArticulatedPose(env, rows, [{ id, p: q, r: rad }], { newRows: true });
    }
    if (check.valid && dist(q, origin) > 1e-4) return { foot: q, witness: initial, path: 'same-segment' };
    // A full crossing may be infeasible in a single tick. Try a real preparatory
    // lift of the current foot instead; subsequent ordinary swing keeps the
    // actual intended landing. The actual snapshot visibly contains this lift.
    const n = contactNormal(env, initial, rad);
    if (!n || n.z <= 0) return null;
    const needed = Math.min(
        maxMove,
        (Math.max(0, initial.depth - Math.max(CONTACT_SKIN, initial.previous + 1e-6)) + 0.03) / initial.t,
    );
    for (const f of [1, 0.5]) {
        const target = {
            x: origin.x + n.x * needed * f,
            y: origin.y + n.y * needed * f,
            z: origin.z + n.z * needed * f,
        };
        const p = coupledFoot(w, env, hip, target, rad, max, prior, maxMove);
        if (!p || p.z <= origin.z + 0.0001) continue;
        const check = validateArticulatedPose(env, rows, [{ id, p, r: rad }], { newRows: true });
        if (check.valid) return { foot: p, witness: initial, path: 'preparatory-lift' };
    }
    return null;
}
function kneeChoices(hip, foot, L, preferred, previous, desired) {
    const dx = foot.x - hip.x,
        dy = foot.y - hip.y,
        dz = foot.z - hip.z,
        D = H(dx, dy, dz);
    if (D < 0.001 || D > 2 * L - 0.00001) return [];
    const u = { x: dx / D, y: dy / D, z: dz / D },
        mid = mix(hip, foot, 0.5),
        R = Math.sqrt(Math.max(0, L * L - (D * D) / 4)),
        start = previous ?? preferred;
    let x = start.x - mid.x,
        y = start.y - mid.y,
        z = start.z - mid.z;
    const dot = x * u.x + y * u.y + z * u.z;
    x -= dot * u.x;
    y -= dot * u.y;
    z -= dot * u.z;
    const l = H(x, y, z);
    if (l < 0.0001) return [preferred];
    x /= l;
    y /= l;
    z /= l;
    const b = { x: u.y * z - u.z * y, y: u.z * x - u.x * z, z: u.x * y - u.y * x },
        angle = DetMath.atan2(
            (desired.x - mid.x) * b.x + (desired.y - mid.y) * b.y + (desired.z - mid.z) * b.z,
            (desired.x - mid.x) * x + (desired.y - mid.y) * y + (desired.z - mid.z) * z,
        );
    const goal = clamp(angle, -0.45, 0.45),
        point = (t) => ({
            x: mid.x + R * (x * DetMath.cos(t) + b.x * DetMath.sin(t)),
            y: mid.y + R * (y * DetMath.cos(t) + b.y * DetMath.sin(t)),
            z: mid.z + R * (z * DetMath.cos(t) + b.z * DetMath.sin(t)),
        });
    return [goal, 0, clamp(goal + 0.225, -0.45, 0.45), clamp(goal - 0.225, -0.45, 0.45), 0.45, -0.45].map(point);
}
// The exact existing movement or paid-growth local body projection, used
// for a real leg's dependent armor during candidate acceptance and committed
// unchanged by the final whole-body validation.
function projectLegArmor(w, p, old, env, j, maxMove, socket, receiver) {
    const id = p.ids[j],
        rock = w.rocks[id],
        prior = old.rows.get(id),
        nominal = socket(p, j, rockSpecial(w, rock)),
        rad = w.ownedPartRadius(p, id, j),
        oldOffset = rockOffsetMagnitude(w, rock),
        bound = Math.max(rad * 0.6, oldOffset * timeRetain(0.98));
    let q = xyz(nominal);
    if (receiver) {
        if (id === receiver.id) {
            q = xyz(receiver.p);
            if (dist(q, nominal) > rad * 0.6 + 0.001)
                return { valid: false, reason: 'new-local-bond', id, q, nominal, rad };
        } else {
            if (!prior) return { valid: false, reason: 'missing-retained-armor', id };
            q = xyz(prior.p);
            if (dist(q, nominal) > bound) q = mix(nominal, q, bound / dist(q, nominal));
            q = fixSphere(env, q, rad, prior, maxMove);
        }
    } else {
        if (hasRockOffset(w, rock)) addRockOffset(w, rock, q, timeRetain(0.68));
        q = fixSphere(env, q, rad, prior, maxMove);
    }
    if (dist(q, nominal) > bound + 0.001)
        return { valid: false, reason: 'armor-local-bond', id, q, nominal, bound, rad };
    if (prior && dist(q, prior.p) > maxMove + 0.001)
        return { valid: false, reason: 'armor-budget', id, q, prior: prior.p, maxMove };
    return {
        valid: true,
        row: { id, p: q, r: rad },
        offset: { x: q.x - nominal.x, y: q.y - nominal.y, z: q.z - nominal.z },
    };
}
function pendingTargetState(a, id, ordinal) {
    const pending = { ...a.articulatedPending };
    delete pending[id];
    return { ...a, articulatedPending: pending, articulatedSlots: { ...a.articulatedSlots, [id]: ordinal } };
}
function pendingTorsoOrdinal(w, a, id, socket) {
    const used = new Set([
            ...Object.values(a.articulatedSlots ?? {}),
            ...Object.values(a.articulatedPending ?? {}).map((q) => q.targetOrdinal),
        ]),
        j = a.ids.indexOf(id),
        rock = w.rocks[id];
    // Reserve a real unused torso slot, not another missing leg. Enumerate
    // the first four available torso sites, select nearest actual material.
    let found = [],
        ordinal = 0;
    while (found.length < 4) {
        const role = articulatedSlotRole(a, ordinal);
        if (!used.has(ordinal) && role !== 6 && role !== 7) {
            const p = pendingTargetState(a, id, ordinal),
                q = socket(p, j, rockSpecial(w, rock));
            found.push({ ordinal, d: dist(q, rockPoint(w, rock)) });
        }
        ordinal++;
    }
    return found.sort((a, b) => a.d - b.d || a.ordinal - b.ordinal)[0].ordinal;
}
function tryPromoteArticulatedSupport(w, a, group, api) {
    if (!a.rig?.legs) return null;
    const { heartPose, coreRadius, socket, radius, scale, partSize } = api,
        old = captureGalleryPose(w, a, heartPose, coreRadius, scale),
        env = contactEnvironment(w, { memo: true }),
        denials = [];
    const reject = (reason, detail) => {
        if (w.qaRetainedLimb) denials.push({ reason, ...detail });
    };
    const candidates = group.children
        .filter((id) => a.ids.includes(id) && rockOwner(w, w.rocks[id]) === a.id && !a.articulatedPending?.[id])
        .sort((u, v) => {
            const pu = w.rocks[u],
                pv = w.rocks[v],
                ru = stoneRegion(a, a.ids.indexOf(u)),
                rv = stoneRegion(a, a.ids.indexOf(v));
            return (
                (ru === 7 ? 0 : 1) - (rv === 7 ? 0 : 1) ||
                dist(rockPoint(w, pu), group.p) - dist(rockPoint(w, pv), group.p) ||
                u - v
            );
        });
    for (const id of candidates) {
        const p = {
            ...a,
            footIds: a.footIds.slice(),
            articulatedSlots: { ...a.articulatedSlots },
            rig: structuredClone(a.rig),
        };
        p.footIds[group.slot] = id;
        delete p.articulatedSlots[id];
        syncArticulatedSlots(p, true);
        const j = p.ids.indexOf(id),
            foot = rockPoint(w, w.rocks[id]),
            h = legHome(p, group.slot),
            L = legLength(p),
            k = articulatedGeometryScale(p),
            rad = w.ownedPartRadius(p, id, j);
        if (dist(h.hip, foot) > 2 * L - k + 1e-6) {
            reject('reach', { id, reach: dist(h.hip, foot), max: 2 * L - k });
            continue;
        }
        const preferred = twoBone(
            h.hip,
            foot,
            L,
            L,
            h.side,
            p.bodyX,
            p.bodyY,
            p.form === 1 ? (group.slot < 2 ? -1 : 1) : 0,
            group.knee,
        );
        if (!preferred) {
            reject('kinematic-reach', { id, hip: h.hip, foot });
            continue;
        }
        for (const knee of kneeChoices(h.hip, foot, L, preferred, group.knee, preferred)) {
            if (!quadKneeAnatomy(p, h.hip, foot, knee)) continue;
            // Actual replacement support appears only at the same retained mineral
            // center. No teleport, no invented foot, and no extra consumed ID.
            if (group.knee && dist(knee, group.knee) > timeTravel(16) + 1e-6) {
                reject('knee-budget', { id, travel: dist(knee, group.knee) });
                continue;
            }
            const f = { id, p: foot, hip: h.hip, knee, planted: false, swing: null };
            p.rig.legs[group.slot] = f;
            const links = actualLegContactLinks(
                {
                    id,
                    limb: group.slot,
                    ...foot,
                    hipX: h.hip.x,
                    hipY: h.hip.y,
                    hipZ: h.hip.z,
                    kneeX: knee.x,
                    kneeY: knee.y,
                    kneeZ: knee.z,
                },
                k,
            );
            const linkFit = validateArticulatedLinks(env, old.links, links);
            if (links.length !== 2 || !linkFit.valid) {
                reject('new-links', { id, witness: linkFit.witness });
                continue;
            }
            const rows = [{ id: 'core', p: heartPose(p), r: coreRadius(p) }],
                offsets = new Map();
            let fit = true;
            for (let j0 = 0; j0 < p.ids.length; j0++) {
                const qId = p.ids[j0],
                    rock = w.rocks[qId],
                    q = rockPoint(w, rock),
                    r = w.ownedPartRadius(p, qId, j0);
                if (qId !== id && legArmorParent(p, j0) >= 0 && p.ids[legArmorParent(p, j0)] === id) {
                    const nominal = socket(p, j0, rockSpecial(w, rock)),
                        bound = Math.max(
                            r * 0.6,
                            hasRockOffset(w, rock) ? rockOffsetMagnitude(w, rock) * timeRetain(0.98) : 0,
                        );
                    if (dist(q, nominal) > bound + 0.001) {
                        reject('dependent-bond', { id, child: qId, d: dist(q, nominal), bound });
                        fit = false;
                        break;
                    }
                    offsets.set(qId, { x: q.x - nominal.x, y: q.y - nominal.y, z: q.z - nominal.z });
                }
                rows.push({ id: qId, p: q, r });
            }
            if (!fit) continue;
            const bodyFit = validateArticulatedPose(env, old.rows, rows);
            if (!bodyFit.valid) {
                reject('retained-body', { id, witness: bodyFit.witness });
                continue;
            }
            const support = w.groundSupportAt(foot.x, foot.y, foot.z - rad + 0.03),
                gap = (foot.z - support.z) / H(1, floorSlope(w, support)) - rad;
            f.planted = !!(a.grounded && !a.air && !a.roll && !a.rollAngle && Math.abs(gap) <= 0.2);
            a.footIds = p.footIds;
            a.articulatedSlots = p.articulatedSlots;
            a.rig = p.rig;
            for (let j0 = 0; j0 < a.ids.length; j0++) {
                const qId = a.ids[j0],
                    rock = w.rocks[qId];
                setRockRegion(w, rock, stoneRegion(a, j0, rockSpecial(w, rock)));
                setRockParent(w, rock, legArmorParent(a, j0));
                setPieceSize(w, rock, partSize(a, qId, j0));
                rigMetadata(a, j0, rock, w.rockMotion);
                if (qId === id) setRockOffset(w, rock, null);
                else if (offsets.has(qId)) setRockOffset(w, rock, offsets.get(qId));
            }
            recomputeGalleryPlant(w, a, radius);
            return { id, slot: group.slot, center: foot, knee, planted: f.planted, denials };
        }
    }
    if (w.qaRetainedLimb)
        w.qaRetainedLimb.push({ tick: w.t, actor: a.id, lostFoot: group.id, promotionDenied: denials });
    return null;
}
export function preserveRetainedLimb(w, a, groups, api) {
    for (const group of groups) {
        const survivors = group.children.filter((id) => a.ids.includes(id) && rockOwner(w, w.rocks[id]) === a.id);
        if (!survivors.length) continue;
        const promoted = tryPromoteArticulatedSupport(w, a, { ...group, children: survivors }, api);
        if (promoted) {
            if (w.qaRetainedLimb) w.qaRetainedLimb.push({ tick: w.t, actor: a.id, lostFoot: group.id, promoted });
            continue;
        }
        // A missing limb has zero support. Its surviving actual material remains
        // core-attached at its current center, with a reserved real torso target.
        // Reflow is solved as part of each actual committed whole-body trial.
        a.articulatedPending ??= {};
        for (const id of survivors) {
            const rock = w.rocks[id],
                local = articulatedLocalOffset(a, rockPoint(w, rock));
            a.articulatedPending[id] = {
                lostFoot: group.id,
                slot: group.slot,
                local,
                targetOrdinal: pendingTorsoOrdinal(w, a, id, api.socket),
            };
            setRockOffset(w, rock, null);
            setRockParent(w, rock, -1);
            setRockPlanted(w, rock, 0);
        }
        if (w.qaRetainedLimb)
            w.qaRetainedLimb.push({ tick: w.t, actor: a.id, lostFoot: group.id, pending: survivors.slice() });
    }
}
// A legacy capped torso center may already be physically farther from its
// authoritative slot than the stored local offset says. Do not inflate the
// slot bond to cover it, or snap it to the nominal pose. The existing actual
// retained-material reflow graph can carry that exact center in the old root's
// local frame and settle toward its SAME stable torso ordinal. This is a pure
// proposal: no owner/slot/repair/actual center changes until a full legal pose
// commits. A rejected whole pose keeps the old metadata unchanged.
function inheritedTorsoRecovery(w, a, old, socket) {
    const previous = old.fields,
        priorActor = { ...a, ...previous };
    if ((a.form !== 1 && a.form !== 2) || !previous.articulatedSlots || pendingArticulatedScale(priorActor))
        return { previous, ids: [] };
    let pending = null;
    const ids = [];
    for (let j = 0; j < a.ids.length; j++) {
        const id = a.ids[j],
            rock = w.rocks[id],
            row = old.rows.get(id),
            ordinal = previous.articulatedSlots[id];
        if (
            !row ||
            !rock ||
            rockOwner(w, rock) !== a.id ||
            rockSpecial(w, rock) ||
            priorActor.footIds?.includes(id) ||
            previous.articulatedPending?.[id] ||
            !Number.isInteger(ordinal) ||
            legArmorParent(priorActor, j) >= 0
        )
            continue;
        const role = articulatedSlotRole(priorActor, ordinal);
        if (role === 6 || role === 7) continue;
        const nominal = socket(priorActor, j, false),
            rad = w.ownedPartRadius(priorActor, id, j),
            offset = row.offset ? H(row.offset.x, row.offset.y, row.offset.z) : 0;
        if (!nominal || !Object.is(rad, row.r) || dist(row.p, nominal) <= Math.max(rad * 0.6, offset) + 0.001) continue;
        // Unlike a lost leg's migrating material, this plate keeps its original
        // ordinal/radius and has no invented lostFoot/slot or support contact.
        pending ??= { ...previous.articulatedPending };
        pending[id] = {
            source: 'inherited-torso',
            local: articulatedLocalOffset(priorActor, row.p),
            targetOrdinal: ordinal,
        };
        ids.push(id);
    }
    return pending
        ? {
              previous: {
                  ...previous,
                  articulatedPending: pending,
                  articulatedSlots: { ...previous.articulatedSlots },
              },
              ids,
          }
        : { previous, ids };
}
function reflowRetainedMaterial(w, p, old, env, j, maxMove, socket) {
    const id = p.ids[j],
        rock = w.rocks[id],
        rec = p.articulatedPending[id],
        prior = old.rows.get(id),
        carry = socket(p, j, rockSpecial(w, rock)),
        targetState = pendingTargetState(p, id, rec.targetOrdinal),
        target = socket(targetState, j, rockSpecial(w, rock)),
        rad = w.ownedPartRadius(p, id, j),
        targetRad = w.ownedPartRadius(targetState, id, j),
        budget = maxMove * 0.25,
        L = dist(carry, target),
        toward = L > budget ? mix(carry, target, budget / L) : target,
        targetLocal = articulatedLocalOffset(p, target),
        rootBond = Math.max(
            H(rec.local.side, rec.local.fore, rec.local.z),
            H(targetLocal.side, targetLocal.fore, targetLocal.z) + targetRad * 0.6,
        );
    for (const want of [toward, carry]) {
        const q = fixSphere(env, want, rad, prior, maxMove),
            local = articulatedLocalOffset(p, q);
        if (
            dist(q, carry) > budget + 0.001 ||
            dist(q, prior.p) > maxMove + 0.001 ||
            H(local.side, local.fore, local.z) > rootBond + 1e-6
        )
            continue;
        // The inherited local shape may move toward its true slot or carry its
        // previous actual local center when that step is blocked, never drift
        // farther away from the same target under collision projection.
        if (rec.source === 'inherited-torso' && dist(q, target) > L + 1e-6) continue;
        if (!validateArticulatedPose(env, old.rows, [{ id, p: q, r: rad }]).valid) continue;
        if (
            dist(q, target) <= targetRad * 0.6 + 0.001 &&
            validateArticulatedPose(env, old.rows, [{ id, p: q, r: targetRad }]).valid
        ) {
            p.articulatedSlots[id] = rec.targetOrdinal;
            delete p.articulatedPending[id];
            return {
                q,
                rad: targetRad,
                offset: { x: q.x - target.x, y: q.y - target.y, z: q.z - target.z },
                committed: true,
            };
        }
        p.articulatedPending[id] = { ...rec, local };
        return { q, rad, offset: { x: 0, y: 0, z: 0 }, committed: false };
    }
    return null;
}
function solveLegs(w, p, old, env, maxMove, scale, diagnostic, receiver = null, socket = null) {
    if (!p.rig) {
        diagnostic.reason = 'no-rig';
        return false;
    }
    const L = legLength(p),
        k = articulatedGeometryScale(p);
    let contacts = 0,
        span = 0;
    const armorByFoot = new Map();
    if (socket)
        for (let j = 0; j < p.ids.length; j++) {
            const id = p.ids[j],
                rock = w.rocks[id];
            if (rockSpecial(w, rock) || p.footIds?.includes(id)) continue;
            const parent = legArmorParent(p, j);
            if (parent < 0) continue;
            const footId = p.ids[parent];
            if (!armorByFoot.has(footId)) armorByFoot.set(footId, []);
            armorByFoot.get(footId).push(j);
        }
    const armorCandidate = (f, h, knee, foot) => {
        const list = armorByFoot.get(f.id);
        if (!list?.length) return { valid: true, plates: [] };
        const saved = [f.p, f.hip, f.knee];
        let result;
        try {
            f.p = foot;
            f.hip = h.hip;
            f.knee = knee;
            const plates = [];
            for (const j of list) {
                const q = projectLegArmor(w, p, old, env, j, maxMove, socket, receiver);
                if (!q.valid) return q;
                plates.push(q);
            }
            const fit = validateArticulatedPose(
                env,
                old.rows,
                plates.map((q) => q.row),
                { newRows: true },
            );
            result = fit.valid
                ? { valid: true, plates }
                : { valid: false, reason: 'armor-sweep', witness: fit.witness };
        } finally {
            [f.p, f.hip, f.knee] = saved;
        }
        return result;
    };
    for (let i = 0; i < p.rig.legs.length; i++) {
        const f = p.rig.legs[i];
        if (!f) continue;
        const j = p.ids.indexOf(f.id);
        if (j < 0) {
            diagnostic.reason = 'wrong-foot-id';
            return false;
        }
        const prior = old.rows.get(f.id),
            h = legHome(p, i),
            r = w.ownedPartRadius(p, f.id, j),
            desired = xyz(f.p),
            oldFoot = prior?.p ?? desired,
            oldKnee = old.links.get('hip:' + f.id)?.b;
        // Existing gait's nominal sole offset is not the physical rock radius.
        // At nonswing grounded stance, land the SAME endpoint on the shared actual
        // support plane. No invented traction: the validated sphere must contact.
        const touchdown = (q) => {
            const g = w.groundSupportAt(q.x, q.y, q.z - r + 0.03);
            return { ...q, z: g.z + r * H(1, floorSlope(w, g)) };
        };
        const wantsPlant = p.grounded && !f.swing;
        const locked = receiver?.id === f.id;
        const destinations = locked
            ? [receiver.p]
            : wantsPlant
              ? [touchdown(desired), touchdown(oldFoot), desired, oldFoot, mix(oldFoot, desired, 0.5), h.foot]
              : [desired, oldFoot, mix(oldFoot, desired, 0.5), h.foot];
        let accepted = null,
            hipFailure = null,
            armorRejected = 0;
        for (const target of destinations) {
            const max = 2 * L - 1 * k;
            let foot = coupledFoot(w, env, h.hip, target, r, max, prior, maxMove),
                recovery = null;
            if (!foot) {
                diagnostic.last = { id: f.id, reason: 'sole-reach', hip: h.hip, target };
                continue;
            }
            if (locked && dist(foot, receiver.p) > 1e-6) {
                diagnostic.last = { id: f.id, reason: 'receiver-displaced', target: receiver.p, foot };
                continue;
            }
            if (dist(foot, oldFoot) > maxMove + 0.001) {
                diagnostic.last = { id: f.id, reason: 'foot-budget', travel: dist(foot, oldFoot), maxMove };
                continue;
            }
            const sphere = validateArticulatedPose(env, old.rows, [{ id: f.id, p: foot, r }], { newRows: true });
            if (!sphere.valid) {
                recovery = locked
                    ? null
                    : recoverSweptFoot(w, env, h.hip, foot, r, max, prior, maxMove, old.rows, f.id, sphere);
                if (!recovery) {
                    diagnostic.last = { id: f.id, reason: 'foot-sphere', witness: sphere.witness };
                    continue;
                }
                foot = recovery.foot;
            }
            const preferred = twoBone(
                h.hip,
                foot,
                L,
                L,
                h.side,
                p.bodyX,
                p.bodyY,
                p.form === 1 ? (i < 2 ? -1 : 1) : 0,
                oldKnee,
            );
            if (!preferred) {
                diagnostic.last = { id: f.id, reason: 'kinematic-reach', hip: h.hip, foot };
                continue;
            }
            for (const knee of kneeChoices(h.hip, foot, L, preferred, oldKnee, preferred)) {
                if (!quadKneeAnatomy(p, h.hip, foot, knee)) continue;
                const links = [
                    { id: 'hip:' + f.id, a: h.hip, b: knee, r: 2 * k },
                    { id: 'foot:' + f.id, a: knee, b: foot, r: 2 * k },
                ];
                const witness = validateArticulatedLinks(env, old.links, links);
                if (!witness.valid) {
                    const hit = witness.witness;
                    diagnostic.last = { id: f.id, reason: 'link', witness: hit };
                    // A hip endpoint is a rigid anatomical root point. A foot/knee
                    // replacement cannot move it; retain the closest actual endpoint
                    // failure (not the last arbitrary knee candidate) for root projection.
                    if (!locked && hit?.id === 'hip:' + f.id && hit.along === 0 && old.links.has(hit.id)) {
                        const excess = hit.depth - Math.max(CONTACT_SKIN, hit.previous + 1e-6);
                        if (!hipFailure || excess < hipFailure.excess)
                            hipFailure = {
                                witness: hit,
                                radius: 2 * k,
                                i,
                                id: f.id,
                                excess,
                                oldHip: xyz(old.links.get(hit.id).a),
                            };
                    }
                    continue;
                }
                const armor = armorCandidate(f, h, knee, foot);
                if (!armor.valid) {
                    armorRejected++;
                    diagnostic.last = { id: f.id, reason: 'dependent-armor', armor };
                    continue;
                }
                accepted = { foot, knee, recovery, landing: xyz(f.swing?.to ?? desired), armor };
                break;
            }
            if (accepted) break;
        }
        // A stationary exact prior stance may be valid even when ordinary gait
        // proposes a different bare knee. Use the same real prior endpoints only
        // if the current actual hip still preserves BOTH exact bone lengths.
        if (
            !accepted &&
            !locked &&
            armorByFoot.has(f.id) &&
            prior &&
            oldKnee &&
            Math.abs(dist(h.hip, oldKnee) - L) < 1e-6 &&
            Math.abs(dist(oldKnee, oldFoot) - L) < 1e-6
        ) {
            const foot = xyz(oldFoot),
                knee = xyz(oldKnee),
                sphere = validateArticulatedPose(env, old.rows, [{ id: f.id, p: foot, r }], { newRows: true }),
                links = validateArticulatedLinks(env, old.links, [
                    { id: 'hip:' + f.id, a: h.hip, b: knee, r: 2 * k },
                    { id: 'foot:' + f.id, a: knee, b: foot, r: 2 * k },
                ]);
            if (sphere.valid && links.valid) {
                const armor = armorCandidate(f, h, knee, foot);
                if (armor.valid)
                    accepted = {
                        foot,
                        knee,
                        recovery: null,
                        landing: xyz(f.swing?.to ?? desired),
                        armor,
                        priorExact: true,
                    };
            }
        }
        if (!accepted) {
            diagnostic.reason = 'no-legal-foot';
            diagnostic.foot = f.id;
            if (hipFailure) diagnostic.hipFailure = hipFailure;
            return false;
        }
        if (accepted.armor?.plates.length) {
            if (armorRejected || accepted.priorExact) {
                diagnostic.armorRecoveries ??= [];
                diagnostic.armorRecoveries.push({
                    foot: f.id,
                    rejected: armorRejected,
                    priorExact: !!accepted.priorExact,
                    hip: xyz(h.hip),
                    knee: xyz(accepted.knee),
                    endpoint: xyz(accepted.foot),
                    plates: accepted.armor.plates.map((q) => ({ id: q.row.id, p: xyz(q.row.p), offset: q.offset })),
                });
            }
            diagnostic.armorCoords ??= new Map();
            diagnostic.armorOffsets ??= new Map();
            for (const q of accepted.armor.plates) {
                diagnostic.armorCoords.set(q.row.id, q.row.p);
                diagnostic.armorOffsets.set(q.row.id, q.offset);
            }
        }
        const moved = dist(f.p, accepted.foot) > 1e-5;
        f.p = accepted.foot;
        f.hip = h.hip;
        f.knee = accepted.knee;
        const ground = w.groundSupportAt(f.p.x, f.p.y, f.p.z - r + 0.03);
        const physicallyPlanted = Math.abs((f.p.z - ground.z) / H(1, floorSlope(w, ground)) - r) < 0.2;
        f.planted = !!(
            p.grounded &&
            physicallyPlanted &&
            (!f.swing || f.planted) &&
            (!moved || dist(oldFoot, f.p) <= Math.max(1.5, r * 0.35))
        );
        if (accepted.recovery) {
            // Commit the actual lifted endpoint and continue its real swing from
            // that endpoint toward the original planned landing next tick.
            f.planted = false;
            f.swing = { from: xyz(f.p), to: accepted.landing, t: 0 };
            f.attackFrom = null;
            diagnostic.sweptRecoveries ??= [];
            diagnostic.sweptRecoveries.push({
                id: f.id,
                path: accepted.recovery.path,
                witness: accepted.recovery.witness,
                foot: xyz(f.p),
                landing: accepted.landing,
            });
        } else if (moved) {
            f.swing = null;
            f.attackFrom = null;
        } // next ordinary gait step replans from actual, no invisible slide.
        contacts += +f.planted;
        span = Math.max(span, H(f.p.x - p.x, f.p.y - p.y));
    }
    p.rig.bodyZ = p.z;
    p.contactCount = contacts;
    p.rigSpan = span;
    const wanted = feetWanted(p),
        active = p.footIds ? countSupportIds(p.footIds) : Math.min(wanted, p.ids.length);
    p.supportCount = active;
    p.traction =
        clamp(contacts / Math.max(1, Math.min(wanted * 0.5, p.ids.length * 0.28)), 0, 1) *
        (active / Math.max(2, Math.min(wanted, p.ids.length - 1)));
    return true;
}
export function solveGalleryArticulation(w, a, old, requested, api) {
    if (
        !old ||
        a.air ||
        a.roll ||
        a.rollAngle ||
        old.ids.length !== a.ids.length ||
        old.ids.some((id, j) => id !== a.ids[j])
    )
        return null;
    const env = contactEnvironment(w, { memo: true, linkMemo: api.nativeLinkMemo === true }),
        { heartPose, coreRadius, socket, radius, scale, actorContact } = api,
        committedPrevious = old.fields;
    const inherited = inheritedTorsoRecovery(w, a, old, socket),
        previous = inherited.previous;
    const reasons = {};
    const deny = (k, witness = null) => {
        reasons[k] = (reasons[k] ?? 0) + 1;
        if (witness) reasons.last = witness;
        return null;
    };
    const yaw = DetMath.atan2(DetMath.sin(a.bodyYaw - previous.bodyYaw), DetMath.cos(a.bodyYaw - previous.bodyYaw));
    const dx = a.x - previous.x,
        dy = a.y - previous.y,
        dz = a.z - previous.z,
        B = Math.max(0.001, H(requested.x, requested.y) + 0.005);
    const pitch = terrainTilt(w, a, previous.galleryPitch || 0),
        pd = pitch - (previous.galleryPitch || 0);
    const scalePending = pendingArticulatedScale({ ...a, rig: previous.rig });
    const evaluateTrial = (px, py, t, rY, tilt, scaleFraction = 1) => {
        const p = {
            ...a,
            ...previous,
            rig: structuredClone(previous.rig),
            articulatedPending: previous.articulatedPending ? structuredClone(previous.articulatedPending) : undefined,
            articulatedSlots: previous.articulatedPending
                ? { ...previous.articulatedSlots }
                : previous.articulatedSlots,
            x: previous.x + px,
            y: previous.y + py,
            z: previous.z + dz * t,
            bodyYaw: previous.bodyYaw + yaw * rY,
            galleryPitch: (previous.galleryPitch || 0) + pd * tilt,
        };
        trialArticulatedScale(p, scaleFraction);
        if (
            H(px, py) > B ||
            p.x < 32 + radius(p) ||
            p.x > w.width - 32 - radius(p) ||
            p.y < 24 + radius(p) ||
            p.y > w.height - 24 - radius(p) ||
            (p.x < 1060 && Math.abs(p.y - 1200) + radius(p) > w.tunnel(p.x))
        )
            return null;
        p.bodyX = DetMath.cos(p.bodyYaw);
        p.bodyY = DetMath.sin(p.bodyYaw);
        const yawCorrection = DetMath.atan2(DetMath.sin(p.bodyYaw - a.bodyYaw), DetMath.cos(p.bodyYaw - a.bodyYaw));
        p.yaw = a.yaw + yawCorrection;
        p.faceX = DetMath.cos(p.yaw);
        p.faceY = DetMath.sin(p.yaw);
        const f = w.groundSupportAt(p.x, p.y, p.z + 0.03);
        if ((previous.grounded || a.grounded) && f.kind === 'ramp' && Math.abs(f.z - previous.z) <= 7.2) p.z = f.z;
        if (p.z < f.z - 0.015) return null;
        p.groundZ = f.z;
        p.groundId = f.id;
        p.grounded = +(Math.abs(p.z - f.z) < 0.015 && a.vz <= 0);
        // Respect the existing center occupancy contract while evaluating a pure
        // trial: do not call mutating world.constrain (charge/break callbacks).
        const rad = radius(p),
            rootDepth = (q, v, size, height) => (q.z < height ? Math.max(0, size + rad - H(q.x - v.x, q.y - v.y)) : 0);
        for (const v of w.veins)
            if (v.state && rootDepth(p, v, v.size, v.height) > rootDepth(previous, v, v.size, v.height) + 1e-5)
                return deny('root-vein', { id: v.id });
        for (const v of w.barriers)
            if (
                !v.broken &&
                rootDepth(p, v, v.r, v.r * (v.kind ? 0.52 : 0.68) + 5) >
                    rootDepth(previous, v, v.r, v.r * (v.kind ? 0.52 : 0.68) + 5) + 1e-5
            )
                return deny('root-barrier', { id: v.id });
        const c = { id: 'core', p: heartPose(p), r: coreRadius(p) },
            core = validateArticulatedPose(env, old.rows, [c]);
        if (!core.valid) {
            deny('core', core.witness);
            return { failed: core.witness };
        }
        const coreActor = sweepActorPart(actorContact, -1, old.rows.get('core').p, c.p, c.r);
        if (coreActor) {
            deny('actor-core', coreActor);
            return { actorContactFailure: coreActor };
        }
        updateRig(w, p, px, py, false, true);
        const maxMove = Math.max(timeTravel(16), H(px, py) + timeTravel(9));
        const legs = {};
        if (!solveLegs(w, p, old, env, maxMove, scale, legs, null, socket)) {
            deny('legs', legs);
            return legs.hipFailure ? { hipFailure: { ...legs.hipFailure, args: [px, py, t, rY, tilt] } } : null;
        }
        if (p.rig?.kitReachRejected) {
            delete p.rig.kitReachRejected;
            p.rig.blocked = false;
        }
        const rows = [c],
            coords = new Map(),
            offsets = new Map();
        for (let j = 0; j < p.ids.length; j++) {
            const id = p.ids[j],
                r = w.rocks[id],
                nominal = socket(p, j, rockSpecial(w, r)),
                prior = old.rows.get(id);
            let rad = w.ownedPartRadius(p, id, j);
            let q = xyz(nominal);
            const limb = p.footIds?.includes(id);
            if (p.articulatedPending?.[id]) {
                const reform = reflowRetainedMaterial(w, p, old, env, j, maxMove, socket);
                if (!reform) return deny('retained-material-contact', { id });
                q = reform.q;
                rad = reform.rad;
                offsets.set(id, reform.offset);
                rows.push({ id, p: q, r: rad });
                coords.set(id, q);
                continue;
            }
            if (hasRockOffset(w, r) && !limb) addRockOffset(w, r, q, timeRetain(0.68));
            if (!limb && legs.armorCoords?.has(id)) {
                q = xyz(legs.armorCoords.get(id));
                offsets.set(id, legs.armorOffsets.get(id));
            } else if (!limb) {
                // A retained body plate can settle locally around its SAME anatomical
                // socket, not stay pinned while its parent moves away. Limit this
                // correction to less than its own physical radius and keep the actual
                // resulting offset as authoritative reflow for the next tick.
                const oldOffset = rockOffsetMagnitude(w, r);
                const bound = Math.max(rad * 0.6, oldOffset * timeRetain(0.98));
                q = fixSphere(env, q, rad, prior, maxMove);
                if (dist(q, nominal) > bound + 0.001) {
                    const error = { id, dist: dist(q, nominal), bound };
                    deny('body-local-bond', error);
                    return {
                        bodyFailure: {
                            kind: 'bond',
                            ...error,
                            nominal: xyz(nominal),
                            projected: xyz(q),
                            prior: prior?.p ? xyz(prior.p) : null,
                            radius: rad,
                            oldOffset,
                            args: [px, py, t, rY, tilt],
                        },
                    };
                }
                offsets.set(id, { x: q.x - nominal.x, y: q.y - nominal.y, z: q.z - nominal.z });
            }
            if (prior && dist(q, prior.p) > maxMove + 0.001)
                return deny('part-budget', { id, d: dist(q, prior.p), maxMove });
            rows.push({ id, p: q, r: rad });
            coords.set(id, q);
        }
        const shape = validateArticulatedPose(env, old.rows, rows);
        if (!shape.valid) {
            deny('body', shape.witness);
            const hit = shape.witness,
                j = p.ids.indexOf(hit?.id);
            if (j >= 0 && !p.footIds?.includes(hit.id)) {
                const r = w.rocks[hit.id],
                    prior = old.rows.get(hit.id),
                    rad = w.ownedPartRadius(p, hit.id, j),
                    nominal = socket(p, j, rockSpecial(w, r)),
                    oldOffset = rockOffsetMagnitude(w, r);
                return {
                    bodyFailure: {
                        kind: 'sweep',
                        id: hit.id,
                        witness: hit,
                        nominal: xyz(nominal),
                        projected: xyz(coords.get(hit.id)),
                        prior: prior?.p ? xyz(prior.p) : null,
                        radius: rad,
                        oldOffset,
                        bound: Math.max(rad * 0.6, oldOffset * timeRetain(0.98)),
                        args: [px, py, t, rY, tilt],
                    },
                };
            }
            return null;
        }
        if (actorContact)
            for (const q of rows) {
                if (q.id === 'core') continue;
                const prior = old.rows.get(q.id);
                if (!prior) continue;
                const hit = sweepActorPart(actorContact, q.id, prior.p, q.p, q.r);
                if (hit) {
                    deny('actor-body', { id: q.id, ...hit });
                    return { actorContactFailure: hit };
                }
            }
        if (legs.armorRecoveries?.length) {
            reasons.armorRecovery = legs.armorRecoveries.length;
            reasons.armorWitness = legs.armorRecoveries;
        }
        if (legs.sweptRecoveries?.length) {
            reasons.sweptRecovery = legs.sweptRecoveries.length;
            reasons.sweptWitness = legs.sweptRecoveries;
        }
        if (scalePending)
            reasons.scaleTransition = {
                old: articulatedGeometryScale({ ...a, rig: previous.rig }),
                actual: articulatedGeometryScale(p),
                fraction: scaleFraction,
            };
        if (p.articulatedPending && !Object.keys(p.articulatedPending).length) delete p.articulatedPending;
        if (inherited.ids.length) reasons.inheritedTorsoRecovery = inherited.ids.slice();
        return { p, coords, offsets, reasons };
    };
    // One synchronous pure solver invocation: repeated identical rejected trial
    // arguments cannot alter the old pose, world geometry, or gait input.
    // Replay its original diagnostic delta rather than altering the trace.
    const failedTrials = [];
    // An unchanged native pose can be requested by different raw interpolation
    // fractions (e.g. tilt .5 vs 0 on a flat zero-pitch transition). The pure
    // evaluator reads the effective root Z/yaw/pitch, exact xy motion and actual
    // pending scale fraction, not the fractions themselves. Keep raw args only
    // for the returned diagnostic failure/projection request. Never merge
    // approximate poses or expand this reuse to custom mutable callbacks.
    const nativeEffective = w.canMemoInsertionGeometry?.() === true && w.canMemoFlatRig?.() === true;
    const effectiveKey = (args) => {
        const [px, py, t, rY, tilt, fraction = 1] = args;
        return [
            px,
            py,
            previous.z + dz * t,
            previous.bodyYaw + yaw * rY,
            (previous.galleryPitch || 0) + pd * tilt,
            scalePending ? fraction : null,
        ];
    };
    const same = (a, b) => a?.length === b.length && b.every((v, i) => Object.is(v, a[i]));
    const trial = (...args) => {
        const effective = nativeEffective ? effectiveKey(args) : null;
        const cached = failedTrials.find((q) => same(q.args, args) || (effective && same(q.effective, effective)));
        if (cached) {
            for (const [k, n] of cached.counts) reasons[k] = (reasons[k] ?? 0) + n;
            if (cached.lastChanged) reasons.last = cached.last;
            const r = cached.result;
            if (!same(cached.args, args)) {
                // A later hip/body tangent attempt intentionally consumes its OWN
                // raw interpolation fractions. Reuse the identical physical failure
                // but replay the current request metadata, not the cached raw args.
                if (r?.hipFailure) return { ...r, hipFailure: { ...r.hipFailure, args: args.slice(0, 5) } };
                if (r?.bodyFailure) return { ...r, bodyFailure: { ...r.bodyFailure, args: args.slice(0, 5) } };
            }
            return r;
        }
        const before = { ...reasons },
            result = evaluateTrial(...args);
        if (!result?.p) {
            const counts = Object.entries(reasons)
                .filter(([k, v]) => typeof v === 'number' && v !== (before[k] ?? 0))
                .map(([k, v]) => [k, v - (before[k] ?? 0)]);
            failedTrials.push({
                args,
                effective,
                counts,
                lastChanged: before.last !== reasons.last,
                last: reasons.last,
                result,
            });
        }
        return result;
    };
    const l = H(dx, dy),
        ratio = l > B ? B / l : 1,
        x = dx * ratio,
        y = dy * ratio,
        rawLength = H(requested.x, requested.y);
    let first = trial(x, y, 1, 1, 1);
    // Existing legacy stance can shrink the integrated actual input almost to
    // zero before the new physical solver. A pure raw requested step still
    // must pass exact root occupancy, core, every foot and bone constraints.
    const wantsRaw = rawLength > 0.2 && l < rawLength * 0.45;
    if (first?.p && !wantsRaw) return first;
    let raw = null;
    if (wantsRaw) {
        raw = trial(requested.x, requested.y, 1, 1, 1);
        if (raw?.p) return raw;
    }
    const witness = raw?.failed ?? first?.failed,
        bodyWitness = raw?.actorContactFailure ?? first?.actorContactFailure,
        normal = bodyWitness
            ? { x: bodyWitness.nx, y: bodyWitness.ny, z: 0 }
            : witness
              ? contactNormal(env, witness, coreRadius(a))
              : null;
    const desiredX = wantsRaw ? requested.x : x,
        desiredY = wantsRaw ? requested.y : y;
    const cap = (u, v) => {
        const l = H(u, v);
        return l > B ? [(u * B) / l, (v * B) / l] : [u, v];
    };
    let tx = desiredX,
        ty = desiredY;
    if (normal) {
        const toward = Math.min(0, tx * normal.x + ty * normal.y);
        tx -= toward * normal.x;
        ty -= toward * normal.y;
    }
    // Core contact belongs to the rigid anatomical root transform. A yaw/pitch
    // change can move this forward-offset core much farther than root motion.
    // Project the actual proposed core movement (including orientation) onto
    // its physical contact tangent, then recover the corresponding bounded
    // root step. This allows an actual pivot without shrinking the core.
    const turns = [];
    if (normal) {
        const oldCore = old.rows.get('core').p;
        for (const turn of [1, 0.5, 0.25, 0])
            for (const tilt of [1, 0.5, 0]) {
                const q = {
                    ...a,
                    x: previous.x + desiredX,
                    y: previous.y + desiredY,
                    z: previous.z + dz,
                    bodyYaw: previous.bodyYaw + yaw * turn,
                    galleryPitch: (previous.galleryPitch || 0) + pd * tilt,
                };
                q.bodyX = DetMath.cos(q.bodyYaw);
                q.bodyY = DetMath.sin(q.bodyYaw);
                const c = heartPose(q),
                    mx = c.x - oldCore.x,
                    my = c.y - oldCore.y,
                    mz = c.z - oldCore.z;
                const inward = Math.min(0, mx * normal.x + my * normal.y + mz * normal.z);
                const [u, v] = cap(desiredX - inward * normal.x, desiredY - inward * normal.y);
                turns.push([u, v, 1, turn, tilt]);
            }
    }
    // Fixed finite choices preserve actual user direction and ordinary
    // orientation progress before considering a true stationary stance.
    const [cx, cy] = cap(tx, ty);
    // Preserve every already-legal nonzero legacy step before trying a new
    // contact-directed alternative. A legal zero stance is not movement.
    const failures = [raw?.hipFailure, first?.hipFailure].filter(Boolean),
        bodyFailures = [raw?.bodyFailure, first?.bodyFailure].filter(Boolean);
    let legacyZero = null;
    for (const [u, v, t, turn, tilt] of [
        ...turns,
        [cx, cy, 1, 0, 1],
        [desiredX, desiredY, 1, 0, 1],
        [desiredX * 0.5, desiredY * 0.5, 0.5, 1, 1],
        [desiredX * 0.5, desiredY * 0.5, 0.5, 0, 1],
        [desiredX * 0.25, desiredY * 0.25, 0.25, 0, 1],
    ]) {
        const q = trial(u, v, t, turn, tilt);
        if (q?.p) {
            if (H(q.p.x - previous.x, q.p.y - previous.y) > 1e-8) return q;
            legacyZero = q;
            break;
        }
        if (q?.hipFailure) failures.push(q.hipFailure);
        if (q?.bodyFailure) bodyFailures.push(q.bodyFailure);
    }
    // Only actual failed hip endpoint contact warrants this fallback. Use the
    // failed trial's real finite link radius and exact surface normal, not the
    // core radius, then project the proposed anatomical hip's movement. Keep
    // positive user-direction progress and original root budget; all actual
    // shapes and swept trajectories still pass the existing full evaluator.
    if (rawLength > 0.001 && failures.length) {
        const chosen = new Map();
        for (const q of failures) {
            const key = q.id + '/' + q.witness.surface;
            if (!chosen.has(key) || q.excess < chosen.get(key).excess) chosen.set(key, q);
        }
        for (const failure of chosen.values()) {
            const n = contactNormal(env, failure.witness, failure.radius);
            if (!n) continue;
            const nXY = n.x * n.x + n.y * n.y;
            if (nXY < 1e-8) continue;
            // Full requested step first, then the actual smallest failed endpoint
            // trial. The orientation alternatives use only the original desired
            // yaw/pitch, never an uncommanded turn.
            const attempts = [[desiredX, desiredY, 1, 1, 1], failure.args];
            for (const [px, py, t, rY, tilt] of attempts)
                for (const buffer of [0, Math.min(0.03, B * 0.05)]) {
                    const q = {
                        ...a,
                        x: previous.x + px,
                        y: previous.y + py,
                        z: previous.z + dz * t,
                        bodyYaw: previous.bodyYaw + yaw * rY,
                        galleryPitch: (previous.galleryPitch || 0) + pd * tilt,
                    };
                    q.bodyX = DetMath.cos(q.bodyYaw);
                    q.bodyY = DetMath.sin(q.bodyYaw);
                    const f = w.groundSupportAt(q.x, q.y, q.z + 0.03);
                    if ((previous.grounded || a.grounded) && f.kind === 'ramp' && Math.abs(f.z - previous.z) <= 7.2)
                        q.z = f.z;
                    const hip = legHome(q, failure.i).hip,
                        oldHip = failure.oldHip;
                    const inward = (hip.x - oldHip.x) * n.x + (hip.y - oldHip.y) * n.y + (hip.z - oldHip.z) * n.z;
                    const correction = (Math.max(0, -inward) + buffer) / nXY;
                    const [u, v] = cap(px + correction * n.x, py + correction * n.y);
                    if (H(u, v) < 1e-8 || u * requested.x + v * requested.y < 0) continue;
                    const projected = trial(u, v, t, rY, tilt);
                    if (projected?.p && H(projected.p.x - previous.x, projected.p.y - previous.y) > 1e-8) {
                        reasons.hipTangent = {
                            id: failure.id,
                            witness: failure.witness,
                            normal: n,
                            oldHip,
                            proposedHip: hip,
                            step: { x: u, y: v },
                            budget: B,
                            dot: u * requested.x + v * requested.y,
                        };
                        return projected;
                    }
                }
        }
    }
    // The same local pitch progression cannot be required when an actual body
    // sphere/bond proves that increment is infeasible. Translation with the
    // previous safe pitch is a legal ordinary stance, not an invisible clamp:
    // the next tick still requests terrainTilt and accepts it whenever clear.
    // This only runs after all original nonzero alternatives and hip recovery.
    if (rawLength > 0.001 && bodyFailures.length) {
        const failure = bodyFailures[0],
            attempts = [
                [desiredX, desiredY, 1],
                [requested.x, requested.y, 1],
            ];
        for (const q of bodyFailures) {
            const [u, v, t] = q.args;
            if (H(u, v) > 1e-8 && !attempts.some((x) => x[0] === u && x[1] === v && x[2] === t))
                attempts.push([u, v, t]);
        }
        for (const [u0, v0, t] of attempts) {
            const [u, v] = cap(u0, v0);
            if (H(u, v) < 1e-8 || u * requested.x + v * requested.y < 0) continue;
            for (const tilt of [0.5, 0.25, 0])
                for (const turn of [1, 0]) {
                    const q = trial(u, v, t, turn, tilt);
                    if (q?.p && H(q.p.x - previous.x, q.p.y - previous.y) > 1e-8) {
                        reasons.bodyPitchRecovery = {
                            failure,
                            step: { x: u, y: v },
                            budget: B,
                            dot: u * requested.x + v * requested.y,
                            oldPitch: previous.galleryPitch || 0,
                            desiredPitch: pitch,
                            actualPitch: q.p.galleryPitch || 0,
                            yawFraction: turn,
                            tiltFraction: tilt,
                        };
                        return q;
                    }
                }
        }
    }
    // A proposed inward core pose can carry a different cylinder normal
    // from the actual already-contacting core. Once ordinary nonzero trials
    // have failed, project the real requested root step onto the existing
    // contact tangent, hold the old orientation and validate the whole rig.
    // A purely inward command has no tangent and stays blocked.
    if (witness) {
        const oldCore = old.rows.get('core'),
            n0 = oldCore ? contactNormal(env, { ...witness, p: oldCore.p }, oldCore.r) : null;
        const n2 = n0 ? n0.x * n0.x + n0.y * n0.y : 0;
        if (n2 > 1e-8) {
            const inward = requested.x * n0.x + requested.y * n0.y;
            if (inward < 0) {
                const [u0, v0] = cap(requested.x - (inward * n0.x) / n2, requested.y - (inward * n0.y) / n2);
                for (const f of [1, 0.5, 0.25]) {
                    const u = u0 * f,
                        v = v0 * f,
                        dot = u * requested.x + v * requested.y;
                    if (H(u, v) < 1e-8 || dot <= 0) continue;
                    const q = trial(u, v, f, 0, 0);
                    if (q?.p && H(q.p.x - previous.x, q.p.y - previous.y) > 1e-8) {
                        reasons.oldCoreTangent = {
                            surface: witness.surface,
                            prior: oldCore.p,
                            normal: n0,
                            requested: { ...requested },
                            step: { x: u, y: v },
                            dot,
                            budget: B,
                        };
                        return q;
                    }
                }
            }
        }
    }
    if (legacyZero) return legacyZero;
    for (const args of [
        [0, 0, 0, 0, 1],
        [0, 0, 0, 0, 0],
    ]) {
        const q = trial(...args);
        if (q?.p) return q;
    }
    if (first?.p) return first;
    // Full target shrink was infeasible at every ordinary pose. Try bounded
    // partial real shape shrink (or a legal prior scale stance) using exactly
    // the same full physical candidate evaluator. Next tick reattempts full.
    if (scalePending) {
        for (const fraction of [0.5, 0.25, 0])
            for (const [u, v, t, turn, tilt] of [
                [desiredX, desiredY, 1, 1, 1],
                [desiredX, desiredY, 1, 0, 0],
                [desiredX * 0.5, desiredY * 0.5, 0.5, 0, 0],
                [0, 0, 0, 0, 0],
            ]) {
                if (u * requested.x + v * requested.y < 0) continue;
                const q = trial(u, v, t, turn, tilt, fraction);
                if (q?.p) return q;
            }
    }
    // Existing illegal starts are not claimed resolved. Hold exact prior rig and
    // actual retained positions as one transaction rather than detach a foot.
    return {
        held: true,
        reasons,
        p: { ...a, ...committedPrevious, rig: structuredClone(committedPrevious.rig) },
        coords: new Map([...old.rows].filter(([id]) => id !== 'core').map(([id, row]) => [id, row.p])),
    };
}
export function commitGalleryArticulation(a, q, old) {
    const x = a.x,
        y = a.y,
        z = a.z,
        vx = a.vx,
        vy = a.vy,
        vz = a.vz;
    for (const k of FIELDS) a[k] = q.p[k];
    a.vx = Math.abs(x - a.x) < 1e-7 ? vx : (a.x - old.fields.x) / DT;
    a.vy = Math.abs(y - a.y) < 1e-7 ? vy : (a.y - old.fields.y) / DT;
    a.vz = a.grounded ? 0 : Math.abs(z - a.z) < 1e-7 ? vz : (a.z - old.fields.z) / DT;
    if (q.held) a.vx = a.vy = a.vz = 0;
}

export function recomputeGalleryPlant(w, a, radius) {
    if (!articulatedGrowthZone(w, a, radius)) return;
    let contacts = 0,
        span = 0;
    for (let j = 0; j < a.ids.length; j++) {
        const id = a.ids[j],
            r = w.rocks[id],
            li = a.footIds?.indexOf(id) ?? -1,
            f = li >= 0 ? a.rig?.legs?.[li] : null;
        if (!f || f.id !== id) {
            if (rockLimb(w, r) >= 0) setRockPlanted(w, r, 0);
            continue;
        }
        const point = rockPoint(w, r),
            rad = w.ownedPartRadius(a, id, j),
            g = w.groundSupportAt(point.x, point.y, point.z - rad + 0.03),
            gap = (point.z - g.z) / H(1, floorSlope(w, g)) - rad;
        const valid = !!(
            f.planted &&
            !f.swing &&
            a.grounded &&
            !a.air &&
            !a.roll &&
            !a.rollAngle &&
            dist(f.p, point) <= 1e-6 &&
            Math.abs(gap) <= 0.2
        );
        f.planted = valid;
        setRockPlanted(w, r, +valid);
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
// Pure authorization at the actual ordered contact, before owner or repair
// changes. A new receiver's center is exactly the hit; retained physical
// IDs and joints depend on the same prospective mass and role.
// One prospective topology/scale constructor for physical receiving and
// final paid whole-pose authorization. The preview cannot mutate owner state.
function prospectiveArticulatedState(w, a, r, materialMass) {
    const p = {
        ...a,
        ids: [...a.ids, r.id],
        mass: a.mass + materialMass(rockKind(w, r)),
        footIds: a.footIds?.slice(),
        rig: structuredClone(a.rig),
        relicSlot: rockSpecial(w, r) ? a.ids.length : a.relicSlot,
        supportKey: null,
        clearCount: -1,
    };
    trialArticulatedScale(p, 1);
    assignFootTopology(p, r.id, rockSpecial(w, r), w.rocks, w.rockMotion);
    return p;
}
export const ARTICULATED_RECEIVER_ARRIVAL = 0.1;
export function articulatedReceivingTarget(w, a, r, api, env = null) {
    const { socket, radius, materialMass } = api;
    if (!articulatedGrowthZone(w, a, radius) || a.air || a.roll || a.rollAngle || a.recover) return null;
    const p = prospectiveArticulatedState(w, a, r, materialMass),
        index = p.ids.length - 1,
        nominal = socket(p, index, rockSpecial(w, r)),
        rad = w.ownedPartRadius(p, r.id, index),
        li = p.footIds?.indexOf(r.id) ?? -1,
        k = articulatedGeometryScale(p),
        pad = H(ARTICULATED_RECEIVER_ARRIVAL, ARTICULATED_RECEIVER_ARRIVAL) + 0.03,
        clearR = rad + pad;
    env ??= contactEnvironment(w);
    let target;
    if (li >= 0 && !rockSpecial(w, r)) {
        const h = legHome(p, li),
            L = legLength(p),
            max = 2 * L - k - pad;
        target = coupledFoot(w, env, h.hip, nominal, clearR, max, null, Infinity);
        if (!target || dist(target, nominal) > rad || dist(h.hip, target) > max + 0.00001) return null;
        const preferred = twoBone(h.hip, target, L, L, h.side, p.bodyX, p.bodyY, p.form === 1 ? (li < 2 ? -1 : 1) : 0);
        if (
            !preferred ||
            !kneeChoices(h.hip, target, L, preferred, null, preferred).some(
                (knee) =>
                    quadKneeAnatomy(p, h.hip, target, knee) &&
                    validateArticulatedLinks(env, new Map(), [
                        { id: 'hip:' + r.id, a: h.hip, b: knee, r: 2 * k },
                        { id: 'foot:' + r.id, a: knee, b: target, r: 2 * k },
                    ]).valid,
            )
        )
            return null;
    } else {
        target = fixSphere(env, nominal, clearR, null, Infinity);
        if (dist(target, nominal) > rad * 0.6 - pad) return null;
    }
    if ([...sphereSurfaceDepths(env, target, clearR).values()].some((d) => d > 0.031)) return null;
    return {
        ...target,
        articulatedReceiver: true,
        role: li >= 0 ? 'foot' : 'body',
        nominal: xyz(nominal),
        radius: rad,
    };
}
export function planGalleryAttachment(w, a, r, hit, api) {
    const { heartPose, coreRadius, socket, radius, scale, materialMass, priorTickPose } = api;
    if (!articulatedGrowthZone(w, a, radius) || a.air || a.roll || a.rollAngle || a.recover) return null;
    const deny = (reason, witness = null) => {
        if (w.qaGalleryGrowth)
            w.qaGalleryGrowth.push({ tick: w.t, serial: r.serial, reason, witness, n: a.ids.length });
        return null;
    };
    const old = captureGalleryPose(w, a, heartPose, coreRadius, scale),
        env = contactEnvironment(w, { memo: true }),
        p = prospectiveArticulatedState(w, a, r, materialMass);
    // A paid acquisition commits the actual target geometry only if its
    // prospective receiver and every retained shape fit that geometry.
    const index = p.ids.length - 1,
        receiver = { id: r.id, p: xyz(hit), r: w.ownedPartRadius(p, r.id, index) };
    for (const [surface, depth] of sphereSurfaceDepths(env, receiver.p, receiver.r))
        if (depth > 0.12) return deny('new-receiver-sphere', { surface, depth, p: receiver.p });
    // New center already passed strict no-inherited-overlap check above; use
    // its actual hit as the locked endpoint during same-ID link validation.
    old.rows.set(r.id, receiver);
    const core = { id: 'core', p: heartPose(p), r: coreRadius(p) },
        coreFit = validateArticulatedPose(env, old.rows, [core]);
    if (!coreFit.valid) return deny('growth-core', coreFit.witness);
    p.rig ??= { legs: [], segments: [], phase: 0, group: 0, blocked: false, bodyZ: p.z };
    p.rig.legs ??= [];
    const wanted = feetWanted(p);
    for (let i = 0; i < wanted; i++) {
        const id = p.footIds?.[i] ?? -1;
        if (id < 0) {
            p.rig.legs[i] = null;
            continue;
        }
        if (p.rig.legs[i]?.id !== id) {
            const prior = old.rows.get(id);
            if (!prior) return deny('missing-real-foot', { id });
            p.rig.legs[i] = { id, p: xyz(prior.p), planted: false, swing: null };
        }
    }
    p.rig.legs.length = wanted;
    const legs = {};
    if (!solveLegs(w, p, old, env, timeTravel(16), scale, legs, receiver, socket)) return deny('growth-legs', legs);
    const rows = [core],
        coords = new Map(),
        offsets = new Map();
    for (let j = 0; j < p.ids.length; j++) {
        const id = p.ids[j],
            rock = w.rocks[id],
            prior = old.rows.get(id),
            nominal = socket(p, j, rockSpecial(w, rock)),
            rad = w.ownedPartRadius(p, id, j),
            limb = p.footIds?.includes(id);
        let q = xyz(nominal);
        if (id === r.id) {
            if (limb && dist(q, receiver.p) > 1e-6) return deny('new-foot-not-hit', { q, hit: receiver.p });
            q = xyz(receiver.p);
            if (!limb && dist(q, nominal) > rad * 0.6 + 0.001) return deny('new-local-bond', { q, nominal, rad });
        } else if (!limb && legs.armorCoords?.has(id)) {
            q = xyz(legs.armorCoords.get(id));
        } else if (!limb) {
            const oldOffset = rockOffsetMagnitude(w, rock),
                bound = Math.max(rad * 0.6, oldOffset * timeRetain(0.98));
            q = xyz(prior.p);
            if (dist(q, nominal) > bound) q = mix(nominal, q, bound / dist(q, nominal));
            q = fixSphere(env, q, rad, prior, timeTravel(16));
            if (dist(q, nominal) > bound + 0.001) return deny('retained-local-bond', { id, q, nominal, bound });
        }
        if (dist(q, prior.p) > timeTravel(16) + 0.001) return deny('retained-budget', { id, q, prior: prior.p });
        if (!limb) offsets.set(id, { x: q.x - nominal.x, y: q.y - nominal.y, z: q.z - nominal.z });
        coords.set(id, q);
        rows.push({ id, p: q, r: rad });
    }
    const shape = validateArticulatedPose(env, old.rows, rows, { newRows: true });
    if (!shape.valid) return deny('growth-body', shape.witness);
    // The ordered collision timeline and renderer interpolate retained IDs
    // from their actual previous-tick centers to the final committed pose.
    // A legal post-locomotion growth segment alone cannot authorize a chord
    // that crosses a finite surface earlier in that same tick.
    if (priorTickPose) {
        const retainedRows = rows.filter((q) => priorTickPose.rows.has(q.id)),
            whole = validateArticulatedPose(env, priorTickPose.rows, retainedRows);
        if (!whole.valid) return deny('growth-full-tick-sphere', whole.witness);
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
        if (!linkFit.valid) return deny('growth-full-tick-link', linkFit.witness);
    }
    const retained = Array.from(a.ids, (id) => {
        const q = w.rocks[id];
        return { id, serial: q.serial, generation: q.generation, x: rockX(w, q), y: rockY(w, q), z: rockZ(w, q) };
    });
    const plan = {
        ids: idSlice(a.ids),
        actor: a.id,
        serial: r.serial,
        generation: r.generation,
        rock: r.id,
        repair: a.repair,
        root: [a.x, a.y, a.z, a.bodyYaw, a.galleryPitch ?? 0],
        footIds: a.footIds?.slice() ?? [],
        retained,
        hit: xyz(hit),
        p,
        coords,
        offsets,
    };
    if (w.qaGalleryGrowth)
        w.qaGalleryGrowth.push({
            tick: w.t,
            serial: r.serial,
            n: a.ids.length,
            accepted: true,
            peak: shape.peak,
            hit: plan.hit,
        });
    return plan;
}
export function validGalleryAttachmentPlan(w, a, r, plan) {
    if (
        !(
            plan &&
            plan.actor === a.id &&
            plan.rock === r.id &&
            plan.serial === r.serial &&
            plan.generation === r.generation &&
            plan.repair === a.repair &&
            plan.ids.length === a.ids.length &&
            plan.ids.every((id, i) => id === a.ids[i])
        )
    )
        return false;
    if (!plan.root.every((v, i) => v === [a.x, a.y, a.z, a.bodyYaw, a.galleryPitch ?? 0][i])) return false;
    if (plan.footIds.length !== (a.footIds?.length ?? 0) || !plan.footIds.every((id, i) => id === a.footIds[i]))
        return false;
    if (
        !plan.retained.every((old) => {
            const q = w.rocks[old.id];
            return (
                rockOwner(w, q) === a.id &&
                q.serial === old.serial &&
                q.generation === old.generation &&
                rockX(w, q) === old.x &&
                rockY(w, q) === old.y &&
                rockZ(w, q) === old.z
            );
        })
    )
        return false;
    return (
        plan.coords.size === a.ids.length + 1 &&
        [...a.ids, r.id].every((id) => {
            const q = plan.coords.get(id);
            return q && [q.x, q.y, q.z].every(Number.isFinite);
        })
    );
}
