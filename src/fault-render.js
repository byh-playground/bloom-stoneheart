import { FaultDeckRaster, FaultDeckLiveGroups } from './render/fault-deck-raster.js';
/**
 * v43 presentation-only fault/quarry.
 * All height, boundary, and live deck coverage comes from the supplied
 * authoritative geometry. Nothing here participates in collision or spawning.
 * No rectangular atlas draw: projected geometry is clipped to the actual
 * irregular opening; a local cutaway reveals only when the player is below.
 */
const TAU = Math.PI * 2;
const cache = new WeakMap();
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (a, b, s = 713) => {
    let n = Math.imul(a + 31, 0x45d9f3b) ^ Math.imul(b + 83, 0x27d4eb2d) ^ s;
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const tint = (a, t) => a.map((v) => clamp(v + t));
const W = (x, y, z = 0) => [x, y, z];
const wp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const add = (list, points, color, alpha = 1) => list.push({ points, color, alpha });
const flat = (q, t) => [q.left + (q.right - q.left) * t, q.y, q.z];
const bank = (q, s, z = 0, dx = 0) => [q[s] + dx, q.y, z];

// Sutherland-Hodgman against a convex in-screen trapezoid. All section bands
// have clockwise order in the y-down projection. Avoids texture overdraw onto
// the raised bank and avoids stencil/clip flushes per mineral fragment.
function clipped(points, edges) {
    let out = points;
    for (let j = 0; j < edges.length; j++) {
        const a = edges[j],
            b = edges[(j + 1) % edges.length];
        const cross = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        if (!out.length) return out;
        const next = [];
        let p = out[out.length - 1],
            pD = cross(p);
        for (const q of out) {
            const qD = cross(q),
                pin = pD >= -1e-5,
                qin = qD >= -1e-5;
            if (pin !== qin) {
                const t = clamp(pD / (pD - qD));
                next.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]);
            }
            if (qin) next.push(q);
            p = q;
            pD = qD;
        }
        out = next;
    }
    return out;
}

function meshFor(site, boundsAt, floorAt) {
    const old = cache.get(site);
    if (old) return old;
    const keyYs = [...new Set([site.y0, site.y1, site.northRampY, site.rampY, ...site.sections.map((s) => s.y)])]
        .filter((y) => y >= site.y0 && y <= site.y1)
        .sort((a, b) => a - b);
    const ys = [];
    for (let i = 0; i < keyYs.length - 1; i++) {
        const n = Math.ceil((keyYs[i + 1] - keyYs[i]) / 19);
        for (let j = 0; j < n; j++) ys.push(lerp(keyYs[i], keyYs[i + 1], j / n));
    }
    ys.push(site.y1);
    const rows = ys.map((y) => {
        const b = boundsAt(y);
        return { y, left: b.left, right: b.right, z: floorAt((b.left + b.right) / 2, y, -site.depth) };
    });
    const earth = [0.112, 0.143, 0.126];
    const basin = [0.075, 0.106, 0.1];
    const wall = [0.067, 0.122, 0.112];
    const coreRock = [0.17, 0.27, 0.235];
    const lipColor = [0.15, 0.2, 0.145];
    const base = [],
        floor = [],
        strata = [],
        rims = [],
        detail = [];
    const cols = 7;
    // A single natural, stratified rock cut rather than seven strips or a road.
    // Internal random points alter only the triangulation, not the actual edge.
    const nodes = rows.map((q, i) =>
        Array.from({ length: cols + 1 }, (_, c) => {
            const t = c === 0 || c === cols ? c / cols : (c + (hash(i, c) - 0.5) * 0.32) / cols;
            return flat(q, t);
        }),
    );
    for (let i = 0; i < rows.length - 1; i++) {
        const a = rows[i],
            b = rows[i + 1];
        const d = clamp(-(a.z + b.z) / (site.depth * 2));
        const opacity = clamp(d * 3.2, 0.0, 1);
        const opening = [bank(a, 'left'), bank(a, 'right'), bank(b, 'right'), bank(b, 'left')];
        add(base, opening, mix(earth, [0.021, 0.036, 0.033], d), opacity);
        for (let c = 0; c < cols; c++) {
            const pa = nodes[i][c],
                pb = nodes[i][c + 1],
                pc = nodes[i + 1][c + 1],
                pd = nodes[i + 1][c];
            const u = (c + 0.5) / cols;
            const edge = Math.pow(Math.abs(u * 2 - 1), 4);
            const sweep = Math.sin(i * 0.46 + c * 0.86) * 0.011 + Math.sin(i * 0.22 - c * 1.09) * 0.008;
            const v = (hash(i, c, 28) - 0.5) * 0.015 + sweep - edge * d * 0.029;
            const slope = (b.z - a.z) / Math.max(1, b.y - a.y);
            // Gallery ramp is the actual incline, not a painted path. On exposed
            // bedrock use the true slope normal and wet depth; above the actual
            // waterline the same stone becomes lighter and warmer. Striations are
            // constrained to the real floor mesh. No extra draw calls in atlas mode.
            const inclined = site.id === 1 && Math.abs(slope) > 0.08;
            const height = (a.z + b.z) * 0.5;
            const wet = site.waterSurface === undefined ? 0 : clamp((site.waterSurface - height) / 22);
            const rockRamp = mix([0.22, 0.26, 0.2], [0.079, 0.142, 0.136], wet);
            const light = (slope > 0 ? 0.045 : 0.021) * (1 - wet * 0.6);
            const color = inclined ? tint(rockRamp, v * 1.5 + light) : tint(mix(earth, basin, d), v);
            add(floor, [pa, pb, pc, pd], color, inclined ? Math.max(opacity, 0.82 * clamp(-height / 3)) : opacity);
            if (inclined && (i + c * 2) % 3 !== 0) {
                const u0 = 0.18 + hash(i, c, 169) * 0.18,
                    u1 = 0.45 + hash(i, c, 170) * 0.28;
                const p0 = wp(pa, pb, u0),
                    p1 = wp(pd, pc, u1),
                    p2 = wp(pd, pc, Math.min(0.96, u1 + 0.075)),
                    p3 = wp(pa, pb, Math.min(0.96, u0 + 0.045));
                add(detail, [p0, p3, p2, p1], tint(color, wet > 0.4 ? -0.035 : 0.043), 0.44 * clamp(-height / 4));
            }
            // Shallow chipped planes in irregular groups; not repetitive tiles.
            if (hash(i, c, 22) > 0.56) {
                const m = wp(wp(pa, pd, 0.32), wp(pb, pc, 0.74), 0.61);
                add(detail, [pa, m, pd], tint(color, 0.009 + hash(i, c, 23) * 0.009), opacity * 0.6);
            }
            // Long soft dark strips at actual basal wall contact.
            if (c === 0 || c === cols - 1) {
                const aa = c === 0 ? pa : pb,
                    bb = c === 0 ? pd : pc;
                const ai = wp(aa, c === 0 ? pb : pa, 0.32);
                const bi = wp(bb, c === 0 ? pc : pd, 0.32);
                add(detail, [aa, ai, bi, bb], [0.018, 0.036, 0.035], opacity * d * 0.38);
            }
            // Thin split seams hug the actual floor, never raised geometry/road.
            if ((i + 2 * c) % 5 === 0 && d > 0.23) {
                const p = wp(wp(pa, pd, 0.25), wp(pb, pc, 0.3), 0.18);
                const q = wp(wp(pa, pd, 0.58), wp(pb, pc, 0.52), 0.61);
                const r = wp(wp(pa, pd, 0.75), wp(pb, pc, 0.66), 0.97);
                const shift = (x) => [x[0] + 0.82, x[1], x[2]];
                add(detail, [p, q, r, shift(r), shift(q), shift(p)], [0.026, 0.047, 0.046], 0.52 * d);
                add(detail, [shift(q), shift(r), [r[0] + 1.45, r[1] + 0.25, r[2]]], [0.19, 0.22, 0.18], 0.24 * d);
            }
        }
        for (const s of ['left', 'right']) {
            const sign = s === 'left' ? -1 : 1;
            const xDir = b[s] - a[s];
            const facesViewer = sign * xDir > 0.001;
            const topA = bank(a, s),
                topB = bank(b, s);
            const bottomA = bank(a, s, a.z),
                bottomB = bank(b, s, b.z);
            const depthF = clamp(d * 2.5, 0.15, 1);
            // The actual irregular side cliff is shown only where its inner normal
            // faces the camera. Near-side wall is the bank silhouette/cutaway edge.
            if (facesViewer) {
                const light = s === 'left' ? 0.006 : -0.01;
                add(strata, [topA, topB, bottomB, bottomA], tint(wall, light), 1);
                const bands = [0, 0.16, 0.31, 0.56, 0.7, 0.85, 1];
                const bandPoint = (p, q, t, ix) =>
                    wp(p, q, clamp(t + (t === 0 || t === 1 ? 0 : (hash(ix, Math.round(t * 100), 8) - 0.5) * 0.045)));
                for (let k = 0; k < bands.length - 1; k++) {
                    const u = bands[k],
                        v = bands[k + 1];
                    const p = bandPoint(topA, bottomA, u, i),
                        q = bandPoint(topB, bottomB, u, i + 1);
                    const r = bandPoint(topB, bottomB, v, i + 1),
                        t = bandPoint(topA, bottomA, v, i);
                    const mineral = k === 3 && Math.sin(a[s] * 0.034 + a.y * 0.011) > -0.6;
                    const c = mineral
                        ? tint(coreRock, light + Math.sin(i * 0.31 + k) * 0.018)
                        : tint(
                              mix(wall, [0.16, 0.19, 0.12], Math.pow(1 - u, 3) * 0.48),
                              light + (hash(i, k, 37) - 0.5) * 0.038 + (1 - u) * 0.021,
                          );
                    add(strata, [p, q, r, t], c, 0.95);
                    // Fracture plate with a slanted seam locked to the wall surface.
                    if ((i + k) % 3 === 0 && d > 0.2) {
                        const m = wp(p, r, 0.64);
                        add(strata, [p, q, m], tint(c, 0.027), 0.6);
                        add(strata, [p, m, t], tint(c, -0.02), 0.58);
                    }
                    if (mineral) {
                        add(strata, [p, q, wp(q, r, 0.14), wp(p, t, 0.18)], tint(c, 0.045), 0.62);
                    }
                }
            }
            // Irregular wear on the BANK'S true surface. This is a feathered
            // material change only, not a colored border or another obstacle.
            const ra = 9 + hash(i, sign, 91) * 13,
                rb = 9 + hash(i + 1, sign, 91) * 13;
            const outerA = bank(a, s, 0, sign * ra),
                outerB = bank(b, s, 0, sign * rb);
            const midA = bank(a, s, 0, sign * ra * 0.48),
                midB = bank(b, s, 0, sign * rb * 0.48);
            add(rims, [topA, topB, midB, midA], tint(lipColor, (hash(i, sign, 43) - 0.5) * 0.034), depthF * 0.68);
            add(rims, [midA, midB, outerB, outerA], lipColor, depthF * 0.19);
            // Narrow chipped lip highlights only on illuminated faces.
            const innerA = bank(a, s, 0, sign * 1.6),
                innerB = bank(b, s, 0, sign * 1.1);
            add(rims, [topA, topB, innerB, innerA], s === 'left' ? [0.24, 0.3, 0.23] : [0.085, 0.124, 0.095], d * 0.7);
        }
    }
    // Scattered ingrained gouges and small glinting stones. All remain below
    // the object scale so they are never mistaken for collectible world rocks.
    for (let i = 0; i < rows.length - 1; i++) {
        const a = rows[i],
            b = rows[i + 1],
            d = clamp(-(a.z + b.z) / (2 * site.depth));
        if (d < 0.25 || i % 2) continue;
        for (let n = 0; n < 3; n++) {
            const u = 0.1 + 0.8 * hash(i, n, 72),
                v = 0.2 + 0.55 * hash(i, n, 88);
            const p = wp(flat(a, u), flat(b, u), v);
            const s = 0.7 + hash(i, n, 93) * 2.2;
            const py = p[1],
                px = p[0];
            const at = (x, y) => W(x, y, floorAt(x, y, -site.depth) + 0.02);
            add(
                detail,
                [at(px - s, py), at(px + s, py - 0.5), at(px + s, py + s * 0.55), at(px, py + s)],
                [0.025, 0.057, 0.048],
                0.42,
            );
            add(
                detail,
                [at(px - s, py), at(px + s * 0.3, py - s * 0.6), at(px + s, py - 0.25)],
                [0.19, 0.235, 0.19],
                0.34,
            );
        }
    }
    const clipRows = rows.filter((r) => keyYs.includes(r.y));
    const data = { rows, clipRows, base, floor, detail, strata, rims };
    cache.set(site, data);
    return data;
}

