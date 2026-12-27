import { deterministicMath as D } from './gamekit/deterministic.js';
import { rockPoint, rockOwner, rockSpecial, actualPieceSize } from './rock-motion-columns.js';
import {
    authoredFlatEligible,
    authoredFlatSolids,
    flatSphereSweep,
    flatLinkSweep,
    flatPoint,
} from './authored-flat-transaction.js';
import { pointCylinderDistance } from './vein-spawn-occupancy.js';
import { sweepActorPart, actorTargetFree } from './actor-contact.js';
import { coreRadius } from './world-display-shared.js';
import { timeTravel } from './time.js';
import { faultAt } from './fault-site.js';

// A legacy ordinary spine can arrive at its first real flat handoff with
// a true sphere overlapping the floor or a shallow finite ore cylinder.
// Do not reinterpret radii or leave a bad legacy center permanently held.
// Permit only an actual input-bounded full pose that clears every inherited
// contact monotonically and satisfies every otherwise unchanged constraint.
export class OrdinarySnakeFlatHandoff {
    static propose(w, a, out, heartPose) {
        if (!this.#eligible(w, a, out)) return null;
        const dx = a.x - a.prevX,
            dy = a.y - out.priorY,
            distance = D.hypot(dx, dy);
        if (distance > D.hypot(out.requestedStep.x, out.requestedStep.y) + 1e-8) return null;
        const g = a.rig,
            solids = authoredFlatSolids(w),
            oldRoot = { x: a.prevX, y: out.priorY, z: out.priorZ + 9 * g.contactScale },
            root = { x: a.x, y: a.y, z: a.z + 9 * g.contactScale },
            oldCore = heartPose({ ...a, x: a.prevX, y: out.priorY, z: out.priorZ }),
            core = heartPose(a),
            cr = coreRadius(a),
            budget = Math.max(timeTravel(2.2), distance * 2.1 + timeTravel(2));
        if (
            !this.#dryPoint(w, oldCore, cr) ||
            !this.#dryPoint(w, core, cr) ||
            !flatSphereSweep(w, oldCore, core, cr, solids) ||
            sweepActorPart(out.bodyContact, -1, oldCore, core, cr) ||
            !actorTargetFree(out.bodyContact, core, cr)
        )
            return null;
        const pose = this.#solve(w, a, { oldRoot, root, cr, solids, budget, bodyContact: out.bodyContact });
        if (!pose) return null;
        return { ...pose, distance };
    }
    static #eligible(w, a, out) {
        const g = a.rig;
        return !!(
            out &&
            w.phase === 1 &&
            w.actors[a.id] === a &&
            a.life &&
            a.form === 3 &&
            a.ids.length === 12 &&
            a.physicalFlat &&
            a.grounded &&
            a.z === 0 &&
            out.priorZ === 0 &&
            g?.segments?.length === 12 &&
            !g.authoredPhysical &&
            !g.physicalContact &&
            !g.trueDrySole &&
            !a.snakeLoss &&
            !a.faultMotion &&
            !a.waterborne &&
            !a.air &&
            !a.roll &&
            !a.rollAngle &&
            !a.recover &&
            !a.evade &&
            !a.hit &&
            !a.wind &&
            w.canMemoInsertionGeometry?.() === true &&
            w.canMemoFlatRig?.() === true &&
            authoredFlatEligible(w, a) &&
            Number.isFinite(g.spacing) &&
            g.spacing > 0 &&
            Number.isFinite(g.contactScale) &&
            g.contactScale > 0
        );
    }
    static #solve(w, a, o) {
        const { oldRoot, root, cr, solids, budget, bodyContact } = o,
            g = a.rig,
            parts = [],
            oldParts = [],
            rows = {};
        let oldParent = oldRoot,
            parent = root,
            pr = cr,
            heading = null,
            needsRecovery = false;
        for (let j = 0; j < a.ids.length; j++) {
            const id = a.ids[j],
                r = w.rocks[id],
                old = rockPoint(w, r),
                rad = w.ownedPartRadius(a, id, j),
                size = actualPieceSize(w, r);
            if (!this.#priorValid(w, a, r, old, rad, size, oldParent, g.spacing)) return null;
            const previousAngle = D.atan2(old.y - oldParent.y, old.x - oldParent.x),
                angle =
                    heading === null
                        ? previousAngle
                        : heading +
                          Math.max(
                              -0.78,
                              Math.min(0.78, D.atan2(D.sin(previousAngle - heading), D.cos(previousAngle - heading))),
                          ),
                p = flatPoint(parent, angle, g.spacing, rad);
            if (
                !p ||
                !this.#dryPoint(w, p, rad) ||
                D.hypot(p.x - old.x, p.y - old.y, p.z - old.z) > Math.min(budget, timeTravel(16))
            )
                return null;
            const clearance = this.#sphere(w, old, p, rad, solids);
            if (
                !clearance ||
                !flatLinkSweep(oldParent, old, parent, p, Math.min(pr, rad) * 0.65, solids) ||
                sweepActorPart(bodyContact, id, old, p, rad) ||
                !actorTargetFree(bodyContact, p, rad) ||
                !this.#selfClear(oldParts, parts, oldRoot, root, old, p, j, g.spacing)
            )
                return null;
            needsRecovery ||= clearance.recovered;
            parts.push(p);
            oldParts.push(old);
            rows[id] = p;
            oldParent = old;
            parent = p;
            heading = angle;
            pr = rad;
        }
        return needsRecovery ? { parts, rows } : null;
    }
    static #priorValid(w, a, r, p, rad, size, parent, L) {
        return (
            rockOwner(w, r) === a.id &&
            !rockSpecial(w, r) &&
            Number.isFinite(rad) &&
            rad > 0 &&
            Math.abs(size * 0.48 - rad) <= 1e-6 &&
            this.#dryPoint(w, p, rad) &&
            Math.abs(D.hypot(p.x - parent.x, p.y - parent.y, p.z - parent.z) - L) <= 1e-6
        );
    }
    static #dryPoint(w, p, rad) {
        if (
            ![p.x, p.y, p.z, rad].every((x) => Number.isFinite(x) && Math.abs(x) <= 1e6) ||
            p.x < 1060 + rad ||
            faultAt(w, p.x, p.y, rad + 24)
        )
            return false;
        const f = w.groundSupportAt(p.x, p.y, p.z - rad + 0.03);
        return f.kind === 'bank' && f.z === 0;
    }
    static #sphere(w, old, p, rad, solids) {
        const normal = [];
        let recovered = old.z < rad - 1e-6;
        for (const v of solids) {
            if (pointCylinderDistance(old, v) >= rad - 1e-6) {
                normal.push(v);
                continue;
            }
            if (!this.monotoneSideExit(old, p, rad, v)) return null;
            recovered = true;
        }
        return flatSphereSweep(w, old, p, rad, normal, rad, true) ? { recovered } : null;
    }
    // Restricted to constant-radius side contact with both centers inside
    // the finite cylinder's vertical slab. The squared radial distance
    // derivative is 2*(outward dot + t*|delta|^2), so a strictly outward
    // initial dot proves no deeper overlap anywhere on the physical chord.
    static monotoneSideExit(old, p, rad, v) {
        if (
            ![old.x, old.y, old.z, p.x, p.y, p.z, rad, v.x, v.y, v.size, v.base, v.top].every(
                (x) => Number.isFinite(x) && Math.abs(x) <= 1e6,
            ) ||
            !(rad > 0 && v.size >= 0 && v.top >= v.base) ||
            old.z < v.base ||
            old.z > v.top ||
            p.z < v.base ||
            p.z > v.top
        )
            return false;
        const ox = old.x - v.x,
            oy = old.y - v.y,
            dx = p.x - old.x,
            dy = p.y - old.y,
            initial = D.hypot(ox, oy) - v.size,
            dot = ox * dx + oy * dy,
            margin = (Math.abs(ox * dx) + Math.abs(oy * dy) + 1) * Number.EPSILON * 8;
        return initial > 0 && initial < rad - 1e-6 && dot > margin && pointCylinderDistance(p, v) >= rad - 1e-6;
    }
    static #selfClear(oldParts, parts, oldRoot, root, old, p, j, L) {
        const threshold = L * 0.72;
        if (j >= 2 && this.#relativeMinXY(old, p, oldRoot, root) < threshold) return false;
        for (let i = 0; i < j - 1; i++)
            if (this.#relativeMinXY(old, p, oldParts[i], parts[i]) < threshold) return false;
        return true;
    }
    static #relativeMinXY(a0, a1, b0, b1) {
        const x = a0.x - b0.x,
            y = a0.y - b0.y,
            dx = a1.x - b1.x - x,
            dy = a1.y - b1.y - y,
            l = dx * dx + dy * dy,
            t = l ? Math.max(0, Math.min(1, -(x * dx + y * dy) / l)) : 0;
        return D.hypot(x + dx * t, y + dy * t);
    }
}
