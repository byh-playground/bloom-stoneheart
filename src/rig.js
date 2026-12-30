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

// Anatomical measurements only. No Particle, constraint or IK state until a stone seats.
class Mount {
    constructor(rig, local, r, kind = 'anchor') {
        this.rig = rig;
        this.local = local;
        this.r = r;
        this.kind = kind;
        this.preview = new V();
        this.live = null;
    }
    get p() {
        if (this.live) return this.live.p;
        const { rig, preview } = this;
        if (this.limb) return this.limb.preview(this, preview);
        if (this.kind === 'tail') {
            const prev = this.parent;
            return rig.rotate(tmp.subVectors(this.local, prev.local), preview).add(prev.p);
        }
        return rig.rotate(tmp.subVectors(this.local, rig.plan.core.local), preview).add(rig.core.p);
    }
}
class LimbPlan {
    constructor(plan, base, end, pole, l1, l2, r, phase, foot) {
        Object.assign(this, { base, offset: end, pole, l1, l2, phase, foot });
        this.joint = plan.mount(new V(), r * 0.78, 'joint');
        this.tip = plan.mount(end, r, 'tip');
        this.joint.limb = this.tip.limb = this;
    }
    direction(part, out) {
        const rig = part.rig,
            side = Math.sign(this.offset.x);
        if (rig.form === 2) out.set(side, part === this.joint ? 0.75 : -1, this.offset.z * 0.42);
        else if (!this.foot) out.set(side * 0.46, -0.56, part === this.joint ? -0.55 : 0.85);
        else out.set(side * 0.45, -0.25, part === this.joint ? this.pole.z : -this.pole.z);
        const x = out.x,
            z = out.z;
        out.x = x * rig.cos + z * rig.sin;
        out.z = z * rig.cos - x * rig.sin;
        return out.normalize();
    }
    preview(part, out) {
        const start = part === this.joint ? this.base : this.joint;
        const p = start.p;
        this.direction(part, out)
            .multiplyScalar(part === this.joint ? this.l1 : this.l2)
            .add(p);
        out.y = Math.max(part.r, out.y);
        return out;
    }
}
class Pattern {
    mounts = [];
    braces = [];
    feet = [];
    tail = [];
    constructor(rig) {
        this.rig = rig;
        this.form = rig.form;
        this.core = this.anchor(0, [2.31, 1.47, 1.31, 0.82][this.form], [0, 0.38, 0.15, 0.36][this.form], 0.25);
        if (this.form === 3) this.serpent();
        else this.walker();
        this.maxLinks = this.braces.length + this.feet.length * 2 + this.tail.length;
    }
    mount(local, r, kind) {
        const n = new Mount(this.rig, local, r, kind);
        this.mounts.push(n);
        return n;
    }
    anchor(x, y, z, r, parent) {
        const n = this.mount(new V(x, y, z), r);
        if (parent) this.link(parent, n);
        return n;
    }
    link(a, b) {
        this.braces.push([a, b]);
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
                    new LimbPlan(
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
                    new LimbPlan(
                        this,
                        base,
                        tip,
                        pole,
                        len,
                        spider ? 1.67 : len,
                        tip.y,
                        phase + (i % 2) * Math.PI,
                        true,
                    ),
                );
            }
        }
    }
    serpent() {
        this.head = this.anchor(0, 1.53, 1.02, 0.37, this.core);
        let last = this.core;
        for (let i = 0; i < 15; i++) {
            const target = new V(0.82 * Math.sin(i * 0.43), Math.max(0.155, 0.48 - i * 0.067), 0.02 - i * 0.326);
            const n = this.mount(target, Math.max(0.095, 0.35 - i * 0.017), 'tail');
            n.parent = last;
            this.tail.push(n);
            last = n;
        }
    }
}
class Chain {
    constructor(rig, plan) {
        const { offset, pole, l1, l2, phase, foot } = plan;
        Object.assign(this, { offset, pole, l1, l2, phase, foot });
        this.base = plan.base.live;
        this.joint = plan.joint.live;
        this.tip = plan.tip.live;
        this.plant = rig.local(offset, new V());
        this.start = this.plant.clone();
        this.dest = this.plant.clone();
        this.swing = 1;
        this.landed = false;
        if (foot) this.tip.drive = 1.52;
    }
    solve(rig) {
        const root = this.base.target,
            end = this.tip.target;
        rig.local(this.offset, end);
        if (this.foot) {
            if (rig.walking) this.step(rig, end);
            else {
                this.plant.copy(end);
                this.swing = 1;
            }
        } else {
            end.y = Math.max(this.tip.r, end.y - rig.drop);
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
    stubs = new Set();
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
        this.plan = new Pattern(this);
        this.clear();
    }
    clear() {
        const initial = this.core?.p.clone() ?? this.origin.clone().setY(0.25);
        for (const n of this.plan.mounts) {
            n.live = null;
            n.edge = null;
            n.fill = 0;
            n.capped = false;
        }
        this.nodes.length = this.links.length = this.fixed.length = this.feet.length = this.tail.length = 0;
        this.stubs.clear();
        this.phase = this.speed = 0;
        this.load = 0;
        this.walking = false;
        this.rise = 0;
        this.air = 0;
        this.vy = 0;
        this.rest = 0;
        this.stun = 0;
        this.velocity.set(0, 0, 0);
        this.drop = this.plan.core.local.y - 0.25;
        this.air = Math.max(0, initial.y - 0.25);
        this.vy = 0;
        this.core = this.add(initial, 0.25, 0.32);
        this.plan.core.live = this.core;
        this.fixed.push({ n: this.core, local: this.plan.core.local });
        this.head = null;
        this.mode = 'hop';
    }
    get support() {
        let count = 0;
        for (const c of this.feet) if (c.foot && c.landed) count++;
        return count;
    }
    get ready() {
        return this.form !== 3 && this.support >= (this.form === 0 ? 2 : 4);
    }
    grow(slot) {
        this.load++;
        const { a, b } = slot;
        const part = b || a,
            limb = part.limb;
        if (limb) {
            const parent = part === limb.joint ? limb.base : limb.joint;
            const length = part === limb.joint ? limb.l1 : limb.l2;
            const fill = b ? Math.min(1, slot.t + 0.5 / (this.form === 2 ? 3 : 2)) : 1;
            if (!part.live) {
                const n = this.add(part.p.clone(), part.r);
                part.live = n;
                n.p.lerp(parent.p, 1 - fill);
                n.last.copy(n.p);
                n.target.copy(n.p);
                part.edge = this.link(parent.live, n, length * fill);
                this.stubs.add(part);
            }
            part.fill = Math.max(part.fill, fill);
            part.edge.len = length * part.fill;
            if (!b && !part.capped) {
                part.capped = true;
                if (part === limb.tip) {
                    this.stubs.delete(limb.joint);
                    this.stubs.delete(limb.tip);
                    this.feet.push(new Chain(this, limb));
                }
            }
        } else if (!part.live) {
            const n = this.add(part.p.clone(), part.r, 0.62);
            part.live = n;
            if (part.kind === 'tail') {
                n.drive = 0.74;
                n.edge = this.link(part.parent.live, n, part.local.distanceTo(part.parent.local));
                this.tail.push(n);
            } else {
                this.fixed.push({ n, local: part.local });
                if (part === this.plan.head) this.head = n;
                for (const [x, y] of this.plan.braces) {
                    if ((x === part || y === part) && x.live && y.live)
                        this.link(x.live, y.live, x.local.distanceTo(y.local));
                }
            }
        }
        const n = part.live;
        n.payload = (n.payload || 0) + slot.scale[0] * slot.scale[1] * slot.scale[2];
        n.massWeight = n.baseWeight / (1 + 1.4 * n.payload);
        n.weight = n.massWeight;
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
        n.massWeight = n.baseWeight = w;
        n.id = this.nodes.length;
        this.nodes.push(n);
        return n;
    }
    link(a, b, len) {
        const c = new Distance(a, b, len);
        this.links.push(c);
        return c;
    }
    slither() {
        // A backward reach pass preserves link lengths while the head leads.
        let prev = this.core.target;
        for (let i = 0; i < this.tail.length; i++) {
            const n = this.tail[i],
                q = n.target,
                len = n.edge.len;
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
        this.air = this.vy = 0;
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

    locomotion(tone) {
        const snake = this.tail.length >= 3;
        const ready = this.ready;
        if (!ready && !snake) this.walking = false;
        // Ground impulses alternate between a launch and a short planting pause.
        this.rest = Math.max(0, this.rest - H);
        const wants = this.input.lengthSq() > 0.001 && tone === 1;
        if (!ready && !snake && wants && this.air === 0 && this.rest === 0) {
            this.vy = this.load < 6 ? 3.48 : 2.72;
            this.velocity.copy(this.input).multiplyScalar(this.load < 6 ? 1.8 : 2.16);
        }
        if (this.air > 0 || this.vy > 0) {
            this.vy -= 19 * H;
            this.air += this.vy * H;
            if (this.air <= 0) {
                this.air = this.vy = 0;
                this.rest = 0.104;
                this.velocity.set(0, 0, 0);
            }
        } else if (!ready && !snake) this.velocity.set(0, 0, 0);
        if (ready && !this.air && tone === 1) this.rise = Math.min(1, this.rise + H * 2.35);
        this.walking = ready && this.rise === 1 && tone === 1;
        const crawling = this.form === 2 && this.support < 8;
        this.mode = this.walking ? (crawling ? 'crawl' : 'walk') : snake ? 'slither' : ready ? 'rise' : 'hop';
        if (this.walking || snake)
            this.velocity.lerp(
                tmp
                    .copy(this.input)
                    .multiplyScalar(tone * (snake ? 1.2 + (1.3 * this.tail.length) / 15 : crawling ? 1.95 : 2.5)),
                0.09,
            );
        if (tone < 1) this.velocity.multiplyScalar(0.88);
        this.speed = this.velocity.length() / 2.5;
        this.origin.addScaledVector(this.velocity, H);
        if (this.speed > 0.04) {
            const delta = Math.atan2(this.velocity.x, this.velocity.z) - this.angle;
            this.angle += Math.min(0.052, Math.max(-0.052, Math.atan2(Math.sin(delta), Math.cos(delta))));
            this.turn();
        }
        const height = this.plan.core.local.y;
        const low = !this.load
            ? 0.25
            : this.form === 0 && this.plan.hip.live
              ? 1.32
              : this.form === 2 && this.plan.hip.live
                ? 0.64
                : this.form === 1 && this.plan.hip.live
                  ? 0.64
                  : 0.56;
        const target =
            (height - low) * (1 - smooth(this.rise) * (crawling ? 0.55 : 1)) * (1 - smooth(this.tail.length / 3));
        this.drop += (target - this.drop) * 0.155;
        if (this.walking || snake) this.phase += H * (1.5 + this.speed * 8.4);
    }
    tick() {
        this.time += H;
        this.stun = Math.max(0, this.stun - H);
        const tone = smooth(1 - this.stun / 0.62);
        this.locomotion(tone);
        const sway =
            Math.sin(this.time * 2.45) * 0.016 + (this.walking ? this.speed * Math.cos(2 * this.phase) * 0.052 : 0);
        for (const { n, local } of this.fixed) {
            this.local(local, n.target);
            n.target.y += sway - this.drop + this.air;
            if (n === this.core && !this.load) n.target.copy(this.origin).setY(0.25 + this.air);
        }
        for (const part of this.stubs) {
            const n = part.live;
            part.limb.direction(part, n.target).multiplyScalar(part.edge.len).add(part.edge.a.target);
            n.target.y = Math.max(n.r, n.target.y);
        }
        for (const c of this.feet) c.solve(this);
        if (this.tail.length) this.slither();
        for (const n of this.nodes) n.integrate(tone);
        for (const c of this.feet)
            if (c.foot) {
                if (c.tip.p.y <= c.tip.r + 0.035 && !this.air) c.landed = true;
                const locked = c.landed && this.walking && c.swing === 1;
                c.tip.weight = locked ? 0 : c.tip.massWeight;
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
