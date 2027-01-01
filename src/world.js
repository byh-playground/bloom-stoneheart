import { Tide } from './tide.js';
import { Hunt } from './hunt.js';
import { ROCK_IDS, DENSITY } from './island.js';
import { Body } from './body.js';
import { Mineral } from './field.js';
import { RADIUS, LIMIT, ACTIVE, META, MAP, INST, WIDTH, MAX, region } from './island.js';
import { Vector3 } from 'three';
const delta = new Vector3();
const sq = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
class Creature extends Body {
    active = false;
    kick = new Vector3();
    freeze = 0;
    bond = 0;
    trust = 0;
    wounds = {};
    interrupt() {
        this.action = this.rig.strike = null;
    }
    expand(xp) {
        const ratio = xp / (90 + xp);
        this.rig.bonus = ratio;
        this.limit = this.base * (1 + ratio * 1.6);
        this.massTime = 0;
        const cap = this.base + Math.floor(ratio * 36);
        if (cap < this.slots.length) this.slots.splice(cap);
        while (this.slots.length < cap) this.slots.push(this.catalog[this.slots.length]);
    }
    breakOff(remove) {
        const lost = [],
            pending = [],
            keep = [],
            empty = [];
        for (const s of this.stones) {
            if (remove.has(s)) lost.push(s);
            else if (s.stage === 1) pending.push(s);
            else keep.push(s);
        }
        const retained = keep.concat(pending);
        const kept = new Set(retained.map((s) => s.slot));
        for (const slot of this.slots) if (!kept.has(slot)) empty.push(slot);
        this.slots.splice(0, this.slots.length, ...retained.map((s) => s.slot), ...empty.sort((a, b) => a.id - b.id));
        this.field.count = this.field.reserved = this.stones.length = 0;
        this.rig.clear();
        for (const s of keep) this.seat(s);
        this.stones.push(...pending);
        this.field.reserved += pending.length;
        this.field.cooldown = 0;
        return lost;
    }
    tick() {
        if (this.rig.load !== this.lastMassCount || this.age >= this.massTime) {
            let mass = 0;
            for (const s of this.stones) if (s.stage === 2) mass += DENSITY[s.ore];
            this.mass = mass;
            this.excess = Math.max(0, mass / this.limit - 1);
            this.rig.resize(
                1 +
                    Math.min(
                        0.29,
                        (this.rig.bonus || 0) * 0.11 * Math.min(1, this.count / this.base) +
                            Math.max(0, this.count - this.base) * 0.005,
                    ),
            );
            this.rig.pace =
                Math.min(
                    1.2,
                    Math.max(0.68, 1 + (1 - mass / Math.max(1, this.count)) * 0.33 + (this.rig.bonus || 0) * 0.06),
                ) /
                (1 + this.excess * 0.4);
            this.lastMassCount = this.rig.load;
            this.massTime = this.age + 0.3;
        }
        super.tick();
    }

