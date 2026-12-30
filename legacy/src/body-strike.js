import { deterministicMath as M } from './gamekit/deterministic.js';
import { DT, TPS } from './time.js';
import { scale, clamp } from './world-display-shared.js';
import { snakeWrapClear } from './rig.js';

const available = (a) =>
    a.life && !a.air && !a.grit && !a.recover && !a.evade && !a.roll && !a.rollAngle && !a.snakeLoss && !a.escapeGoal;
const free = (a, id, i) => (a.footIds ? !a.footIds.includes(id) : a.form === 3 || i >= 2);
function closest(w, a) {
    let best,
        range = 100 * scale(a.ids.length);
    for (const b of w.actors) {
        if (a === b || !b.life || !w.engageIntent(a, b)) continue;
        const d = M.hypot(b.x - a.x, b.y - a.y) - (a.aim === b.id ? 12 : 0);
        if (d < range && w.tacticalClear(a, b.x, b.y)) {
            range = d;
            best = b;
        }
    }
    return best;
}

function pick(w, a, s) {
    const m = w.rockMotion;
    if (a.form === 3) {
        const n = Math.min(12, a.ids.length);
        return Array.from(a.ids).slice(0, s.heavy ? n : Math.min(4, n));
    }
    const candidates = Array.from(a.ids).filter((id, i) => free(a, id, i) && !m.special[id]);
    const rank = (id) => (m.x[id] - a.x) * s.x + (m.y[id] - a.y) * s.y;
    candidates.sort((i, j) => rank(j) - rank(i) || i - j);
    return candidates.slice(0, a.form === 1 ? 4 : a.form === 2 ? 2 : 1);
}
function interrupt(a) {
    a.strike = null;
    a.wind = 0;
    a.attackLimb = -1;
    a.target = -1;
    a.throwId = -1;
    a.cool = Math.max(a.cool, 9);
}
export class BodyStrike {
    static command(w, c) {
        const a = w.p;
        if (c.type === 'special') return BodyStrike.start(w, a, true, closest(w, a));
        if (c.type === 'leap' && w.leap(a) && a.strike) interrupt(a);
        if (c.type === 'roll' && w.roll(a) && a.strike) interrupt(a);
    }
    static start(w, a, heavy, b) {
        if (!available(a) || (a.strike && (!heavy || a.strike.heavy)) || !a.ids.length || (heavy && a.specialCd))
            return false;
        const dx = b ? b.x - a.x : a.fx,
            dy = b ? b.y - a.y : a.fy,
            d = M.hypot(dx, dy) || 1;
        const s = {
            heavy,
            distance: b ? d : 150,
            x: dx / d,
            y: dy / d,
            start: w.t,
            active: false,
            hit: new Set(),
            target: b?.id ?? -1,
        };
        s.ids = pick(w, a, s);
        if (!s.ids.length) return false;
        w.cancelWind(a);
        a.strike = s;
        if (!heavy && b && a.form !== 3) {
            a.attackLimb = w.attackLeg(a, b);
            a.target = b.id;
            a.attackX = b.x;
            a.attackY = b.y;
            a.throwId = w.projectile(a, b);
            if (a.throwId >= 0) s.ids = [a.throwId, ...s.ids.filter((id) => id !== a.throwId)];
        }
        if (heavy) a.specialCd = TPS * 2;
        w.event('strike', a.x, a.y, a.id, s.target);
        Object.assign(w.events.at(-1), { form: a.form, rock: s.ids[0], heavy });
        return true;
    }
    static advance(w, a) {
        if (a.specialCd > 0) a.specialCd--;
        if (!a.strike) {
            if (!a.form || a.wind || w.projectileCombat) return false;
            const b = available(a) ? closest(w, a) : null;
            a.aim = b?.id ?? -1;
            if (!a.cool && b) BodyStrike.start(w, a, false, b);
            if (!a.strike) return true;
        }
        return BodyStrike.step(w, a);
    }
    static step(w, a) {
        const s = a.strike;
        if (a.grit || a.evade || a.roll || a.snakeLoss || !s.ids.some((id) => w.rockMotion.owner[id] === a.id)) {
            interrupt(a);
            return true;
        }
        a.aim = s.target;
        const age = w.t - s.start;
        s.age = age;
        if (!s.heavy && a.form !== 3)
            a.wind = a.form === 2 && age > 0 ? Math.max(0, (8 - age) * 1.25) : Math.max(0, 12 - age * 1.5);
        s.active = false;
        if (s.heavy && a.form === 2) return BodyStrike.pounce(a, s, age);
        BodyStrike.drive(a, s, age);
        const wind = s.heavy ? 4 : 2,
            span = s.heavy ? 6 : a.form === 2 ? 6 : 4;
        s.active = age > wind && age <= wind + span;
        if (age > wind + span + 2) interrupt(a);
        return true;
    }
    static drive(a, s, age) {
        if (a.form === 1 && age === (s.heavy ? 4 : 2)) {
            const speed = s.heavy ? 475 : 225;
            a.vx = s.x * speed;
            a.vy = s.y * speed;
        }
        if (a.form === 3 && age === 2) {
            a.vx = s.x * 240;
            a.vy = s.y * 240;
        }
    }
    static pounce(a, s, age) {
        if (age === 3) {
            a.air = 1;
            a.grounded = 0;
            a.vz = 152;
            a.vx = s.x * clamp((s.distance - 36) * 1.9, 40, 155);
            a.vy = s.y * clamp((s.distance - 36) * 1.9, 40, 155);
        }
        if (age > 3 && !a.air) s.landed ??= age;
        s.active = age > 3 && a.vz <= 0 && (!s.landed || age === s.landed);
        if (age > s.landed || age > 30) interrupt(a);
        return true;
    }
}
function curve(a, s, j) {
    const t = s.age,
        k = scale(a.ids.length);
    if (!a.form)
        return [k * (clamp((t - 3) / 4, 0, 1) * 48 - 5), k * (t < 5 ? 6 * t : Math.max(-12, 30 - (t - 4) * 14)), 0];
    if (a.form === 1) return [k * clamp((t - 2) / 2, 0, 1) * 19, 0, 0];
    if (a.form === 2) {
        const reach = s.heavy ? clamp((t - 6) / 3, 0, 1) * 27 : Math.max(0, 1 - Math.abs(t - 4 - j * 3) / 2) * 42;
        return [k * reach, s.heavy ? -8 : 0, (j ? 1 : -1) * 4];
    }
    if (!s.heavy) return [k * (1 - j / 4) * clamp((t - 2) / 2, 0, 1) * 43, 0, 0];
    const u = j / Math.max(1, s.ids.length - 1);
    return [k * 44 * (1 - u) * clamp((t - 3) / 3, 0, 1), 0, k * 42 * (0.4 + u) * clamp((t - 7) / 3, -1, 1)];
}
// Only move owned stones. The contact pass sweeps these very same centres.
export function captureBeforeStrike(w, prior, point) {
    const out = { x: 0, y: 0, z: 0 },
        m = w.rockMotion;
    for (const r of w.rocks) if (m.owner[r.id] >= 0) prior.set(r.id, point(w, r, out));
    // Rebuild from last tick's unmodified IK sockets. The swept start stays at the visible pose.
    for (const a of w.actors) {
        if (!a.strikeRest) continue;
        for (const { id, x, y, z, serial, planted } of a.strikeRest) {
            if (m.owner[id] !== a.id || w.rocks[id].serial !== serial) continue;
            m.x[id] = x;
            m.y[id] = y;
            m.z[id] = z;
            m.planted[id] = planted;
        }
        a.strikeRest = null;
    }
    return out;
}
export function strikePose(w, prior) {
    for (const a of w.actors) if (a.strike?.age && a.life) pose(w, a, prior);
}
function pose(w, a, prior) {
    const s = a.strike,
        m = w.rockMotion;
    a.strikeRest = [];
    s.moving = [];
    for (const [j, id] of s.ids.entries()) {
        if (m.owner[id] !== a.id) continue;
        const [reach, lift, side] = curve(a, s, j);
        const p = { x: m.x[id], y: m.y[id], z: m.z[id] },
            r = w.ownedPartRadius(a, id, m.slot[id]);
        const q = {
            x: p.x + reach * s.x - side * s.y,
            y: p.y + reach * s.y + side * s.x,
            z: Math.max(a.groundZ + r, p.z + lift),
        };
        if (!snakeWrapClear(w, q, r) || w.veinPartSweep(p, q, r)) continue;
        a.strikeRest.push({ ...p, id, serial: w.rocks[id].serial, planted: m.planted[id] });
        m.x[id] = q.x;
        m.y[id] = q.y;
        m.z[id] = q.z;
        const old = prior.getInto(id, {}) || p;
        m.setPose(id, (q.x - old.x) / DT, (q.y - old.y) / DT, (q.z - old.z) / DT);
        m.planted[id] = 0;
        if (s.active) s.moving.push(id);
    }
}

