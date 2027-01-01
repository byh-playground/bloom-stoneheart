import { Strike } from './strike.js';
import { Vector3 } from 'three';
import { DENSITY, STRENGTH, HUD, PARTS, species } from './island.js';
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
        for (const c of this.w.near) {
            const d = distance(p, c);
            if (c.bond === 1 && d < 5 && p.rig.velocity.lengthSq() > 0.16 && c.rig.velocity.dot(p.rig.velocity) > 0) {
                c.trust = (c.trust || 0) + 1;
                if (c.trust >= 24) {
                    c.bond = 2;
                    this.say(species[c.rig.form] + '이 동료가 됐어요');
                }
            }
            if (d < 6 && c.count >= 12) this.learn(c, 1);
        }
    }
    rescue(predator, kill) {
        for (const c of this.w.near) {
            if (c === predator || c.bond < 0 || c.bond >= 2 || distance(this.w.player, c) > 8) continue;
            const attacked = c.attacker === predator.id && c.alarm > this.w.ticks;
            if (!attacked && predator.action?.b !== c) continue;
            c.bond = kill ? 2 : 1;
            c.attacker = predator.id;
            c.alarm = this.w.ticks + 1200;
            if (!c.rescued) {
                c.rescued = true;
                this.reward(8);
                this.learn(c, 18);
            }
        }
    }
    evade(dodge) {
        const p = this.w.player,
            r = p.rig;
        if (r.flight) {
            // No double jump. Only the final 120ms of descent can buffer a landing input.
            if (r.vy >= 0 || r.air / Math.abs(r.vy) > 0.12) {
                this.say('공중 · 착지 후 다시 시도하세요');
                this.until = this.w.ticks + 36;
                return;
            }
        }
        // A movement command takes priority over charging. Releasing the button must not fire.
        this.cancel();
        if (p.action) p.interrupt();
        const direction = r.input.clone();
        if (dodge && !direction.lengthSq()) direction.set(-r.sin, 0, -r.cos);
        if (!this.tryMove(dodge, direction)) {
            const waiting = r.hopping && r.air > 0;
            this.pending = { dodge, direction, until: this.w.ticks + (waiting ? 48 : r.flight ? 36 : 20) };
        }
    }
    tryMove(dodge, direction) {
        const p = this.w.player,
            r = p.rig;
        if (p.freeze > 0 || p.action || r.stun || r.air || r.flight) return false;
        if (r.hopping) r.rest = 0;
        return r.launch(dodge, direction);
    }
    start() {
        if (this.w.player.rig.flight || this.pending) return;
        if (this.charge < 0 && !this.w.player.action) this.charge = this.w.ticks;
    }
    cancel() {
        this.pending = null;
        this.charge = -1;
    }
    release(id, slot) {
        if (this.charge < 0) return;
        const charge = Math.min(1, (this.w.ticks - this.charge) / 90);
        this.charge = -1;
        const c = id <= -10 ? this.w.tide.posts[-10 - id] : this.w.near.find((c) => c.id === id);
        if (!c) return this.say('공격할 생물의 부위를 누르세요');
        this.attack(this.w.player, c, slot, charge);
    }
    static reach(r, charge) {
        return [2.85, 3.25, 3.55, 2.95][r.form] + charge * 0.45 + (r.bonus || 0) * 0.35;
    }
    static startRange(reach) {
        return reach + 0.45;
    }
    attack(a, b, id, charge = 0) {
        const w = this.w,
            r = a.rig,
            player = a === w.player;
        if (r.flight || a.action || r.stun > 0.3 || a.count < 4 || a.freeze > 0) {
            if (player) this.say('자세를 잡은 후 공격하세요');
            return false;
        }
        const slot = b.stones.find((s) => s.slot.id === id && s.stage === 2)?.slot;
        if (id >= 0 && !slot) {
            if (player) this.say('해당 부위가 떨어졌어요');
            return false;
        }
        const dir = new Vector3().subVectors(b.p, a.p).setY(0).normalize();
        const reach = Hunt.reach(r, charge);
        if (distance(a, b) > Hunt.startRange(reach)) {
            if (player) this.say('사거리 밖 · 더 가까이 다가가세요');
            return false;
        }
        const goal = b.stones.find((s) => s.slot.id === id && s.stage === 2)?.p || b.rig.core.p;
        const aim = goal.clone();
        if (!b.count) aim.y = 0.25;
        const limb = Strike.choose(r, aim);
        if (player && goal.distanceTo(a.p) > 0.55) dir.subVectors(goal, a.p).setY(0).normalize();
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
        const strike = new Strike(a, limb, goal, dir, charge, reach, parts);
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
            height: (b.stones.find((s) => s.slot.id === id)?.p || b.rig.core.p).y,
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
        if (act.age < wind) {
            const q = b.stones.find((s) => s.slot.id === act.id)?.p || b.rig.core.p;
            strike.goal.lerp(q, 0.28);
            if (a === this.w.player && !strike.limb) strike.direction.subVectors(strike.goal, a.p).setY(0).normalize();
        }
        strike.drive(a, act, u < 0 ? act.age / wind - 1 : u > 1 ? 1 + (act.age - wind - 0.135) / recovery : u);
        if (!act.hit) {
            const rock = b.stones.find((s) => s.slot.id === act.id && s.stage === 2);
            const contact = rock?.p || b.rig.core.p;
            const radius = rock ? Math.max(...rock.slot.scale.slice(0, 3)) + 0.13 : 0.51;
            const touching = strike.touches(contact, radius);
            const current = vec.subVectors(b.p, a.p);
            if (
                u >= 0.42 &&
                touching &&
                (b.post != null || this.w.creatures.includes(b)) &&
                current.length() <= reach &&
                current.dot(strike.direction) >= -0.25 &&
                spot.distanceTo(b.p) < 1.6 &&
                (!b.rig.flight || Math.abs(contact.y - act.height) < 1.05)
            ) {
                act.hit = true;
                if (b.post != null) {
                    this.w.tide.strike(b.post, act.charge);
                    a.freeze = 0.042;
                } else this.impact(a, act);
            } else if (u >= 1.12) {
                act.hit = true;
                if (a === this.w.player) this.say('빗나감 · 회복 중');
            }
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
        if (!player && b !== w.player) {
            b.attacker = a.id;
            b.alarm = w.ticks + 1200;
        }
        if (player) {
            this.rescue(b, false);
            b.bond = -3;
            this.learn(b, b.fought ? 0 : 18);
            if (!b.fought && !b.kin) this.reward(5);
            b.fought = true;
        }
        const measured = vec.subVectors(strike.node.p, strike.node.last).length() / H;
        const relative = Math.max(
            1,
            0.86 * speed +
                0.14 * Math.min(13, measured) +
                vec.subVectors(a.rig.velocity, b.rig.velocity).dot(strike.direction) * 0.42,
        );
        const energy = 0.5 * mass * relative ** 2 * (1 + (a.rig.bonus || 0) * 0.5);
        const strength = STRENGTH[s?.ore ?? 0] * (1 + (b.rig.bonus || 0) * 0.24);
        a.freeze = b.freeze = 0.042;
        const impulse = Math.min(
            10,
            (relative * mass * (0.68 + 0.17 * strike.support)) /
                Math.sqrt(Math.max(0.55, (b.mass ?? b.count) / b.base)),
        );
        b.kick.copy(strike.direction).multiplyScalar(impulse);
        a.kick.addScaledVector(strike.direction, -impulse * (0.09 + 0.15 * (1 - strike.support)));
        const node = (s?.slot.b || s?.slot.a)?.live || b.rig.core;
        node.last.addScaledVector(strike.direction, -H * impulse);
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
        if (b === w.player) this.say('내 ' + PARTS[zone] + ' 파손 · 근처 돌로 복구하세요');
    }
    kill(a, b) {
        const w = this.w;

        if (a === w.player) this.rescue(b, true);
        b.release();
        b.interrupt();
        if (b === w.player) {
            this.cancel();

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
            c.freeze = Math.max(0, c.freeze - H);
            return;
        }
        if (c === this.w.player && this.pending) {
            const { dodge, direction, until } = this.pending;
            if (this.w.ticks > until) {
                this.pending = null;
                this.say(c.rig.stun ? '균형을 되찾는 중이에요' : '착지 후 다시 시도하세요');
            } else if (this.tryMove(dodge, direction)) {
                this.pending = null;
                if (this.event.startsWith('공중')) this.until = 0;
            }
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
        out[HUD + 19] = Hunt.startRange(Hunt.reach(p.rig, 0));
        out[HUD + 18] = p.rig.flight ? p.rig.air : 0;
        out[HUD + 9] = p.rig.flight ? (p.rig.flight.dodge ? 2 : 1) : 0;
        out[HUD + 10] = p.rig.bonus || 0;
        out[HUD + 11] = this.beat || 0;
        out[HUD + 14] = this.pending ? (this.pending.dodge ? 2 : 1) : 0;
        out[HUD + 15] = p.stones.reduce((n, s) => n + (s.stage === 2 && s.slot.zone === 0 ? 1 : 0), 0);
    }
}
