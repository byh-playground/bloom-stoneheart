import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { RockMotionColumns, nativeRock } from './rock-motion-columns.js';
import { faultBoundsAtY, inFault, faultAt } from './fault-site.js';
export const LOOSE_RADIUS = 3;
// Deflect the rejected component only. A wall is not a spring that reverses
// the component already travelling along its surface.
export function resolveLooseBank(w, r, start, before, from) {
    const motion = nativeRock(w, r) ? w.rockMotion : null,
        id = r.id,
        rx = motion ? motion.x[id] : r.x,
        ry = motion ? motion.y[id] : r.y;
    const f = faultAt(w, start.x, start.y, 4) ?? w.fault,
        b = faultBoundsAtY(f, ry);
    if (before.kind !== 'bank' && ry >= f.y0 && ry <= f.y1 && (rx < b.left || rx > b.right)) {
        const side = rx < b.left ? 'left' : 'right',
            sign = side === 'left' ? -1 : 1;
        const tangent = faultBoundsAtY(f, ry + 0.5)[side] - faultBoundsAtY(f, ry - 0.5)[side];
        let nx = sign,
            ny = -sign * tangent;
        const len = DetMath.hypot(nx, ny);
        nx /= len;
        ny /= len;
        const x = b[side] - sign * LOOSE_RADIUS,
            y = ry;
        const floor = w.groundSupportAt(x, y, from);
        if (floor.z <= from + LOOSE_RADIUS || (floor.kind === 'ramp' && floor.z - before.z < 5.5)) {
            if (motion) {
                motion.x[id] = x;
                motion.y[id] = y;
            } else {
                r.x = x;
                r.y = y;
            }
            const outward = (motion ? motion.vx[id] : r.vx) * nx + (motion ? motion.vy[id] : r.vy) * ny;
            if (outward > 0) {
                if (motion) {
                    motion.vx[id] -= 1.14 * outward * nx;
                    motion.vy[id] -= 1.14 * outward * ny;
                } else {
                    r.vx -= 1.14 * outward * nx;
                    r.vy -= 1.14 * outward * ny;
                }
            }
            return;
        }
    }
    if (motion) {
        motion.x[id] = start.x;
        motion.y[id] = start.y;
    } else {
        r.x = start.x;
        r.y = start.y;
    }
    // The failed elevation step, not every horizontal component, determines the normal.
    if (motion) {
        if (Math.abs(motion.vy[id]) > 0.01) motion.vy[id] *= -0.14;
        else motion.vx[id] *= -0.14;
    } else if (Math.abs(r.vy) > 0.01) r.vy *= -0.14;
    else r.vx *= -0.14;
}
const cell = LOOSE_RADIUS * 2.2,
    X = 4294967296,
    Y = 65536;
