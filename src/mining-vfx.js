/** Visual ledger for actual finite vein fracture. It never creates an item,
 * modifies a pose, invents a path or declares a paid attachment. */
import { tickTime } from './time.js';
import { pigment } from './mineral-look.js';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
    same = (q, r) => q && r && q.id === r.id && q.serial === r.serial && q.generation === r.generation;
const finite3 = (r) => r && [r.x, r.y, r.z].every(Number.isFinite),
    point = (r) => ({ x: r.x, y: r.y, z: r.z }),
    veinKey = (id, gen) => `${id}:${gen}`;
const eventKey = (e) => `${e.what}:${e.generation}:${e.tick}:${e.rockSerials.join(',')}`;
const paid = (e) => e?.type === 'attach' && e.seated === true;
export function createMiningVfx() {
    const hitMap = new Map(),
        latest = new Map(),
        births = new Map();
    let last = -1,
        phase = -1;
    function reset() {
        hitMap.clear();
        latest.clear();
        births.clear();
        last = phase = -1;
    }
    function update(f, events, time, floorAt) {
        if (time < last - 1e-5 || (phase !== -1 && phase !== f.phase && f.phase === 0)) reset();
        last = time;
        phase = f.phase;
        if (!f.phase) return;
        for (const e of events) {
            if (
                e.type !== 'mine' ||
                !Number.isSafeInteger(e.tick) ||
                e.tick < 0 ||
                !Number.isInteger(e.pieces) ||
                e.pieces < 1 ||
                e.rockIds?.length !== e.pieces ||
                e.rockSerials?.length !== e.pieces ||
                !Number.isFinite(e.hp) ||
                e.hp < 0 ||
                e.hp + e.pieces > e.maxHp ||
                ![e.hitX, e.hitY, e.hitZ].every(Number.isFinite)
            )
                continue;
            const at = tickTime(e.tick),
                age = time - at;
            if (age < 0 || age > 500) continue;
            const v = f.veins?.find((v) => v.id === e.what && v.generation === e.generation && v.k === e.mat);
            if (!v) continue;
            const key = eventKey(e);
            if (hitMap.has(key)) continue;
            const strike = {
                key,
                id: v.id,
                generation: v.generation,
                mat: e.mat,
                at,
                hp: e.hp,
                maxHp: e.maxHp,
                pieces: e.pieces,
                cause: e.cause,
                who: e.who,
                x: e.hitX,
                y: e.hitY,
                z: e.hitZ,
                cx: v.x,
                cy: v.y,
                size: v.size,
                height: v.height,
                base: v.base ?? 0,
            };
            hitMap.set(key, strike);
            const vk = veinKey(v.id, v.generation),
                prior = latest.get(vk);
            if (!prior || prior.at <= at) latest.set(vk, strike);
            for (let i = 0; i < e.pieces; i++) {
                const r = f.rocks[e.rockIds[i]];
                if (
                    !finite3(r) ||
                    r.id !== e.rockIds[i] ||
                    r.serial !== e.rockSerials[i] ||
                    r.k !== e.mat ||
                    r.spent ||
                    r.special
                )
                    continue;
                const old = births.get(r.id);
                if (same(old, r)) continue;
                const floor = floorAt(r.x, r.y, r.z) + 3;
                births.set(r.id, {
                    id: r.id,
                    serial: r.serial,
                    generation: r.generation,
                    mat: r.k,
                    source: v.id,
                    sourceGeneration: v.generation,
                    at,
                    above: r.owner < 0 && r.z > floor + 0.05,
                    lastZ: r.z,
                    lastFloor: floor,
                    points: [{ ...point(r), at: time }],
                    ground: null,
                    paid: null,
                });
            }
        }
        const attachById = births.size ? new Map() : null;
        if (attachById)
            for (const e of events)
                if (
                    paid(e) &&
                    Number.isSafeInteger(e.tick) &&
                    time >= tickTime(e.tick) &&
                    time - tickTime(e.tick) <= 350
                )
                    attachById.set(e.what, e);
        for (const [id, q] of births) {
            const r = f.rocks[id];
            if (
                !same(q, r) ||
                r.spent ||
                r.special ||
                time - q.at > 6000 ||
                (q.paid && (r.owner !== q.paid.who || time - q.paid.at > 350))
            ) {
                births.delete(id);
                continue;
            }
            if (r.owner >= 0) {
                const e = attachById.get(id);
                if (e && e.serial === r.serial && e.generation === r.generation && e.who === r.owner && !q.paid)
                    q.paid = { who: e.who, at: tickTime(e.tick) };
                continue;
            }
            if (r.shot) continue;
            const floor = floorAt(r.x, r.y, r.z) + 3,
                now = r.z;
            if (
                !q.ground &&
                q.above &&
                q.lastZ > q.lastFloor + 0.05 &&
                q.lastZ > now + 0.01 &&
                now <= floor + 0.05 &&
                r.claim < 0
            ) {
                q.ground = { x: r.x, y: r.y, z: floor - 3, at: time };
            }
            if (now > floor + 0.05) q.above = true;
            q.lastZ = now;
            q.lastFloor = floor;
            const prev = q.points.at(-1);
            if (prev && time > prev.at && Math.hypot(r.x - prev.x, r.y - prev.y, r.z - prev.z) > 0.05) {
                q.points.push({ ...point(r), at: time });
                if (q.points.length > 3) q.points.shift();
            }
        }
        for (const [k, q] of hitMap) if (time - q.at > 600) hitMap.delete(k);
        for (const [k, q] of latest) if (time - q.at > 600) latest.delete(k);
    }
    return {
        reset,
        update,
        strike: (v, time) => {
            const q = latest.get(veinKey(v.id, v.generation));
            return q && time >= q.at && time - q.at <= 200 ? q : null;
        },
        event: (e) => (e?.rockSerials?.length ? hitMap.get(eventKey(e)) : null),
        fragment: (r) => {
            const q = births.get(r.id);
            return same(q, r) ? q : null;
        },
        paid: (r) => {
            const q = births.get(r.id);
            return same(q, r) && q.paid ? q.paid : null;
        },
        state: () => ({ hits: hitMap.size, fragments: births.size }),
    };
}
const DARK = [0.035, 0.045, 0.042],
    WHITE = [0.98, 0.97, 0.89];
