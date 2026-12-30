import { Vector3 } from 'three';
import { DENSITY, STRENGTH, HUD, PARTS, ORES, species } from './island.js';
import { H } from './rig.js';
const vec = new Vector3();
const distance = (a, b) => Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
export class Hunt {
    xp = 0;
    study = [100, 0, 0, 0];
    fallen = 0;
    event = '';
    until = 0;
    charge = -1;
    focus = 0;
    zone = 0;
    ore = 1;
    tuning = false;
    nextSwap = 0;
    lastSeen = 0;
    constructor(world) {
        this.w = world;
        this.study[world.rig.form] = 100;
    }
    say(s) {
        this.event = s;
        this.until = this.w.ticks + 245;
    }
    learn(c, points) {
        const f = c.rig.form;
        if (this.study[f] >= 100) return;
        this.study[f] = Math.min(100, this.study[f] + points);
        if (this.study[f] >= 100) {
            this.say(species[f] + ' 구조 습득 · 형태 버튼으로 재조립');
            this.reward(14);
        }
    }
    reward(points) {
        this.xp += points;
        this.w.player.expand(this.xp);
    }
    observe() {
        const p = this.w.player;
        let nearest = 6,
            seen = null;
        for (const c of this.w.near) {
            const d = distance(p, c);
            if (d < nearest) {
                seen = c;
                nearest = d;
            }
            if (d < 6 && c.count >= 12) this.learn(c, 1);
            if (
                c.bond >= 2 &&
                d < 4 &&
                c.count > 32 &&
                p.count < p.base &&
                p.count + 8 < c.count &&
                this.w.ticks >= c.share &&
                this.give(c, p, 3)
            ) {
                c.share = this.w.ticks + 1800;

                this.say('동료가 복구용 돌을 건넸어요');
            }
        }
        this.focus = seen?.id || 0;
    }
    give(a, b, n) {
        if (a.action || a.field.reserved !== a.count) return false;
        n = Math.min(n, a.count, b.slots.length - b.field.reserved);
        if (!n) return false;
        for (const s of a.detach(n)) {
            s.launch(b.slots[b.field.reserved++], b.rig);
            b.stones.push(s);
        }
        return true;
    }
    resonate(id) {
        const w = this.w,
            p = w.player,
            c = w.near.find((c) => c.id === (id || this.focus));
        if (!c || distance(p, c) > 5.5) return this.say('공명할 생물에게 가까이 다가가세요');
        if (w.ticks < c.nextGift) return this.say('같은 심장과 공명하려면 잠시 기다리세요');
        if (p.action || p.rig.stun || p.count < 10 || !this.give(p, c, 3))
            return this.say('장착이 끝난 뒤 돌 10개 이상 필요 · 상대에게 빈자리 필요');
        c.nextGift = w.ticks + 960;
        c.bond = Math.min(4, c.bond + 1);
        c.scared = 0;
        c.hunt = 10;
        if (!c.gifted && !c.kin) {
            this.reward(8);
            c.gifted = true;
        }
        this.learn(c, 32);
        this.say(species[c.rig.form] + (c.bond >= 2 ? ' · 동료가 되어 따라옵니다' : ' · 돌을 나눴어요'));
    }
    tune(zone, ore) {
        const p = this.w.player;
        if (!PARTS[zone] || !ORES[ore]) return;
        if (!p.slots.some((s) => s.zone === zone)) return this.say('현재 형태에 없는 부위예요');
        this.abortSwap();
        this.zone = zone;
        this.ore = ore;
        this.tuning = true;
        this.say(PARTS[zone] + ' · 근처 ' + ORES[ore] + '으로 교체');
    }
    abortSwap() {
        if (!this.exchange) return;
        const { fresh } = this.exchange;
        fresh.eject(this.w.player.random);
        this.w.drop(fresh);
        this.exchange = null;
    }
    swap() {
        const p = this.w.player;
        if (this.exchange) {
            const { old, fresh } = this.exchange;
            if (!this.tuning || !p.stones.includes(old) || old.slot !== fresh.slot) return this.abortSwap();
            if (!fresh.tick(p.world, fresh.slot.id)) return;
            this.exchange = null;
            this.fit(p, old, fresh);
            return;
        }
        if (p.action || !this.tuning || this.w.ticks < this.nextSwap || p.count !== p.field.reserved) return;
        this.nextSwap = this.w.ticks + 30;
        const old = p.stones.find((s) => s.slot.zone === this.zone && s.ore !== this.ore);
        if (!old) {
            if (p.stones.some((s) => s.slot.zone === this.zone)) {
                this.tuning = false;
                this.say(PARTS[this.zone] + ' 교체 완료');
            }
            return;
        }
        const fresh = this.w.nearest(p.p, 1.8, this.ore);
        if (!fresh) return;
        this.w.take(fresh);
        fresh.launch(old.slot, p.rig);
        this.exchange = { old, fresh };
    }
    fit(p, old, fresh) {
        const i = p.stones.indexOf(old);
        const slot = old.slot;
        // Replace the material on the same live joint; no hidden removal of the chain.
        const node = (slot.b || slot.a).live;
        node.payload += (DENSITY[fresh.ore] - DENSITY[old.ore]) * slot.scale[0] * slot.scale[1] * slot.scale[2];
        node.massWeight = node.baseWeight / (1 + 1.4 * node.payload);
        if (node.weight) node.weight = node.massWeight;

        fresh.p.copy(old.p);
        fresh.q.copy(old.q);
        fresh.fit = 1;
        fresh.stage = 2;
        fresh.impact = 0.19;
        fresh.elapsed = 1;
        old.eject(p.random);
        this.w.drop(old);
        p.stones[i] = fresh;
    }
    grab(id) {
        const w = this.w,
            p = w.player,
            c = w.near.find((c) => c.id === id);
        if (!c || distance(p, c) > 2.45 || p.rig.stun || p.action) return this.say('잡기 · 더 가까이 다가가세요');
        const hand = p.rig.feet.find((l) => !l.foot && !l.bracing);
        if (p.rig.form === 0 ? !hand : !p.rig.head) return this.say('잡을 수 있는 부위가 필요해요');
        this.held = c;
        this.grabUntil = w.ticks + 180;
        c.bond = -2;
        c.interrupt();
        p.rig.strike = {
            limb: hand,
            weight: 1,
            lean: 0.28,
            direction: new Vector3().subVectors(c.p, p.p).normalize(),
            point: c.rig.core.p,
        };
        this.say('잡기 · 왼클릭으로 던지기');
    }
    grip() {
        const c = this.held;
        if (!c) return;
        const w = this.w,
            p = w.player;
        if (!w.near.includes(c) || w.ticks > this.grabUntil || distance(p, c) > 3.2 || p.rig.stun || !p.rig.strike)
            return this.drop();
        const u = vec.subVectors(p.p, c.p);
        if (u.length() > 1.2) c.p.addScaledVector(u.normalize(), H * 3.5);
        c.rig.move(0, 0);
        c.interrupt();
    }
    drop(toss = false) {
        const c = this.held;
        if (!c) return;
        const p = this.w.player;
        this.held = null;
        p.interrupt();
        if (toss) {
            const power = Math.min(30, (18 * (p.rig.balance.mass + 1)) / (c.rig.balance.mass + 1));
            c.kick.subVectors(c.p, p.p).setY(0).setLength(power);
            c.rig.impulse();
            this.say('던지기 · 상대가 균형을 잃었어요');
        }
    }
    start() {
        if (this.held) {
            this.drop(true);
            return;
        }
        if (this.charge < 0 && !this.w.player.action) this.charge = this.w.ticks;
    }
    cancel() {
        this.charge = -1;
    }
    release(id, slot) {
        if (this.charge < 0) return;
        const charge = Math.min(1, (this.w.ticks - this.charge) / 90);
        this.cancel();
        const c = this.w.near.find((c) => c.id === id);
        if (!c) return this.say('공격할 생물의 부위를 누르세요');
        this.attack(this.w.player, c, slot, charge);
    }
    attack(a, b, id, charge = 0) {
        const w = this.w,
            r = a.rig,
            player = a === w.player;
        if (a.action || r.stun > 0.3 || a.count < 4 || a.freeze > 0) {
            if (player) this.say('자세를 잡은 후 공격하세요');
            return false;
        }
        const slot = b.stones.find((s) => s.slot.id === id && s.stage === 2)?.slot;
        if (id >= 0 && !slot) return false;
        const dir = new Vector3().subVectors(b.p, a.p).setY(0).normalize();
        const reach = [2.85, 3.25, 3.55, 2.95][r.form] + charge * 0.45 + (r.bonus || 0) * 0.35;
        if (distance(a, b) > reach + 0.45) {
            if (player) this.say('사거리 밖 · 더 가까이 다가가세요');
            return false;
        }
        let limb = null,
            best = Infinity;
        const goal = slot ? (slot.b || slot.a).p : b.rig.core.p;
        for (const l of r.feet) {
            if ((l.foot && r.form !== 2) || l.bracing) continue;
            const score = l.tip.p.distanceTo(goal) + (l.load || 0);
            if (score < best) {
                limb = l;
                best = score;
            }
        }
        const parts = a.stones.filter(
            (s) =>
                s.stage === 2 &&
                (limb ? (s.slot.b || s.slot.a).limb?.tip.live === limb.tip : s.slot.zone === (r.head ? 1 : 0)),
        );
        const mass = parts.reduce((t, s) => t + DENSITY[s.ore], 0) / Math.max(1, parts.length);
        const inertia = (1 + (a.excess || 0) * 0.4) * Math.sqrt(Math.max(0.4, mass) * (1 + (r.bonus || 0) * 0.45));
        const wind = (player ? 0.14 : 0.48) * inertia;
        const speed = (5.6 + charge * 4.8) / Math.pow(inertia, 0.55);
        const recovery = (0.26 + 0.23 * charge) * inertia;
        const strike = { limb, point: goal.clone(), direction: dir, weight: 0, lean: 0 };
        r.strike = strike;
        a.action = {
            b,
            id,
            charge,
            reach,
            wind,
            speed,
            recovery,
            age: 0,
            hit: false,
            strike,
            mass,
            spot: b.p.clone(),
            zone: slot?.zone ?? 0,
        };
        return true;
    }
    advance(a) {
        const act = a.action;
        if (!act) return;
        const { b, wind, recovery, strike, spot, reach } = act;
        act.age += H;
        const u = (act.age - wind) / 0.135;
        strike.weight = u < 0 ? (0.5 * act.age) / wind : Math.max(0, 1 - Math.abs(u - 1) * 0.55);
        strike.lean = u < 0 ? (-0.31 * act.age) / wind : 0.65 * Math.max(0, 1 - Math.abs(u - 1));
        if (u < 0) strike.point.copy(a.rig.core.p).addScaledVector(strike.direction, -0.85);
        else {
            const v = b.stones.find((s) => s.slot.id === act.id);
            strike.point.copy(v?.p || b.rig.core.p);
        }
        if (u >= 0 && u <= 1) a.p.addScaledVector(strike.direction, H * (1.9 + act.charge * 1.7));
        if (u >= 1 && !act.hit) {
            act.hit = true;
            const contact = b.stones.find((s) => s.slot.id === act.id)?.p || b.rig.core.p;
            const canReach = !strike.limb || strike.limb.tip.p.distanceTo(contact) < (strike.limb.foot ? 1.45 : 1.15);
            const current = vec.subVectors(b.p, a.p);
            if (
                canReach &&
                this.w.creatures.includes(b) &&
                current.length() <= reach &&
                current.dot(strike.direction) >= -0.25 &&
                spot.distanceTo(b.p) < 1.6 &&
                a.scared <= 0
            )
                this.impact(a, act);
            else if (a === this.w.player) this.say('빗나감 · 회복 중');
        }
        if (act.age > wind + 0.16 + recovery) a.interrupt();
    }
    impact(a, act) {
        const { b, id, speed, mass, strike } = act,
            w = this.w;
        const player = a === w.player;
        const s = b.stones.find((s) => s.slot.id === id && s.stage === 2);
        if (id >= 0 && !s) return;
        const zone = s?.slot.zone ?? 0;
        const guard = b.stones.filter((r) => r.slot.zone === 0 && r.stage === 2);
        const exposed = guard.length < 3;
        if (!s && !exposed) {
            act.id = guard.at(-1).slot.id;
            return this.impact(a, act);
        }
        if (player || b === w.player) this.beat = (this.beat || 0) + 1;
        if (b === w.player && w.ticks < this.safeUntil) return;
        if (player) {
            b.bond = -3;
            this.learn(b, b.fought ? 0 : 18);
            if (!b.fought && !b.kin) this.reward(5);
            b.fought = true;
        }
        const measured = strike.limb ? vec.subVectors(strike.limb.tip.p, strike.limb.tip.last).length() / H : speed;
        const relative = Math.max(
            1,
            0.86 * speed +
                0.14 * Math.min(13, measured) +
                vec.subVectors(a.rig.velocity, b.rig.velocity).dot(strike.direction) * 0.42,
        );
        const energy = 0.5 * mass * relative ** 2 * (1 + (a.rig.bonus || 0) * 0.5);
        const strength = STRENGTH[s?.ore ?? 0] * (1 + (b.rig.bonus || 0) * 0.24);
        a.freeze = b.freeze = 0.042;
        b.kick.copy(strike.direction).multiplyScalar(Math.min(10, relative * mass * 0.85));
        if (exposed && zone === 0) {
            this.kill(a, b);
            return;
        }
        const limb = s.slot.chain;
        const key = limb >= 0 ? 10 + limb : zone;
        const damage = (b.wounds[key] || 0) + energy / strength;
        const threshold = limb >= 0 ? 31 : zone === 0 ? 21 : 26;
        b.wounds[key] = damage;
        if (damage < threshold) {
            s.impact = 0.19;
            if (player) this.say(PARTS[zone] + ' 결합 약화 · 다시 노리세요');
            return;
        }
        b.wounds[key] = 0;
        const remove = new Set();
        if (limb >= 0) {
            const chain = b.rig.plan.feet[limb];
            const distal = (s.slot.b || s.slot.a) === chain.tip;
            for (const rock of b.stones) {
                const node = rock.slot.b || rock.slot.a;
                if (rock.slot.chain === limb && node !== chain.base && (!distal || node === chain.tip))
                    remove.add(rock);
            }
        } else if (zone === 6) {
            for (const rock of b.stones) if (rock.slot.tail >= s.slot.tail) remove.add(rock);
        } else {
            const pool =
                zone === 0
                    ? guard.filter(
                          (r) =>
                              r.slot.a !== b.rig.plan.hip || r.slot !== b.catalog.find((q) => q.a === b.rig.plan.hip),
                      )
                    : b.stones.filter((r) => r.slot.zone === zone);
            for (const rock of pool.slice(-Math.max(3, Math.ceil(pool.length * 0.57)))) remove.add(rock);
        }
        const lost = b.breakOff(remove);
        for (const rock of lost) {
            if (!b.active) rock.p.copy(b.p).setY(0.7);
            rock.eject(b.random);
            rock.vel.addScaledVector(strike.direction, Math.min(5, relative * 0.41));
            w.drop(rock);
        }
        b.rig.impulse();
        // Keep the stagger shorter than a full reconstruction; leave the surviving foot usable.
        if (limb >= 0) b.rig.stun = 0.51;
        b.interrupt();
        if (player)
            this.say(
                PARTS[zone] +
                    ' 파손 · ' +
                    lost.length +
                    '개 이탈' +
                    (zone === 0 && b.stones.filter((r) => r.slot.zone === 0).length < 3 ? ' · 심장 노출' : ''),
            );
        if (b === w.player) this.say('내 ' + PARTS[zone] + ' 파손 · 파동으로 거리를 벌리세요');
    }
    kill(a, b) {
        const w = this.w;
        if (this.held === b || b === w.player) this.drop();
        b.release();
        b.interrupt();
        if (b === w.player) {
            this.cancel();
            this.abortSwap();
            this.xp = Math.floor((this.xp * 7) / 10);
            this.fallen++;
            b.expand(this.xp);
            b.p.set(0, 0, 0);
            b.rig.core.p.set(0, 0.25, 0);
            b.rig.clear();
            b.kick.setScalar(0);
            this.safeUntil = w.ticks + 600;
            this.say('심장 재생 · 공명 70%와 익힌 형태 유지');
        } else {
            w.creatures.splice(w.creatures.indexOf(b), 1);
            w.deaths++;
            if (a === w.player && !b.kin) {
                this.reward(22);
                this.learn(b, 40);
                this.say('심장 공명 +22 · ' + species[b.rig.form] + ' 구조 연구');
            }
            w.refresh();
        }
    }
    step(c) {
        if (c.freeze > 0) {
            c.freeze -= H;
            return;
        }
        this.advance(c);
        c.p.addScaledVector(c.kick, H);
        c.kick.multiplyScalar(0.92);
        c.tick();
    }
    write(out) {
        const w = this.w,
            p = w.player;
        out[HUD] = p.slots.length;
        out[HUD + 16] = p.mass || 0;
        out[HUD + 17] = p.limit;
        out[HUD + 1] = this.xp;
        out.set(this.study, HUD + 2);
        out[HUD + 6] = this.charge < 0 ? -1 : Math.min(1, (w.ticks - this.charge) / 90);
        out[HUD + 7] = p.action ? (p.action.hit ? 2 : 1) : 0;
        out[HUD + 8] = this.fallen;
        out[HUD + 9] = this.tuning ? this.zone * 10 + this.ore : -1;
        out[HUD + 10] = p.rig.bonus || 0;
        out[HUD + 11] = this.beat || 0;
        out[HUD + 12] = this.focus;
        out[HUD + 13] = w.near.find((c) => c.id === this.focus)?.bond || 0;
        out[HUD + 14] = this.held ? 1 : 0;
        out[HUD + 15] = p.stones.reduce((n, s) => n + (s.stage === 2 && s.slot.zone === 0 ? 1 : 0), 0);
        for (let i = 0; i < p.stones.length; i++) out[1650 + i] = p.stones[i].ore;
    }
}
