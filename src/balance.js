import { Vector3 as V } from 'three';

// Reduced centroidal model. Reactions are fractions of body weight.
// Only grounded, non-swinging limbs contribute unilateral normal forces.
export class Balance {
    constructor(dt) {
        this.dt = dt;
    }
    center = new V();
    capture = new V();
    pressure = new V();
    shift = new V();
    error = new V();
    contacts = [];
    mass = 0;
    force = 0;
    hands = 0;
    feet = 0;
    sink = 0;
    falling = 0;
    leg = null;
    brace = null;
    gait = false;
    measure(r) {
        const { center, capture, contacts, pressure } = this;
        center.setScalar(0);
        let mass = 0;
        for (const n of r.nodes) {
            const m = 1 / n.massWeight;
            center.addScaledVector(n.p, m);
            mass += m;
        }
        this.mass = mass;
        center.divideScalar(mass);
        // Capture point relative to the moving gait, including external impulses.
        capture.copy(center).setY(0);
        this.error.setScalar(0);
        for (const n of r.nodes) {
            this.error.x += (n.p.x - n.last.x) / n.massWeight;
            this.error.z += (n.p.z - n.last.z) / n.massWeight;
        }
        this.error
            .multiplyScalar(1 / (mass * this.dt))
            .sub(r.velocity)
            .clampLength(0, 1.4);
        capture.addScaledVector(this.error, Math.sqrt(center.y / 19));
        contacts.length = this.hands = this.feet = 0;
        this.leg = this.brace = null;
        let capacity = 0,
            legs = 0;
        for (const c of r.feet) {
            c.load = 0;
            if (c.foot) {
                legs++;
                this.leg = c;
            }
            c.contact =
                c.swing === 1 && c.tip.p.y <= c.tip.r + 0.018 && !r.air && r.stun === 0 && (c.foot || c.bracing);
            if (!c.contact) continue;
            if (c.foot) this.feet++;
            else this.hands++;
            contacts.push(c);
            capacity += c.capacity;
        }
        if (legs === 1) for (const c of r.feet) if (!c.foot && c.offset.x * this.leg.offset.x < 0) this.brace = c;
        if (legs === 1 && !this.brace) this.brace = r.feet.find((c) => !c.foot) || null;
        this.gait = !!this.brace && !r.air && !r.stun;
        this.force = Math.min(1, capacity);
        pressure.copy(center).setY(0);
        if (!capacity) {
            this.error.setScalar(0);
            return;
        }
        pressure.setScalar(0);
        for (const c of contacts) {
            c.load = (this.force * c.capacity) / capacity;
            pressure.addScaledVector(c.tip.p, c.load / this.force);
        }
        pressure.y = 0;
        // Transfer load along contact pairs to project onto the feasible support region.
        for (let pass = 0; pass < 3; pass++)
            for (let i = 1; i < contacts.length; i++)
                for (let j = 0; j < i; j++) {
                    const a = contacts[i],
                        b = contacts[j],
                        x = a.tip.p.x - b.tip.p.x,
                        z = a.tip.p.z - b.tip.p.z;
                    const target =
                        (((capture.x - pressure.x) * x + (capture.z - pressure.z) * z) * this.force) /
                        (x * x + z * z + 0.0001);
                    const change = Math.max(
                        -a.load,
                        b.load - b.capacity,
                        Math.min(target, b.load, a.capacity - a.load),
                    );
                    a.load += change;
                    b.load -= change;
                    pressure.x += (x * change) / this.force;
                    pressure.z += (z * change) / this.force;
                }
        this.error.subVectors(pressure, capture);
    }
    update(active) {
        const dt = this.dt;
        if (!active) {
            this.shift.multiplyScalar(0.85);
            this.sink = this.falling = 0;
            return;
        }
        const miss = Math.max(0, this.error.length() - 0.13);
        const support = this.force / (1 + miss * 1.6);
        // Vertical spring with gravity. A missing contact cannot generate thrust.
        this.falling += dt * (19 - support * (19 + 165 * this.sink + 21 * this.falling));
        this.sink += dt * this.falling;
        if (this.sink <= 0 || this.sink >= 0.72) {
            this.sink = Math.max(0, Math.min(0.72, this.sink));
            this.falling = 0;
        }
        this.shift.lerp(this.error.clampLength(0, 0.38), 0.09);
    }
    canLift(chain) {
        if (!chain.contact) return true;
        for (const c of this.contacts) if (c !== chain && c.swing === 1) return true;
        return false;
    }
}
