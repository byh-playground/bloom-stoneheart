/** Display-only causal stone VFX. Every tracked fragment is an actual displayed
 * serial/generation. No extrapolated path, no simulated fake rock, no new hit,
 * no animation/authority clock or renderer pass. All expiry is display ms. */
import { tickTime } from './time.js';
import { pigment } from './mineral-look.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
    same = (a, b) => a && b && a.serial === b.serial && a.generation === b.generation;
const ownerTint = (i) => (i === 0 ? [1, 0.78, 0.35] : i === 1 ? [0.87, 0.6, 0.99] : [0.55, 0.85, 0.88]);
const WHITE = [1, 0.98, 0.88],
    DARK = [0.035, 0.075, 0.085],
    RANGE = [125, 170, 135, 130, 145],
    W = [2.3, 4.6, 1.6, 3.3, 2.5];
const p = (r, t) => ({ x: r.x, y: r.y, z: r.z, t });
const eventMs = (e) => (Number.isSafeInteger(e.tick) && e.tick >= 0 ? tickTime(e.tick) : Infinity);
const paid = (e) => e?.type === 'attach' && e.seated === true;
const seatKey = (e) => e.tick + ':' + e.who + ':' + e.serial + ':' + e.generation;
const finite3 = (r) => Number.isFinite(r?.x) && Number.isFinite(r?.y) && Number.isFinite(r?.z);
export function createCombatVfx() {
    let lastTick = -1,
        lastTime = -1,
        phase = -1,
        owned = new Map(),
        nextOwned = new Map(),
        detached = new Map(),
        tracks = new Map(),
        shots = new Map(),
        releases = new Map(),
        seatings = new Map(),
        currentSeats = new Map(),
        hit = new Map(),
        traumaKeys = new Map(),
        trauma = 0;
    function reset() {
        owned.clear();
        nextOwned.clear();
        detached.clear();
        tracks.clear();
        shots.clear();
        releases.clear();
        seatings.clear();
        currentSeats.clear();
        hit.clear();
        traumaKeys.clear();
        lastTick = lastTime = phase = -1;
        trauma = 0;
    }
    function update(frame, events, time) {
        if (
            frame.tick < lastTick ||
            time < lastTime - 1e-5 ||
            (phase !== -1 && phase !== frame.phase && frame.phase === 0)
        )
            reset();
        lastTime = time;
        phase = frame.phase;
        trauma = 0;
        shots.clear();
        hit.clear();
        const impactByVictim = new Map();
        for (const e of events) {
            const age = time - eventMs(e);
            if (age < 0 || age > 280) continue;
            if (e.type === 'shot' && e.serial != null) {
                shots.set(e.what, e);
                const old = owned.get(e.what),
                    key = e.tick + ':' + e.serial + ':' + e.generation;
                if (age < 125 && same(old, e) && old.owner === e.who && !releases.has(key))
                    releases.set(key, { ...old, event: e });
            }
            if (paid(e) && age <= 250) {
                const r = frame.rocks[e.what],
                    key = seatKey(e);
                if (same(e, r) && r.owner === e.who && !r.spent && !r.special && !seatings.has(key)) {
                    const track = tracks.get(r.id),
                        last = track?.points.at(-1),
                        from = same(track, r) && last && time - last.t <= 190 ? { ...last } : null;
                    const seat = {
                        serial: e.serial,
                        generation: e.generation,
                        owner: e.who,
                        at: eventMs(e),
                        from,
                        event: e,
                    };
                    seatings.set(key, seat);
                    currentSeats.set(r.id, seat);
                }
            }
            if ((e.type === 'chip' || e.type === 'shatter' || e.type === 'death') && age < 85) hit.set(e.who, e);
            if (e.type === 'impact' && age < 85 && Number.isFinite(e.dx) && Number.isFinite(e.dy))
                impactByVictim.set(e.what, e);
            if ((e.type === 'chip' || e.type === 'shatter') && e.who === 0 && age < 110) {
                const key = String(e.tick) + ':' + e.type + ':' + e.what + ':' + String(e.rock ?? -1);
                if (!traumaKeys.has(key)) {
                    traumaKeys.set(key, time);
                    trauma = Math.max(trauma, e.type === 'shatter' ? 0.16 : 0.1);
                }
            }
        }
        for (const [k, q] of releases) if (time - eventMs(q.event) > 140) releases.delete(k);
        for (const [k, q] of seatings) if (time - q.at > 250) seatings.delete(k);
        for (const [id, q] of currentSeats) {
            const r = frame.rocks[id];
            if (time - q.at > 250 || !same(q, r) || r.owner !== q.owner || r.spent) currentSeats.delete(id);
        }
        if (frame.tick !== lastTick) {
            nextOwned.clear();
            for (const r of frame.rocks) {
                if (!r || r.special || !finite3(r)) continue;
                const old = owned.get(r.id);
                if (r.owner >= 0 && !r.spent) {
                    nextOwned.set(r.id, {
                        serial: r.serial,
                        generation: r.generation,
                        owner: r.owner,
                        region: r.region,
                        k: r.k,
                        x: r.x,
                        y: r.y,
                        z: r.z,
                        t: time,
                    });
                    continue;
                }
                if (same(old, r) && old.owner >= 0 && !r.shot && !r.spent && r.owner < 0) {
                    const cause = hit.get(old.owner),
                        impact = impactByVictim.get(old.owner),
                        realChip =
                            (cause?.type === 'chip' || cause?.type === 'shatter') &&
                            frame.tick >= cause.tick &&
                            frame.tick - cause.tick <= 1;
                    const direction =
                        realChip && impact?.tick === cause.tick && impact.rock === cause.rock
                            ? { x: impact.dx, y: impact.dy }
                            : null;
                    detached.set(r.id, {
                        ...old,
                        at: time,
                        fracture: realChip ? { tick: cause.tick, type: cause.type, rock: cause.rock, direction } : null,
                    });
                }
                if (same(old, r) && r.shot && r.owner < 0 && !r.spent) {
                    // Ship the real last displayed owner socket, not an invented backward velocity ray.
                    tracks.set(r.id, {
                        serial: r.serial,
                        generation: r.generation,
                        kind: 'shot',
                        points: [p(old, old.t)],
                        source: old.owner,
                        at: time,
                    });
                }
            }
            const swap = owned;
            owned = nextOwned;
            nextOwned = swap;
            lastTick = frame.tick;
            for (const [id, q] of detached) {
                const r = frame.rocks[id];
                if (!same(q, r) || r.owner >= 0 || r.spent || time - q.at > 300) detached.delete(id);
            }
            for (const [id, q] of tracks) {
                const r = frame.rocks[id];
                if (!same(q, r) || r.owner >= 0 || r.spent || time - (q.points.at(-1)?.t ?? -1) > 280)
                    tracks.delete(id);
            }
            for (const [k, t] of traumaKeys) if (time - t > 280) traumaKeys.delete(k);
        } else {
            // Current displayed same-owner socket may move between authority ticks.
            // Keep only that observed pose for the next real detach or launch.
            for (const [id, q] of owned) {
                const r = frame.rocks[id];
                if (!same(q, r) || r.owner !== q.owner || r.spent || !finite3(r)) continue;
                q.x = r.x;
                q.y = r.y;
                q.z = r.z;
                q.region = r.region;
                q.t = time;
            }
        }
    }
    function observe(r, time) {
        if (!finite3(r) || r.spent || r.special || r.owner >= 0) return null;
        const d = detached.get(r.id),
            kind = r.shot ? 'shot' : r.claim >= 0 ? 'claim' : same(d, r) && time - d.at < 250 ? 'detach' : null;
        if (!kind) {
            tracks.delete(r.id);
            return null;
        }
        let q = tracks.get(r.id);
        const source = kind === 'claim' ? r.claim : kind === 'detach' ? d.owner : r.from;
        if (!same(q, r) || q.kind !== kind || q.source !== source) {
            q = { serial: r.serial, generation: r.generation, kind, source, at: time, points: [] };
            if (kind === 'detach' && same(d, r)) q.points.push(p(d, d.t));
            tracks.set(r.id, q);
        }
        const last = q.points.at(-1);
        if (!last || Math.abs(time - last.t) > 1e-5) {
            q.points.push(p(r, time));
            const keep = kind === 'shot' ? (RANGE[r.k] ?? 110) : kind === 'claim' ? 90 : 95;
            while (q.points.length > 1 && (time - q.points[0].t > keep || q.points.length > 7)) q.points.shift();
        }
        return q;
    }
    function flash(a, r, time) {
        const e = hit.get(a.id);
        if (!e || time - eventMs(e) > 55) return false;
        return e.hitPart >= 0 && e.hitPart === r.id;
    }
    const getDetach = (r) => {
        const d = detached.get(r.id);
        return same(d, r) ? d : null;
    };
    const takeTrauma = () => {
        const t = trauma;
        trauma = 0;
        return t;
    };
    return {
        reset,
        update,
        observe,
        flash,
        getDetach,
        takeTrauma,
        releases: () => releases.values(),
        seating: (e, r) => {
            const q = seatings.get(seatKey(e));
            return same(q, r) && q.owner === r.owner ? q : null;
        },
        seatForRock: (r) => {
            const q = currentSeats.get(r.id);
            return same(q, r) && q.owner === r.owner ? q : null;
        },
        shotEvent: (r) => {
            const e = shots.get(r.id);
            return same(e, r) ? e : null;
        },
        state: () => ({ lastTick, tracks: tracks.size, detached: detached.size }),
    };
}
function wedge(poly, x, y, ux, uy, length, half, color) {
    const px = -uy,
        py = ux;
    poly(
        [
            [x - ux * length * 0.32 + px * half, y - uy * length * 0.32 + py * half],
            [x + ux * length, y + uy * length],
            [x - ux * length * 0.32 - px * half, y - uy * length * 0.32 - py * half],
        ],
        color,
    );
}
function taper(poly, A, B, wa, wb, c) {
    const dx = B[0] - A[0],
        dy = B[1] - A[1],
        l = Math.hypot(dx, dy);
    if (l < 0.4) return;
    const px = -dy / l,
        py = dx / l;
    poly(
        [
            [A[0] + px * wa, A[1] + py * wa],
            [B[0] + px * wb, B[1] + py * wb],
            [B[0] - px * wb, B[1] - py * wb],
            [A[0] - px * wa, A[1] - py * wa],
        ],
        c,
    );
}
/** Short screen-space strokes are kept above one display pixel even at
 * wide combat framing, but path length is ONLY sampled real centers. */