function visibleArc(v, p, groups) {
    return !groups.some((u) => u !== v && Math.hypot(p[0] - u.x, p[1] - u.y) < u.size - 0.08);
}

function renderDeck({ veins, emit, floorAt }) {
    const live = veins.filter((v) => v.support && v.state).sort((a, b) => a.y - b.y || a.x - b.x);
    if (!live.length) return;
    const n = 18;
    const topColor = [0.145, 0.205, 0.215];
    const faceColor = [0.05, 0.085, 0.094];
    const layers = [0, 0.2, 0.33, 0.58, 0.79, 1];
    const caps = [];
    for (const v of live) {
        if (v.size <= 0 || v.height <= v.base) continue;
        const circle = (a, z) => [v.x + Math.cos(a) * v.size, v.y + Math.sin(a) * v.size, z];
        const ring = Array.from({ length: n }, (_, i) => circle((i / n) * TAU, v.height));
        caps.push({ v, ring });
        const shadow = ring.map((p) => [p[0], p[1], floorAt(p[0], p[1], -999) + 0.025]);
        // Flat lower-floor contact, not a second unsupported cylinder.
        emit(shadow, [0.014, 0.026, 0.03], 0.37);
        // Shared minerals form a connected ledge. Do not draw internal faces
        // where one actual support disc intersects its physical neighbour.
        for (let i = 0; i < n; i++) {
            const a = (i * TAU) / n,
                b = ((i + 1) * TAU) / n,
                m = (a + b) / 2;
            if (Math.sin(m) < -0.001 || !visibleArc(v, circle(m, v.height), live)) continue;
            const light = Math.cos(m) * 0.015;
            for (let j = 0; j < layers.length - 1; j++) {
                const t = layers[j],
                    u = layers[j + 1];
                const z = (t, angle) => {
                    const x = v.x + Math.cos(angle) * v.size,
                        y = v.y + Math.sin(angle) * v.size;
                    return lerp(
                        v.height,
                        v.base,
                        clamp(
                            t +
                                (t === 0 || t === 1
                                    ? 0
                                    : Math.sin(x * 0.052 + y * 0.04) * 0.085 +
                                      Math.sin(x * 0.103 - y * 0.022 + t * 4) * 0.038),
                        ),
                    );
                };
                const p = circle(a, z(t, a)),
                    q = circle(b, z(t, b));
                const r = circle(b, z(u, b)),
                    s = circle(a, z(u, a));
                const px = v.x + Math.cos(m) * v.size,
                    py = v.y + Math.sin(m) * v.size;
                const broad =
                    Math.sin(px * 0.035 + py * 0.045 + j * 0.91) * 0.018 +
                    Math.sin(px * 0.08 - py * 0.03 + j * 1.27) * 0.013;
                // Scattered exposed ore lenses, not repetitive hoops around the slab.
                const band = j === 1 && Math.sin(px * 0.041 + py * 0.057) > -0.37;
                const secondary = j === 3 && Math.sin(px * 0.094 + py * 0.042) > 0.68;
                const col = band
                    ? tint([0.105, 0.177, 0.182], light + broad)
                    : secondary
                      ? tint([0.088, 0.124, 0.116], broad)
                      : tint(faceColor, light + (1 - t) * 0.022 + broad + (hash(i, j, 84) - 0.5) * 0.022);
                emit([p, q, r, s], col, 1);
                // Long crystalline stratum, rather than vertical corrugated columns.
                if (band && i % 2 === 0) emit([p, q, wp(q, r, 0.18), wp(p, s, 0.32)], tint(col, 0.055), 0.75);
                // Nonuniform fracture plates across a physical wall face. Each has
                // one shaded split and one brighter planar portion, no barrel ribs.
                if (hash(i, j, v.id + 95) > 0.32) {
                    const mid = wp(wp(p, q, 0.49), wp(s, r, 0.63), 0.31 + hash(i, j, v.id + 96) * 0.42);
                    emit([p, q, r, mid], tint(col, 0.018 + hash(i, j, v.id + 97) * 0.016), 0.74);
                    emit([p, mid, s], tint(col, -0.015), 0.63);
                }
                if ((i + j * 2 + v.id) % 5 === 0) {
                    const ap = wp(p, q, 0.25),
                        bp = wp(s, r, 0.66);
                    emit([ap, wp(ap, q, 0.05), wp(bp, r, 0.043), bp], tint(col, -0.033), 0.85);
                }
            }
        }
    }

    // Draw all connected tops AFTER all faces: overlapping real support discs
    // visually become a single stratified bridge, while any mined-out slab
    // leaves its exact real gap. No cap sprite or separate fake round props.
    for (const { v, ring } of caps) {
        emit(ring, topColor, 1);
        const center = W(v.x, v.y, v.height + 0.008);
        for (let i = 0; i < n; i += 6) {
            const a = ring[i],
                b = ring[(i + 2) % n],
                c = ring[(i + 4) % n],
                d = ring[(i + 6) % n];
            const inner = wp(center, c, 0.15 + hash(i, v.id, 18) * 0.2);
            emit([inner, a, b, c, d], tint(topColor, (hash(i, v.id, 85) - 0.5) * 0.065), 0.72);
        }
    }
    // Surface internal strata connect across supports; exterior edge highlights
    // only occur on the union boundary, never between overlapping caps.
    for (const { v, ring } of caps) {
        const frac = clamp(v.hp / Math.max(1, v.maxHp));
        for (let i = 0; i < n; i++) {
            const a = ring[i],
                b = ring[(i + 1) % n],
                m = wp(a, b, 0.5);
            if (!visibleArc(v, m, live)) continue;
            const innerA = wp(a, W(v.x, v.y, v.height), 0.04),
                innerB = wp(b, W(v.x, v.y, v.height), 0.04);
            const angle = ((i + 0.5) / n) * TAU;
            if (Math.sin(angle) < 0) emit([a, b, innerB, innerA], [0.23, 0.3, 0.3], 0.56);
        }
        // A few angular ore streaks on the planar bridge top. Unlike the old
        // circular starburst cap, the rough vein follows one geological axis.
        for (let i = 0; i < 3; i++) {
            const py = v.y - 11 + i * 10;
            const z = v.height + 0.02;
            const span = Math.sqrt(Math.max(0, v.size * v.size - (Math.abs(py - v.y) + 5.5) ** 2)) - 2;
            const yAt = (x) => py + Math.sin(x * 0.053 + i * 2.1) * 3.6 + Math.sin(x * 0.092 + i) * 1.3;
            const xs = [v.x - span, v.x - span * 0.48, v.x + span * 0.09, v.x + span * 0.51, v.x + span];
            const top = xs.map((x) => W(x, yAt(x), z));
            const bottom = xs
                .slice()
                .reverse()
                .map((x) =>
                    W(
                        x,
                        yAt(x) +
                            (i === 1
                                ? 1.8 + (Math.sin(x * 0.076) + 1) * 1.8
                                : 0.8 + (Math.sin(x * 0.061 + i) + 1) * 0.8),
                        z,
                    ),
                );
            if (i !== 1 && hash(v.id, i, 985) < 0.35) continue;
            emit([...top, ...bottom], i === 1 ? [0.18, 0.27, 0.29] : [0.24, 0.3, 0.3], i === 1 ? 0.64 : 0.37);
        }
        // Real health only changes fracture visibility; no contraction of the
        // support shape prior to break because collision still supports the top.
        const cracks = 1 + Math.floor((1 - frac) * 6);
        for (let i = 0; i < cracks; i++) {
            const ang = hash(v.id, i, 57) * TAU;
            const edge = ring[Math.floor((ang / TAU) * n) % n];
            if (!visibleArc(v, edge, live) && frac > 0.45) continue;
            const center = W(v.x, v.y, v.height + 0.028);
            const a = [edge[0], edge[1], v.height + 0.028];
            const b = wp(a, center, 0.3 + hash(v.id, i, 28) * 0.2);
            const c = wp(a, center, 0.6 + hash(v.id, i, 29) * 0.27);
            const side = (v.id + i) % 2 ? 1 : -1;
            b[0] += Math.sin(ang) * side * 2;
            b[1] -= Math.cos(ang) * side * 2;
            const width = 0.45 + (1 - frac) * 1.2;
            const shifted = (p) => [p[0] + Math.sin(ang) * width, p[1] - Math.cos(ang) * width, p[2]];
            emit([a, b, c, shifted(c), shifted(b), shifted(a)], [0.023, 0.055, 0.062], 0.84);
            emit([shifted(a), shifted(b), shifted(c), [c[0] + 0.8, c[1] + 0.2, c[2]]], [0.3, 0.39, 0.4], 0.44);
        }
    }
}

