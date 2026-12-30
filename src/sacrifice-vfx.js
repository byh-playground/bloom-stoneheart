import { tickTime } from './time.js';
import { MINERAL } from './world-display-shared.js';
import { pigment } from './mineral-look.js';
const valid = (e) => Number.isSafeInteger(e.tick) && e.tick >= 0;
const same = (q, r) => q && r && q.serial === r.serial && q.generation === r.generation;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ink = (id) => (id === 0 ? [1, 0.77, 0.32] : id === 1 ? [0.87, 0.55, 1] : [0.5, 0.86, 0.88]);
const key = (id, serial, generation) => id + ':' + serial + ':' + generation;
/** Display-only ledger. A spent object is marked only from the exact
 * authority event and shown positions, never cloned, moved or recovered.
 * Ground contacts are emitted once on an observed downward crossing. */
export function createSacrificeVfx() {
    const spent = new Map(),
        leaps = new Map(),
        landings = new Map(),
        rebuild = new Map(),
        seats = new Map();
    let last = -1,
        phase = -1;
    function reset() {
        spent.clear();
        leaps.clear();
        landings.clear();
        rebuild.clear();
        seats.clear();
        last = phase = -1;
    }
    function update(frame, events, time, floorAt) {
        if (time < last - 1e-5 || (phase !== -1 && phase !== frame.phase && frame.phase === 0)) reset();
        last = time;
        phase = frame.phase;
        for (const e of events) {
            if (!valid(e)) continue;
            const t = tickTime(e.tick),
                age = time - t;
            if (age < 0) continue;
            if (e.type === 'spend' && e.serial != null && age <= 650) {
                const r = frame.rocks[e.what],
                    k = key(e.what, e.serial, e.generation);
                if (!same(e, r) || !r.spent || r.spentBy !== e.who || spent.has(k)) continue;
                const floor = floorAt(e.x, e.y, e.z),
                    size = e.size ?? r.spentSize,
                    stop = floor + Math.max(3, size * 0.456);
                spent.set(k, {
                    serial: e.serial,
                    generation: e.generation,
                    owner: e.who,
                    id: e.what,
                    at: t,
                    size,
                    region: e.region,
                    lastZ: e.z,
                    lastFloor: stop,
                    above: e.z > stop + 0.05,
                    ground: null,
                    finished: false,
                });
            }
            if (e.type === 'leap' && e.gain > 0 && e.consumedIds?.length && age <= 1900) {
                const old = leaps.get(e.who);
                if (!old || old.at < t) {
                    leaps.set(e.who, {
                        at: t,
                        tick: e.tick,
                        owner: e.who,
                        gain: e.gain,
                        before: e.coreBefore,
                        after: e.coreAfter,
                        count: e.consumedIds.length,
                        beforeStage: e.coreStageBefore,
                        afterStage: e.coreStageAfter,
                    });
                    if ((rebuild.get(e.who)?.leapAt ?? -1) < t) rebuild.delete(e.who);
                }
            }
            if (e.type === 'land' && age <= 340) {
                const leap = leaps.get(e.who),
                    a = frame.actors[e.who];
                if (!leap || leap.at >= t || t - leap.at > 1900 || !a?.life || a.air) continue;
                const old = landings.get(e.who);
                if (!old || old.at < t)
                    landings.set(e.who, {
                        at: t,
                        x: e.x,
                        y: e.y,
                        z: a.groundZ ?? floorAt(e.x, e.y, a.z),
                        owner: e.who,
                        scale: a.coreScale ?? 1,
                        leapAt: leap.at,
                    });
                if (!rebuild.has(e.who))
                    rebuild.set(e.who, {
                        leapAt: leap.at,
                        landAt: t,
                        stageBefore: leap.beforeStage,
                        stageAfter: leap.afterStage,
                        first: false,
                        newStage: false,
                    });
            }
            if (e.type === 'attach' && age <= 340 && e.seated === true) {
                const state = rebuild.get(e.who),
                    r = frame.rocks[e.what];
                if (!state || t < state.landAt || !same(e, r) || r.owner !== e.who || r.spent || r.special) continue;
                const material = MINERAL[r.k]?.stage;
                const first = !state.first,
                    newStage =
                        !state.newStage &&
                        Number.isFinite(state.stageBefore) &&
                        Number.isFinite(state.stageAfter) &&
                        material > state.stageBefore &&
                        material <= state.stageAfter;
                if (!first && !newStage) continue;
                state.first = true;
                if (newStage) state.newStage = true;
                seats.set(r.id, {
                    id: r.id,
                    serial: r.serial,
                    generation: r.generation,
                    owner: r.owner,
                    at: t,
                    first,
                    newStage,
                    mat: r.k,
                });
            }
        }
        for (const [k, q] of spent) {
            const r = frame.rocks[q.id];
            if (!same(q, r) || !r.spent || r.owner >= 0 || r.spentBy !== q.owner || time - q.at > 900) {
                spent.delete(k);
                continue;
            }
            if (q.finished) continue;
            const floor = floorAt(r.x, r.y, r.z),
                stop = floor + Math.max(3, r.spentSize * 0.456),
                d = r.z - stop;
            // Contact is real radius plus current support. A plate already on the
            // floor at release is not given a false drop/dust effect.
            if (d > 0.05) q.above = true;
            if (q.above && d <= 0.05 && r.z <= q.lastZ + 0.001 && q.lastZ > q.lastFloor + 0.05) {
                q.ground = { x: r.x, y: r.y, z: floor, at: time };
                q.finished = true;
            }
            q.lastZ = r.z;
            q.lastFloor = stop;
        }
        for (const [id, q] of leaps) if (time - q.at > 1900 || !frame.actors[id]?.life) leaps.delete(id);
        for (const [id, q] of landings) if (time - q.at > 340) landings.delete(id);
        for (const [id, q] of rebuild) if (time - q.landAt > 16000 || !frame.actors[id]?.life) rebuild.delete(id);
        for (const [k, q] of seats) {
            const r = frame.rocks[q.id];
            if (time - q.at > 340 || !same(q, r) || r.owner !== q.owner || r.spent) seats.delete(k);
        }
    }
    return {
        reset,
        update,
        spent: (r) => spent.get(key(r.id, r.serial, r.generation)),
        leap: (a) => leaps.get(a.id),
        land: (a) => landings.get(a.id),
        seatForRock: (r) => {
            const q = seats.get(r.id);
            return same(q, r) && q.owner === r.owner ? q : null;
        },
        seat: (e, r) => {
            const q = seats.get(e.what);
            return q && q.owner === e.who && same(q, r) && q.at === tickTime(e.tick) ? q : null;
        },
        state: () => ({
            spent: spent.size,
            leaps: leaps.size,
            contacts: [...spent.values()].filter((q) => q.ground).length,
        }),
    };
}
function flare(poly, x, y, angle, len, w, color) {
    const u = Math.cos(angle),
        v = Math.sin(angle);
    poly(
        [
            [x + u * len, y + v * len],
            [x - v * w, y + u * w],
            [x - u * len * 0.27, y - v * len * 0.27],
            [x + v * w, y - u * w],
        ],
        color,
    );
}
export function spentFx(q, r, time, S, zoom, { poly, stroke, ell, vis }) {
    if (!q) return;
    const scale = clamp(zoom, 0.8, 1.65),
        age = time - q.at,
        [x, y] = S(r.x, r.y, r.z),
        c = ink(q.owner);
    if (age >= 0 && age < 140 && vis(x, y)) {
        const f = 1 - age / 140,
            s = Math.max(3, Math.min(12, q.size * zoom * 0.42));
        // Thin surface glints stay on this real plate; no long energy tether.
        stroke(x - s * 0.5, y + s * 0.13, x + s * 0.16, y - s * 0.45, Math.max(0.8, scale), [...c, 0.91 * f]);
        flare(poly, x + s * 0.18, y - s * 0.43, -0.8, 3.5 * scale, 1.0 * scale, [1, 0.96, 0.82, 0.86 * f]);
    }
    const g = q.ground;
    if (!g) return;
    const t = time - g.at;
    if (t < 0 || t > 240) return;
    const [gx, gy] = S(g.x, g.y, g.z);
    if (!vis(gx, gy)) return;
    const u = t / 240,
        f = 1 - u,
        size = clamp(q.size * 0.41, 3, 13) * zoom;
    // Flattened sediment puff; actual rock silhouette stays separate above it.
    // Direction and sizes are deterministic presentation, not new mineral pieces.
    for (let i = 0; i < 3; i++) {
        const a = (q.serial % 17) * 0.37 + i * 2.094,
            dx = Math.cos(a) * size * (0.25 + u * 0.82),
            dy = Math.sin(a) * size * (0.16 + u * 0.27);
        ell(gx + dx, gy + dy, size * (0.35 + u * 0.35), size * (0.12 + u * 0.1), [0.54, 0.49, 0.38, 0.29 * f * f]);
        if (u < 0.42)
            stroke(
                gx + dx,
                gy + dy,
                gx + dx + Math.cos(a) * size * 0.24,
                gy + dy + Math.sin(a) * size * 0.14,
                0.6 * scale,
                [0.8, 0.71, 0.52, 0.52 * (1 - u / 0.42)],
            );
    }
}
export function coreLaunchFx(q, a, time, S, zoom, { stroke, vis }) {
    if (!q || !a.air || a.n !== 0 || !a.life) return;
    const age = time - q.at;
    if (age < 0 || age > 270) return;
    const [x, y] = S(a.coreX ?? a.x, a.coreY ?? a.y, a.hz);
    if (!vis(x, y)) return;
    const f = 1 - age / 270,
        s = (a.coreScale ?? 1) * zoom,
        c = ink(a.id),
        r = (10 + age * 0.028) * s;
    // Faceted expanding short arcs, a single local "core ignites" cue,
    // scaled by the real committed core. No remote energy or camera shake.
    for (let i = 0; i < 4; i++) {
        const ang = -Math.PI / 4 + (i * Math.PI) / 2,
            ux = Math.cos(ang),
            uy = Math.sin(ang),
            px = -uy,
            py = ux,
            L = (4 + f * 3) * s;
        stroke(x + ux * r - px * L, y + uy * r - py * L, x + ux * (r + 2 * s), y + uy * (r + 2 * s), 1.2 * s, [
            ...c,
            0.85 * f,
        ]);
        stroke(x + ux * (r + 2 * s), y + uy * (r + 2 * s), x + ux * r + px * L, y + uy * r + py * L, 1.2 * s, [
            1,
            0.95,
            0.79,
            0.87 * f,
        ]);
    }
}
export function coreLandFx(g, time, S, zoom, { stroke, ell, vis }) {
    if (!g) return;
    const age = time - g.at;
    if (age < 0 || age > 310) return;
    const [x, y] = S(g.x, g.y, g.z);
    if (!vis(x, y)) return;
    const f = 1 - age / 310,
        s = g.scale * zoom,
        r = (6 + age * 0.069) * s,
        c = ink(g.owner);
    // Ground-plane contact, never a duplicate core or mineral. A compressed
    // dust fan plus thin faceted outward pressure edges at the exact landing.
    for (let i = 0; i < 5; i++) {
        const t = (i * Math.PI * 2) / 5 + 0.22,
            dx = Math.cos(t),
            dy = Math.sin(t) * 0.48;
        ell(x + dx * r * 0.65, y + dy * r * 0.65, 4 * s * (1 + age / 310), 1.3 * s * (1 + age / 310), [
            0.56,
            0.51,
            0.38,
            0.29 * f * f,
        ]);
        if (age < 155)
            stroke(x + dx * r * 0.55, y + dy * r * 0.55, x + dx * r, y + dy * r, 0.95 * s, [
                ...c,
                0.74 * (1 - age / 155),
            ]);
    }
}

