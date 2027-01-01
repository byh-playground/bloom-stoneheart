import { Vector3 } from 'three';
import { TALE, marks } from './island.js';
const dist = (p, [x, z]) => Math.hypot(p.x - x, p.z - z);
export class Tide {
    dirty = false;
    clock = 0;
    pulse = null;
    brace = 0;
    flash = 0;
    constructor(w, data = {}) {
        this.w = w;
        this.posts = marks.slice(0, 5).map(([x, z], i) => ({
            post: i,
            p: new Vector3(x, 0, z),
            count: 1,
            stones: [],
            rig: { core: { p: new Vector3(x, 1, z) } },
        }));
        this.bits =
            Number.isInteger(data?.bits) &&
            data.bits >= 0 &&
            data.bits <= 31 &&
            (data.bits < 4 || (data.bits & 3) === 3)
                ? data.bits
                : 0;
        this.open = (data?.open | 0) & 3;
        this.ending = this.bits === 31 && [1, 2].includes(data?.ending) ? data.ending : 0;
        this.after = !!(this.ending && data.after);
        this.cracks = Array.from({ length: 5 }, (_, i) => Math.max(0, Math.min(3, data?.cracks?.[i] | 0)));
    }
    save() {
        const { bits, open, ending, after, cracks } = this;
        return { bits, open, ending, after, cracks };
    }
    get paused() {
        return this.ending && !this.after;
    }
    get mask() {
        return ((this.bits & 3) === 3 ? 28 : this.open) & ~this.bits;
    }
    strike(i, charge) {
        if (!(this.mask & (1 << i))) return;
        const { hunt } = this.w;
        hunt.beat = (hunt.beat || 0) + 1;
        this.dirty = true;
        this.cracks[i] = Math.min(3, this.cracks[i] + (charge >= 0.6 ? 3 : 1));
        if (this.cracks[i] < 3) {
            hunt.say('균열 ' + this.cracks[i] + ' / 3 · 길게 눌러 강타');
            return;
        }
        this.bits |= 1 << i;
        hunt.reward(18);
        if (i < 2) hunt.study[i + 1] = 100;
        hunt.say(
            i === 0
                ? '철의 울음 · 사족 습득 · 충격 손실 감소'
                : i === 1
                  ? '푸른 울음 · 거미 습득 · 공중에서 파동 회피'
                  : this.bits === 31
                    ? '사슬이 풀렸다 · 남쪽으로 가족을 이끌자'
                    : '닻이 부서졌다',
        );
        this.pulse = null;
        this.clock = 0;
    }
    surge(x, z) {
        const w = this.w;
        this.flash = 42;
        this.x = x;
        this.z = z;
        for (const c of [w.player, ...w.near]) {
            if (Math.hypot(c.p.x - x, c.p.z - z) > 3.5 || c.rig.flight?.dodge || c.rig.air > 0.35) continue;
            c.interrupt();
            const damage = Math.min(Math.max(0, c.count - 5), c === w.player && this.bits & 1 ? 4 : 9);
            const lost = damage ? c.breakOff(new Set(c.stones.filter((s) => s.stage === 2).slice(-damage))) : [];
            for (const rock of lost) {
                rock.eject(c.random);
                w.drop(rock);
            }
            c.kick
                .set(c.p.x - x + 0.01, 0, c.p.z - z)
                .normalize()
                .multiplyScalar(9);
            c.rig.impulse();
            c.rig.stun = Math.min(0.42, c.rig.stun);
            if (c === w.player) w.hunt.say('파동에 돌 ' + lost.length + '개 이탈 · 붉은 원 밖으로!');
        }
    }
    tick() {
        if (this.ending) return;
        const w = this.w,
            a = w.player,
            r = a.rig,
            p = a.p;
        if (this.flash) this.flash--;
        if (this.bits === 31) {
            for (let i = 5; i < 7; i++)
                if (dist(p, marks[i]) < 4) {
                    this.ending = i - 4;
                    this.dirty = true;
                    w.hunt.cancel();
                    r.move(0, 0);
                }
            return;
        }
        if (!(this.open & 1)) {
            if (
                dist(p, marks[0]) < 4 &&
                a.mass >= 34 &&
                !r.air &&
                r.input.lengthSq() < 0.01 &&
                r.velocity.length() < 1.1
            )
                this.brace++;
            else this.brace = 0;
            if (this.brace >= 150) {
                this.open |= 1;
                this.dirty = true;
                w.hunt.say('철의 봉인 해제 · 붉은 닻을 부숴요');
            }
        }
        if (!(this.open & 2) && dist(p, marks[1]) < 4 && r.flight && !r.flight.dodge && r.air > 0.2) {
            this.open |= 2;
            this.dirty = true;
            w.hunt.say('수정 봉인 해제 · 붉은 닻을 부숴요');
        }
        if ((this.bits & 3) !== 3) return;
        if (this.pulse) {
            if (--this.pulse.left > 0) return;
            const { x, z } = this.pulse;
            this.pulse = null;
            this.surge(x, z);
            if (Math.hypot(x - p.x, z - p.z) > 3.5 || r.flight?.dodge || r.air > 0.35)
                for (let i = 2; i < 5; i++) if (dist({ x, z }, marks[i]) < 3.5) this.strike(i, 1);
        } else if (
            dist(p, [0, -7]) < 11 &&
            ++this.clock >= 490 - 55 * (((this.bits >> 2) & 1) + ((this.bits >> 3) & 1) + ((this.bits >> 4) & 1))
        ) {
            this.clock = 0;
            this.pulse = { x: p.x, z: p.z, left: 168 };
        }
    }
    write(d) {
        const a = this.w.player;
        d[TALE] = this.bits;
        d[TALE + 1] = this.open;
        d[TALE + 2] = this.mask;
        d[TALE + 3] = this.brace / 150;
        d[TALE + 4] = a.mass || 0;
        d[TALE + 5] = this.pulse?.left || -this.flash;
        d[TALE + 6] = this.pulse?.x ?? this.x ?? 0;
        d[TALE + 7] = this.pulse?.z ?? this.z ?? 0;
        d[TALE + 8] = this.ending;
        d[TALE + 9] = +this.after;
        d.set(this.cracks, TALE + 10);
        const act = a.action;
        d[TALE + 15] = act && !act.hit ? act.strike.weight : 0;
        if (act) act.strike.node.p.toArray(d, TALE + 16);
    }
}