const ATLAS_RES = 1.75;
const ATLAS_PY = 0.62;
function atlasExtent(site) {
    const x = site.x0 - 36,
        y = site.y0 * ATLAS_PY - 12;
    const iw = Math.ceil((site.x1 + 36 - x) * ATLAS_RES);
    const ih = Math.ceil((site.y1 * ATLAS_PY + site.depth + 13 - y) * ATLAS_RES);
    return { x, y, iw, ih };
}
const toSRGB = (a) => Math.round(255 * (a < 0.00313 ? 12.92 * a : 1.055 * Math.pow(a, 1 / 2.4) - 0.055));
function atlasPainter(g, extent) {
    const xy = ([x, y, z]) => [(x - extent.x) * ATLAS_RES, (y * ATLAS_PY - z - extent.y) * ATLAS_RES];
    const path = (p) => {
        p.forEach((q, i) => {
            const [x, y] = xy(q);
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
        });
        g.closePath();
    };
    const paint = ({ points, color, alpha }, seam = false) => {
        g.fillStyle = 'rgba(' + color.map(toSRGB).join(',') + ',' + alpha + ')';
        g.beginPath();
        path(points);
        g.fill();
        if (seam) {
            g.strokeStyle = g.fillStyle;
            g.lineWidth = 0.85;
            g.stroke();
        }
    };
    return { path, paint };
}
function noise(x, y, seed) {
    const i = Math.floor(x),
        j = Math.floor(y),
        a = x - i,
        b = y - j;
    const u = a * a * (3 - 2 * a),
        v = b * b * (3 - 2 * b);
    return lerp(
        lerp(hash(i, j, seed), hash(i + 1, j, seed), u),
        lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u),
        v,
    );
}
function decorateAtlas(c, extent, site, isOverflow) {
    const g = c.getContext('2d'),
        im = g.getImageData(0, 0, c.width, c.height),
        dst = im.data;
    const yStart = (site.y0 * ATLAS_PY - extent.y) * ATLAS_RES;
    const yEnd = (site.y1 * ATLAS_PY - extent.y) * ATLAS_RES;
    for (let y = 0; y < c.height; y++) {
        const taper = !isOverflow ? clamp(Math.min((y - yStart + 1) / 20, (yEnd - y + 1) / 20)) : 1;
        for (let x = 0; x < c.width; x++) {
            const k = (y * c.width + x) * 4;
            if (!dst[k + 3]) continue;
            // Broad weathered mineral texture plus fine shale grain. Same material
            // on every continuous face; alpha stays on the authoritative geometry.
            const m =
                (noise(x / 54, y / 49, 18) - 0.5) * 24 +
                (noise(x / 17, y / 19, 29) - 0.5) * 11 +
                (hash(x, y, 68) - 0.5) * 5;
            const stria = Math.sin(y * 0.115 + x * 0.042 + noise(x / 41, y / 36, 57) * 3.8);
            const glint = stria > 0.82 ? (stria - 0.82) * 16 : 0;
            dst[k] = clamp(dst[k] + m + glint, 0, 255);
            dst[k + 1] = clamp(dst[k + 1] + m * 0.91 + glint * 0.9, 0, 255);
            dst[k + 2] = clamp(dst[k + 2] + m * 0.76 + glint * 0.68, 0, 255);
            // Only feather the exact ramp-to-bank line; do not invent width.
            if (dst[k + 3] && taper < 1 && y >= yStart - 3 && y <= yEnd + 3)
                dst[k + 3] = Math.round(dst[k + 3] * taper);
        }
    }
    g.putImageData(im, 0, 0);
}
/* v43 procedural mineral canyon material. No external asset or new physics. */
const PY0 = 0.62,
    RES0 = 1.75,
    DECK_RES = 1.34;