// Integer keys are collision-free for the game's bounded world and signed
// elevation cells (the two low axes each have 65536 distinct values).
const key = (x, y, z) => x * X + y * Y + z;
const neighborOffsets = [];
for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) neighborOffsets.push(key(dx, dy, dz));
const stateByWorld = new WeakMap();
// Exact previous-pass sleep evidence. The slot/serial pair invalidates reused
// IDs, epoch invalidates absence. Native rows contain no per-rock objects.
class DensePackScratch {
    history = new Float64Array(0);
    pending = new Uint8Array(0);
    identity = [];
    keys = new Float64Array(0);
    activeA = new Uint8Array(0);
    activeB = new Uint8Array(0);
    rows = new Uint8Array(0);
    expanded = new Uint8Array(0);
    ensure(historySize, n) {
        if (historySize > this.pending.length) {
            const cap = Math.max(historySize, 32, this.pending.length * 2),
                h = new Float64Array(cap * 9),
                p = new Uint8Array(cap);
            h.fill(NaN);
            h.set(this.history);
            p.set(this.pending);
            this.history = h;
            this.pending = p;
        }
        if (n > this.keys.length) {
            const cap = Math.max(n, 32, this.keys.length * 2);
            this.keys = new Float64Array(cap);
            this.activeA = new Uint8Array(cap);
            this.activeB = new Uint8Array(cap);
            this.rows = new Uint8Array(cap);
            this.expanded = new Uint8Array(cap);
        }
    }
    same(r, epoch, m) {
        const i = r.id * 9,
            h = this.history;
        return (
            this.identity[r.id] === r &&
            h[i] === epoch - 1 &&
            h[i + 1] === r.serial &&
            !this.pending[r.id] &&
            h[i + 2] === m.x[r.id] &&
            h[i + 3] === m.y[r.id] &&
            h[i + 4] === m.z[r.id] &&
            h[i + 5] === m.vx[r.id] &&
            h[i + 6] === m.vy[r.id] &&
            h[i + 7] === m.vz[r.id] &&
            h[i + 8] === m.claim[r.id]
        );
    }
    record(r, epoch, m, carry) {
        const i = r.id * 9,
            h = this.history;
        h[i] = epoch;
        h[i + 1] = r.serial;
        h[i + 2] = m.x[r.id];
        h[i + 3] = m.y[r.id];
        h[i + 4] = m.z[r.id];
        h[i + 5] = m.vx[r.id];
        h[i + 6] = m.vy[r.id];
        h[i + 7] = m.vz[r.id];
        h[i + 8] = m.claim[r.id];
        this.pending[r.id] = +!!carry;
        this.identity[r.id] = r;
    }
}
const touching2 = DetMath.pow(LOOSE_RADIUS * 2, 2);
function normal(a, b, dx, dy, dz) {
    let x = dx,
        y = dy,
        z = dz,
        L = DetMath.hypot(x, y, z);
    if (L < 1e-7) {
        const angle = ((a.serial * 0.754877666 + b.serial * 0.569840291) % 1) * Math.PI * 2;
        x = DetMath.cos(angle);
        y = DetMath.sin(angle);
        z = 0;
        L = 1;
    }
    return { x: x / L, y: y / L, z: z / L, d: DetMath.hypot(dx, dy, dz) };
}
function cylinderDepth(x, y, z, v) {
    const h = DetMath.hypot(x - v.x, y - v.y) - v.size,
        vert = Math.max(v.base - z, z - v.top);
    return Math.max(
        0,
        LOOSE_RADIUS - (DetMath.hypot(Math.max(0, h), Math.max(0, vert)) + Math.min(Math.max(h, vert), 0)),
    );
}
function translated(w, rx, ry, rz, x, y, z, span) {
    const before = w.groundSupportAt(rx, ry, rz),
        floor = w.groundSupportAt(x, y, Math.max(rz, z));
    if (x < 35 || y < 27 || x > w.width - 35 || y > w.height - 27) return null;
    if (z < floor.z + LOOSE_RADIUS) z = floor.z + LOOSE_RADIUS;
    if (DetMath.hypot(x - rx, y - ry, z - rz) > span + 0.05) return null;
    if (before.kind !== 'bank' && !faultAt(w, x, y) && z < LOOSE_RADIUS) return null;
    // Actual obstacles in the loose-rock integration; no new wall or vein
    // immunity. Do not increase penetration if a previously released stone
    // starts inside a solid.
    for (const o of w.barriers) {
        if (o.broken || DetMath.hypot(x - o.x, y - o.y) > o.r + LOOSE_RADIUS) continue;
        const v = { x: o.x, y: o.y, size: o.r, base: 0, top: o.r * (o.kind ? 0.52 : 0.68) + 5 };
        if (cylinderDepth(x, y, z, v) > cylinderDepth(rx, ry, rz, v) + 0.001) return null;
    }
    for (const v of w.veins)
        if (v.support && v.state && DetMath.hypot(x - v.x, y - v.y) < v.size + LOOSE_RADIUS) {
            const q = { ...v, top: v.height };
            if (cylinderDepth(x, y, z, q) > cylinderDepth(rx, ry, rz, q) + 0.001) return null;
        }
    return { x, y, z };
}
// Actual 3D contact correction for ordinary loose material, whether following
// gravity or magnetic attraction. Shot/debris impacts and already-attached
// parts remain in the existing TOI ordering; no second HP/ownership event.
export function packGroundedMinerals(w, motions) {
    const rocks = [],
        starts = [];
    const native = w.rockMotion instanceof RockMotionColumns && Array.isArray(w.rocks),
        live = (r) => native && w.rocks[r.id] === r,
        known = (r) =>
            live(r) &&
            Number.isSafeInteger(r.id) &&
            Number.isSafeInteger(r.serial) &&
            Number.isFinite(w.rockMotion.claim[r.id]);
    for (const m of motions) {
        const r = m.r ?? m,
            actual = live(r),
            id = r.id;
        if (
            (actual ? w.rockMotion.owner[id] : r.owner) < 0 &&
            !(actual ? w.rockMotion.spent[id] : r.spent) &&
            !(actual ? w.rockMotion.shot[id] : r.shot) &&
            !(actual ? w.rockMotion.special[id] : r.special) &&
            !(actual ? w.rockMotion.shedSize[id] : r.shedSize) &&
            !r.debrisImpact
        ) {
            rocks.push(r);
            starts.push(m.r ? m.start : null);
        }
    }
    let state = stateByWorld.get(w);
    if (!state) {
        state = { epoch: 0, seen: new WeakMap(), dense: new DensePackScratch() };
        stateByWorld.set(w, state);
    }
    const epoch = ++state.epoch,
        n = rocks.length,
        dense = native ? state.dense : null;
    if (dense) dense.ensure(w.rocks.length, n);
    const keys = dense ? dense.keys : new Float64Array(n);
    let active = dense ? dense.activeA : new Uint8Array(n),
        other = dense ? dense.activeB : null,
        activeCount = 0,
        pairs = 0,
        maxCorrection = 0,
        rowsVisited = 0;
    if (dense) {
        active.fill(0, 0, n);
        other.fill(0, 0, n);
    }
    const seen = state.seen,
        motion = w.rockMotion;
    for (let i = 0; i < n; i++) {
        const r = rocks[i],
            s = starts[i],
            packed = dense && known(r),
            old = packed ? null : seen.get(r),
            actual = live(r),
            rx = actual ? motion.x[r.id] : r.x,
            ry = actual ? motion.y[r.id] : r.y,
            rz = actual ? motion.z[r.id] : r.z;
        // Any newly eligible, externally moved, normally integrated, or still
        // unresolved physical rock wakes its local neighborhood. Exact position
        // comparison avoids inventing a velocity/sleep threshold.
        if (
            packed
                ? !dense.same(r, epoch, w.rockMotion) || (s && (s.x !== rx || s.y !== ry || s.z !== rz))
                : !old ||
                  old.epoch !== epoch - 1 ||
                  old.serial !== r.serial ||
                  old.pending ||
                  old.x !== rx ||
                  old.y !== ry ||
                  old.z !== rz ||
                  (s && (s.x !== rx || s.y !== ry || s.z !== rz)) ||
                  old.vx !== (actual ? motion.vx[r.id] : r.vx) ||
                  old.vy !== (actual ? motion.vy[r.id] : r.vy) ||
                  old.vz !== (actual ? motion.vz[r.id] : r.vz) ||
                  old.claim !== (actual ? motion.claim[r.id] : r.claim)
        ) {
            active[i] = 1;
            activeCount++;
        }
    }
    // Last-pass corrections can create a new neighbor after the final allowed
    // iteration. Carry those and blocked overlaps forward precisely once.
    let carry = dense ? other : new Uint8Array(n);
    const buckets = new Map(),
        rockKey = (r) =>
            live(r)
                ? key(
                      Math.floor(motion.x[r.id] / cell),
                      Math.floor(motion.y[r.id] / cell),
                      Math.floor(motion.z[r.id] / cell),
                  )
                : key(Math.floor(r.x / cell), Math.floor(r.y / cell), Math.floor(r.z / cell));
    // Snapshot once: re-index changed members at the boundary between passes.
    // Sorted insertion retains exactly the original per-cell i order.
    if (activeCount)
        for (let i = 0; i < n; i++) {
            const k = rockKey(rocks[i]);
            keys[i] = k;
            const list = buckets.get(k);
            if (list) list.push(i);
            else buckets.set(k, [i]);
        }
    for (let iteration = 0; iteration < 4 && activeCount; iteration++) {
        const rows = dense ? dense.rows : new Uint8Array(n),
            expanded = dense ? dense.expanded : new Uint8Array(n),
            next = dense ? other : new Uint8Array(n),
            nextIndices = [];
        if (dense) {
            rows.fill(0, 0, n);
            expanded.fill(0, 0, n);
            next.fill(0, 0, n);
        }
        // A woken rock may be the second member of a baseline pair. Mark every
        // neighboring *row* (including stationary colliders) so pair order stays
        // exactly i, then dx/dy/dz, then insertion-order j. Snapshot cell membership
        // matches the original solver for this iteration.
        function wake(i) {
            if (expanded[i]) return;
            expanded[i] = 1;
            rows[i] = 1;
            for (const off of neighborOffsets) {
                const list = buckets.get(keys[i] + off);
                if (list) for (const j of list) rows[j] = 1;
            }
        }
        if (activeCount * 3 > n) {
            rows.fill(1);
            expanded.fill(1);
        } else for (let i = 0; i < n; i++) if (active[i]) wake(i);
        let moved = 0,
            nextCount = 0;
        function retain(i) {
            if (!next[i]) {
                next[i] = 1;
                nextCount++;
                nextIndices.push(i);
            }
        }
        for (let i = 0; i < n; i++) {
            if (!rows[i]) continue;
            rowsVisited++;
            const a = rocks[i];
            for (const off of neighborOffsets) {
                const list = buckets.get(keys[i] + off);
                if (!list) continue;
                for (const j of list) {
                    if (j <= i) continue;
                    const b = rocks[j],
                        aa = live(a),
                        bb = live(b),
                        ax = aa ? motion.x[a.id] : a.x,
                        ay = aa ? motion.y[a.id] : a.y,
                        az = aa ? motion.z[a.id] : a.z,
                        bx = bb ? motion.x[b.id] : b.x,
                        by = bb ? motion.y[b.id] : b.y,
                        bz = bb ? motion.z[b.id] : b.z,
                        dx = bx - ax,
                        dy = by - ay,
                        dz = bz - az;
                    if (dx * dx + dy * dy + dz * dz >= touching2) continue;
                    const n = normal(a, b, dx, dy, dz),
                        depth = LOOSE_RADIUS * 2 - n.d;
                    if (depth <= 0.01) continue;
                    let pa = translated(
                            w,
                            ax,
                            ay,
                            az,
                            ax - n.x * depth * 0.5,
                            ay - n.y * depth * 0.5,
                            az - n.z * depth * 0.5,
                            depth * 0.5,
                        ),
                        pb = translated(
                            w,
                            bx,
                            by,
                            bz,
                            bx + n.x * depth * 0.5,
                            by + n.y * depth * 0.5,
                            bz + n.z * depth * 0.5,
                            depth * 0.5,
                        );
                    if (!pa && pb)
                        pb = translated(w, bx, by, bz, bx + n.x * depth, by + n.y * depth, bz + n.z * depth, depth);
                    if (pa && !pb)
                        pa = translated(w, ax, ay, az, ax - n.x * depth, ay - n.y * depth, az - n.z * depth, depth);
                    retain(i);
                    retain(j);
                    if (!pa && !pb) continue;
                    if (pa) {
                        if (aa) motion.setPosition(a.id, pa.x, pa.y, pa.z);
                        else Object.assign(a, pa);
                    }
                    if (pb) {
                        if (bb) motion.setPosition(b.id, pb.x, pb.y, pb.z);
                        else Object.assign(b, pb);
                    }
                    const speed =
                        ((bb ? motion.vx[b.id] : b.vx) - (aa ? motion.vx[a.id] : a.vx)) * n.x +
                        ((bb ? motion.vy[b.id] : b.vy) - (aa ? motion.vy[a.id] : a.vy)) * n.y +
                        ((bb ? motion.vz[b.id] : b.vz) - (aa ? motion.vz[a.id] : a.vz)) * n.z;
                    if (speed < 0) {
                        const impulse = -speed * 0.57;
                        if (pa) {
                            if (aa) {
                                motion.vx[a.id] -= impulse * n.x;
                                motion.vy[a.id] -= impulse * n.y;
                                motion.vz[a.id] -= impulse * n.z;
                            } else {
                                a.vx -= impulse * n.x;
                                a.vy -= impulse * n.y;
                                a.vz -= impulse * n.z;
                            }
                        }
                        if (pb) {
                            if (bb) {
                                motion.vx[b.id] += impulse * n.x;
                                motion.vy[b.id] += impulse * n.y;
                                motion.vz[b.id] += impulse * n.z;
                            } else {
                                b.vx += impulse * n.x;
                                b.vy += impulse * n.y;
                                b.vz += impulse * n.z;
                            }
                        }
                    }
                    // A correction makes neighboring sleeping rows eligible at their normal
                    // position in this same pass; already-visited rows are naturally tested
                    // on the next pass, just like the original snapshot buckets.
                    wake(i);
                    wake(j);
                    moved++;
                    pairs++;
                    maxCorrection = Math.max(maxCorrection, depth);
                }
            }
        }
        carry = next;
        if (dense) other = active;
        active = next;
        activeCount = nextCount;
        if (!moved) break;
        if (iteration < 3)
            for (const i of nextIndices) {
                const oldKey = keys[i],
                    newKey = rockKey(rocks[i]);
                if (oldKey === newKey) continue;
                const oldList = buckets.get(oldKey);
                oldList.splice(oldList.indexOf(i), 1);
                if (!oldList.length) buckets.delete(oldKey);
                const list = buckets.get(newKey);
                if (!list) buckets.set(newKey, [i]);
                else {
                    let at = 0;
                    while (at < list.length && list[at] < i) at++;
                    list.splice(at, 0, i);
                }
                keys[i] = newKey;
            }
    }
    for (let i = 0; i < n; i++) {
        const r = rocks[i];
        if (dense && known(r)) {
            dense.record(r, epoch, w.rockMotion, carry[i]);
            continue;
        }
        const old = seen.get(r) ?? {},
            actual = live(r);
        Object.assign(old, {
            epoch,
            serial: r.serial,
            x: actual ? motion.x[r.id] : r.x,
            y: actual ? motion.y[r.id] : r.y,
            z: actual ? motion.z[r.id] : r.z,
            vx: actual ? motion.vx[r.id] : r.vx,
            vy: actual ? motion.vy[r.id] : r.vy,
            vz: actual ? motion.vz[r.id] : r.vz,
            claim: actual ? motion.claim[r.id] : r.claim,
            pending: !!carry[i],
        });
        seen.set(r, old);
    }
    return { pairs, maxCorrection, rowsVisited };
}