// Exact existing anatomy facet, drawn in the owning sprite's actual local
// transform. No targeting box, no scaled silhouette, no duplicate material.
export function rebuildMaterialFx(q, r, time, sz, dims, facet, { poly, stroke }) {
    if (!q || !same(q, r) || r.owner !== q.owner || r.spent || !facet) return;
    const age = time - q.at,
        limit = q.newStage ? 315 : 150;
    if (age < 0 || age > limit) return;
    const f = clamp((limit - age) / (q.newStage ? 130 : 85)),
        wi = sz * dims[0],
        he = sz * dims[1],
        pt = (p) => [p[0] * wi, p[1] * he],
        c = pigment[r.k] ?? pigment[0],
        scale = clamp(sz * 0.095, 0.75, 2.2);
    const path = (pts, width, col) => {
        for (let i = 1; i < pts.length; i++) stroke(...pt(pts[i - 1]), ...pt(pts[i]), width, col);
    };
    if (facet.nativeFacet) {
        poly(facet.bevel.map(pt), [...c, (q.newStage ? 0.55 : 0.32) * f]);
        path(facet.vein, scale * (q.newStage ? 0.62 : 0.4), [1, 0.96, 0.86, 0.65 * f]);
    } else if (q.newStage && r.k === 1) {
        // The exact silver vein already engraved in the stone catches one
        // travelling glint; the broad actual top bevel reflects simultaneously.
        const bevel = facet.bevel.map(pt),
            u = clamp(age / 145);
        poly(bevel, [0.75, 0.91, 1, 0.45 * f]);
        path(facet.vein, scale * 0.95, [0.53, 0.79, 0.96, 0.91 * f]);
        path(facet.vein, scale * 0.47, [1, 0.98, 0.88, f]);
        const k = Math.min(2, Math.floor(u * 3)),
            v = u * 3 - k,
            p0 = pt(facet.vein[k]),
            p1 = pt(facet.vein[k + 1]);
        flare(poly, p0[0] + (p1[0] - p0[0]) * v, p0[1] + (p1[1] - p0[1]) * v, -0.7, 3.0 * scale, 0.65 * scale, [
            1,
            0.98,
            0.91,
            f,
        ]);
    } else if (q.newStage && r.k === 2) {
        // Refract the genuine purple diamond already drawn in the anatomy
        // atlas. Its two angular inside faces and spine remain part of that rock.
        const [top, right, bottom, left] = facet.crystal.map(pt),
            center = [(top[0] + bottom[0]) * 0.5, (top[1] + bottom[1]) * 0.5];
        poly([top, right, bottom, center], [0.72, 0.47, 0.98, 0.82 * f]);
        poly([top, center, bottom, left], [0.91, 0.72, 1, 0.89 * f]);
        stroke(...top, ...bottom, scale * 0.82, [0.99, 0.93, 1, 0.97 * f]);
        stroke(...left, ...right, scale * 0.49, [0.93, 0.77, 1, 0.9 * f]);
        if (age < 195) flare(poly, center[0], center[1], -1.25, 3.3 * scale, 0.7 * scale, [1, 0.94, 1, 0.91 * f]);
    } else if (q.newStage) {
        poly(facet.bevel.map(pt), [...c, 0.63 * f]);
        path(facet.vein, scale * 0.88, [...c, 0.92 * f]);
        path(facet.vein, scale * 0.4, [1, 0.96, 0.82, 0.88 * f]);
    } else {
        // An ordinary first new body contact has a much shorter mineral-local
        // compression accent; no implication of another unlock.
        poly(facet.bevel.map(pt), [0.9, 0.79, 0.57, 0.32 * f]);
        path(facet.vein, scale * 0.47, [0.9, 0.83, 0.64, 0.65 * f]);
    }
}
// Brief dust/light at the real paid plate itself, constrained to the
// receiving joint direction. No energy line to the core.
export function rebuildContactFx(q, r, a, parent, time, S, zoom, { stroke, ell, vis }, size) {
    if (!q || !a?.life || !same(q, r) || r.owner !== q.owner || r.spent) return;
    const age = time - q.at,
        limit = q.newStage ? 235 : 115;
    if (age < 0 || age > limit) return;
    const [x, y] = S(r.x, r.y, r.z);
    if (!vis(x, y)) return;
    const target = parent ? S(parent.x, parent.y, parent.z) : S(a.coreX ?? a.x, a.coreY ?? a.y, a.hz);
    let dx = target[0] - x,
        dy = target[1] - y,
        L = Math.hypot(dx, dy);
    if (L < 0.4) {
        dx = 0;
        dy = -1;
        L = 1;
    }
    dx /= L;
    dy /= L;
    const u = age / limit,
        f = 1 - u,
        s = clamp(zoom, 0.9, 1.65),
        edge = Math.max(1, Math.min(size * 0.35, L * 0.42)),
        cx = x + dx * edge,
        cy = y + dy * edge,
        mat = pigment[r.k] ?? pigment[0];
    const c = q.newStage ? mat : [0.73, 0.65, 0.48];
    for (const side of [-1, 1]) {
        const spread = (2 + u * 5) * s,
            px = cx - dy * side * spread,
            py = cy + dx * side * spread;
        if (q.newStage) stroke(px, py, px - dy * side * 3.4 * s, py + dx * side * 3.4 * s, 1.05 * s, [...c, 0.9 * f]);
        else ell(px, py, 1.8 * s * (1 + u), 0.8 * s, [...c, 0.32 * f]);
    }
}