const smooth01 = (t) => {
    const a = clamp(t);
    return a * a * (3 - 2 * a);
};
const lerpColor = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const plusShade = (a, m) => [clamp(a[0] + m, 0, 255), clamp(a[1] + m * 0.96, 0, 255), clamp(a[2] + m * 0.88, 0, 255)];
function pixel(d, k, color, alpha = 255) {
    d[k] = color[0];
    d[k + 1] = color[1];
    d[k + 2] = color[2];
    d[k + 3] = alpha;
}
function aperture(site, boundsAt, x, y) {
    if (y < site.y0 || y > site.y1) return false;
    const q = boundsAt(y);
    return x >= q.left - 1e-5 && x <= q.right + 1e-5;
}
const levelZ = (site, y) =>
    y < site.northRampY
        ? (-site.depth * (y - site.y0)) / (site.northRampY - site.y0)
        : y > site.rampY
          ? (-site.depth * (site.y1 - y)) / (site.y1 - site.rampY)
          : -site.depth;
function projectedSurface(mesh, x, sy) {
    let best = null;
    const q = mesh.clipRows;
    for (let i = 0; i < q.length - 1; i++) {
        const a = q[i],
            b = q[i + 1],
            ay = a.y * PY0 - a.z,
            by = b.y * PY0 - b.z;
        if (sy < Math.min(ay, by) - 1e-5 || sy > Math.max(ay, by) + 1e-5 || Math.abs(ay - by) < 1e-6) continue;
        const f = clamp((sy - ay) / (by - ay)),
            y = lerp(a.y, b.y, f),
            l = lerp(a.left, b.left, f),
            r = lerp(a.right, b.right, f);
        if (x >= l - 1e-5 && x <= r + 1e-5 && (!best || y > best.y)) best = { y, z: lerp(a.z, b.z, f), l, r };
    }
    return best;
}
// A vertical face is not the sloping floor. Map a projected pixel back to
// the actual section's side plane; no new triangles or collider footprint.
// The original side visibility test and row ordering are preserved.
function projectedTrenchWall(mesh, x, sy) {
    let best = null;
    for (let i = 0; i < mesh.clipRows.length - 1; i++) {
        const a = mesh.clipRows[i],
            b = mesh.clipRows[i + 1];
        for (const side of ['left', 'right']) {
            const dx = b[side] - a[side],
                sign = side === 'left' ? -1 : 1;
            if (sign * dx <= 0.001) continue;
            const t = (x - a[side]) / dx;
            if (t < 0 || t > 1) continue;
            const y = lerp(a.y, b.y, t),
                bottom = lerp(a.z, b.z, t),
                z = y * PY0 - sy;
            if (z > 0 || z < bottom || bottom >= 0) continue;
            best = { y, z, bottom, side };
        }
    }
    return best;
}
// Weathered shale in real vertical world coordinates, with deep bedding,
// broken planes and darker basal contact. No texture on navigable bank here.
function trenchWallMaterial(p) {
    const y = p.y,
        z = p.z,
        h = -z,
        depth = -p.bottom;
    const broad = noise(y * 0.033, h * 0.042, 232),
        grain = noise(y * 0.14, h * 0.13, 238),
        fine = noise(y * 0.44, h * 0.43, 239);
    const strata = h + 6.5 * Math.sin(y * 0.037) + 2.8 * Math.sin(y * 0.079) + 5 * (broad - 0.5);
    const bands = [0, 8, 17, 31, 42, 56, 75];
    let idx = 0;
    while (idx < bands.length - 2 && strata >= bands[idx + 1]) idx++;
    const palette = [
        [81, 88, 76],
        [56, 67, 66],
        [85, 93, 83],
        [48, 61, 62],
        [69, 78, 73],
        [42, 56, 57],
    ];
    let c = palette[idx];
    const near = Math.min(Math.abs(strata - bands[idx]), Math.abs(strata - bands[idx + 1]));
    const joint = (y + 0.31 * h + 5 * noise(y * 0.057, h * 0.06, 245)) / 16,
        cell = Math.floor(joint),
        j = joint - cell;
    let shade = (broad - 0.5) * 24 + (grain - 0.5) * 19 + (fine - 0.5) * 8 + (hash(cell, idx, 247) - 0.5) * 18;
    shade += near < 0.68 ? -18 * (1 - near / 0.68) : near < 1.8 ? 8 * (1 - (near - 0.68) / 1.12) : 0;
    shade -= j < 0.055 ? 15 * (1 - j / 0.055) : 0;
    // Light touches the true upper lip, while contact with the actual slope
    // shades the toe. A shallow wedge remains a shallow wedge.
    shade += 13 * Math.exp(-h / 3.4) - 19 * Math.exp(-Math.max(0, depth - h) / 4.6);
    return plusShade(c, shade + (p.side === 'left' ? 5 : -4));
}
// World-sampled dirt/stone, compressed across ramps by their true projected
// derivative; no tiles or artificially stretched screen-space rock carpet.
function dirtMaterial(site, s, x) {
    const y = s.y,
        depth = clamp(-s.z / site.depth),
        n1 = noise(x * 0.028, y * 0.024, 475),
        n2 = noise(x * 0.085, y * 0.076, 476);
    const n3 = noise(x * 0.2, y * 0.18, 477),
        n4 = hash(Math.floor(x * 1.75), Math.floor(y * 1.75), 478);
    const dEdge = Math.min(x - s.l, s.r - x);
    const u = (x - s.l) / (s.r - s.l),
        center = 0.5 + 0.052 * Math.sin(y * 0.028) + 0.022 * Math.sin(y * 0.071);
    const erosion = smooth01((0.32 - Math.abs(u - center)) / 0.26),
        warm = (1 - depth) * 0.92;
    const moss = smooth01((n1 - 0.36) / 0.4) * (0.17 + 0.29 * (1 - smooth01(dEdge / 34)));
    let c =
        site.id === 1 ? lerpColor([53, 83, 88], [128, 136, 126], warm) : lerpColor([88, 91, 78], [151, 133, 103], warm);
    c = lerpColor(c, site.id === 1 ? [126, 143, 135] : [175, 148, 106], erosion * (0.28 + 0.36 * (1 - depth)));
    c = lerpColor(c, [78, 121, 99], moss);
    // Ambient contact and the actual cliff's depth, most pronounced at the
    // banks, never an artificial black outline on flat traversable terrain.
    c = lerpColor([28, 60, 58], c, smooth01(dEdge / (15 + depth * 13)) * 0.86 + 0.14);
    if (site.id !== 1) {
        // Warm, abraded exposed sediment on the actual incline. Blend from the
        // flat lower basin only as the true surface rises, never paint a lane.
        const rise = 1 - depth;
        const slopeBlend = smooth01(rise * 3.1);
        const worn = lerpColor([116, 112, 92], [177, 153, 112], rise);
        c = lerpColor(c, worn, slopeBlend * 0.76);
        // The real basal edge shadow follows actual wall height and disappears
        // naturally at the open end, not a painted outline around the ramp.
        c = lerpColor([49, 63, 57], c, 1 - (1 - smooth01(dEdge / (8 + depth * 11))) * depth * 0.78);
    }
    const grain = (n1 - 0.5) * 23 + (n2 - 0.5) * 14 + (n3 - 0.5) * 9 + (n4 - 0.5) * 4;
    const line = Math.sin((y + 0.28 * x + n1 * 31) * 0.16);
    const seam = line > 0.92 ? (line - 0.92) * 45 : 0;
    const fissure = Math.abs(Math.sin(x * 0.052 + y * 0.034 + n2 * 2.4)) < 0.045 ? -4.5 : 0;
    return plusShade(c, grain + seam + fissure);
}
function bankMaterial(site, dist, x, y, depth) {
    const n = noise(x * 0.082, y * 0.078, 897),
        n2 = noise(x * 0.23, y * 0.24, 898);
    const moss = smooth01((n - 0.25) / 0.56);
    let c =
        site.id === 1
            ? lerpColor([121, 145, 132], [72, 112, 102], moss)
            : lerpColor([158, 137, 101], [98, 108, 79], moss);
    if (dist < 2.2) c = lerpColor(c, [185, 178, 125], 0.54 * (1 - dist / 2.2));
    if (dist < 0.9) c = lerpColor(c, [40, 77, 67], 0.35);
    c = plusShade(c, (n - 0.5) * 24 + (n2 - 0.5) * 12);
    const width = 16 + 12 * n;
    const a = smooth01((width - dist) / width) * smooth01(depth * 4.4) * (0.72 + 0.28 * n2);
    return { c, a };
}
function staticMaterial(raster, site, mesh, extent, boundsAt, overflow) {
    const c = raster(extent.iw, extent.ih),
        g = c.getContext('2d'),
        im = g.createImageData(c.width, c.height),
        d = im.data;
    for (let yy = 0; yy < c.height; yy++) {
        const sy = extent.y + (yy + 0.5) / RES0,
            topY = sy / PY0;
        const hasTop = topY >= site.y0 && topY <= site.y1,
            topBounds = hasTop ? boundsAt(topY) : null;
        const dz = hasTop ? clamp(-levelZ(site, topY) / site.depth) : 0;
        for (let xx = 0; xx < c.width; xx++) {
            const x = extent.x + (xx + 0.5) / RES0,
                k = (yy * c.width + xx) * 4;
            const inside = hasTop && x >= topBounds.left && x <= topBounds.right;
            const s = projectedSurface(mesh, x, sy);
            if (s && inside !== overflow) {
                const dep = clamp(-s.z / site.depth);
                const edgeFade = smooth01(dep * (4.3 + 0.8 * noise(x * 0.052, s.y * 0.048, 675)));
                pixel(d, k, dirtMaterial(site, s, x), Math.round(255 * edgeFade));
                continue;
            }
            if (overflow) continue;
            if (inside) {
                pixel(d, k, [34, 66, 63], Math.round(255 * smooth01(dz * 4)));
                continue;
            }
            if (!hasTop) continue;
            const dist = x < topBounds.left ? topBounds.left - x : x - topBounds.right;
            if (dist < 29) {
                const b = bankMaterial(site, dist, x, topY, dz);
                if (b.a > 0.01) pixel(d, k, b.c, Math.round(b.a * 255));
            }
        }
    }
    g.putImageData(im, 0, 0);
    return c;
}