function contrastStroke(stroke, ax, ay, bx, by, width, ink, alpha) {
    stroke(ax, ay, bx, by, width + 1.3, [...DARK, alpha * 0.78]);
    stroke(ax, ay, bx, by, width, [...ink, alpha]);
}
export function rockMotionFx(ledger, r, time, S, z, { poly, vis }) {
    const q = ledger.observe(r, time);
    if (!q) return;
    const [x, y] = S(r.x, r.y, r.z);
    if (!vis(x, y, 120) || q.kind === 'claim') return;
    const c = pigment[r.k] ?? pigment[0],
        points = q.points,
        kind = q.kind,
        shot = kind === 'shot',
        claim = kind === 'claim',
        tint = ownerTint(q.source);
    const horizon = shot ? (RANGE[r.k] ?? 125) : kind === 'claim' ? 90 : 95,
        scale = Math.max(0.85, Math.min(1.7, z)),
        w = (W[r.k] ?? 2.3) * scale;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
            b = points[i],
            A = S(a.x, a.y, a.z),
            B = S(b.x, b.y, b.z),
            u = clamp(1 - (time - a.t) / horizon),
            v = clamp(1 - (time - b.t) / horizon);
        if (shot) {
            // Distinct owner spine, material blade, hard dark boundary. The taper
            // starts at an observed earlier center and never projects beyond flight.
            taper(poly, A, B, (w * 0.24 + 0.5) * u, (w * 0.64 + 0.8) * v, [...DARK, 0.77 * v]);
            taper(poly, A, B, w * 0.19 * u, w * 0.49 * v, [...c, 0.97 * v]);
            taper(poly, A, B, 0.45 * scale * u, 1.12 * scale * v, [...tint, 0.96 * v]);
        } else {
            const width = (claim ? 1.65 : 1.15) * scale;
            taper(poly, A, B, width * u * 0.22, width * v * 0.83, [...tint, (claim ? 0.76 : 0.55) * v]);
        }
    }
}
/** Magnetism is communicated by the ACTUAL loose mineral moving, with a
 * small light catching its own near facet. No path/to-core stroke or extra
 * loose sprite; owner tint remains a quiet cue on the existing material. */