/** Actual same-source hit face: jagged shear, mineral-specific exposed seam.
 * All points are visual material cuts at the authoritative contact, not rocks. */
export function paintMiningFace(q, time, S, z, { poly, stroke, ell, vis }, final = false) {
    if (!q) return;
    const age = time - q.at,
        limit = final ? 295 : 190;
    if (age < 0 || age >= limit) return;
    const [x, y] = S(q.x, q.y, q.z);
    if (!vis(x, y, 60)) return;
    const [cx, cy] = S(q.cx, q.cy, q.z),
        dx = x - cx,
        dy = y - cy,
        L = Math.hypot(dx, dy) || 1,
        u = dx / L,
        v = dy / L,
        px = -v,
        py = u,
        s = Math.max(0.82, Math.min(z, 1.65)),
        f = 1 - age / limit,
        progress = clamp(age / 85),
        mineral = pigment[q.mat] ?? pigment[0],
        w = (q.mat === 1 ? 4.2 : q.mat === 2 ? 4.8 : 5.5) * s,
        radius = Math.min(13, Math.max(6, q.size * 0.34)) * s,
        grow = 0.48 + 0.52 * progress;
    const P = (along, side) => [x + u * along + px * side, y + v * along + py * side];
    if (!final) {
        // One connected exposed face inside the struck mineral. Spread follows
        // real outward contact; darkness precedes bright mineral planes.
        const p = [
            P(-radius * 0.83 * grow, -w * 0.4),
            P(-radius * 0.44 * grow, -w),
            P(radius * 0.15, -w * 0.61),
            P(radius * 0.35, w * 0.08),
            P(-radius * 0.15, w * 0.75),
            P(-radius * 0.58 * grow, w * 0.57),
        ];
        poly(p, [...DARK, 0.96 * f]);
        poly(
            [
                P(-radius * 0.65 * grow, -w * 0.28),
                P(-radius * 0.27 * grow, -w * 0.69),
                P(radius * 0.08, -w * 0.45),
                P(-radius * 0.08, w * 0.18),
            ],
            [...mineral, 0.92 * f],
        );
        for (const [a, b, side] of [
            [-0.48, -1.05, -0.95],
            [-0.11, -0.66, 1],
            [-0.72, -1.2, 0.1],
        ]) {
            const A = P(radius * a, 0),
                B = P(radius * b * grow, w * side * grow);
            stroke(...A, ...B, 2.4 * s, [...DARK, 0.92 * f]);
            stroke(...A, ...B, 0.8 * s, [...mineral, 0.82 * f]);
        }
        if (age < 100)
            stroke(...P(-radius * 0.1, -w * 0.52), ...P(radius * 0.22, w * 0.02), 1.7 * s, [
                ...WHITE,
                0.95 * (1 - age / 100),
            ]);
    } else {
        // The vein is already absent in authority. Show only the local collapse
        // dust/pressure on its *former actual footprint*, never a ghost source.
        const [gx, gy] = S(q.x, q.y, q.base),
            r = (q.size * 0.25 + age * 0.045) * s;
        for (let j = 0; j < 3; j++) {
            const k = j - 1;
            ell(gx + px * k * r * 0.68, gy + py * k * r * 0.36, r * 0.65, r * 0.25, [...mineral, 0.3 * f]);
        }
    }
    // Material response: stone granular abrasion, iron linear spark scratch,
    // crystal narrow angular glint. No detached fake inventory sprites.
    const count = q.mat === 1 ? 4 : q.mat === 2 ? 3 : 4;
    for (let j = 0; j < count; j++) {
        const side = j - (count - 1) / 2,
            a = (2 + progress * (q.mat === 1 ? 15 : 10)) * s,
            loc = P(a, w * side * 0.43 * (0.4 + progress));
        if (q.mat === 1 || q.mat === 2) {
            const tail = q.mat === 1 ? 6 * s : 3 * s;
            stroke(loc[0] - u * tail, loc[1] - v * tail, loc[0], loc[1], q.mat === 1 ? 1.7 * s : 1.1 * s, [
                ...(q.mat === 1 ? WHITE : mineral),
                0.86 * f,
            ]);
        } else ell(loc[0], loc[1], (2.1 + progress) * s, 1.15 * s, [...mineral, 0.52 * f]);
    }
}
/** Same-ID birth trajectory and one actual floor crossing. The actual loose
 * sprite is still drawn by the ordinary renderer; the claim and paid seating
 * are still the existing combat/sacrifice effects, never doubled. */