// Preserve every existing premultiplied edge/cutaway alpha from the
// original polygon bake. Color only the real visible wall face pixels.
function repaintTrenchWalls(c, site, mesh, extent, boundsAt, overflow) {
    const g = c.getContext('2d'),
        im = g.getImageData(0, 0, c.width, c.height),
        d = im.data;
    for (let yy = 0; yy < c.height; yy++) {
        const sy = extent.y + (yy + 0.5) / RES0,
            topY = sy / PY0;
        const hasTop = topY >= site.y0 && topY <= site.y1,
            top = hasTop ? boundsAt(topY) : null;
        for (let xx = 0; xx < c.width; xx++) {
            const k = (yy * c.width + xx) * 4;
            if (!d[k + 3]) continue;
            const x = extent.x + (xx + 0.5) / RES0,
                inside = hasTop && x >= top.left && x <= top.right;
            if (inside === overflow) continue;
            const face = projectedTrenchWall(mesh, x, sy);
            if (!face) continue;
            const col = trenchWallMaterial(face);
            d[k] = col[0];
            d[k + 1] = col[1];
            d[k + 2] = col[2];
        }
    }
    g.putImageData(im, 0, 0);
}

function deckExtent(site, i, j) {
    const group = site.centers.slice(i, j + 1);
    const x = Math.min(...group.map((v) => v.x - v.size)) - 3;
    const right = Math.max(...group.map((v) => v.x + v.size)) + 3;
    const y = Math.min(...group.map((v) => (v.y - v.size) * PY0)) - 3;
    const bottom = Math.max(...group.map((v) => (v.y + v.size) * PY0 + site.depth)) + 3;
    return { x, y, iw: Math.ceil((right - x) * DECK_RES), ih: Math.ceil((bottom - y) * DECK_RES) };
}
function crystalField(x, y, seed) {
    const n = noise(x * 0.045, y * 0.061, seed),
        n2 = noise(x * 0.127, y * 0.14, seed + 1);
    const u = (x + y * 0.41 + n * 10) / 13,
        v = (y - x * 0.27 + n2 * 8) / 11;
    const cell = hash(Math.floor(u), Math.floor(v), seed + 2);
    const plane = (cell - 0.5) * 26 + (n - 0.5) * 28 + (n2 - 0.5) * 13;
    const a = u - Math.floor(u),
        b = v - Math.floor(v),
        seam = Math.min(a, b, 1 - a, 1 - b);
    const shade = plane - (seam < 0.045 ? 8 * (1 - seam / 0.045) : 0);
    return { n, n2, shade };
}
const orePlane = (x, y, z, site) =>
    z - (-43 + 0.135 * (x - site.centers[0].x) + 5.5 * Math.sin(x * 0.042) + (y - site.centers[0].y) * 0.18);