export function discoverStrikes(w, lo, context, offer) {
    for (const a of w.actors) {
        const s = a.strike;
        if (!s?.active || !a.life || a.grit) continue;
        for (const b of w.actors) {
            if (b === a || !b.life || s.hit.has(b.id) || !w.tacticalClear(a, b.x, b.y)) continue;
            clash(a, b, lo, context, offer);
        }
    }
}
function clash(a, b, lo, { shapeFor, shapeA, shapeB, swept }, offer) {
    for (const id of a.strike.moving) {
        const p = shapeFor(a, id, lo, shapeA);
        if (!p) continue;
        const move = { r: { id: -2 - a.id }, ram: a, striker: id };
        for (const part of [-1, ...b.ids]) {
            const q = shapeFor(b, part, lo, shapeB);
            if (q) offer(0, swept(p.old, p.end, q.old, q.end, p.r + q.r, p.h + q.h, lo), move, b, part);
        }
    }
}
export function strikePower(ram, b, m) {
    if (m.striker === undefined) {
        ram.rammed.add(b.id);
        return Math.min(3.4, 1.15 + (ram.mass / Math.max(24, b.mass)) * 1.05);
    }
    ram.strike.hit.add(b.id);
    return (ram.strike.heavy ? 1.65 : 0.85) + Math.min(0.95, (ram.mass / Math.max(24, b.mass)) * 0.45);
}