export function claimLocalFx(ledger, r, time, S, size, z, { poly, vis }) {
    if (r.owner >= 0 || r.claim < 0 || r.shot || r.spent || r.special) return;
    const q = ledger.observe(r, time);
    if (q?.kind !== 'claim' || q.source !== r.claim) return;
    const [x, y] = S(r.x, r.y, r.z);
    if (!vis(x, y, 15)) return;
    const s = Math.max(0.85, Math.min(1.6, z)),
        u = Math.min(size * 0.23, 3.3 * s),
        v = u * 0.55,
        c = pigment[r.k] ?? pigment[0],
        tint = ownerTint(q.source),
        f = 0.5 + 0.23 * Math.sin((time - q.at) * 0.018);
    // The glint lies inside the actual rendered loose shard, not on a
    // guessed trajectory. The durable material hue remains dominant.
    poly(
        [
            [x - u, y - v * 0.45],
            [x - u * 0.32, y - v],
            [x + u * 0.72, y - v * 0.62],
            [x + u * 0.15, y + v * 0.1],
        ],
        [...c, 0.48],
    );
    poly(
        [
            [x - u * 0.56, y - v * 0.5],
            [x - u * 0.12, y - v * 0.86],
            [x + u * 0.28, y - v * 0.67],
            [x - u * 0.05, y - v * 0.14],
        ],
        [...tint, f],
    );
}
export function sourceReleaseCue(ledger, time, S, z, { poly, stroke, vis }) {
    const scale = Math.max(0.85, Math.min(1.6, z));
    for (const q of ledger.releases()) {
        const e = q.event,
            age = time - eventMs(e);
        if (age < 0 || age > 125) continue;
        const A = S(q.x, q.y, q.z);
        if (!vis(...A)) continue;
        // Orientation uses the actual released velocity, not a fabricated path.
        const B = S(q.x + (e.vx || 0) * 0.05, q.y + (e.vy || 0) * 0.05, q.z + (e.vz || 0) * 0.05),
            L = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (L < 0.5) continue;
        const u = (B[0] - A[0]) / L,
            v = (B[1] - A[1]) / L,
            p = -v,
            h = u,
            f = 1 - age / 125,
            c = ownerTint(e.who),
            s = scale * (0.8 + 0.2 * f);
        // Two rails leaving the REAL old socket plus direction cut. No ring, no
        // fictive rock and no long aim line. The contact renderer is separate.
        const [x, y] = A,
            d = (5 + age * 0.035) * s,
            tail = (7 + age * 0.028) * s;
        for (const side of [-1, 1]) {
            const xx = x + p * side * d,
                yy = y + h * side * d;
            contrastStroke(stroke, xx - u * tail, yy - v * tail, xx + u * 2 * s, yy + v * 2 * s, 1.8 * s, c, 0.94 * f);
        }
        if (age < 78) {
            const a = 1 - age / 78;
            wedge(poly, x, y, u, v, 6 * s, 2.3 * s, [...WHITE, 0.98 * a]);
        }
    }
}
export function looseBodyCue(ledger, r, time, S, extent, facet, textureAlpha, { poly, vis }) {
    const d = ledger.getDetach(r),
        age = d ? time - d.at : Infinity;
    if (
        !d?.fracture ||
        !facet?.nativeFacet ||
        !facet.fracture ||
        age < 0 ||
        age > 140 ||
        r.owner >= 0 ||
        r.shot ||
        r.spent ||
        r.special ||
        !(textureAlpha > 0)
    )
        return;
    const [x, y] = S(r.x, r.y, r.z);
    if (!vis(x, y, 45)) return;
    const [w, h] = extent;
    if (!(w > 0 && h > 0)) return;
    const verts = facet.fracture.map((q) => [x + q[0] * w, y + q[1] * h]),
        center = [
            verts.reduce((a, p) => a + p[0], 0) / verts.length,
            verts.reduce((a, p) => a + p[1], 0) / verts.length,
        ],
        f = (1 - age / 140) ** 2 * textureAlpha,
        c = pigment[r.k] ?? pigment[0];
    // Match the real incoming surface direction; if unavailable, use only
    // actual observed movement away from its last real owner socket.
    const incoming = d.fracture.direction,
        from = incoming ? S(r.x - incoming.x, r.y - incoming.y, r.z) : S(d.x, d.y, d.z),
        dx = from[0] - x,
        dy = from[1] - y,
        L = Math.hypot(dx, dy),
        u = L > 1e-6 ? dx / L : 0,
        v = L > 1e-6 ? dy / L : 0;
    const toward = verts
            .map((p, i) => ({ i, d: (p[0] - center[0]) * u + (p[1] - center[1]) * v }))
            .sort((a, b) => b.d - a.d || a.i - b.i),
        bright = c.map((q) => q * 0.42 + 0.58);
    // Both polygons are wholly contained in the same opaque mineral surface;
    // no bracket, spark, fictitious material or extra body sprite.
    poly(verts, [...c, 0.48 * f]);
    if (L > 1e-6) poly([verts[toward[0].i], verts[toward[1].i], center], [...bright, 0.88 * f]);
    else
        poly(
            verts.map((p) => [center[0] + (p[0] - center[0]) * 0.55, center[1] + (p[1] - center[1]) * 0.55]),
            [...bright, 0.72 * f],
        );
}
// A single angular warning family: solid source (real winding stone), open
// destination only at the authoritative committed XYZ. No aim prediction,
// damage radius or line connecting the two.
export function threatMark(x, y, z, committed, { stroke, poly }) {
    const r = Math.max(7, Math.min(11, 9 * z)),
        amber = [1, 0.69, 0.24],
        edge = [0.085, 0.035, 0.018],
        light = [1, 0.95, 0.66];
    const corners = [
        [x, y - r],
        [x + r, y],
        [x, y + r],
        [x - r, y],
    ];
    if (!committed) {
        poly(corners, [...edge, 0.96]);
        poly(
            [
                [x, y - r * 0.76],
                [x + r * 0.76, y],
                [x, y + r * 0.76],
                [x - r * 0.76, y],
            ],
            [...amber, 0.98],
        );
        // Warm small center contrasts with actual cool iron and warm quarry.
        poly(
            [
                [x, y - r * 0.42],
                [x + r * 0.42, y],
                [x, y + r * 0.42],
                [x - r * 0.42, y],
            ],
            [...light, 0.98],
        );
    } else {
        // Four independent corner facets leave the actual committed part readable.
        for (let i = 0; i < 4; i++) {
            const a = corners[(i + 3) % 4],
                b = corners[i],
                c = corners[(i + 1) % 4],
                u = [b[0] + (a[0] - b[0]) * 0.38, b[1] + (a[1] - b[1]) * 0.38],
                v = [b[0] + (c[0] - b[0]) * 0.38, b[1] + (c[1] - b[1]) * 0.38];
            contrastStroke(stroke, ...u, ...b, 2.2, amber, 0.98);
            contrastStroke(stroke, ...b, ...v, 2.2, amber, 0.98);
        }
    }
}
export function windCue(a, r, target, S, z, { stroke, poly, vis }) {
    if (!r || r.owner !== a.id || r.spent || !target?.life) return;
    const [x, y] = S(r.x, r.y, r.z);
    if (!vis(x, y)) return;
    if (a.id !== target.id && target.id === 0) {
        threatMark(x, y, z, false, { stroke, poly });
        return;
    }
    const [tx, ty] = a.attackCommitted
            ? S(a.attackCommitX, a.attackCommitY, a.attackCommitZ)
            : S(target.coreX ?? target.x, target.coreY ?? target.y, target.hz),
        dx = tx - x,
        dy = ty - y,
        l = Math.hypot(dx, dy) || 1,
        u = dx / l,
        v = dy / l,
        px = -v,
        py = u,
        progress = clamp(1 - a.wind / 12),
        s = Math.max(0.85, Math.min(z, 1.6)),
        d = (8.0 - 3 * progress) * s,
        c = ownerTint(a.id),
        m = pigment[r.k] ?? pigment[0];
    // An actual source socket, local colour and clear attack direction, above
    // the sprite layer. No all-body glow and no persistent target tether.
    for (const side of [-1, 1]) {
        const X = x + px * side * d,
            Y = y + py * side * d;
        contrastStroke(
            stroke,
            X - u * 4 * s,
            Y - v * 4 * s,
            X + u * 4 * s,
            Y + v * 4 * s,
            1.65 * s,
            c,
            0.86 + progress * 0.14,
        );
    }
    wedge(poly, x + u * 8 * s, y + v * 8 * s, u, v, 7 * s, 3 * s, [...DARK, 0.96]);
    wedge(poly, x + u * 8 * s, y + v * 8 * s, u, v, 5.5 * s, 2.1 * s, [...m, 0.98]);
}
/** Paid attachment: the actual receiving socket closes around the actual
 * matching stone. First 3 inward flares, then a short mineral seam; never
 * duplicate the stone or draw a line to the actor/core. */
