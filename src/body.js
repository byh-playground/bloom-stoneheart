import { Field, STRIDE, HEADER, RANGE } from './field.js';
import { Vector3 as V, Quaternion as Q, Euler } from 'three';
import { Rig, H, smooth } from './rig.js';
const tip = new V(),
    tipGoal = new V(),
    tilt = new Q(),
    up = new V(0, 1, 0),
    delta = new V(),
    vec = new V();

class Socket {
    constructor(a, b, t, offset, scale, color, random) {
        Object.assign(this, { a, b, t, offset, scale, color });
        this.local = new Q().setFromEuler(
            new Euler(...[1, 2, 3].map(() => (color >= 6 ? 0 : (random() - 0.5) * 0.63))),
        );
        this.floor = Math.min(...scale) * 0.8;
        this.point = new V();
        this.rotation = new Q();
    }
    pose(world) {
        const { point: goal, rotation: rot } = this;
        goal.copy(this.a.p);
        if (this.b) {
            delta.subVectors(this.b.p, this.a.p);
            goal.addScaledVector(delta, this.t / (this.b.fill || 1));
            rot.setFromUnitVectors(up, delta.normalize());
        } else rot.copy(world);
        goal.add(vec.copy(this.offset).applyQuaternion(rot));
        rot.multiply(this.local);
        goal.y = Math.max(this.floor, goal.y);
        return this;
    }
}
export class Body {
    slots = [];
    age = 0;
    seed = 19374;
    get count() {
        return this.field.count;
    }
    get stones() {
        return this.field.stones;
    }
    cycle = 0;
    constructor(form = 0, habitat) {
        this.rig = new Rig(form);
        this.world = new Q().setFromAxisAngle(up, this.rig.angle);
        this.build();
        this.order();
        this.seed = 8041;
        this.field = new Field(this.slots, this.random, habitat);
    }
    random = () => {
        this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
        return this.seed / 4294967296;
    };
    piece(a, x, y, z, sx, sy, sz, color, b = null, t = 0) {
        const r = new Socket(
            a,
            b,
            t,
            new V(x, y, z),
            [sx, sy, sz],
            color ?? Math.floor(this.random() * 5),
            this.random,
        );
        this.slots.push(r);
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
        const { core, head, hip, form, feet, tail } = this.rig.plan;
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
    order() {
        const { core, hip, head, feet, tail } = this.rig.plan;
        const byNode = (n) => this.slots.filter((s) => s.a === n);
        const chest = byNode(core),
            face = byNode(head),
            waist = byNode(hip);
        // Start with a recognizable heart casing and face, then fill limbs in pairs.
        const eyes = face.filter((s) => s.color === 6);
        const front = [chest[0], face[0], face[1], ...eyes, waist[0], chest[1], chest[4], ...face].filter(Boolean);
        const pairs = feet.slice(0, feet.length / 2).flatMap((chain, i) => [chain, feet[i + feet.length / 2]]);
        // Front and rear pairs give the spider a stable four-foot crawl first.
        if (this.rig.form === 2) pairs.splice(2, 0, ...pairs.splice(6, 2));
        const groups = pairs.map((c) => this.slots.filter((s) => s.a === c.base || s.a === c.joint || s.a === c.tip));
        for (const g of groups) {
            const [base, joint, ...parts] = g;
            const path = parts.filter((s) => s.b && !s.offset.lengthSq());
            const cap = parts.find((s) => !s.b);
            g.splice(
                0,
                g.length,
                ...new Set([
                    base,
                    ...path.slice(0, path.length / 2),
                    joint,
                    ...path.slice(path.length / 2),
                    cap,
                    ...parts,
                ]),
            );
        }
        const seq = new Set(front);
        const fill = [...chest, ...waist].filter((s) => !seq.has(s));
        // Build complete opposing pairs before decorative layers. No invisible feet.
        for (const g of groups) seq.add(g[0]);
        const structural = this.rig.form === 2 ? 9 : 7;
        for (let pair = 0; pair < groups.length; pair += 2) {
            if (this.rig.form === 0 && pair === 2) {
                for (const g of groups.slice(pair)) {
                    for (const piece of g.slice(1, structural)) seq.add(piece);
                    for (let j = 0; j < 3 && fill.length; j++) seq.add(fill.shift());
                }
                continue;
            }
            for (let i = 1; i < structural; i++) {
                seq.add(groups[pair][i]);
                seq.add(groups[pair + 1][i]);
                if (i % 2 === 0 && fill.length) seq.add(fill.shift());
            }
        }
        for (let i = structural; i < Math.max(0, ...groups.map((g) => g.length)); i++) {
            for (const g of groups) if (g[i]) seq.add(g[i]);
            if (fill.length) seq.add(fill.shift());
        }
        if (tail.length) {
            for (const n of tail) {
                const pieces = byNode(n);
                seq.add(pieces[0]);
                seq.add(pieces[1]);
                if (fill.length) seq.add(fill.shift());
            }
        }
        this.slots = [...new Set([...seq, ...this.slots])];
        this.slots.forEach((s, i) => (s.id = i));
    }
    anatomy() {
        const { core, head, feet, tail } = this.rig.plan;
        this.base = this.slots.length;
        // Extra stones grow on the outside in staggered rings. Each has a physical owner.
        for (let i = 0; i < 36; i++) {
            const t = i * 2.4,
                y = ((i % 5) - 2) * 0.145;
            this.piece(core, 0.77 * Math.cos(t), y, 0.59 * Math.sin(t), 0.22, 0.245, 0.19);
        }
        this.catalog = this.slots.slice();
        this.slots.length = this.base;
        for (const [i, s] of this.catalog.entries()) {
            s.id = i;
            const n = s.b || s.a;
            s.chain = feet.findIndex((c) => c.base === n || c.joint === n || c.tip === n);
            const c = feet[s.chain];
            s.tail = tail.indexOf(n);
            s.zone = c ? (c.foot ? 4 : 2) + (c.offset.x > 0) : n === head ? 1 : s.tail >= 0 ? 6 : 0;
        }
    }
    reset() {
        this.age = 0;
        this.cycle++;
        this.field.release(this.random);
        this.rig.clear();
    }
    tick() {
        this.rig.tick();
        this.age += H;
        const { core, head } = this.rig;
        this.world.setFromAxisAngle(up, this.rig.angle);
        if (head && !this.rig.flight?.roll) {
            tipGoal.subVectors(head.target, core.target).normalize();
            tip.subVectors(head.p, core.p).normalize();
            tilt.setFromUnitVectors(tipGoal, tip);
            this.world.premultiply(tilt);
        }
        const f = this.rig.flight;
        if (f?.roll) this.world.premultiply(tilt.setFromAxisAngle(f.axis, Math.PI * 2 * f.phase));
        this.field.tick(this.rig, this.world);
    }
    get length() {
        return HEADER + this.field.capacity * STRIDE + this.rig.plan.mounts.length * 3 + this.rig.plan.maxLinks * 2;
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
            .multiplyScalar(this.count ? smooth(this.count / 2) : 0)
            .applyQuaternion(this.world)
            .add(rig.core.p);
        vec.toArray(out, 6);
        out[9] = this.field.reserved - this.count;
        out[10] = this.field.beat;
        out[11] = Number.isFinite(this.field.heading) ? this.field.heading : 0;
        out[12] = this.field.reserved < this.slots.length && Number.isFinite(this.field.heading) ? 1 : 0;
        out[13] = rig.nodes.length;
        out[14] = rig.links.length;
        out[15] = rig.support;
        out[16] = ['hop', 'rise', 'walk', 'slither', 'crawl', 'limp'].indexOf(rig.mode);
        const balance = rig.balance;
        balance.center.toArray(out, 17);
        balance.pressure.toArray(out, 20);
        out[23] = balance.contacts.length;
        for (let k = 0; k < balance.contacts.length; k++) {
            const c = balance.contacts[k];
            out[24 + 2 * k] = c.tip.id;
            out[25 + 2 * k] = c.load;
        }
        let i = HEADER;
        for (const r of this.stones) {
            r.p.toArray(out, i);
            r.q.toArray(out, i + 3);
            out[i + 7] = r.stage;
            out[i + 8] = r.slot?.id ?? -1;
            out[i + 9] = r.fit;
            out[i + 10] = r.impact;
            i += STRIDE;
        }
        i = HEADER + this.field.capacity * STRIDE;
        for (const n of rig.nodes) {
            n.p.toArray(out, i);
            i += 3;
        }
        i = HEADER + this.field.capacity * STRIDE + rig.plan.mounts.length * 3;
        for (const c of rig.links) {
            out[i++] = c.a.id;
            out[i++] = c.b.id;
        }
        return out;
    }
    get description() {
        const { rig } = this;
        return {
            form: rig.form,
            maxNodes: rig.plan.mounts.length,
            range: RANGE,
            stones: this.stones.map((s) => s.scale),
            slots: this.slots.map((s) => [...s.scale, s.color]),
        };
    }
}