export function paintMinedFragment(q, r, time, S, z, { stroke, ell, vis }, overlay = false) {
    if (!q || !same(q, r) || r.owner >= 0 || r.shot || r.spent || q.paid) return;
    const mineral = pigment[q.mat] ?? pigment[0],
        age = time - q.at,
        s = Math.max(0.82, Math.min(z, 1.65)),
        [x, y] = S(r.x, r.y, r.z);
    if (!vis(x, y, 65)) return;
    if (!overlay && r.claim < 0 && age <= 310 && !q.ground && q.points.length > 1) {
        const a = q.points[0],
            b = q.points.at(-1),
            A = S(a.x, a.y, a.z),
            B = S(b.x, b.y, b.z),
            dx = B[0] - A[0],
            dy = B[1] - A[1],
            L = Math.hypot(dx, dy);
        if (L > 1) {
            const u = dx / L,
                v = dy / L,
                len = Math.min(L, 10 * s),
                fade = clamp(1 - age / 330),
                w = (q.mat === 1 ? 2.2 : 1.4) * s;
            stroke(B[0] - u * len, B[1] - v * len, B[0], B[1], w + 1.4 * s, [...DARK, 0.6 * fade]);
            stroke(B[0] - u * len, B[1] - v * len, B[0], B[1], w, [...mineral, 0.9 * fade]);
        }
    }
    if (!overlay && q.ground && time - q.ground.at >= 0 && time - q.ground.at < 185) {
        const a = (time - q.ground.at) / 185,
            [gx, gy] = S(q.ground.x, q.ground.y, q.ground.z),
            r0 = (3.5 + a * 6) * s,
            f = 1 - a;
        for (const k of [-1, 1]) {
            ell(gx + k * r0 * 0.72, gy, r0 * 0.52, r0 * 0.23, [...mineral, 0.48 * f]);
            if (q.mat === 1 || q.mat === 2)
                stroke(gx + k * r0 * 0.28, gy, gx + k * r0 * 0.93, gy - 1.2 * s, 1.1 * s, [...WHITE, 0.78 * f]);
        }
    }
    // Brief exposed facet on the real same serial, including the resting
    // resource, while the existing magnetic claim effect takes over motion.
    if (overlay && age >= 0 && age < 700) {
        const f = clamp((700 - age) / 220),
            w = 3 * s;
        stroke(x - w, y - 2 * s, x + 0.3 * w, y - 3.6 * s, 1.25 * s, [...mineral, 0.93 * f]);
        stroke(x + 0.3 * w, y - 3.6 * s, x + 1.25 * w, y - 0.6 * s, 0.75 * s, [...WHITE, 0.86 * f]);
    }
}