function deckTopColor(x, y, dist, site) {
    const f = crystalField(x, y, 2801);
    let c = lerpColor([108, 141, 142], [157, 165, 143], smooth01((f.n - 0.42) * 2) * 0.84);
    c = plusShade(c, f.shade * 0.91);
    // Weathered mineral bands follow a shared geologic axis across the entire
    // ridge, never repeating independent circles. These are not pickup items.
    const vein = Math.abs(Math.sin(x * 0.042 + y * 0.19 + f.n * 2.2));
    if (vein < 0.058 && f.n2 > 0.5) c = lerpColor(c, [166, 180, 148], 0.38);
    const seam = Math.abs(orePlane(x, y, 0, site));
    if (seam < 5 && f.n > 0.47) c = lerpColor(c, [143, 153, 110], 0.38 * (1 - seam / 5));
    // A chipped internal bevel varies along the true union edge. The opaque
    // footprint is unchanged, while the identical circular bright rims vanish.
    const edgeNoise = noise(x * 0.21, y * 0.22, 727),
        width = 0.65 + edgeNoise * 2.55;
    if (dist < width) {
        const t = 1 - dist / width;
        c = lerpColor(c, edgeNoise > 0.6 ? [163, 175, 146] : [72, 109, 109], t * (0.38 + 0.23 * edgeNoise));
    }
    return c;
}
function deckSideColor(x, y, z, site) {
    const f = crystalField(x, z, 2901),
        t = clamp(-z / site.depth);
    let c = lerpColor([85, 123, 128], [32, 69, 75], smooth01(t) * 0.82);
    c = plusShade(c, f.shade * 1.25);
    // A single continuous slanting exposed iron-rich seam is visible on both
    // separated and intact physical supports; genuine 'landmark' material.
    const seam = Math.abs(orePlane(x, y, z, site));
    const mineral = noise(x * 0.071, z * 0.13, 227),
        tint = smooth01((5.4 - seam) / 3.5) * smooth01((mineral - 0.26) / 0.39);
    // Interrupted oxide/iron outcrop, not a glowing band. Its continuity
    // belongs to the shared plane, while the mineral exposure is patchy.
    c = lerpColor(c, lerpColor([110, 135, 125], [158, 134, 91], mineral), tint * 0.82);
    if (seam < 0.95 && mineral > 0.67 && f.n2 > 0.53) c = lerpColor(c, [172, 169, 127], 0.54);
    else if (seam < 7.8 && f.n2 > 0.61 && mineral > 0.44)
        c = lerpColor(c, [137, 119, 82], 0.31 * (1 - (seam - 1.5) / 8));
    // Small diagonal fractures and chipped silhouettes are internal texture;
    // the actual support top and side remain their authoritative footprint.
    const notch = Math.abs(Math.sin(x * 0.103 + z * 0.127 + f.n * 2));
    if (notch < 0.075) c = plusShade(c, -11 * (1 - notch / 0.075));
    if (t < 0.031 && f.n2 > 0.52) c = lerpColor(c, [151, 169, 145], 0.3);
    return wetDeckSideShade(c, x, y, z, site);
}
function wetDeckSideShade(c, x, y, z, site) {
    if (Number.isFinite(site.waterSurface)) {
        // The face is generated after the water plane. Shade actual submerged
        // elevations so a solid pillar doesn't look dry all the way to the floor.
        // Internal angular relief follows the nearest real column's circular
        // normal, while the true physical footprint is untouched.
        const center = site.centers.reduce(
            (nearest, q) =>
                !nearest || Math.hypot(x - q.x, y - q.y) < Math.hypot(x - nearest.x, y - nearest.y) ? q : nearest,
            null,
        );
        const theta = Math.atan2(y - center.y, x - center.x);
        const facet = Math.floor((theta + Math.PI) / (0.55 + noise(center.x * 0.08, center.y * 0.08, 814) * 0.07));
        const light = Math.cos(facet * 0.59 - 2.05);
        c = plusShade(c, light * 10 + (hash(facet, Math.floor(z / 21), 815) - 0.5) * 13);
        const depth = clamp((site.waterSurface - z) / Math.max(1, site.depth + site.waterSurface));
        if (depth > 0) c = lerpColor(c, [28, 62, 73], 0.18 + 0.43 * depth);
        const tide = Math.exp(-Math.abs(z - site.waterSurface) * 0.68);
        const rough = noise(x * 0.11, y * 0.09, 816);
        if (tide > 0.015) c = lerpColor(c, [137, 187, 181], tide * (0.28 + 0.3 * rough));
    }
    return c;
}
// Authored rock material is sampled once in the existing deck bake,
// using the full immutable support array as the UV domain. Every connected
// run retains the same geological texture coordinates when a support is
// mined out. The physical top/face/overflow/contact alpha mask below is SSOT.
function materialSampler(raster, src) {
    const c = raster(src.width, src.height),
        g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data,
        w = c.width,
        h = c.height;
    const sample = (u, v) => {
        const x = clamp(u) * (w - 1),
            y = clamp(v) * (h - 1),
            ix = Math.floor(x),
            iy = Math.floor(y),
            nx = Math.min(w - 1, ix + 1),
            ny = Math.min(h - 1, iy + 1),
            fx = x - ix,
            fy = y - iy,
            a = (iy * w + ix) * 4,
            b = (iy * w + nx) * 4,
            cc = (ny * w + ix) * 4,
            e = (ny * w + nx) * 4;
        return [0, 1, 2].map((k) => lerp(lerp(d[a + k], d[b + k], fx), lerp(d[cc + k], d[e + k], fx), fy));
    };
    // Whole-panel albedo mean is a bake-only reference; actual wet lighting
    // uses the same existing depth palette as the old procedural material.
    if (src && src.width && src.height) {
        const sum = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
        sample.mean = sum.map((x) => x / (w * h));
    }
    return sample;
}
function wetMaterialLight(color, mean, light) {
    return color.map((v, k) => clamp(v - mean[k] + light[k], 0, 255));
}
function deckMaterial(raster, site, art) {
    if (!art?.top || !art?.side) return null;
    const bounds = {
        left: Math.min(...site.centers.map((v) => v.x - v.size)),
        right: Math.max(...site.centers.map((v) => v.x + v.size)),
        back: Math.min(...site.centers.map((v) => v.y - v.size)),
        front: Math.max(...site.centers.map((v) => v.y + v.size)),
    };
    const top = materialSampler(raster, art.top),
        side = materialSampler(raster, art.side),
        u = (x) => (x - bounds.left) / (bounds.right - bounds.left);
    return {
        top: (x, y, dist) => {
            const raw = top(u(x), (y - bounds.back) / (bounds.front - bounds.back));
            // Existing exposed iron palette supplies light, authored source supplies
            // the genuine layer/facet variation. The top has authoritative z=0.
            const c = site.id === 1 ? wetMaterialLight(raw, top.mean, [108, 141, 142]) : raw;
            return plusShade(c, -Math.max(0, 1 - dist / 1.25) * 13);
        },
        side: (x, y, z, front) => {
            const t = clamp(-z / site.depth),
                q = clamp((x - front.v.x) / front.v.size, -1, 1);
            // Subtle shading along the real circular normal and depth, not a new silhouette.
            const raw = side(u(x), t);
            // Retain the old actual-height side light, then exactly the existing
            // wet depth attenuation and tide response; never tint the reef here.
            const c = plusShade(
                site.id === 1
                    ? wetMaterialLight(raw, side.mean, lerpColor([85, 123, 128], [32, 69, 75], smooth01(t) * 0.82))
                    : raw,
                -7 * q - 9 * t,
            );
            return site.id === 1 ? wetDeckSideShade(c, x, y, z, site) : c;
        },
    };
}
function deckGroupRows(raster, site, i, j, boundsAt, material = null) {
    const group = site.centers.slice(i, j + 1),
        ext = deckExtent(site, i, j);
    return new FaultDeckRaster(raster, site, group, ext, {
        py: PY0,
        res: DECK_RES,
        aperture,
        boundsAt,
        pixel,
        topColor: (x, y, d) => (material ? material.top(x, y, d) : deckTopColor(x, y, d, site)),
        sideColor: (x, y, z, front) => (material ? material.side(x, y, z, front) : deckSideColor(x, y, z, site)),
    }).bake(i, j);
}
// Low solid reef: bake its actual finite top and cylinder once. Health only
// adds a few real-surface cracks; no per-frame rebuild of 18x5 face polygons.
export function reefExtent(site) {
    const v = site.reef,
        x = v.x - v.size - 3,
        y = (v.y - v.size) * PY0 - v.height - 3,
        bottom = (v.y + v.size) * PY0 + site.depth + 3;
    return { x, y, iw: Math.ceil((2 * v.size + 6) * DECK_RES), ih: Math.ceil((bottom - y) * DECK_RES) };
}
function reefStoneColor(x, y, z, top, v, site) {
    const f = crystalField(x, top ? y : z, 3407);
    const level = clamp((v.height - z) / Math.max(1, v.height + site.depth));
    let c = top ? lerpColor([117, 130, 111], [164, 166, 141], f.n) : lerpColor([100, 117, 99], [49, 71, 66], level);
    c = plusShade(c, f.shade * (top ? 0.85 : 1.15));
    const ledge = Math.abs(Math.sin(x * 0.092 + (top ? y * 0.11 : z * 0.15) + f.n * 3));
    if (ledge < 0.085) c = lerpColor(c, [158, 159, 127], 0.35 * (1 - ledge / 0.085));
    return c;
}
function reefMaterial(raster, site, art) {
    if (site.id !== 1 || !art?.reefTop || !art?.reefSide) return null;
    const v = site.reef,
        top = materialSampler(raster, art.reefTop),
        side = materialSampler(raster, art.reefSide);
    const u = (x) => (x - v.x + v.size) / (2 * v.size);
    return (x, y, z, isTop) =>
        isTop
            ? top(u(x), (y - v.y + v.size) / (2 * v.size))
            : plusShade(
                  side(u(x), (v.height - z) / (v.height + site.depth)),
                  -9 * clamp((v.height - z) / (v.height + site.depth)),
              );
}
export function reefAtlasRows(raster, site, boundsAt, material = null) {
    const v = site.reef,
        e = reefExtent(site),
        canvases = [raster(e.iw, e.ih), raster(e.iw, e.ih)],
        gs = canvases.map((c) => c.getContext('2d')),
        imgs = gs.map((g) => g.createImageData(e.iw, e.ih));
    let overflow = 0;
    for (let xx = 0; xx < e.iw; xx++) {
        const wx = e.x + (xx + 0.5) / DECK_RES,
            rr = v.size * v.size - (wx - v.x) ** 2;
        if (rr <= 0) continue;
        const half = Math.sqrt(rr),
            front = v.y + half,
            back = v.y - half;
        for (let yy = 0; yy < e.ih; yy++) {
            const sy = e.y + (yy + 0.5) / DECK_RES,
                wy = (sy + v.height) / PY0,
                inside = aperture(site, boundsAt, wx, sy / PY0),
                k = (yy * e.iw + xx) * 4,
                d = imgs[inside ? 0 : 1].data;
            if (wy >= back && wy <= front) {
                pixel(
                    d,
                    k,
                    material ? material(wx, wy, v.height, true) : reefStoneColor(wx, wy, v.height, true, v, site),
                );
                if (!inside) overflow++;
                continue;
            }
            const z = front * PY0 - sy;
            if (z >= -site.depth - 0.001 && z < v.height) {
                pixel(d, k, material ? material(wx, front, z, false) : reefStoneColor(wx, front, z, false, v, site));
                if (!inside) overflow++;
            } else {
                const floorY = (sy - site.depth) / PY0;
                if (floorY >= back && floorY <= front) {
                    pixel(d, k, [21, 45, 45], 54);
                    if (!inside) overflow++;
                }
            }
        }
    }
    const out = [];
    for (let i = 0; i < 2; i++) {
        if (i && !overflow) continue;
        gs[i].putImageData(imgs[i], 0, 0);
        out.push({ name: 'fault-reef' + (i ? '-overflow' : ''), source: canvases[i], width: e.iw, height: e.ih });
    }
    return out;
}
export function renderBakedReef({ site, veins, draw, regions, S, zoom, cut, emit }) {
    const live = veins.filter((v) => v.state),
        a = site.reef;
    if (!live.length) return true;
    if (!a || !regions?.['fault-reef'] || !draw || live.length !== 1) return false;
    const v = live[0];
    if (
        Math.abs(v.x - a.x) > 0.02 ||
        Math.abs(v.y - a.y) > 0.02 ||
        Math.abs(v.size - a.size) > 0.02 ||
        Math.abs(v.height - a.height) > 0.02 ||
        Math.abs(v.base + site.depth) > 0.02
    )
        return false;
    const e = reefExtent(site),
        [x, y] = S(e.x + e.iw / (2 * DECK_RES), (e.y + e.ih / (2 * DECK_RES)) / PY0, 0),
        w = (e.iw / DECK_RES) * zoom,
        h = (e.ih / DECK_RES) * zoom;
    if (cut > 0.015 && regions['fault-reef-overflow']) draw('fault-reef-overflow', x, y, w, h, cut * 0.68);
    draw('fault-reef', x, y, w, h);
    const frac = clamp(v.hp / Math.max(1, v.maxHp));
    if (frac < 0.97)
        for (let i = 0; i < 1 + Math.floor((1 - frac) * 6); i++) {
            const a = hash(v.id, i, 577) * TAU,
                ca = Math.cos(a),
                sa = Math.sin(a),
                z = v.height + 0.015,
                m = 0.6 + (1 - frac) * 0.95;
            const p = W(v.x + ca * v.size * 0.94, v.y + sa * v.size * 0.94, z),
                q = W(v.x + ca * v.size * 0.52 - sa * 2, v.y + sa * v.size * 0.52 + ca * 2, z),
                r = W(v.x + ca * v.size * 0.16 + sa * 1.5, v.y + sa * v.size * 0.16 - ca * 1.5, z),
                offset = (t) => W(t[0] - sa * m, t[1] + ca * m, t[2]);
            emit([p, q, r, offset(r), offset(q), offset(p)], [0.029, 0.047, 0.036], 0.83);
        }
    return true;
}
function renderBakedDeck({ site, veins, draw, regions, S, zoom, cut, emit, depthDeck = null, depthContext = null }) {
    if (!site.centers?.length || !draw || !regions?.['fault-deck-0-0']) return false;
    const supports = veins.filter((v) => v.support && v.state);
    const positions = site.centers.map((c) =>
        supports.find(
            (v) =>
                Math.abs(v.x - c.x) < 0.02 &&
                Math.abs(v.y - c.y) < 0.02 &&
                Math.abs(v.size - c.size) < 0.02 &&
                v.height === 0 &&
                Math.abs(v.base + site.depth) < 0.02,
        ),
    );
    if (positions.filter(Boolean).length !== supports.length) return false;
    FaultDeckLiveGroups.paint(
        positions,
        FaultDeckLiveGroups.collect(positions),
        { site, draw, regions, S, zoom, cut, depthDeck, depthContext },
        { extent: deckExtent, res: DECK_RES, py: PY0 },
    );
    // Real damage adds branching cracks to the actual top surface. Geometry
    // does not shrink or disappear before the authoritative state does.
    for (const v of supports) {
        const frac = clamp(v.hp / Math.max(1, v.maxHp));
        if (frac > 0.97) continue;
        const n = 1 + Math.floor((1 - frac) * 6),
            z = 0.015;
        for (let i = 0; i < n; i++) {
            const a = hash(v.id, i, 577) * TAU,
                ca = Math.cos(a),
                sa = Math.sin(a);
            const p = W(v.x + ca * v.size * 0.94, v.y + sa * v.size * 0.94, z);
            const q = W(v.x + ca * v.size * 0.52 - sa * 2, v.y + sa * v.size * 0.52 + ca * 2, z);
            const r = W(v.x + ca * v.size * 0.16 + sa * 1.5, v.y + sa * v.size * 0.16 - ca * 1.5, z);
            const m = 0.55 + (1 - frac) * 0.95,
                offset = (t) => W(t[0] - sa * m, t[1] + ca * m, t[2]);
            const mark = [p, q, r, offset(r), offset(q), offset(p)],
                color = [0.023, 0.043, 0.051],
                alpha = 0.85;
            if (depthDeck?.paintCrack) depthDeck.paintCrack(mark, color, alpha, v.id, S, emit, depthContext);
            else emit(mark, color, alpha);
        }
    }
    return true;
}

