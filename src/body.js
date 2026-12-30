import { Vector3 as V, Quaternion as Q, Euler } from 'three';
import { Rig, H, smooth } from './rig.js';
const tip = new V(),
    tipGoal = new V(),
    tilt = new Q(),
    up = new V(0, 1, 0),
    delta = new V(),
    goal = new V(),
    rot = new Q(),
    vec = new V();
export const STRIDE = 8;
class Stone {
    constructor(a, b, t, offset, scale, color, random) {
        Object.assign(this, { a, b, t, offset, scale, color });
        this.p = new V();
        this.vel = new V();
        this.q = new Q();
        this.local = new Q().setFromEuler(
            new Euler(...[1, 2, 3].map(() => (color >= 6 ? 0 : (random() - 0.5) * 0.63))),
        );
        this.floor = Math.min(...scale) * 0.8;
        this.stage = 0;
    }
    target(world) {
        goal.copy(this.a.p);
        if (this.b) {
            goal.lerp(this.b.p, this.t);
            rot.setFromUnitVectors(up, delta.subVectors(this.b.p, this.a.p).normalize());
        } else rot.copy(world);
        goal.add(vec.copy(this.offset).applyQuaternion(rot));
        rot.multiply(this.local);
        goal.y = Math.max(this.floor, goal.y);
    }
    tick(time, world) {
        this.target(world);
        if (this.stage === 2) {
            this.p.copy(goal);
            this.q.copy(rot);
            return;
        }
        if (time < this.start) {
            this.vel.y -= 18 * H;
            this.p.addScaledVector(this.vel, H);
            if (this.p.y < this.floor) {
                this.p.y = this.floor;
                this.vel.y = Math.abs(this.vel.y) * 0.24;
                this.vel.x *= 0.83;
                this.vel.z *= 0.83;
                if (this.vel.y < 0.12) this.vel.y = 0;
            }
            return;
        }
        if (this.stage === 0) {
            this.from.copy(this.p);
            this.stage = 1;
            this.spin.copy(this.q);
        }
        const u = Math.min(1, (time - this.start) / this.duration);
        this.p.lerpVectors(this.from, goal, smooth(u));
        this.p.y += Math.sin(Math.PI * u) * this.lift;
        this.q.slerpQuaternions(this.spin, rot, smooth(u));
        if (u === 1) this.stage = 2;
    }
}
export class Body {
    stones = [];
    age = 0;
    seed = 19374;
    count = 0;
    cycle = 0;
    constructor(form = 0) {
        this.rig = new Rig(form);
        this.world = new Q().setFromAxisAngle(up, this.rig.angle);
        this.build();
        this.reset(false);
    }
    random = () => {
        this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
        return this.seed / 4294967296;
    };
    piece(a, x, y, z, sx, sy, sz, color, b = null, t = 0) {
        const r = new Stone(a, b, t, new V(x, y, z), [sx, sy, sz], color ?? Math.floor(this.random() * 5), this.random);
        r.from = new V();
        r.spin = new Q();
        this.stones.push(r);
    }
    cluster(n, x, y, z, w, h, l, k) {
        this.piece(n, x, y, z, w * 0.86, h * 0.88, l * 0.84, k);
        for (let i = 0; i < 7; i++) {
            const theta = (i * Math.PI * 2) / 7;
            this.piece(
                n,
                x + w * 0.63 * Math.cos(theta),
                y + h * 0.59 * Math.sin(theta),
                z + l * (i % 2 ? 0.2 : -0.22),
                w * 0.46,
                h * 0.49,
                l * 0.69,
            );
        }
    }
    build() {
        const { core, head, hip, form, feet, tail } = this.rig;
        const b = form === 0,
            s = form === 2;
        this.cluster(core, 0, 0, 0, b ? 0.81 : 0.65, b ? 0.65 : 0.57, b ? 0.45 : 0.78);
        if (hip) this.cluster(hip, 0, 0, 0, s ? 0.83 : 0.57, s ? 0.68 : 0.44, s ? 0.94 : 0.59);
        const w = b ? 0.52 : 0.49;
        this.piece(head, 0, 0, 0, w, 0.46, 0.48, 1);
        this.piece(head, 0, -0.05, 0.32, w * 0.89, 0.29, 0.24, 5);
        for (const side of [-1, 1]) {
            this.piece(head, 0.24 * side, 0.17, 0.21, 0.315, 0.24, 0.32, 2);
            this.piece(head, 0.157 * side, -0.023, 0.553, 0.056, 0.092, 0.036, 6);
            this.piece(head, side * 0.39, -0.14, 0.14, 0.137, 0.218, 0.287, 3);
            if (form === 1) this.piece(head, side * 0.32, 0.335, -0.1, 0.158, 0.235, 0.17, 1);
            if (s) this.piece(head, side * 0.19, -0.29, 0.42, 0.107, 0.194, 0.13, 1);
        }
        if (form === 1) this.cluster(core, 0, -0.03, -0.58, 0.57, 0.53, 0.7);
        for (const c of feet) {
            const r = s ? 0.157 : c.foot ? 0.238 : 0.29;
            this.piece(c.base, 0, 0, 0, r * 1.44, r * 1.37, r * 1.4);
            this.piece(c.joint, 0, 0, 0, r * 1.13, r * 1.13, r * 1.13, 1);
            const parts = s ? 3 : 2;
            for (const [a, z, len] of [
                [c.base, c.joint, c.l1],
                [c.joint, c.tip, c.l2],
            ]) {
                for (let i = 0; i < parts; i++) {
                    const size = r * (s && a === c.joint ? 1 - i * 0.22 : 1);
                    this.piece(a, 0, 0, 0, size, (len * 0.69) / parts, size * 0.95, undefined, z, (i + 0.5) / parts);
                    if (!s)
                        this.piece(
                            a,
                            i % 2 ? -0.14 : 0.14,
                            0,
                            0.095,
                            r * 0.58,
                            (len * 0.43) / parts,
                            r * 0.64,
                            undefined,
                            z,
                            (i + 0.42) / parts,
                        );
                }
            }
            if (!c.foot) this.cluster(c.tip, 0, 0, 0, 0.42, 0.43, 0.39);
            else if (!s) {
                this.piece(c.tip, 0, 0.03, 0.07, 0.31, 0.245, 0.423, 1);
                for (const side of [-1, 1]) this.piece(c.tip, side * 0.124, -0.05, 0.303, 0.165, 0.153, 0.235);
            } else this.piece(c.tip, 0, 0, 0, 0.099, 0.15, 0.127, 5);
        }
        for (const [i, n] of tail.entries()) {
            const r = 0.43 - i * 0.021;
            this.piece(n, 0, 0, 0, r, r, r * 1.12);
            for (const side of [-1, 1]) this.piece(n, side * r * 0.57, r * 0.32, 0, r * 0.57, r * 0.64, r * 0.87);
            this.piece(n, 0, r * 0.74, 0, r * 0.46, r * 0.43, r * 0.56, i % 4 ? 1 : 7);
        }
    }
    reset(explode = true) {
        this.age = 0;
        this.cycle++;
        this.count = 0;
        const { origin } = this.rig;
        for (const [i, r] of this.stones.entries()) {
            const a = this.random() * Math.PI * 2,
                dist = 0.92 + this.random() * 2.95;
            if (explode) {
                r.vel.set(Math.sin(a) * dist, 2 + this.random() * 3, Math.cos(a) * dist);
            } else {
                r.p.set(origin.x + Math.sin(a) * dist, r.floor, origin.z + Math.cos(a) * dist);
                r.vel.set(0, 0, 0);
            }
            r.q.setFromEuler(new Euler(a, this.random() * 4, this.random() * 4));
            r.stage = 0;
            r.start = (explode ? 1.04 : 0.34) + (i / this.stones.length) * 2.28 + this.random() * 0.17;
            r.duration = 0.39 + this.random() * 0.21;
            r.lift = 0.27 + this.random() * 0.65;
        }
    }
    tick() {
        this.rig.tick();
        this.age += H;
        const { core, head } = this.rig;
        this.world.setFromAxisAngle(up, this.rig.angle);
        tipGoal.subVectors(head.target, core.target).normalize();
        tip.subVectors(head.p, core.p).normalize();
        tilt.setFromUnitVectors(tipGoal, tip);
        this.world.premultiply(tilt);
        this.count = 0;
        for (const r of this.stones) {
            r.tick(this.age, this.world);
            if (r.stage === 2) this.count++;
        }
    }
    get length() {
        return 9 + this.stones.length * STRIDE + this.rig.nodes.length * 3;
    }
    write(out) {
        const { rig } = this;
        out[0] = rig.origin.x;
        out[1] = rig.origin.z;
        out[2] = rig.angle;
        out[3] = this.count;
        out[4] = this.age;
        out[5] = rig.stun;
        vec.set(0, [0, 0.615, 0.63, 0.63][rig.form], [0.469, -0.07, 0.095, -0.08][rig.form])
            .multiplyScalar(smooth(this.age * 1.9))
            .applyQuaternion(this.world)
            .add(rig.core.p);
        vec.toArray(out, 6);
        let i = 9;
        for (const r of this.stones) {
            r.p.toArray(out, i);
            r.q.toArray(out, i + 3);
            out[i + 7] = r.stage;
            i += STRIDE;
        }
        for (const n of rig.nodes) {
            n.p.toArray(out, i);
            i += 3;
        }
        return out;
    }
    get description() {
        const { rig } = this;
        return {
            form: rig.form,
            links: rig.links.map((l) => [l.a.id, l.b.id]),
            nodes: rig.nodes.length,
            stones: this.stones.map((s) => [...s.scale, s.color]),
        };
    }
}
