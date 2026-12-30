import { Body } from './body.js';
import { Mineral } from './field.js';
import { RADIUS, LIMIT, ACTIVE, META, MAP, INST, WIDTH, MAX, region } from './island.js';
import { H } from './rig.js';
import { Vector3 } from 'three';
const delta = new Vector3();
const sq = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
class Creature extends Body {
    active = false;
    scared = 0;
    life = 0;
    hunt = 0;
    constructor(form, land, id, x, z) {
        super(form, land);
        this.id = id;
        this.seed += id;
        this.p = this.rig.origin;
        this.p.set(x, 0, z);
        this.rig.core.p.set(x, 0.25, z);
        this.rig.clear();
        this.course = land.random() * 6.28;
        this.home = this.p.clone();
        this.shed = 0;
        this.span = 95 + land.random() * 95;
    }
    seat(s) {
        const f = this.field;
        s.launch(this.slots[f.reserved++], this.rig);
        f.stones.push(s);
        this.commit(s);
    }
    commit(s) {
        s.fit = 1;
        s.stage = 2;
        s.elapsed = 1;
        s.impact = 0;
        this.rig.grow(s.slot);
        this.field.count++;
    }
    settle() {
        for (const s of this.stones) if (s.stage === 1) this.commit(s);
    }
    wake() {
        // Rebase the sleeping skeleton once, without integrating missed time.
        const r = this.rig;
        delta.subVectors(this.p, r.core.p).setY(0);
        for (const n of r.nodes) {
            n.p.add(delta);
            n.last.copy(n.p);
            n.target.add(delta);
        }
        for (const c of r.feet) {
            c.plant.add(delta);
            c.dest.add(delta);
            c.start.add(delta);
        }
        this.active = true;
        this.field.cooldown = 0.25;
        for (let i = 0; i < 5; i++) this.tick();
    }
    detach(n) {
        const pieces = this.stones.splice(-n);
        this.field.count = this.field.reserved = 0;
        const retained = this.stones.splice(0);
        this.rig.clear();
        for (const s of retained) this.seat(s);
        this.field.cooldown = 1.4;
        return pieces;
    }
    release() {
        if (!this.active) for (const s of this.stones) s.p.copy(this.p).setY(0.5);
        this.reset();
        this.field.cooldown = 1.25;
    }
    walkFar(land) {
        const d = this.rig.input;
        this.p.addScaledVector(d, this.count > 35 ? 0.48 : 0.32).clampLength(0, RADIUS);
        this.field.cooldown -= 0.25;
        if (this.count < this.slots.length && this.field.cooldown <= 0) {
            for (let i = 0; i < 2 && this.count < this.slots.length; i++) {
                const s = land.nearest(this.p, 1.8);
                if (!s) break;
                land.take(s);
                this.seat(s);
            }
        }
    }
}
export class World {
    seed = 72819;
    random = () => {
        this.seed = (1664525 * this.seed + 1013904223) >>> 0;
        return this.seed / 4294967296;
    };
    cells = Array.from({ length: 256 }, () => new Set());
    flying = new Set();
    creatures = [];
    near = [];
    rocks = [];
    serial = 0;
    ticks = 0;
    births = 0;
    deaths = 0;
    pulse = 0;
    notice = 0;
    until = 0;
    visited = 1;
    constructor(form = 0) {
        this.player = this.spawn(form, 0, 0);
        this.player.active = true;
        this.scatter(0, 0, 14, 1.5);
        for (let i = 0; i < 8; i++) this.scatter(Math.cos(i * 0.7854) * 4.25, Math.sin(i * 0.7854) * 4.25, 10, 1.16);
        for (let i = 0; i < 188; i++) {
            const a = this.random() * Math.PI * 2,
                d = Math.sqrt(36 + this.random() * 2090),
                x = Math.sin(a) * d,
                z = Math.cos(a) * d;
            this.scatter(x, z, [14, 22, 11][region(x, z)], 1.5);
        }
        for (let i = 0; i < 26; i++) {
            const d = 12 + this.random() * 32,
                a = i * 2.4;
            const [form, x, z] = [
                [1, -4.6, -3.3],
                [2, 5, -4],
                [3, 9, 4],
                [0, -8, 5],
            ][i] ?? [i % 4, d * Math.sin(a), d * Math.cos(a)];
            const c = this.spawn(form, x, z);
            c.life = this.random() * 32;
            c.hunt = 14;
            for (let j = 0; j < (i < 4 ? [68, 78, 53, 61][i] : 15 + Math.floor(38 * this.random())); j++) {
                const s = this.make(x, z);
                c.seat(s);
            }
        }
        this.refresh();
    }
    get rig() {
        return this.player.rig;
    }
    get length() {
        return INST + MAX * WIDTH;
    }
    get description() {
        const d = this.player.description;
        d.stones = d.slots.map(() => [0.18, 0.16, 0.17, 1]);
        d.wild = true;
        return d;
    }
    change(form) {
        const old = this.player;
        if (old.rig.form === form) return;
        old.release();
        this.player = new Creature(form, this, old.id, old.p.x, old.p.z);
        this.creatures[0] = this.player;
        this.player.active = true;
        this.player.field.cooldown = 0.45;
        this.tell(1);
    }
    spawn(form, x, z) {
        const c = new Creature(form, this, ++this.serial, x, z);
        this.creatures.push(c);
        return c;
    }
    make(x, z) {
        const s = new Mineral(this.rocks.length, x, z, this.random);
        this.rocks.push(s);
        return s;
    }
    cell(v) {
        return Math.max(0, Math.min(15, Math.floor(v / 7) + 8));
    }
    bucket(p) {
        return this.cells[this.cell(p.z) * 16 + this.cell(p.x)];
    }
    scatter(x, z, n, width) {
        for (let i = 0; i < n; i++) {
            const a = i * 2.4 + this.random() * 0.3,
                d = width * Math.sqrt((i + 0.7) / n);
            const s = this.make(x + Math.sin(a) * d, z + Math.cos(a) * d);
            this.bucket(s.p).add(s);
        }
    }
    nearest(p, radius) {
        let best = radius * radius,
            next = null;
        const right = this.cell(p.x + radius),
            bottom = this.cell(p.z + radius),
            left = this.cell(p.x - radius);
        for (let j = this.cell(p.z - radius); j <= bottom; j++)
            for (let i = left; i <= right; i++) {
                for (const s of this.cells[j * 16 + i]) {
                    const d = sq(p, s.p);
                    if (d <= best) {
                        best = d;
                        next = s;
                    }
                }
            }
        return next;
    }
    guide(p) {
        const target = this.nearest(p, 100);
        return target ? Math.atan2(target.p.x - p.x, target.p.z - p.z) : NaN;
    }
    take(s) {
        if (!this.bucket(s.p).delete(s)) throw new Error('돌 소유권 중복');
    }
    drop(s) {
        this.flying.add(s);
    }
    tell(code) {
        this.notice = code;
        this.until = this.ticks + 300;
    }
    reset() {
        this.player.release();
        this.tell(1);
    }
    hit() {
        if (this.pulse > 0) return;
        this.pulse = 3;
        let scared = 0;
        for (const c of this.creatures)
            if (c !== this.player && sq(this.player.p, c.p) < 25) {
                c.scared = 3.5;
                c.rig.impulse();
                scared++;
            }
        this.tell(scared ? 2 : 3);
    }
    split(c = this.player) {
        if (c.count !== c.slots.length || this.creatures.length >= LIMIT) {
            if (c === this.player) this.tell(this.creatures.length >= LIMIT ? 5 : 4);
            return false;
        }
        // Budding gives a new heart 14 real pieces from its parent.
        const child = this.spawn(c.rig.form, c.p.x, c.p.z);
        child.p.addScaledVector(delta.set(Math.cos(c.course), 0, Math.sin(c.course)), 2.2).clampLength(0, RADIUS);
        for (const s of c.detach(14)) child.seat(s);
        c.nextBud = c.life + 48;
        child.hunt = 18;
        child.home.copy(child.p);
        if (c === this.player) this.refresh();

        this.births++;
        if (c === this.player) this.tell(6);
        return true;
    }
    refresh() {
        const p = this.player.p;
        const sorted = this.creatures
            .slice(1)
            .sort((a, b) => sq(a.p, p) - sq(b.p, p) + (a.active ? -12 : 0) - (b.active ? -12 : 0));
        this.near = sorted.filter((c) => sq(p, c.p) < (c.active ? 17 : 15) ** 2).slice(0, ACTIVE);
        for (const c of sorted) {
            if (this.near.includes(c)) {
                if (!c.active) c.wake();
            } else if (c.active) {
                c.settle();
                c.active = false;
            }
        }
    }
    steer(c) {
        const p = c.p,
            form = c.rig.form;
        let repelX = 0,
            repelZ = 0,
            threat = null,
            prey = null,
            friend = null;
        for (const other of this.creatures) {
            if (other === c) continue;
            const d = sq(p, other.p);
            if (d < 4) {
                repelX += (p.x - other.p.x) / (d + 0.02);
                repelZ += (p.z - other.p.z) / (d + 0.02);
            }
            if (other.rig.form === 3 && other.count >= 32 && form !== 3 && d < 49) threat = other;
            if (
                form === 3 &&
                c.count >= 32 &&
                other.rig.form !== 3 &&
                other.count >= 20 &&
                d < 90 &&
                (!prey || d < sq(p, prey.p))
            )
                prey = other;
            if (form === 1 && other.rig.form === 1 && d < 150 && d > 16) friend = other;
        }
        let x, z;
        const food = c.field.cooldown < 0.3 && c.count < c.slots.length ? this.nearest(p, 10) : null;
        if (c.scared > 0) threat = this.player;
        if (threat) {
            x = p.x - threat.p.x;
            z = p.z - threat.p.z;
        } else if (prey && c.hunt <= 0 && c.count < c.slots.length) {
            x = prey.p.x - p.x;
            z = prey.p.z - p.z;
            if (x * x + z * z < 2.1) {
                prey.release();
                prey.rig.impulse();
                c.hunt = 12;
                if (prey === this.player) this.tell(7);
            }
        } else if (food) {
            x = food.p.x - p.x;
            z = food.p.z - p.z;
            if (x * x + z * z < 1.4) x = z = 0;
        } else if (form === 2 && sq(c.home, p) > 42 && this.nearest(c.home, 6)) {
            x = c.home.x - p.x;
            z = c.home.z - p.z;
        } else if (friend) {
            x = friend.p.x - p.x;
            z = friend.p.z - p.z;
        } else {
            c.course += (this.random() - 0.5) * 0.55;
            x = Math.cos(c.course);
            z = Math.sin(c.course);
        }
        const k = Math.max(1, Math.hypot(x, z));
        if (p.lengthSq() > 46 ** 2) {
            repelX -= p.x * 0.04;
            repelZ -= p.z * 0.04;
        }
        c.rig.move(x / k + repelX, z / k + repelZ);
        c.scared -= 0.25;
        c.hunt -= 0.25;
    }
    ecology() {
        for (let i = this.creatures.length - 1; i > 0; i--) {
            const c = this.creatures[i];
            c.life += 0.25;
            if (c.life > c.span) {
                c.release();
                this.creatures.splice(i, 1);
                this.deaths++;
                continue;
            }
            if (c.count === c.slots.length) c.shed += 0.25;
            if (
                c.count === c.slots.length &&
                c.life > (c.nextBud ?? 55 + region(c.p.x, c.p.z) * 12) &&
                this.nearest(c.p, 7) &&
                this.creatures.length < LIMIT - 6 &&
                this.creatures.filter((o) => sq(c.p, o.p) < 64).length < 4
            )
                this.split(c);
            else if (c.count === c.slots.length && c.shed >= [16, 12, 21, 10][c.rig.form]) {
                c.shed = 0;
                for (const rock of c.detach(5)) {
                    if (!c.active) rock.p.copy(c.p).setY(1);
                    rock.eject(c.random);
                    this.drop(rock);
                }
                c.field.cooldown = 3;
            }
            this.steer(c);
            if (!c.active) c.walkFar(this);
        }
        if (this.creatures.length < 12 && this.ticks % 600 === 0) {
            const s = this.nearest({ x: this.random() * 60 - 30, z: this.random() * 60 - 30 }, 30);
            if (s) {
                this.spawn(this.serial % 4, s.p.x, s.p.z);
                this.births++;
            }
        }
        this.refresh();
    }
    tick() {
        this.ticks++;
        this.pulse = Math.max(0, this.pulse - H);
        for (const s of this.flying) {
            s.fall();
            if (!s.flying) {
                this.flying.delete(s);
                const k = Math.min(1, RADIUS / Math.hypot(s.p.x, s.p.z));
                s.p.x *= k;
                s.p.z *= k;
                this.bucket(s.p).add(s);
            }
        }
        this.player.tick();
        this.player.p.clampLength(0, RADIUS);
        this.visited |= 1 << region(this.player.p.x, this.player.p.z);
        if (this.ticks % 30 === 0) this.ecology();
        for (const c of this.near) {
            c.tick();
            c.p.clampLength(0, RADIUS);
        }
    }
    save() {
        // Persist ownership and settled positions, never transient IK or render buffers.
        const ground = [];
        for (const s of this.rocks)
            if (s.stage !== 2) {
                const p = s.stage === 1 ? s.from : s.p;
                ground.push(s.id, Math.round(p.x * 100), Math.round(p.z * 100));
            }
        return {
            version: 1,
            ground,
            seed: this.seed,
            ticks: this.ticks,
            visited: this.visited,
            births: this.births,
            deaths: this.deaths,
            actors: this.creatures.map((c) => [
                c.rig.form,
                c.p.x,
                c.p.z,
                c.life,
                c.span,
                c.course,
                c.hunt,
                c.shed,
                c.nextBud ?? null,
                c.stones.slice(0, c.count).map((s) => s.id),
            ]),
        };
    }
    static restore(data, form) {
        const w = new World(form);
        if (!data || data.version !== 1) return w;
        try {
            if (data.actors.length < 1 || data.actors.length > LIMIT) throw Error();
            const used = new Set();
            const use = (id, x, z) => {
                if (!w.rocks[id] || used.has(id) || !Number.isFinite(x + z) || Math.hypot(x, z) > 60) throw Error();
                used.add(id);
                const s = w.rocks[id];
                s.slot = null;
                s.stage = s.fit = s.impact = 0;
                s.flying = false;
                s.p.set(x, s.floor, z);
                return s;
            };
            w.creatures.length = w.near.length = 0;
            for (const b of w.cells) b.clear();
            for (let i = 0; i < data.ground.length; i += 3) {
                const s = use(data.ground[i], data.ground[i + 1] / 100, data.ground[i + 2] / 100);
                w.bucket(s.p).add(s);
            }
            for (const [type, x, z, age, span, course, hunt, shed, bud, ids] of data.actors) {
                if (
                    ![0, 1, 2, 3].includes(type) ||
                    ![x, z, age, span, course, hunt, shed].every(Number.isFinite) ||
                    Math.hypot(x, z) > 49
                )
                    throw Error();
                const c = w.spawn(type, x, z);
                c.life = age;
                c.span = span;
                c.course = course;
                c.hunt = hunt;
                c.shed = shed;
                c.nextBud = bud;
                for (const id of ids) c.seat(use(id, x, z));
            }
            if (used.size !== w.rocks.length) throw Error();
            for (const key of ['seed', 'ticks', 'visited', 'births', 'deaths']) {
                if (!Number.isSafeInteger(data[key])) throw Error();
                w[key] = data[key];
            }
            w.player = w.creatures[0];
            w.player.wake();
            w.refresh();
            return w;
        } catch {
            return new World(form);
        }
    }
    write(out) {
        const player = this.player,
            p = player.p;
        player.write(out);
        out[META] = player.stones.length;
        out[META + 1] = this.creatures.length - 1;
        out[META + 2] = this.births;
        out[META + 3] = this.deaths;
        out[META + 4] = this.pulse;
        out[META + 5] = this.ticks < this.until ? this.notice : 0;
        out[META + 6] = this.visited;
        out[META + 7] = this.ticks;
        let j = MAP;
        for (const c of this.creatures) {
            out[j++] = c.p.x;
            out[j++] = c.p.z;
            out[j++] = c.rig.form;
            out[j++] = c.count;
            out[j++] = c.id;
        }
        let i = INST;
        const put = (s, scale, color, id) => {
            if (i >= out.length) return;
            s.p.toArray(out, i);
            s.q.toArray(out, i + 3);
            out[i + 7] = scale[0];
            out[i + 8] = scale[1];
            out[i + 9] = scale[2];
            out[i + 10] = color;
            out[i + 11] = id;
            i += WIDTH;
        };
        for (const c of this.near) {
            for (const s of c.stones)
                put(
                    s,
                    s.stage === 2 ? s.slot.scale : s.scale,
                    s.stage === 2 ? s.slot.color + 10 * (c.rig.form + 1) : 7,
                    s.id,
                );
            const h = c.rig.core;
            put({ p: h.p, q: c.world }, [0.23, 0.23, 0.23], 7, -c.id);
        }
        for (const s of this.flying) if (sq(s.p, p) < 225) put(s, s.scale, s.scale[3], s.id);
        for (let z = this.cell(p.z - 16); z <= this.cell(p.z + 16); z++)
            for (let x = this.cell(p.x - 16); x <= this.cell(p.x + 16); x++)
                for (const s of this.cells[z * 16 + x]) if (sq(s.p, p) < 225) put(s, s.scale, s.scale[3], s.id);
        out[META + 8] = i;
        return out;
    }
}