export function attachCue(e, r, time, S, z, { poly, vis }, ledger, facet = null, extent = null) {
    const age = time - eventMs(e);
    if (age < 0 || age > 220 || !paid(e) || !same(e, r) || r.owner !== e.who || r.spent || r.special) return;
    const q = ledger?.seating(e, r);
    if (!q) return;
    const [x, y] = S(r.x, r.y, r.z);
    if (!vis(x, y)) return;
    const s = Math.max(0.95, Math.min(z, 1.6)),
        tint = ownerTint(e.who),
        mineral = pigment[r.k] ?? pigment[0],
        f = clamp(1 - age / 220),
        width = extent?.[0] ?? Math.max(7, (r.pieceSize || 10) * s),
        height = extent?.[1] ?? width * 0.9,
        pt = (p) => [x + p[0] * width, y + p[1] * height],
        bevel = facet?.bevel ?? [
            [-0.19, -0.1],
            [-0.04, -0.24],
            [0.2, -0.19],
            [0.1, -0.06],
        ],
        verts = bevel.map(pt),
        center = [
            verts.reduce((a, p) => a + p[0], 0) / verts.length,
            verts.reduce((a, p) => a + p[1], 0) / verts.length,
        ];
    // Same authored bevel, exact current local transform and existing rock
    // draw depth. One mineral-local face catches light and contracts inward.
    // The shape never leaves the sprite or covers a neighbouring body.
    const u = clamp(age / 95),
        inset = (p) => [
            center[0] + (p[0] - center[0]) * (1 - u * 0.68),
            center[1] + (p[1] - center[1]) * (1 - u * 0.68),
        ];
    poly(verts, [...mineral, 0.46 * f]);
    poly(verts.map(inset), [...tint, 0.73 * f]);
    if (age < 100) {
        const a = verts[0],
            b = verts[1],
            c = verts[2],
            m = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
        poly(
            [m, [m[0] + (c[0] - m[0]) * 0.32, m[1] + (c[1] - m[1]) * 0.32], inset(b)],
            [...WHITE, 0.65 * (1 - age / 100)],
        );
    }
}
export function materialContact(e, time, S, z, { ring, ell, stroke, poly, vis }, floorAt) {
    const age = time - eventMs(e),
        mode = e.mode,
        limit = mode === 'shove' ? 238 : mode === 'burst' ? 207 : mode === 'grit' ? 212 : mode === 'pierce' ? 154 : 180;
    if (age < 0 || age > limit) return;
    const [x, y] = S(e.hitX ?? e.x, e.hitY ?? e.y, e.hitZ ?? 0);
    if (!vis(x, y, 110)) return;
    let ux = e.dx || 0,
        uy = (e.dy || 0) * 0.62,
        L = Math.hypot(ux, uy) || 1;
    ux /= L;
    uy /= L;
    const px = -uy,
        py = ux,
        c = pigment[e.mat] ?? pigment[0],
        source = ownerTint(e.who),
        f = 1 - age / limit,
        t = clamp(age / limit),
        s = Math.max(0.9, Math.min(z, 1.6));
    const xy = (a, b, scale = s) => [x + (ux * a + px * b) * scale, y + (uy * a + py * b) * scale];
    const shape = (pairs, ink, alpha, scale = s) =>
        poly(
            pairs.map(([a, b]) => xy(a, b, scale)),
            [...ink, alpha],
        );
    const line = (a, b, c, d, width, ink, alpha) => {
        const A = xy(a, b),
            B = xy(c, d);
        contrastStroke(stroke, ...A, ...B, width * s, ink, alpha);
    };
    // A single compact high-contrast 3–6-frame contact shape. The dark
    // silhouette and white core survive a 390px portrait/40px body.
    const snap = mode === 'shove' ? 105 : mode === 'pierce' ? 85 : mode === 'burst' ? 100 : mode === 'grit' ? 92 : 100;
    if (age < snap) {
        const q = 1 - age / snap,
            alpha = Math.min(1, 1.4 * q),
            k = (0.74 + 0.26 * q) * s;
        if (mode === 'shove') {
            // Broad transverse compression slab perpendicular to incoming direction.
            shape(
                [
                    [-7, -13],
                    [-2, -10],
                    [3, -15],
                    [7, -9],
                    [4, 0],
                    [7, 9],
                    [3, 15],
                    [-2, 10],
                    [-7, 13],
                    [-3, 0],
                ],
                DARK,
                0.93 * alpha,
                k,
            );
            shape(
                [
                    [-4, -11],
                    [-1, -8],
                    [3, -12],
                    [4, -7],
                    [1, 0],
                    [4, 7],
                    [3, 12],
                    [-1, 8],
                    [-4, 11],
                    [-1, 0],
                ],
                c,
                0.99 * alpha,
                k,
            );
            shape(
                [
                    [-1, -8],
                    [2, -7],
                    [3, 0],
                    [2, 7],
                    [-1, 8],
                    [0.2, 0],
                ],
                WHITE,
                0.99 * alpha,
                k,
            );
        } else if (mode === 'pierce') {
            shape(
                [
                    [-13, 0],
                    [-3, -4],
                    [3, -2],
                    [11, 0],
                    [3, 2],
                    [-3, 4],
                ],
                DARK,
                0.9 * alpha,
                k,
            );
            shape(
                [
                    [-10, 0],
                    [-2, -2.4],
                    [8, 0],
                    [-2, 2.4],
                ],
                c,
                0.99 * alpha,
                k,
            );
            shape(
                [
                    [-4, 0],
                    [0, -1.2],
                    [7, 0],
                    [0, 1.2],
                ],
                WHITE,
                0.99 * alpha,
                k,
            );
        } else if (mode === 'burst') {
            const r = e.secondary ? 7 : 14;
            shape(
                [
                    [0, -r],
                    [3, -6],
                    [r * 0.7, -r * 0.7],
                    [6, -3],
                    [r, 0],
                    [6, 3],
                    [r * 0.7, r * 0.7],
                    [3, 6],
                    [0, r],
                    [-3, 6],
                    [-r * 0.7, r * 0.7],
                    [-6, 3],
                    [-r, 0],
                    [-6, -3],
                    [-r * 0.7, -r * 0.7],
                    [-3, -6],
                ],
                DARK,
                0.9 * alpha,
                k,
            );
            shape(
                [
                    [0, -r * 0.83],
                    [3, -5],
                    [r * 0.83, 0],
                    [3, 5],
                    [0, r * 0.83],
                    [-3, 5],
                    [-r * 0.83, 0],
                    [-3, -5],
                ],
                c,
                0.98 * alpha,
                k,
            );
            shape(
                [
                    [0, -5],
                    [5, 0],
                    [0, 5],
                    [-5, 0],
                ],
                WHITE,
                0.96 * alpha,
                k,
            );
        } else if (mode === 'grit') {
            shape(
                [
                    [-4, 0],
                    [1, -8],
                    [10, -6],
                    [8, 0],
                    [10, 6],
                    [1, 8],
                ],
                DARK,
                0.81 * alpha,
                k,
            );
            shape(
                [
                    [-2, 0],
                    [2, -6],
                    [8, -4],
                    [7, 0],
                    [8, 4],
                    [2, 6],
                ],
                c,
                0.92 * alpha,
                k,
            );
        } else {
            // Stone chip: angular directional chip gouge, much narrower than iron.
            shape(
                [
                    [-8, 0],
                    [-1, -5],
                    [3, -9],
                    [5, -3],
                    [13, 0],
                    [5, 3],
                    [3, 8],
                    [-1, 5],
                ],
                DARK,
                0.94 * alpha,
                k,
            );
            shape(
                [
                    [-6, 0],
                    [0, -3.7],
                    [3, -6],
                    [4, -2],
                    [10, 0],
                    [4, 2],
                    [3, 5],
                    [0, 3.5],
                ],
                c,
                0.99 * alpha,
                k,
            );
            shape(
                [
                    [-3, 0],
                    [2, -2],
                    [6, 0],
                    [2, 2],
                ],
                WHITE,
                0.99 * alpha,
                k,
            );
        }
        // Source tint is a narrow incoming bridge at the ACTUAL contact only,
        // not a guessed source-target line or a second projectile.
        line(-7, -2.0, -1, -0.7, 1.5, source, 0.88 * alpha);
    }
    if (age > 42) {
        if (mode === 'shove') {
            const d = 7 + t * 9,
                w = 4 + 3 * f;
            for (const side of [-1, 1]) line(1, side * d, 4, side * (d + w), 1.7, c, 0.87 * f);
        } else if (mode === 'pierce') {
            for (const side of [-1, 1]) line(-3, side * (1 + t * 4), 3, side * (1.6 + t * 4), 1.1, c, 0.88 * f);
        } else if (mode === 'burst' && !e.secondary && age < 175) {
            ring(x, y, (7 + t * 16) * s, c, 0.72 * f);
        } else if (mode === 'grit') {
            for (let i = 0; i < 3; i++) {
                const [a, b] = xy(4 + t * 10, (i - 1) * (3 + t * 5));
                ell(a, b, (1.7 + t * 2.3) * s, (0.8 + t * 1.3) * s, [...c, 0.51 * f]);
            }
        } else if (mode === 'chip') {
            for (const side of [-1, 1]) line(3, side * (4 + t * 5), 6 + t * 4, side * (6 + t * 5), 1.25, c, 0.82 * f);
        }
    }
    if (mode === 'shove') {
        const floor = floorAt?.(e.hitX, e.hitY, e.hitZ ?? 0) ?? 0;
        if ((e.hitZ ?? 0) - floor < 22) {
            const [gx, gy] = S(e.hitX, e.hitY, floor);
            for (const side of [-1, 1])
                ell(
                    gx + px * side * (4 + t * 10) * s + ux * t * 4 * s,
                    gy + py * side * (3 + t * 4) * s + uy * t * 4 * s,
                    (2 + t * 4) * s,
                    (0.85 + t * 1.4) * s,
                    [0.48, 0.53, 0.52, 0.27 * f],
                );
        }
    }
}
