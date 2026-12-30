import { SnakePrimaryContactGeometry } from './snake-primary-contact-geometry.js';
import { idSlice } from './owner-id-table.js';
import { actualPieceSize, rockOwner, rockPoint } from './rock-motion-columns.js';
import { authoredFlatEligible } from './authored-flat-transaction.js';

// A first authored primary removal may otherwise reinterpret the same retained
// sphere as a larger compacted slot before any physical reflow exists.
export class SnakeLossContactPolicy {
    static accepts(w, a, removedId) {
        if (
            a.snakeLoss ||
            a.form !== 3 ||
            !a.physicalFlat ||
            a.faultMotion ||
            a.air ||
            a.roll ||
            a.rollAngle ||
            Math.abs(a.z) > 1e-6 ||
            !a.ids.length
        )
            return false;
        if (!a.rig?.authoredPhysical) return true;
        const slot = a.ids.indexOf(removedId),
            n = Math.min(12, a.ids.length);
        return (
            w.canMemoInsertionGeometry?.() === true &&
            w.canMemoFlatRig?.() === true &&
            a.rig.physicalContact &&
            slot >= 0 &&
            slot < n &&
            a.rig.segments?.length === n &&
            a.ids.every((id) => SnakeLossContactPolicy.#ownedFinite(w, a, id)) &&
            authoredFlatEligible(w, a) &&
            idSlice(a.ids, 0, n).every((id, j) => SnakeLossContactPolicy.#groundedPrimary(w, a, id, j))
        );
    }
    // The already-authored dry chain is committed with each primary on
    // its actual sole (z equals radius). The existing ordinary recovery
    // target intentionally retains its original nominal spine height.
    static primaryCenterZ(a, k, rad) {
        return SnakePrimaryContactGeometry.dryCenterZ(a.rig, k, rad);
    }
    static #ownedFinite(w, a, id) {
        const r = w.rocks[id];
        if (!r) return false;
        const size = actualPieceSize(w, r),
            p = rockPoint(w, r);
        return (
            !!p &&
            rockOwner(w, r) === a.id &&
            Number.isFinite(size) &&
            size > 0 &&
            Number.isFinite(p.x) &&
            Number.isFinite(p.y) &&
            Number.isFinite(p.z)
        );
    }
    static #groundedPrimary(w, a, id, j) {
        const p = rockPoint(w, w.rocks[id]),
            rad = w.ownedPartRadius(a, id, j);
        return (
            Number.isFinite(rad) &&
            rad > 0 &&
            Math.abs(p.z - rad) <= 1e-6 &&
            Math.abs(actualPieceSize(w, w.rocks[id]) * 0.48 - rad) <= 1e-6
        );
    }
}