/**
 * Bake the immutable cliff/floor geometry once at atlas initialization.
 * The transparent textures follow the real opening and its optional undercut;
 * no per-frame image creation, WebGL clipping, or layers outside the site.
 * Add these two returned rows to the same existing GameKit picture atlas.
 */
export function faultRenderAtlas(raster, site, boundsAt, floorAt, art = null) {
    const mesh = meshFor(site, boundsAt, floorAt),
        ext = atlasExtent(site);
    const opening = mesh.clipRows
        .map((q) => bank(q, 'left'))
        .concat(
            mesh.clipRows
                .slice()
                .reverse()
                .map((q) => bank(q, 'right')),
        );
    const rows = [];
    for (const [name, overflow] of [
        ['fault-render-surface', false],
        ['fault-render-overflow', true],
    ]) {
        const c = staticMaterial(raster, site, mesh, ext, boundsAt, overflow),
            g = c.getContext('2d'),
            a = atlasPainter(g, ext);
        g.save();
        g.beginPath();
        if (overflow) g.rect(0, 0, c.width, c.height);
        a.path(opening);
        g.clip(overflow ? 'evenodd' : 'nonzero');
        for (const m of mesh.strata) a.paint(m);
        g.restore();
        if (site.id !== 1) repaintTrenchWalls(c, site, mesh, ext, boundsAt, overflow);
        rows.push({ name, source: c, width: c.width, height: c.height });
    }
    // Each connected live run is a small immutable texture. Five circles
    // require 15 contiguous-run variants, not 31 arbitrary global states.
    const material = deckMaterial(raster, site, art);
    if (site.centers?.length <= 6)
        for (let i = 0; i < site.centers.length; i++)
            for (let j = i; j < site.centers.length; j++)
                rows.push(...deckGroupRows(raster, site, i, j, boundsAt, material));
    if (site.reef) rows.push(...reefAtlasRows(raster, site, boundsAt, reefMaterial(raster, site, art)));
    return rows;
}