    life = 0;
    hunt = 0;
    constructor(form, land, id, x, z) {
        super(form, land);
        this.anatomy();
        this.limit = this.base;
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
        this.rig.grow(s.slot, DENSITY[s.ore]);
        this.field.count++;
    }
    settle() {
        for (const s of this.stones) if (s.stage === 1) this.commit(s);
    }
    wake(warm = true) {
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
        if (warm) for (let i = 0; i < 5; i++) this.tick();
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
        this.interrupt();
        this.wounds = {};
        this.slots.splice(0, this.slots.length, ...this.catalog.slice(0, this.slots.length));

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
    visited = 1;
    constructor(form = 0) {
        this.player = this.spawn(form, 0, 0);
        this.player.active = true;
        this.hunt = new Hunt(this);
        this.tide = new Tide(this);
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
        d.slots = this.player.catalog.map((s) => [...s.scale, s.color]);
        d.stones = this.rocks.map((s) => [...s.scale, s.ore]);
        d.wild = true;
        return d;
    }
    change(form) {
        const old = this.player;
        if (old.rig.form === form) return;
        if (old.rig.flight || old.action || old.rig.stun) {
            this.hunt.say('자세를 회복한 뒤 전환하세요');
            return;
        }
        if (this.hunt.study[form] < 100) {
            this.hunt.say('구조 미습득 · 가까이서 관찰하세요');
            return;
        }
        this.hunt.cancel();

        const owned = old.stones.slice();

        old.release();
        this.player = new Creature(form, this, old.id, old.p.x, old.p.z);
        this.creatures[0] = this.player;
        for (const c of this.near) if (c.action?.b === old) c.action.b = this.player;
        this.player.rig.input.copy(old.rig.input);
        this.player.active = true;
        this.player.expand(this.hunt.xp);
        const next = this.player;
        for (const s of owned.slice(0, next.slots.length)) {
            this.flying.delete(s);
            s.flying = false;
            s.launch(next.slots[next.field.reserved++], next.rig);
            s.elapsed = -next.field.reserved * 0.022;
            next.stones.push(s);
        }
        next.field.cooldown = 0.45;
        this.hunt.say('형태 전환 · 보유 광물 재조립');
    }
    spawn(form, x, z) {
        const c = new Creature(form, this, ++this.serial, x, z);
        this.creatures.push(c);
        return c;
    }
    make(x, z) {
        const s = new Mineral(this.rocks.length, x, z, this.random);
        s.ore = region(x, z);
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
    nearest(p, radius, ore = -1) {
        let best = radius * radius,
            next = null;
        const right = this.cell(p.x + radius),
            bottom = this.cell(p.z + radius),
            left = this.cell(p.x - radius);
        for (let j = this.cell(p.z - radius); j <= bottom; j++)
            for (let i = left; i <= right; i++) {
                for (const s of this.cells[j * 16 + i]) {
                    if (ore >= 0 && s.ore !== ore) continue;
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
    split(c) {
        if (
            !c ||
            c === this.player ||
            c.action ||
            c.freeze > 0 ||
            c.count !== c.slots.length ||
            this.creatures.length >= LIMIT
        )
            return false;
        // Budding gives a new heart 14 real pieces from its parent.
        const child = this.spawn(c.rig.form, c.p.x, c.p.z);
        child.p.addScaledVector(delta.set(Math.cos(c.course), 0, Math.sin(c.course)), 2.2).clampLength(0, RADIUS);
        for (const s of c.detach(14)) child.seat(s);
        c.nextBud = c.life + 48;
        child.hunt = 18;
        child.kin = !!c.kin;
        if (child.kin) child.bond = 2;
        child.home.copy(child.p);

        this.births++;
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
                c.interrupt();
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
            if (c.bond >= 2 && other.bond >= 2) continue;
            if (other === this.player && c.bond >= 1) continue;
            if (other === this.player && c.active && c.bond < 0 && c.count > 8 && sq(p, other.p) < 64) {
                prey = other;
                continue;
            }
            if (other === this.player && !c.active) continue;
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
            if (this.tide.ending === 2 && form !== 3 && other === this.player && d > 12 && d < 225) friend = other;
            if (form === 1 && other.rig.form === 1 && d < 150 && d > 16) friend = other;
        }
        let x, z;
        const food = c.field.cooldown < 0.3 && c.count < c.slots.length ? this.nearest(p, 10) : null;
        if (c.bond >= 1) {
            if (sq(c.p, this.player.p) > 6) friend = this.player;
            if (c.bond >= 2 && threat && sq(this.player.p, threat.p) < 22) {
                prey = threat;
                threat = null;
            }
        }
        if (this.tide.ending === 1 && prey && Math.hypot(prey.p.x + 14, prey.p.z - 10) < 10) prey = null;
        if (prey === this.player && this.ticks < this.hunt.safeUntil) prey = null;
        if (threat) {
            x = p.x - threat.p.x;
            z = p.z - threat.p.z;
        } else if (prey && c.hunt <= 0 && (c.count < c.slots.length || c.bond !== 0)) {
            x = prey.p.x - p.x;
            z = prey.p.z - p.z;
            if (x * x + z * z < 5.6) {
                const parts = prey.stones.filter((s) => s.stage === 2 && s.slot.chain >= 0);
                const target =
                    parts.length && this.random() < 0.42 ? parts[Math.floor(this.random() * parts.length)].slot.id : -1;
                if (c.active && prey.active) {
                    if (this.hunt.attack(c, prey, target, 0.58)) c.hunt = 3.25;
                } else if (prey !== this.player && !prey.active && !c.active) {
                    prey.release();
                    c.hunt = 12;
                }
            }
        } else if (c.bond >= 1 && friend === this.player) {
            x = friend.p.x - p.x;
            z = friend.p.z - p.z;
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
            if (c.action) continue;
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
        this.hunt.observe();
    }
    tick() {
        this.ticks++;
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

        this.hunt.step(this.player);
        this.player.p.clampLength(0, RADIUS);
        const flag = 1 << region(this.player.p.x, this.player.p.z);
        if (!(this.visited & flag)) {
            this.hunt.reward(15);
            this.hunt.say('새 서식지 · 공명 +15');
        }
        this.visited |= flag;
        if (this.ticks % 30 === 0) this.ecology();
        for (const c of this.near) {
            if (this.creatures.includes(c)) this.hunt.step(c);
            c.p.clampLength(0, RADIUS);
        }
        this.tide.tick();
    }
    save() {
        // Older readers still see unseated stones on the ground. Reclaim their IDs
        // before the first tick so a reload cannot turn a shape change into a loss.
        const ground = [];
        for (const s of this.rocks)
            if (s.stage !== 2) {
                const p = s.stage === 1 ? s.from : s.p;
                ground.push(s.id, Math.round(p.x * 100), Math.round(p.z * 100));
            }
        return {
            version: 1,
            tide: this.tide.save(),
            evolution: { xp: this.hunt.xp, study: this.hunt.study, fallen: this.hunt.fallen },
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
                {
                    order: c.slots.map((s) => s.id),
                    pulls: c.stones
                        .slice(c.count)
                        .map((s) => [s.id, s.elapsed, ...s.p.toArray(), ...s.q.toArray(), ...s.spin.toArray()]),
                    bond: c.bond,
                    kin: c.kin,
                    trust: c.trust,
                    rescued: c.rescued,
                    fought: c.fought,
                    wounds: c.wounds,
                },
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
            for (const [type, x, z, age, span, course, hunt, shed, bud, ids, extra] of data.actors) {
                if (
                    ![0, 1, 2, 3].includes(type) ||
                    ![x, z, age, span, course, hunt, shed].every(Number.isFinite) ||
                    Math.hypot(x, z) > 49
                )
                    throw Error();
                const c = w.spawn(type, x, z);
                if (extra) {
                    if (w.creatures.length === 1) c.expand(data.evolution.xp);
                    if (
                        extra.order.length !== c.slots.length ||
                        new Set(extra.order).size !== c.slots.length ||
                        extra.order.some((i) => !Number.isInteger(i) || i < 0 || i >= c.slots.length)
                    )
                        throw Error();
                    c.slots.splice(0, c.slots.length, ...extra.order.map((i) => c.catalog[i]));
                    for (const k of ['bond', 'kin', 'trust', 'rescued', 'fought', 'wounds']) c[k] = extra[k];
                }
                c.life = age;
                c.span = span;
                c.course = course;
                c.hunt = hunt;
                c.shed = shed;
                c.nextBud = bud;
                for (const id of ids) c.seat(use(id, x, z));
                for (const pull of extra?.pulls ?? []) {
                    const [id, elapsed] = pull,
                        stone = w.rocks[id];
                    if (
                        !stone ||
                        stone.slot ||
                        !used.has(id) ||
                        pull.length !== 13 ||
                        !pull.every(Number.isFinite) ||
                        c.field.reserved >= c.slots.length
                    )
                        throw Error();
                    w.take(stone);
                    stone.launch(c.slots[c.field.reserved++], c.rig);
                    stone.elapsed = elapsed;
                    stone.p.fromArray(pull, 2);
                    stone.q.fromArray(pull, 5);
                    stone.spin.fromArray(pull, 9);
                    c.stones.push(stone);
                }
            }
            if (used.size !== w.rocks.length) throw Error();
            for (const key of ['seed', 'ticks', 'visited', 'births', 'deaths']) {
                if (!Number.isSafeInteger(data[key])) throw Error();
                w[key] = data[key];
            }
            w.player = w.creatures[0];
            w.hunt = new Hunt(w);
            w.tide = new Tide(w, data.tide);
            if (data.evolution)
                Object.assign(w.hunt, {
                    xp: data.evolution.xp,
                    study: data.evolution.study.slice(),
                    fallen: data.evolution.fallen,
                });
            w.player.wake(false);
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
        this.hunt.write(out);
        this.tide.write(out);
        out[META] = player.stones.length;
        for (let index = 0; index < player.stones.length; index++) out[ROCK_IDS + index] = player.stones[index].id;
        out[META + 1] = this.creatures.length - 1;
        out[META + 2] = this.births;
        out[META + 3] = this.deaths;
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
        const put = (s, scale, color, id, c = null) => {
            if (i >= out.length) return;
            s.p.toArray(out, i);
            s.q.toArray(out, i + 3);
            out[i + 7] = scale[0];
            out[i + 8] = scale[1];
            out[i + 9] = scale[2];
            out[i + 10] = color;
            out[i + 11] = id;
            out[i + 12] = c?.id || 0;
            out[i + 13] = s.stage === 1 ? -2 : (s.slot?.id ?? -1);
            out[i + 14] = s.slot?.zone ?? 0;
            out[i + 15] = c?.freeze > 0 ? 4 : c?.action && !c.action.hit ? 3 : c?.bond >= 2 ? 2 : c?.bond < 0 ? 1 : 0;
            i += WIDTH;
        };
        for (const c of this.near) {
            for (const s of c.stones)
                put(
                    s,
                    s.stage === 2 ? s.slot.scale : s.scale,
                    s.stage === 2 ? s.slot.color + 10 * (c.rig.form + 1) : s.ore ? 7 + s.ore : s.scale[3],
                    s.id,
                    c,
                );
            const h = c.rig.core;
            put({ p: h.p, q: c.world }, [0.23, 0.23, 0.23], 7, -c.id, c);
        }
        for (const s of this.flying) if (sq(s.p, p) < 225) put(s, s.scale, s.ore ? 7 + s.ore : s.scale[3], s.id);
        for (let z = this.cell(p.z - 16); z <= this.cell(p.z + 16); z++)
            for (let x = this.cell(p.x - 16); x <= this.cell(p.x + 16); x++)
                for (const s of this.cells[z * 16 + x])
                    if (sq(s.p, p) < 225) put(s, s.scale, s.ore ? 7 + s.ore : s.scale[3], s.id);
        out[META + 8] = i;
        return out;
    }
}
