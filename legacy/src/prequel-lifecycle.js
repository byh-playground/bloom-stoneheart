import { rockOwner, rockKind, rockClaim, setRockClaim } from './rock-motion-columns.js';
import { crossedReferenceTick, referenceTick } from './time.js';
import { idSlice } from './owner-id-table.js';
// Authored sequence mutates the same real actor and mineral lifecycle before
// the stationary/loose simulation tick. No separate scenario simulation.
export function advanceAuthoredPrelude(p, ra) {
    if (this.phase === 0) {
        // The same world actors, gravity and stone transfer continue into the player's first controllable frame.
        if (crossedReferenceTick(this.t, 41)) {
            p.z = 42;
            p.vz = 52;
            ra.z = 57;
            ra.vz = 38;
        }
        if (referenceTick(this.t) >= 76 && referenceTick(this.t) <= 104 && !ra.corePower && ra.ids.length >= 8) {
            ra.fx = -1;
            ra.fy = 0;
            this.leap(ra);
        }
        if (crossedReferenceTick(this.t, 75)) {
            for (let i = 0; i < 7; i++) {
                let r = this.rocks[1 + i];
                if (rockOwner(this, r) < 0) {
                    this.rockMotion.vz[r.id] = 95 + i * 5;
                    this.rockMotion.vx[r.id] = 8 - i * 4;
                }
            }
        }
        if (crossedReferenceTick(this.t, 137)) {
            ra.target = 0;
            ra.throwId = idSlice(ra.ids, 2).findLast((id) => rockKind(this, this.rocks[id]) === 0) ?? -1;
            ra.wind = 18;
        }
        if (referenceTick(this.t) >= 234 && rockOwner(this, this.wedge) === ra.id && !ra.escapeGoal)
            ra.escapeGoal = { x: 1060, y: 1114 };
        if (crossedReferenceTick(this.t, 181)) {
            ra.fx = -1;
            ra.fy = 0;
            ra.vx = -190;
        }
    }
}
// Preserve the exact authored-to-ordinary phase boundary after real contacts.
export function finishAuthoredPrelude(p) {
    if (this.phase === 0 && crossedReferenceTick(this.t, 201) && rockOwner(this, this.wedge) !== 1) {
        /* Never substitute a hidden owner write for a missed steal. */
    }
    if (this.phase === 0 && referenceTick(this.t) >= 275) {
        // Final fracture of the exposed tunnel seam after the giant collapses. Real loose
        // mineral inventory enters via gravity outside the retreating rival's pickup reach.
        for (let i = 0; i < 12; i++) {
            const r = this.rock(235 + (i % 6) * 15, 1176 + (i % 2) * 47, i % 5 === 0 ? 1 : 0);
            this.rockMotion.z[r.id] = 45 + (i % 4) * 9;
            this.rockMotion.vz[r.id] = -30;
            this.rockMotion.vx[r.id] = 12 + (i % 3) * 8;
        }
        for (let i = 0; i < 12; i++) {
            const r = this.rock(278 + (i % 7) * 19, 1257 + (i % 3) * 12, i % 5 === 0 ? 1 : 0);
            this.rockMotion.z[r.id] = 38 + (i % 4) * 6;
            this.rockMotion.vz[r.id] = -28;
            this.rockMotion.vx[r.id] = 7 + (i % 3) * 6;
        }
        for (let i = 0; i < 10; i++) {
            const r = this.rock(222 + (i % 5) * 15, 1197 + (i % 3) * 12, 0);
            this.rockMotion.z[r.id] = 35 + i * 2;
            this.rockMotion.vz[r.id] = -28;
        }
        for (let i = 0; i < 8; i++) {
            const r = this.rock(330 + i * 12, 1262 + (i % 3) * 6, 0);
            this.rockMotion.z[r.id] = 42;
            this.rockMotion.vz[r.id] = -30;
        }
        this.event('fall', 270, 1200, -1, 42);
        // Authored prequel attraction is not a gameplay reservation. Carry
        // actual positions/velocity, but end all old claim identities at this
        // explicit lifecycle boundary before the first gameplay publication.
        for (const r of this.rocks)
            if (rockClaim(this, r) >= 0) {
                setRockClaim(this, r, -1);
                delete r.magnetArrival;
                delete r.magneticFailure;
            }
        this.phase = 1;
        p.form = this.requestedForm;
        this.event('form', p.x, p.y, 0, p.form);
        this.event('start', p.x, p.y, 0, 0);
    }
}
