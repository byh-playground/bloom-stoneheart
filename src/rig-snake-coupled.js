import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockOwner, rockPoint, rockGeometry } from './rock-motion-columns.js';
import { shellJointRows } from './snake-shell-joint.js';
import { solveSnakeContact, physicalSnakeContact } from './snake-contact-solver.js';

const hypot = DetMath.hypot,
    clamp = (x, l, h) => Math.max(l, Math.min(h, x));

// Sole coupled-contact admission and atomic commit/rollback. Uses the real
// retained centers and existing solver/callback identities supplied by the
// caller. No ownership, time, collision policy or fallback order changes.
export function updateCoupledSnakeContact(
    w,
    a,
    g,
    old,
    n,
    baseX,
    baseY,
    previousBodyZ,
    previousSpacing,
    previousContactScale,
    spacing,
    contactScale,
    distance,
    floor,
    rigSocket,
    snakeWrapRole,
) {
    // One continuous root/primary physical system replaces local trial/rollback.
    // The real retained centers, not proposed sockets, seed each accepted tick.
    const physicalOld = old.map((p, i) => {
        const r = w.rocks[a.ids[i]];
        return rockOwner(w, r) === a.id ? rockPoint(w, r) : p;
    });
    const shells = shellJointRows(w, a, contactScale / previousContactScale, rigSocket, snakeWrapRole);
    const opts = {
        old: physicalOld,
        baseX,
        baseY,
        previousBodyZ,
        previousSpacing,
        previousContactScale,
        spacing,
        contactScale,
        shells,
        authoredDry: !!(g.authoredPhysical && !a.faultMotion && floor?.kind === 'bank'),
        authoredRootRadius: g.authoredPhysical ? w.ownedBodyRadius(a) : 0,
    };
    const accepted = (q) =>
        q.error <= 0.12 &&
        (q.penetration <= 0.12 || (q.newDepth <= 0.025 && q.afterSum < q.beforeSum - 0.001)) &&
        q.z >= q.groundZ - 0.02 &&
        (!shells.length ||
            q.shellBond <= 0.12 ||
            (q.shellBondNewDepth <= 0.001 && q.shellBondAfter < q.shellBondBefore - 0.001));
    let q = solveSnakeContact(w, a, opts);
    // Actual final carry validation may promote only newly blocked shells.
    if (shells.length && !accepted(q) && q.shellBlockedIds?.length) {
        opts.forceShells = q.shellBlockedIds;
        q = solveSnakeContact(w, a, opts);
    }
    // Try bounded actual input alternatives only after a rejected coupled pose.
    if (shells.length && !accepted(q)) {
        for (const f of [0.5, 0]) {
            const proxy = {
                ...a,
                x: baseX + (a.x - baseX) * f,
                y: baseY + (a.y - baseY) * f,
                z: previousBodyZ + (a.z - previousBodyZ) * f,
            };
            const same =
                w.canMemoInsertionGeometry?.() === true &&
                w.canMemoFlatRig?.() === true &&
                Object.is(proxy.x, a.x) &&
                Object.is(proxy.y, a.y) &&
                Object.is(proxy.z, a.z);
            const trial = same ? q : solveSnakeContact(w, proxy, opts);
            if (accepted(trial)) {
                q = trial;
                break;
            }
        }
    }
    if (shells.length)
        g.shellTransaction = accepted(q) ? q.shellParts : Object.fromEntries(shells.map((s) => [s.id, s.old]));
    else if (Object.hasOwn(g, 'shellTransaction')) delete g.shellTransaction;
    g.physicsResidual = {
        link: q.error,
        penetration: q.penetration,
        newDepth: q.newDepth,
        ...(shells.length ? { shellBond: q.shellBond, activeShells: q.activeShells } : {}),
    };
    const validContact = accepted(q);
    if (validContact) {
        Object.assign(a, {
            x: q.x,
            y: q.y,
            z: q.z,
            vx: q.vx,
            vy: q.vy,
            vz: q.vz,
            groundZ: q.groundZ,
            groundId: q.groundId,
            grounded: q.grounded,
        });
        Object.assign(g, {
            segments: q.parts,
            spacing,
            contactScale,
            bodyZ: q.z,
            pointVelocity: q.pointVelocity,
            physicalContact: true,
            heightAware: true,
            blocked: false,
            trail: [{ x: q.x, y: q.y }, ...q.parts.map((p) => ({ x: p.x, y: p.y }))],
        });
        g.validContacts = q.parts.map((p, i) => {
            const r = w.rocks[a.ids[i]],
                rad = w.ownedPartRadius(a, r.id, i),
                f = w.groundSupportAt(p.x, p.y, p.z - rad + 0.03);
            return physicalSnakeContact(w, a, { ...rockGeometry(w, r), x: p.x, y: p.y, z: p.z });
        });
        a.contactCount = a.grounded ? g.validContacts.filter(Boolean).length : 0;
        a.supportCount = n;
        a.traction = clamp(a.contactCount / 2, 0, 1);
        a.rigSpan = Math.max(...q.parts.map((p) => hypot(p.x - a.x, p.y - a.y)), 0);
        return;
    }
    // Retain last physical transaction if bounded solve did not converge.
    a.x = baseX;
    a.y = baseY;
    a.z = previousBodyZ;
    a.vx = a.vy = a.vz = 0;
    const f = w.groundSupportAt(a.x, a.y, a.z);
    a.groundZ = f.z;
    a.groundId = f.id;
    a.grounded = +(Math.abs(a.z - f.z) < 0.015);
    g.bodyZ = a.z;
    g.phase -= distance;
    g.blocked = true;
    g.segments = old;
    g.spacing = previousSpacing;
    g.contactScale = previousContactScale;
    return;
}
