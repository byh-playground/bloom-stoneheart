import { Balance } from './balance.js';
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
        this.capacity = foot ? 1.45 : 0.62;
        this.bracing = false;
        this.load = 0;
        this.contact = false;
        if (foot) this.tip.drive = 1.52;
    }
    solve(rig) {
        const root = this.base.target,
            end = this.tip.target;
        rig.local(this.offset, end);
        const balance = rig.balance;
        this.bracing =
            balance.gait &&
            !this.foot &&
            (this === balance.brace ||
                balance.leg.swing < 1 ||
                balance.sink > 0.055 ||
                balance.error.lengthSq() > 0.115 ||
                this.swing < 1);
        if (rig.flight) {
            this.bracing = this.engaged = false;
            this.swing = 1;
            const lift = rig.flight.tuck;
            end.y = Math.max(this.tip.r + (this.foot ? 0.22 * lift : 0.1), end.y - rig.drop) + rig.air;
            end.lerp(root, (this.foot ? 0.21 : 0.33) * lift);
            this.plant.copy(end).setY(this.tip.r);
        } else if (balance.gait && (this.foot || this.bracing)) {
            const side = Math.sign(this.offset.x);
            rig.rotate(tmp.set(side * (this.foot ? 0.34 : 0.94), this.tip.r, this.foot ? -0.09 : 0.32), end).add(
                rig.origin,
            );
            if (!this.engaged) {
                this.plant.copy(end);
                if (!this.foot && this.tip.p.y > this.tip.r + 0.02) {
                    this.start.copy(this.tip.p);
                    this.dest.copy(end);
                    this.swing = 0;
                }
                this.engaged = true;
            }
            this.step(rig, end, true);
        } else if (this.foot) {
            if (rig.dragging) {
                if (!this.engaged) this.plant.copy(end);
                this.engaged = true;
                this.step(rig, end);
            } else if (rig.walking) this.strideTarget(end, false);
            else {
                this.engaged = false;
                this.plant.copy(end);
                this.swing = 1;
            }
        } else {
            this.engaged = false;
            this.swing = 1;
            end.y = Math.max(this.tip.r + 0.12, end.y - rig.drop + rig.air + (balance.gait ? 0.18 : 0));
            end.z += Math.sin(rig.phase + this.phase) * 0.46 * rig.speed * rig.cos;
            end.x += Math.sin(rig.phase + this.phase) * 0.46 * rig.speed * rig.sin;
            end.y += Math.sin(rig.time * 2.9 + this.phase) * 0.035;
        }
        if (rig.strike?.limb === this) end.lerp(rig.strike.point, rig.strike.weight);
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
    step(rig, end, limp = false) {
        const ready = Math.sin(rig.phase + this.phase) > 0.06;
        const delta = end.distanceTo(this.plant);
        const needs = limp
            ? delta > (this.foot ? 0.29 : 0.21)
            : delta > 0.66 || (delta > 0.13 && (ready || rig.speed < 0.05));
        if (
            this.swing >= 1 &&
            needs &&
            (rig.balance.canLift(this) || (rig.dragging && rig.feet.length === 1)) &&
            (!limp || rig.balance.contacts.some((c) => c !== this && c.swing === 1))
        ) {
            this.swing = 0;
            this.start.copy(this.plant);
            this.dest.copy(end).addScaledVector(rig.velocity, limp ? (this.foot ? 0.25 : 0.16) : 0.1);
            if (!limp) this.dest.addScaledVector(rig.balance.error, -0.12);
        }
        if (this.swing < 1) {
            if (!limp && this.dest.distanceTo(end) > 0.52) this.dest.lerp(end, 0.25);
            this.swing = Math.min(1, this.swing + H * (limp ? (this.foot ? 5.5 : 7.8) : 6.5));
            this.plant.lerpVectors(this.start, this.dest, smooth(this.swing));
        }
        this.strideTarget(end, limp);
    }
    strideTarget(end, limp) {
        end.copy(this.plant);
        end.y += Math.sin(this.swing * Math.PI) * (limp ? (this.foot ? 0.19 : 0.11) : 0.28);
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
    // Use only the live contact patch. A bare heart propels itself with a short pulse.
    launch(dodge, direction = this.input) {
        if (this.flight || this.rest > 0 || this.stun || this.air || this.vy > 0 || this.strike) return false;
        const b = this.balance,
            legs = this.feet.filter((c) => c.foot).length;
        const count = [2, 4, 8, 0][this.form];
        const tail = this.tail.filter((n) => n.p.y <= n.r + 0.095).length;
        const legSupport = count ? Math.min(1, (b.feet + 0.32 * b.hands) / count) : 0;
        const support = Math.max(legSupport, Math.min(0.77, tail * 0.09));
        if (!support && legs && this.rise > 0.35) return false;
        const stability = 1 / (1 + 0.48 * b.sink + 0.12 * b.error.length());
        const power = (0.72 + 0.28 * Math.sqrt(support)) * stability;
        const thrust = power / Math.sqrt(1 + (this.payload || 0) * 0.052);
        const dir = direction.clone();
        if (dodge && !dir.lengthSq()) dir.set(-this.sin, 0, -this.cos);
        const roll = dodge && !legs && !this.tail.length;
        const speed = (dodge ? (roll ? 10 : 7.8) : 2.9) * thrust;
        this.velocity.copy(dir).multiplyScalar(speed);
        this.vy = (dodge ? 4.1 : 8.6) * thrust;
        this.hopping = false;
        this.flight = { dodge, roll, axis: new V(dir.z, 0, -dir.x).normalize(), initial: this.vy, tuck: 0, phase: 0 };
        this.walking = this.dragging = false;
        this.balance.gait = false;
        for (const c of this.feet) {
            c.engaged = false;
            c.swing = 1;
            c.tip.weight = c.tip.massWeight;
        }
        return true;
    }
    fly() {
        const f = this.flight;
        this.vy -= 19 * H;
        this.air = Math.max(0, this.air + this.vy * H);
        this.origin.addScaledVector(this.velocity, H);
        this.balance.update(false);
        f.phase = clamp((1 - this.vy / f.initial) * 0.5);
        f.tuck = Math.sin(Math.PI * f.phase);
        if (this.air > 0) return;
        this.flight = null;
        this.vy = 0;
        this.rest = (f.dodge ? 0.12 : 0.08) + Math.min(0.035, this.payload * 0.009);
        this.velocity.multiplyScalar(0.18);
        this.balance.sink = Math.min(0.28, f.initial * 0.021);
        for (const c of this.feet) {
            this.local(c.offset, c.plant);
            c.swing = 1;
            c.engaged = false;
        }
    }
    clear() {
        this.flight = null;
        this.hopping = false;
        this.payload = 0;
        const initial = this.core?.p.clone() ?? this.origin.clone().setY(0.25);
        for (const n of this.plan.mounts) {
            n.live = null;
            n.edge = null;
            n.fill = 0;
            n.capped = false;
        }
        this.nodes.length = this.links.length = this.fixed.length = this.feet.length = this.tail.length = 0;
        this.stubs.clear();
        this.balance = new Balance(H);
        this.dragging = false;
        this.standing = false;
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
        this.balance.measure(this);
    }
    scale = 1;
    resize(size) {
        const f = size / this.scale;
        if (Math.abs(f - 1) < 0.00001) return;
        this.scale = size;
        for (const m of this.plan.mounts) if (!m.limb) m.local.multiplyScalar(f);
        for (const c of this.plan.feet) {
            c.l1 *= f;
            c.l2 *= f;
            c.offset.x *= f;
            c.offset.z *= f;
            if (!c.foot) c.offset.y *= f;
        }
        for (const c of this.feet) {
            c.l1 *= f;
            c.l2 *= f;
        }
        for (const e of this.links) e.len *= f;
    }
    get support() {
        return this.balance.feet;
    }

    grow(slot, density = 1) {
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
        const added = density * slot.scale[0] * slot.scale[1] * slot.scale[2];
        this.payload += added;
        n.payload = (n.payload || 0) + added;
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
            const z = (0.01 - i * 0.35) * this.scale;
            const tx = this.origin.x + lateral * this.cos + z * this.sin;
            const tz = this.origin.z - lateral * this.sin + z * this.cos;
            const pull = Math.max(0.023, 0.068 - 0.045 * this.speed);
            const y = Math.max(n.r, 0.48 - i * 0.105) + this.air * (1 - i * 0.025),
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
        this.flight = null;
        this.hopping = false;
        this.stun = 1.38;
        this.air = this.vy = 0;
        this.balance.measure(this);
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
        if (this.flight) {
            this.fly();
            return;
        }
        const snake = this.tail.length >= 3;
        const bal = this.balance;

        const limp = bal.gait;
        if (this.support >= (this.form === 0 ? 2 : 4)) this.standing = true;
        if (this.stun || !bal.force) {
            this.standing = false;
            this.rise = 0;
        }
        const ready = this.standing;
        this.dragging = this.form !== 0 && this.feet.length > 0 && this.feet.length < 4 && !this.air && !this.stun;
        const grounded = limp || this.dragging;
        bal.update(grounded || ready);
        if (!ready && !snake) this.walking = false;
        // Ground impulses alternate between a launch and a short planting pause.
        this.rest = Math.max(0, this.rest - H);
        const wants = this.input.lengthSq() > 0.001 && tone === 1;
        if (
            !grounded &&
            !ready &&
            !snake &&
            (!bal.leg || this.feet.length === 1) &&
            wants &&
            this.air === 0 &&
            this.rest === 0
        ) {
            this.hopping = true;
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
        } else if (!grounded && !ready && !snake) this.velocity.set(0, 0, 0);
        if (ready && !this.air && tone === 1) this.rise = Math.min(1, this.rise + H * 2.35);
        this.walking = ready && this.rise === 1 && tone === 1;
        const crawling = this.form === 2 && this.feet.length < 8;
        this.mode = this.dragging
            ? 'crawl'
            : limp
              ? 'limp'
              : this.walking
                ? crawling
                    ? 'crawl'
                    : 'walk'
                : snake
                  ? 'slither'
                  : ready || (bal.leg && this.feet.length > 1)
                    ? 'rise'
                    : 'hop';
        if (this.dragging) {
            this.velocity.lerp(
                tmp.copy(this.input).multiplyScalar(bal.force * (this.feet.length === 1 ? 1.24 : 1.8)),
                0.13,
            );
            this.phase += H * 9;
        } else if (limp) {
            const push = 0.48 + 1.2 * bal.leg.load;
            this.velocity.lerp(tmp.copy(this.input).multiplyScalar(push * bal.force), 0.16);
        } else if (this.walking || snake)
            this.velocity.lerp(
                tmp
                    .copy(this.input)
                    .multiplyScalar(tone * (snake ? 1.2 + (1.3 * this.tail.length) / 15 : crawling ? 1.95 : 2.5)),
                0.09,
            );
        if (tone < 1) this.velocity.multiplyScalar(0.88);
        if (ready || grounded) this.velocity.multiplyScalar(1 - 0.09 * bal.sink);
        this.speed = this.velocity.length() / 2.5;
        this.origin.addScaledVector(this.velocity, H * (this.pace ?? 1));
        if (this.speed > 0.04) {
            const delta = Math.atan2(this.velocity.x, this.velocity.z) - this.angle;
            const rate = this.walking ? 0.028 : 0.052;
            this.angle += Math.min(rate, Math.max(-rate, Math.atan2(Math.sin(delta), Math.cos(delta))));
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
        const target = this.dragging
            ? height - low + Math.min(0.18, bal.sink)
            : limp
              ? height - 1.62 + Math.min(0.29, bal.sink) + (bal.leg.contact ? 0 : 0.105)
              : (height - low) * (1 - smooth(this.rise) * (crawling ? 0.55 : 1)) * (1 - smooth(this.tail.length / 3));
        this.drop += (target + (ready ? Math.min(0.5, bal.sink) : 0) - this.drop) * 0.12;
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
            if (this.flight?.dodge) {
                const f = this.flight;
                n.target.y -= Math.min(0.4, this.rise * 0.4) * f.tuck;
                if (f.roll)
                    n.target
                        .sub(this.origin)
                        .setY(n.target.y - this.plan.core.local.y + this.drop - this.air)
                        .applyAxisAngle(f.axis, 2 * Math.PI * f.phase)
                        .add(this.origin)
                        .addScaledVector(tmp.set(0, 1, 0), this.plan.core.local.y - this.drop + this.air);
                else n.target.addScaledVector(this.velocity, (local.y - this.plan.core.local.y) * 0.05 * f.tuck);
            }
            const bal = this.balance;
            const arm = local.y - this.plan.core.local.y;
            n.target.addScaledVector(bal.shift, 0.58 + arm * 0.39);
            n.target.y -=
                0.4 * (bal.shift.x * (n.target.x - this.origin.x) + bal.shift.z * (n.target.z - this.origin.z));
            if (bal.gait) {
                const side = Math.sign(bal.brace.offset.x);
                n.target.y -= side * local.x * 0.17;
                n.target.x += arm * (side * 0.16 * this.cos + 0.24 * this.sin);
                n.target.z += arm * (-side * 0.16 * this.sin + 0.24 * this.cos);
            }
            if (this.strike)
                n.target.addScaledVector(this.strike.direction, this.strike.lean * (n === this.head ? 1 : 0.55));
            if (n === this.core && !this.load) n.target.copy(this.origin).setY(0.25 + this.air);
        }
        // Lower the trunk to keep a planted foot reachable through a turn.
        if (this.walking) {
            let lower = 0;
            // Move the most displaced foot first so an earlier chain cannot monopolize each lift.
            let first = null,
                priority = -1;
            for (const c of this.feet)
                if (c.foot && c.swing === 1) {
                    const score = this.local(c.offset, tmp).distanceTo(c.plant) - c.load * 0.06;
                    if (score > priority) {
                        first = c;
                        priority = score;
                    }
                }
            if (first) first.step(this, this.local(first.offset, first.tip.target));
            for (const c of this.feet) if (c.foot && c !== first) c.step(this, this.local(c.offset, c.tip.target));
            for (const c of this.feet)
                if (c.foot && c.swing === 1) {
                    const root = c.base.target,
                        dx = root.x - c.plant.x,
                        dz = root.z - c.plant.z;
                    const reach = Math.sqrt(Math.max(0, (c.l1 + c.l2 - 0.012) ** 2 - dx * dx - dz * dz));
                    lower = Math.max(lower, root.y - c.tip.r - reach);
                }
            for (const { n } of this.fixed) n.target.y -= Math.min(0.57, lower);
        }
        for (const part of this.stubs) {
            const n = part.live;
            part.limb.direction(part, n.target).multiplyScalar(part.edge.len).add(part.edge.a.target);
            n.target.y = Math.max(n.r, n.target.y);
        }
        for (const c of this.feet) c.solve(this);
        if (this.tail.length) this.slither();
        if (this.strike && !this.strike.limb) {
            const s = this.strike;
            s.node.target.lerp(s.point, s.weight * 0.86);
        }
        for (const n of this.nodes) n.integrate(tone);
        for (const c of this.feet) {
            const locked =
                this.strike?.limb !== c &&
                !this.flight &&
                (this.standing || this.balance.gait || this.dragging) &&
                (c.foot || c.bracing) &&
                c.swing === 1 &&
                c.tip.target.y <= c.tip.r + 0.002;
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
        this.balance.measure(this);
    }
}
