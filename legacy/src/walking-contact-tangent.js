import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { FORM } from './rig.js';
import { terrainSites } from './fault-site.js';
import { timeTravel } from './time.js';

// Input-derived contact proposals for the owning Valley's complete walking pose transaction.
// No physical state is written; existing make/evaluate callbacks remain authority.
export class WalkingContactTangent {
    static orderedVariants(first, requestedStep) {
        const variants = [
            [1, 0, false],
            [1, 0, true],
            [1, 0, true, requestedStep.x, requestedStep.y],
            [0.5, 0, true, requestedStep.x, requestedStep.y],
            [1, 0, false, requestedStep.x, requestedStep.y, true],
            [0.5, 0, false, requestedStep.x, requestedStep.y, true],
            [0.75, 0.75, false],
            [0.5, 0, false],
            [0.25, 0, true],
            [0, 1, false],
            [0, 0, true],
        ];

        if (first.hit?.kind === 'body' || first.hit?.kind === 'barrier') {
            const h = first.hit,
                k = requestedStep.x * h.nx + requestedStep.y * h.ny,
                tx = requestedStep.x - Math.min(0, k) * h.nx,
                ty = requestedStep.y - Math.min(0, k) * h.ny;
            if (DetMath.hypot(tx, ty) > 1e-5)
                variants.unshift([1, 0, false, tx, ty], [0.5, 0, false, tx, ty], [1, 0, true, tx, ty, true]);
        }
        return variants;
    }
    // Any possible native fault/water intersection keeps the old solver.
    // Use the authored outer AABB, not a local center sample (sloped shores
    // can move sideways across the step). Bounds cover the actual retained
    // sphere sweep and the n1 root-centered heart; this is domain exclusion,
    // not a terrain collision approximation or a changed physical tolerance.
    static overlapsSite(site, x, y, reach) {
        if (![site.x0, site.x1, site.y0, site.y1].every(Number.isFinite) || site.x0 > site.x1 || site.y0 > site.y1)
            return true;
        const r = reach + 1e-8;
        return x + r >= site.x0 && x - r <= site.x1 && y + r >= site.y0 && y - r <= site.y1;
    }
    static drySweepDomain(w, a, old, requested, rootRadius) {
        const id = a.ids[0],
            step = DetMath.hypot(requested.x, requested.y),
            priorRadius = w.rockMotion.pieceSize[id] * 0.48,
            nextRadius = w.ownedPartRadius(a, id, 0),
            px = w.rockMotion.x[id],
            py = w.rockMotion.y[id];
        if (
            ![old.x, old.y, old.z, a.x, a.y, a.z, rootRadius, step, priorRadius, nextRadius, px, py].every(
                Number.isFinite,
            ) ||
            old.z < 0 ||
            a.z < 0 ||
            rootRadius <= 0 ||
            priorRadius <= 0 ||
            nextRadius <= 0
        )
            return false;
        const rootReach = rootRadius + step,
            partReach = Math.max(priorRadius, nextRadius) + Math.max(timeTravel(16), step + timeTravel(9));
        for (const site of terrainSites(w)) {
            if (
                this.overlapsSite(site, old.x, old.y, rootReach) ||
                this.overlapsSite(site, a.x, a.y, rootRadius) ||
                this.overlapsSite(site, px, py, partReach)
            )
                return false;
        }
        return true;
    }
    static shortVein(w, a, old, chosen, first, requested, mx, my, nativeSweep, radiusFor) {
        if (
            a.form !== FORM.BIPED ||
            a.ids.length !== 1 ||
            a.air ||
            a.roll ||
            a.rollAngle ||
            a.faultMotion ||
            a.waterborne ||
            a.galleryPitch ||
            a.hit ||
            a.evade ||
            a.recover ||
            a.grit ||
            !chosen ||
            chosen.x !== old.x ||
            chosen.y !== old.y
        )
            return null;
        const hit = first.hit,
            id = a.ids[0];
        if (
            !hit ||
            hit.kind ||
            first.id !== id ||
            w.rockMotion.owner[id] !== a.id ||
            w.rockMotion.special[id] ||
            !hit.v?.state ||
            hit.v.height < 72 ||
            w.veins[hit.v.id] !== hit.v ||
            w.veinPartSweep !== nativeSweep ||
            !w.canMemoInsertionGeometry() ||
            !w.canMemoFlatRig() ||
            !this.drySweepDomain(w, a, old, requested, radiusFor(a))
        )
            return null;
        const inward = requested.x * hit.nx + requested.y * hit.ny;
        if (inward >= 0) return null;
        const x = requested.x - inward * hit.nx,
            y = requested.y - inward * hit.ny,
            length = DetMath.hypot(x, y);
        return length > 1e-5 && length <= DetMath.hypot(requested.x, requested.y) && x * mx + y * my > 0
            ? { x, y }
            : null;
    }
    // The broad center already projected its own vein contact, but the actual
    // retained stone can hit that tall vein with a different real contact normal.
    // Preserve existing legal movement and try this only after stationary fallback.
    static shortVeinFallback(w, a, old, chosen, first, requested, mx, my, nativeSweep, radiusFor, make, evaluate) {
        const tangent = this.shortVein(w, a, old, chosen, first, requested, mx, my, nativeSweep, radiusFor);
        if (!tangent) return chosen;
        const p = make(1, 0, false, tangent.x, tangent.y);
        return evaluate(p) ? chosen : p;
    }
}