/**
 * Expected arguments: the site, live veins array, player, projection S(),
 * existing polygon painter poly(), screen width/height, zoom, rgb(),
 * current cutaway amount, boundsAt(y), and authoritative floorAt(x,y,z).
 * All drawing is done with the existing GameKit polygon painter.
 */
export function renderFault(options) {
    const {
        site,
        veins,
        S,
        poly,
        w,
        h,
        zoom,
        rgb,
        cut = 0,
        boundsAt,
        floorAt,
        draw = null,
        regions = null,
        waterLayer = null,
    } = options;
    if (!site || !site.sections?.length || !veins || !Number.isFinite(zoom)) return;
    const mesh = meshFor(site, boundsAt, floorAt);
    const first = S(site.x0, site.y0, 0),
        last = S(site.x1, site.y1, -site.depth);
    if (last[0] < -32 || first[0] > w + 32 || last[1] < -32 || first[1] > h + 32) return;
    const rows = mesh.clipRows;
    const strips = [];
    for (let i = 0; i < rows.length - 1; i++) {
        const a = rows[i],
            b = rows[i + 1];
        const q = [S(...bank(a, 'left')), S(...bank(a, 'right')), S(...bank(b, 'right')), S(...bank(b, 'left'))];
        if (q[2][1] < -8 || q[0][1] > h + 8) continue;
        strips.push({ q, minY: q[0][1], maxY: q[2][1] });
    }
    function projected(points) {
        return points.map((p) => S(...p));
    }
    function visible(p) {
        return (
            Math.max(...p.map((e) => e[0])) >= -5 &&
            Math.min(...p.map((e) => e[0])) <= w + 5 &&
            Math.max(...p.map((e) => e[1])) >= -5 &&
            Math.min(...p.map((e) => e[1])) <= h + 5
        );
    }
    function direct(points, color, alpha = 1) {
        const p = projected(points);
        if (alpha > 0.01 && p.length >= 3 && visible(p)) poly(p, rgb(...color, alpha));
    }
    function emit(points, color, alpha = 1) {
        const p = projected(points);
        if (alpha <= 0.01 || p.length < 3 || !visible(p)) return;
        // Below-bank player reveals the actual floor projection (not a fake
        // raised floor). Others keep the geometrically correct cut opening.
        if (cut > 0.015) poly(p, rgb(...color, alpha * cut * 0.68));
        const minY = Math.min(...p.map((e) => e[1])),
            maxY = Math.max(...p.map((e) => e[1]));
        for (const band of strips) {
            if (maxY < band.minY - 0.01 || minY > band.maxY + 0.01) continue;
            const q = clipped(p, band.q);
            if (q.length >= 3) poly(q, rgb(...color, alpha));
        }
    }
    // Static geography is one geometry-matched textured draw, plus an
    // optional cutaway extension. Polygon fallback is only for isolated QA.
    if (draw && regions?.['fault-render-surface']) {
        const ext = atlasExtent(site);
        const [x, y] = S(ext.x + ext.iw / (ATLAS_RES * 2), (ext.y + ext.ih / (ATLAS_RES * 2)) / ATLAS_PY, 0);
        const wi = (ext.iw / ATLAS_RES) * zoom,
            he = (ext.ih / ATLAS_RES) * zoom;
        if (cut > 0.015) draw('fault-render-overflow', x, y, wi, he, cut * 0.68);
        draw('fault-render-surface', x, y, wi, he);
    } else {
        for (const m of mesh.base) direct(m.points, m.color, m.alpha);
        for (const m of mesh.floor) emit(m.points, m.color, m.alpha);
        for (const m of mesh.detail) emit(m.points, m.color, m.alpha);
        for (const m of mesh.strata) emit(m.points, m.color, m.alpha);
        for (const m of mesh.rims) direct(m.points, m.color, m.alpha);
    }
    // Finite lower reef physically lies beneath the actual water plane.
    // Render actual submerged solids first; unbroken exposed tops retain the
    // authored geology atlas with wet side shading.
    const submerged =
        site.waterSurface !== undefined ? veins.filter((v) => v.support && v.height < site.waterSurface) : [];
    if (submerged.length && !renderBakedReef({ site, veins: submerged, draw, regions, S, zoom, cut, emit }))
        renderDeck({ veins: submerged, emit, floorAt });
    if (waterLayer) waterLayer(emit);
    const exposed = submerged.length ? veins.filter((v) => !submerged.includes(v)) : veins;
    if (!renderBakedDeck({ ...options, veins: exposed, cut, emit })) renderDeck({ veins: exposed, emit, floorAt });
}
