import { Vector3 as V } from 'three';
export const H = 1 / 120;
const d = new V(),
    bend = new V(),
    tmp = new V(),
    axis = new V();
export const clamp = (x) => Math.min(1, Math.max(0, x));
export const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
class Particle {
    constructor(p, r, weight) {
        this.p = p.clone();
        this.last = p.clone();
        this.target = p.clone();
        this.r = r;
        this.weight = weight;
        this.drive = 1;
    }
    integrate(tone) {
        const { p, last, target } = this;
        d.subVectors(p, last).multiplyScalar(1 - 0.011 - 0.21 * tone * this.drive);
        last.copy(p);
        p.add(d);
        p.y -= 19 * H * H;
        p.lerp(target, tone * this.drive * 0.085);
    }
    ground() {
        if (this.p.y >= this.r) return;
        this.p.y = this.r;
        this.last.y = this.r;
        this.last.x += (this.p.x - this.last.x) * 0.56;
        this.last.z += (this.p.z - this.last.z) * 0.56;
    }
}
class Distance {
    constructor(a, b, len) {
        this.a = a;
        this.b = b;
        this.len = len ?? a.p.distanceTo(b.p);
    }
    solve() {
        const { a, b, len } = this;
        d.subVectors(a.p, b.p);
        const l = d.length();
        if (l < 1e-6) return;
        d.multiplyScalar((len - l) / l / (a.weight + b.weight));
        a.p.addScaledVector(d, a.weight);
        b.p.addScaledVector(d, -b.weight);
    }
}
class Chain {
    constructor(rig, base, end, pole, l1, l2, r, phase, foot) {
        this.base = base;
        this.offset = end;
        this.pole = pole;
        this.l1 = l1;
        this.l2 = l2;
        this.phase = phase;
        this.foot = foot;
        const goal = rig.local(end, new V());
        this.plant = goal.clone();
        this.start = goal.clone();
        this.dest = goal.clone();
        this.swing = 1;
        this.tip = rig.add(goal, r);
        if (foot) this.tip.drive = 1.52;
        this.joint = rig.add(goal, r * 0.78);
        this.solve(rig);
        for (const n of [this.tip, this.joint]) {
            n.last.copy(n.target);
            n.p.copy(n.target);
        }
        rig.link(base, this.joint, l1);
        rig.link(this.joint, this.tip, l2);
    }
    solve(rig) {
        const root = this.base.target,
            end = this.tip.target;
        rig.local(this.offset, end);
        if (this.foot) this.step(rig, end);
        else {
            end.z += Math.sin(rig.phase + this.phase) * 0.46 * rig.speed * rig.cos;
            end.x += Math.sin(rig.phase + this.phase) * 0.46 * rig.speed * rig.sin;
            end.y += Math.sin(rig.time * 2.9 + this.phase) * 0.035;
        }
        axis.subVectors(end, root);
        const dist = Math.max(0.001, axis.length());
        axis.multiplyScalar(1 / dist);
        const len = Math.min(dist, this.l1 + this.l2 - 0.001);
        end.copy(root).addScaledVector(axis, len);
        const along = (this.l1 * this.l1 - this.l2 * this.l2 + len * len) / (2 * len);
        rig.rotate(this.pole, bend);
        bend.addScaledVector(axis, -axis.dot(bend)).normalize();
        this.joint.target
            .copy(root)
            .addScaledVector(axis, along)
            .addScaledVector(bend, Math.sqrt(Math.max(0, this.l1 * this.l1 - along * along)));
    }
    step(rig, end) {
        const ready = Math.sin(rig.phase + this.phase) > 0.06;
        const delta = end.distanceTo(this.plant);
        if (this.swing >= 1 && (delta > 0.66 || (delta > 0.13 && (ready || rig.speed < 0.05)))) {
            this.swing = 0;
            this.start.copy(this.plant);
            this.dest.copy(end).addScaledVector(rig.velocity, 0.13);
        }
        if (this.swing < 1) {
            this.swing = Math.min(1, this.swing + H * 5.8);
            this.plant.lerpVectors(this.start, this.dest, smooth(this.swing));
        }
        end.copy(this.plant);
        end.y += Math.sin(this.swing * Math.PI) * 0.28;
    }
}
export class Rig {
    nodes = [];
    links = [];
    feet = [];
    fixed = [];
    tail = [];
    origin = new V();
    velocity = new V();
    input = new V();
    time = 0;
    phase = 0;
    speed = 0;
    stun = 0;
    constructor(form) {
        this.form = form;
        this.angle = [0.48, 0.94, 0.42, 0.92][form];
        this.turn();
        this.core = this.anchor(0, [2.31, 1.47, 1.31, 0.82][form], [0, 0.38, 0.15, 0.36][form], 0.25);
        this.core.weight = 0.32;
        if (form === 3) this.serpent();
        else this.walker();
    }
    turn() {
        this.cos = Math.cos(this.angle);
        this.sin = Math.sin(this.angle);
    }
    rotate(o, out) {
        return out.set(o.x * this.cos + o.z * this.sin, o.y, o.z * this.cos - o.x * this.sin);
    }
    local(o, out) {
        return this.rotate(o, out).add(this.origin);
    }
    add(p, r, w = 1) {
        const n = new Particle(p, r, w);
        n.id = this.nodes.length;
        this.nodes.push(n);
        return n;
    }
    link(a, b, len) {
        this.links.push(new Distance(a, b, len));
    }
    anchor(x, y, z, r, parent) {
        const local = new V(x, y, z),
            n = this.add(this.local(local, new V()), r, 0.62);
        this.fixed.push({ n, local });
        if (parent) this.link(parent, n);
        return n;
    }
    walker() {
        const f = this.form,
            biped = f === 0,
            spider = f === 2;
        this.hip = this.anchor(
            0,
            biped ? 1.44 : spider ? 1.46 : 1.33,
            biped ? -0.03 : spider ? -0.92 : -0.94,
            0.36,
            this.core,
        );
        this.head = this.anchor(
            0,
            biped ? 3.08 : spider ? 1.36 : 1.75,
            biped ? 0.08 : spider ? 0.88 : 1.25,
            0.39,
            this.core,
        );
        this.link(this.head, this.hip);
        for (const side of [-1, 1]) {
            const phase = side > 0 ? Math.PI : 0;
            if (biped) {
                const shoulder = this.anchor(side * 0.86, 2.48, 0, 0.31, this.core);
                this.link(shoulder, this.hip);
                this.feet.push(
                    new Chain(
                        this,
                        shoulder,
                        new V(side * 1.12, 1.06, 0.32),
                        new V(side * 0.32, 0, -1),
                        0.79,
                        0.82,
                        0.33,
                        phase,
                        false,
                    ),
                );
            }
            const count = [1, 2, 4][f];
            for (let i = 0; i < count; i++) {
                const z = biped ? 0 : spider ? 0.63 - i * 0.47 : 0.69 - i * 1.53;
                const base = this.anchor(
                    side * (biped ? 0.38 : spider ? 0.49 : 0.43),
                    biped ? 1.44 : spider ? 1.18 : 1.27,
                    z,
                    0.19,
                    i || biped ? this.hip : this.core,
                );
                this.link(base, i || biped ? this.core : this.hip);
                const tip = new V(
                    side * (spider ? 2.26 - Math.abs(z) * 0.5 : biped ? 0.49 : 0.56),
                    spider ? 0.095 : 0.205,
                    spider ? z * 2.72 : z + 0.09,
                );
                const pole = spider ? new V(side * 0.35, 1, 0) : new V(side * 0.11, 0, f === 1 && i === 0 ? -1 : 1);
                const len = biped ? 0.686 : spider ? 1.24 : 0.62;
                this.feet.push(
                    new Chain(this, base, tip, pole, len, spider ? 1.67 : len, tip.y, phase + (i % 2) * Math.PI, true),
                );
            }
        }
    }
    serpent() {
        this.head = this.anchor(0, 1.53, 1.02, 0.37, this.core);
        let last = this.core;
        for (let i = 0; i < 15; i++) {
            const target = this.local(
                new V(0.82 * Math.sin(i * 0.43), Math.max(0.155, 0.48 - i * 0.067), 0.02 - i * 0.326),
                new V(),
            );
            const n = this.add(target, Math.max(0.095, 0.35 - i * 0.017));
            n.drive = 0.74;
            this.link(last, n);
            this.tail.push(n);
            last = n;
        }
    }
    slither() {
        // A backward reach pass preserves link lengths while the head leads.
        let prev = this.core.target;
        for (let i = 0; i < this.tail.length; i++) {
            const n = this.tail[i],
                q = n.target,
                len = this.links[i + 1].len;
            const lateral = Math.sin(this.time * 0.95 + this.phase * 0.34 - i * 0.67) * (0.54 + this.speed * 0.13);
            const z = 0.01 - i * 0.35;
            const tx = this.origin.x + lateral * this.cos + z * this.sin;
            const tz = this.origin.z - lateral * this.sin + z * this.cos;
            const pull = 0.068 - 0.045 * this.speed;
            const y = Math.max(n.r, 0.48 - i * 0.105),
                dy = y - prev.y;
            tmp.set(q.x - prev.x + (tx - q.x) * pull, 0, q.z - prev.z + (tz - q.z) * pull);
            if (tmp.lengthSq() < 1e-8) tmp.set(-this.sin, 0, -this.cos);
            tmp.setLength(Math.sqrt(Math.max(0.001, len * len - dy * dy)));
            q.copy(prev).add(tmp);
            q.y = y;
            prev = q;
        }
    }
    impulse() {
        if (this.stun > 0.5) return;
        this.stun = 1.38;
        for (const n of this.nodes) {
            const power = 1 + n.p.y * 0.38;
            n.last.x -= 1.45 * H * power;
            n.last.y -= 1.3 * H * power;
            n.last.z += H * (0.55 + Math.sin(n.id) * 0.56);
        }
    }
    move(x, z) {
        this.input.set(x, 0, z).clampLength(0, 1);
    }
    tick() {
        this.time += H;
        this.stun = Math.max(0, this.stun - H);
        const tone = smooth(1 - this.stun / 0.62);
        this.velocity.lerp(tmp.copy(this.input).multiplyScalar(2.5 * tone), 0.09);
        this.speed = this.velocity.length() / 2.5;
        this.origin.addScaledVector(this.velocity, H);
        if (this.speed > 0.04) {
            const delta = Math.atan2(this.velocity.x, this.velocity.z) - this.angle;
            this.angle += Math.min(0.052, Math.max(-0.052, Math.atan2(Math.sin(delta), Math.cos(delta))));
            this.turn();
        }
        this.phase += H * (1.5 + this.speed * 8.4);
        const sway = Math.sin(this.time * 2.45) * 0.029 + this.speed * Math.cos(2 * this.phase) * 0.052;
        for (const { n, local } of this.fixed) {
            this.local(local, n.target);
            n.target.y += sway;
        }
        for (const c of this.feet) c.solve(this);
        if (this.tail.length) this.slither();
        for (const n of this.nodes) n.integrate(tone);
        // A planted foot is a stationary end effector. Release it under impact.
        for (const c of this.feet)
            if (c.foot) {
                const locked = c.swing === 1 && tone === 1;
                c.tip.weight = locked ? 0 : 1;
                if (locked) {
                    c.tip.p.copy(c.tip.target);
                    c.tip.last.copy(c.tip.p);
                }
            }
        for (let i = 0; i < 6; i++) {
            for (const c of this.links) c.solve();
            for (const n of this.nodes) n.ground();
        }
    }
}
