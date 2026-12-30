import { CAP, DENSITY } from './island.js';
import { Vector3 as V, Quaternion as Q, Euler } from 'three';
import { H, smooth, clamp } from './rig.js';

export const RANGE = 1.8,
    STRIDE = 11,
    HEADER = 40;
const toward = new V(),
    dock = new V(),
    side = new V(),
    up = new V(0, 1, 0),
    roll = new Q();
const WAIT = 0.083,
    FLIGHT = 0.285,
    ALIGN = 0.085,
    SNAP = 0.067,
    HIT = WAIT + FLIGHT + ALIGN + SNAP;
export class Mineral {
    p = new V();
    vel = new V();
    q = new Q();
    from = new V();
    spin = new Q();
    face = new V();
    ore = 0;
    stage = 0;
    slot = null;
    elapsed = 0;
    impact = 0;
    fit = 0;
    flying = false;
    constructor(id, x, z, random) {
        this.id = id;
        this.floor = 0.115 + random() * 0.095;
        this.scale = [
            this.floor * (1 + random() * 0.27),
            this.floor,
            this.floor * (0.8 + random() * 0.42),
            Math.floor(random() * 5),
        ];
        this.p.set(x, this.floor, z);
        this.q.setFromEuler(new Euler(random() * 5, random() * 4, random() * 5));
    }
    launch(slot, rig) {
        this.slot = slot;
        this.stage = 1;
        this.elapsed = 0;
        this.from.copy(this.p);
        this.spin.copy(this.q);
        this.face.subVectors(this.p, rig.origin);
        this.face.y = 0;
        if (this.face.lengthSq() < 0.001) this.face.set(1, 0, 0);
        this.face.normalize();
    }
    eject(random) {
        const angle = random() * Math.PI * 2,
            speed = 0.92 + random() * 3.35;
        this.vel.set(Math.sin(angle) * speed, 1.8 + random() * 2.2, Math.cos(angle) * speed);
        this.slot = null;
        this.stage = 0;
        this.flying = true;
        this.fit = this.impact = 0;
    }
    fall() {
        this.vel.y -= 18 * H;
        this.p.addScaledVector(this.vel, H);
        this.q.multiply(roll.setFromAxisAngle(up, H * 4));
        if (this.p.y > this.floor) return;
        this.p.y = this.floor;
        this.vel.y = Math.abs(this.vel.y) * 0.28;
        this.vel.x *= 0.53;
        this.vel.z *= 0.53;
        if (this.vel.y < 0.23) {
            this.flying = false;
            this.vel.set(0, 0, 0);
        }
    }
    tick(world, next) {
        if (!this.slot) {
            if (this.flying) this.fall();
            return false;
        }
        const { point, rotation } = this.slot.pose(world);
        this.elapsed += H;
        if (this.stage === 2) {
            this.impact = Math.max(0, this.impact - H);
            const s = 0.19 - this.impact;
            this.p.copy(point);
            if (this.impact > 0) this.p.addScaledVector(this.face, -0.094 * Math.sin(50 * s) * Math.exp(-19 * s));
            this.q.copy(rotation);
            return false;
        }
        if (this.elapsed < HIT) {
            this.pull(point, rotation);
            return false;
        }
        // Capture only at the moving socket. A committed pull follows its owner.
        this.p.lerp(point, 0.78);
        this.q.slerp(rotation, 0.82);
        if (this.slot.id !== next || this.p.distanceToSquared(point) > 0.035 ** 2 || this.q.angleTo(rotation) > 0.075)
            return false;
        this.stage = 2;
        this.impact = 0.19;
        this.fit = 1;
        this.p.copy(point);
        this.q.copy(rotation);
        return true;
    }
    pull(point, rotation) {
        const t = this.elapsed;
        const wind = smooth(t / WAIT),
            u = clamp((t - WAIT) / FLIGHT);
        const fly = u * u * (2 - u),
            align = smooth((t - WAIT - FLIGHT) / ALIGN);
        const snap = clamp((t - WAIT - FLIGHT - ALIGN) / SNAP);
        const arc = Math.sin(Math.PI * fly);
        // Wind up, swing out along a bent path, then line up outside the socket.
        toward.copy(this.from).addScaledVector(this.face, 0.078 * wind);
        toward.y += wind * 0.14;
        side.crossVectors(up, this.face);
        dock.copy(point).addScaledVector(this.face, (0.34 - 0.068 * align) * (1 - snap * snap));
        dock.y += 0.12 * (1 - align);
        this.p.lerpVectors(toward, dock, fly).addScaledVector(side, (this.id % 2 ? 1 : -1) * 0.27 * arc);
        this.p.y += arc * 0.48;
        this.q.slerpQuaternions(this.spin, rotation, smooth((t - WAIT) / (FLIGHT + ALIGN)));
        this.q.multiply(roll.setFromAxisAngle(side, -0.22 * wind * (1 - fly) + arc * 0.88));
        this.fit = smooth((fly - 0.38) / 0.62);
    }
}
export class Field {
    stones = [];
    reserved = 0;
    cooldown = 0;
    count = 0;
    heading = 0;
    beat = 0;
    get capacity() {
        return this.habitat ? CAP : this.stones.length;
    }
    constructor(slots, random, habitat) {
        this.habitat = habitat;
        this.slots = slots;
        if (habitat) return;
        // Separate inventory from anatomy. All four forms see the same ground.
        this.scatter(0, 0, 14, 1.52, random);
        for (const [radius, groups, size] of [
            [3.05, 8, 8],
            [5.92, 12, 8],
        ]) {
            for (let k = 0; k < groups; k++) {
                const a = (2 * Math.PI * k) / groups;
                this.scatter(radius * Math.sin(a), radius * Math.cos(a), size, 0.93, random);
            }
        }
    }
    scatter(x, z, count, width, random) {
        for (let i = 0; i < count; i++) {
            const a = i * 2.4 + random() * 0.27,
                r = width * Math.sqrt((i + 0.75) / count);
            this.stones.push(new Mineral(this.stones.length, x + Math.sin(a) * r, z + Math.cos(a) * r, random));
        }
    }
    release(random) {
        for (const r of this.stones)
            if (r.slot) {
                r.eject(random);
                if (this.habitat) this.habitat.drop(r);
            }
        if (this.habitat) this.stones.length = 0;
        this.reserved = this.count = this.cooldown = this.beat = 0;
    }
    seek(rig) {
        if (this.habitat) {
            if (this.cooldown > 0) return;
            const p = rig.origin,
                radius = RANGE + (rig.bonus || 0) * 0.48;
            const s = this.habitat.nearest(p, 12);
            this.heading = s ? Math.atan2(s.p.x - p.x, s.p.z - p.z) : this.habitat.guide(p);
            if (s && p.distanceToSquared(s.p) - s.p.y * s.p.y <= radius * radius) {
                this.habitat.take(s);
                this.stones.push(s);
                s.launch(this.slots[this.reserved++], rig);
                this.cooldown = 0.092;
            } else this.cooldown = 0.05;
            return;
        }
        const { x, z } = rig.origin;
        let best = Infinity,
            next = null;
        for (const r of this.stones) {
            if (r.slot || r.flying) continue;
            const distance = (r.p.x - x) ** 2 + (r.p.z - z) ** 2;
            if (distance < best) {
                best = distance;
                next = r;
            }
        }
        this.heading = next ? Math.atan2(next.p.x - x, next.p.z - z) : NaN;
        if (next && best <= RANGE * RANGE && this.cooldown <= 0) {
            next.launch(this.slots[this.reserved++], rig);
            this.cooldown = 0.092;
        }
    }
    tick(rig, world) {
        this.cooldown -= H;
        this.beat = Math.max(0, this.beat - H);
        if (this.reserved < this.slots.length) this.seek(rig);
        for (const r of this.stones) {
            if (r.tick(world, this.slots[this.count]?.id)) {
                rig.grow(r.slot, DENSITY[r.ore]);
                this.count++;
                this.beat = 0.135;
            }
        }
    }
}
