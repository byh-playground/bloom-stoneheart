import { Vector3 } from 'three';
import { createMotionNetwork } from '../vendor/motion.js';
import drive from './drive.json' with { type: 'json' };
import { H, clamp } from './rig.js';
const infer = createMotionNetwork(drive, 9, 5);
const delta = new Vector3(),
    sweep = new Vector3();
export class Strike {
    static choose(r, goal) {
        let selected = null,
            score = Infinity;
        for (const l of r.feet) {
            if (l.bracing || (l.foot && r.feet.filter((f) => f.foot).length < 2)) continue;
            const cost =
                l.tip.p.distanceTo(goal) + l.load * 0.45 + (l.foot && r.form === 0 ? (goal.y > 1.4 ? 1.6 : -3) : 0);
            if (cost < score) {
                selected = l;
                score = cost;
            }
        }
        return selected;
    }
    constructor(a, limb, goal, direction, charge, reach, parts) {
        this.skin = parts;
        this.direction = direction;
        this.limb = limb;
        const r = a.rig;
        this.node = limb?.tip || r.head || r.core;
        this.start = this.node.p.clone();
        this.point = goal.clone();
        this.goal = goal.clone();
        this.prev = this.start.clone().sub(goal);
        this.weight = this.lean = this.lift = 0;
        this.side = Math.sign(limb?.offset.x || 1);
        this.support = clamp((r.balance.force || 0) + (r.tail.length ? 0.6 : 0) + (r.hopping ? 0.3 : 0));
        this.input = [
            0,
            this.support,
            charge,
            clamp(goal.y / 3.4),
            clamp(this.start.distanceTo(goal) / reach),
            0,
            0,
            0,
            0,
        ];
        this.input[5 + r.form] = 1;
    }
    drive(a, act, u) {
        const r = a.rig,
            d = this.direction;
        this.input[0] = Math.min(2, u);
        const [draw, blend, lean, arc, lift] = infer(this.input);
        this.weight = clamp(blend);
        this.lean = lean;
        this.lift = lift;
        this.point.copy(this.goal).addScaledVector(d, -draw * 1.85 + 0.21 * lean);
        this.point.x += this.side * d.z * arc;
        this.point.z -= this.side * d.x * arc;
        this.point.y += lift;
        if (u < 0) this.point.lerp(this.start, 0.72);
        if (u < 0.65) {
            const turn = Math.atan2(d.x, d.z) - r.angle;
            r.angle += Math.max(-0.13, Math.min(0.13, Math.atan2(Math.sin(turn), Math.cos(turn))));
            r.turn();
        }
        if (u > 0 && u <= 1) {
            const push = (this.limb ? 4.7 : 11.6) + act.charge * 1.65;
            const distance = delta.subVectors(this.goal, a.p).dot(d);
            if (distance > 0.55) a.p.addScaledVector(d, H * push * (0.8 + 0.2 * this.support));
        }
    }
    // Sweep the striking end in the contacted stone's relative frame.
    touches(contact, radius) {
        delta.subVectors(this.node.p, contact);
        sweep.subVectors(delta, this.prev);
        const along = clamp(-this.prev.dot(sweep) / (sweep.lengthSq() || 1));
        const gap = sweep.multiplyScalar(along).add(this.prev).length();
        this.prev.copy(delta);
        if (gap <= this.node.r + radius) return true;
        for (const s of this.skin) {
            if (s.stage !== 2) continue;
            const sc = s.slot.scale;
            if (s.p.distanceToSquared(contact) <= (radius + Math.max(sc[0], sc[1], sc[2])) ** 2) return true;
        }
        return false;
    }
}
