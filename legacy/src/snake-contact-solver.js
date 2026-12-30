import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint, rockSlot, rockKind } from './rock-motion-columns.js';
import { polyBankRows } from './terrain-bank-polyline.js';
import { DT, timeTravel, timeBlend } from './time.js';
import { snakeCoreCenter } from './snake-core-geometry.js';
import { makeNativeFloorQuery } from './native-floor-query.js';
import {
    galleryFloorSite,
    finiteFloorRow,
    finiteFloorContact,
    finiteFloorContactFromRow,
    finiteFloorSweep,
    feasibleRampRoot,
} from './terrain-floor-contact.js';
import { bankContacts, bankSweepContacts, galleryBankSite } from './terrain-bank-contact.js';
import { mineralWaterState, fluidVelocity } from './water-physics.js';
import { faultBoundsAtY, inFault, faultAt, FAULT_SITE, GALLERY_SITE, LEGACY_FAULT_SITE } from './fault-site.js';
const H = DetMath.hypot,
    clamp = (x, l, h) => Math.max(l, Math.min(h, x)),
    SUB = Math.ceil(DT / (1 / 60)),
    ITER = 48;
const xyz = (p) => ({ x: p.x, y: p.y, z: p.z }),
    dist = (p, q) => H(p.x - q.x, p.y - q.y, p.z - q.z);
function add(p, d, s = 1) {
    p.x += d.x * s;
    p.y += d.y * s;
    p.z += d.z * s;
}
function cap(p, from, lim) {
    const x = p.x - from.x,
        y = p.y - from.y,
        z = p.z - from.z,
        L = H(x, y, z);
    if (L > lim) {
        p.x = from.x + (x * lim) / L;
        p.y = from.y + (y * lim) / L;
        p.z = from.z + (z * lim) / L;
    }
}
// Exact sphere against finite solid cylinder: side/top/edge share a single normal.
export function cylinder(p, v, r) {
    return cylinderContact(p, v, r, false);
}
// Depth-only consumers use the exact same normal/correction arithmetic.
// This is not the mathematical SDF shortcut: the legacy vector magnitude
// is the witness contract, including floating-point roundoff and zero.
export function cylinderDepth(p, v, r) {
    return cylinderContact(p, v, r, true);
}
function cylinderContact(p, v, r, depthOnly) {
    const dx = p.x - v.x,
        dy = p.y - v.y,
        l = H(dx, dy),
        side = l - v.size,
        top = p.z - v.top,
        bottom = v.base - p.z,
        z = Math.max(top, bottom);
    const h = Math.max(0, side),
        w = Math.max(0, z),
        hw = H(h, w),
        sd = hw + Math.min(Math.max(side, z), 0);
    if (sd >= r - 0.0001) return null;
    let nx = 0,
        ny = 0,
        nz = 0;
    if (h || w) {
        const L = hw || 1;
        nx = ((l ? dx / l : 1) * h) / L;
        ny = ((l ? dy / l : 0) * h) / L;
        nz = ((top >= bottom ? 1 : -1) * w) / L;
    } else if (side >= z) {
        nx = l ? dx / l : 1;
        ny = l ? dy / l : 0;
    } else nz = top >= bottom ? 1 : -1;
    const m = r - sd + 0.0005,
        x = nx * m,
        y = ny * m,
        zCorrection = nz * m;
    return depthOnly ? Math.max(0, H(x, y, zCorrection) - 0.0005) : { x, y, z: zCorrection };
}
export function floorSlope(w, f) {
    if (f.kind !== 'ramp' || !w.fault) return 0;
    const s = f.site ?? w.fault;
    return f.id === -4 ? -s.depth / (s.northRampY - s.y0) : s.depth / (s.y1 - s.rampY);
}
function floorGap(w, p, f, rad, rowOf = finiteFloorRow) {
    const site = f.kind !== 'slab' ? galleryFloorSite(w, p, rad) : null,
        row = site ? rowOf(site, p) : null;
    if (row) return row.sd - rad;
    return (p.z - f.z) / DetMath.hypot(1, floorSlope(w, f)) - rad;
}
export function physicalSnakeContact(w, a, r) {
    const p = w.rocks?.[r.id] === r ? rockPoint(w, r) : r,
        rad = w.ownedPartRadius(a, r.id, rockSlot(w, r)),
        f = w.groundSupportAt(p.x, p.y, p.z - rad + 0.03);
    return Math.abs(floorGap(w, p, f, rad)) <= 0.2;
}
// The pure solver consumes only this ordered numeric/immutable geometry
// snapshot. Do not use actor identity, rounded coordinates, or tick age as a
// physics equivalence claim. Native callbacks and immutable site definitions
// are required; custom terrain or tunnel callbacks always run uncached.
const fullSolverMemo = new WeakMap();
function immutableSite(s) {
    // Only known authored native immutable geometry. A frozen custom
    // descriptor may still have an observer/getter and is never memoized.
    return !s || s === FAULT_SITE || s === GALLERY_SITE || s === LEGACY_FAULT_SITE;
}
function nativeScanMode(w) {
    const scan = w.floorQueryScan;
    if (!scan) return 0;
    if (Object.getPrototypeOf(scan) !== Object.prototype) return -1;
    for (const name of ['veins', 'length', 'supports']) {
        const p = Object.getOwnPropertyDescriptor(scan, name);
        if (!p || !('value' in p) || !p.writable) return -1;
    }
    if (scan.veins !== w.veins || scan.length !== w.veins.length) return 1;
    return Array.isArray(scan.supports) ? 2 : -1;
}
function replayNativeScanInitialization(w) {
    // Exactly the native groundSupportWorld initialization, at the cache hit
    // instead of its original first qualifying floor call. Never on a result
    // whose actual miss did not initialize the list.
    const scan = w.floorQueryScan;
    scan.veins = w.veins;
    scan.length = w.veins.length;
    scan.supports = w.veins.filter((v) => v.support);
}
const ordinaryRows = (rows) =>
    Array.isArray(rows) &&
    Object.getPrototypeOf(rows) === Array.prototype &&
    rows.filter === Array.prototype.filter &&
    rows.map === Array.prototype.map &&
    rows[Symbol.iterator] === Array.prototype[Symbol.iterator];
export function canReuseSnakeSolverContext(w) {
    if (w.canMemoInsertionGeometry?.() !== true || w.canMemoFlatRig?.() !== true) return false;
    if (!ordinaryRows(w.veins) || !ordinaryRows(w.barriers) || (w.faultSites && !ordinaryRows(w.faultSites)))
        return false;
    if (!immutableSite(w.fault) || w.faultSites?.some((s) => !immutableSite(s))) return false;
    const mode = nativeScanMode(w);
    return mode >= 0 && (mode !== 2 || ordinaryRows(w.floorQueryScan.supports));
}
function nativeSolverKey(w, a, o) {
    if (!canReuseSnakeSolverContext(w)) return null;
    // The native support-list state participates in exact key identity. Only
    // ordinary data records are eligible: a custom accessor may have side effects.
    const scan = w.floorQueryScan,
        scanMode = nativeScanMode(w);
    const k = [
        a.id,
        a.x,
        a.y,
        a.z,
        a.vz,
        a.corePower,
        w.width,
        w.height,
        !!w.reef,
        w.fault,
        !!w.faultSites,
        w.faultSites?.length ?? 0,
        ...(w.faultSites ?? []),
        !!w.water,
        w.water?.surface,
        w.water?.density,
        w.water?.siteId,
        scanMode,
        o.baseX,
        o.baseY,
        o.previousBodyZ,
        o.previousSpacing,
        o.previousContactScale,
        o.spacing,
        o.contactScale,
        o.authoredDry ?? false,
        o.authoredRootRadius ?? 0,
        a.ids.length,
        ...a.ids,
        o.old.length,
    ];
    const xyzKey = (p) => {
        k.push(p.x, p.y, p.z);
    };
    for (let i = 0; i < o.old.length; i++) {
        const id = a.ids[i],
            v = a.rig.pointVelocity?.[id];
        xyzKey(o.old[i]);
        k.push(w.ownedPartRadius(a, id, i), rockKind(w, w.rocks[id]), !!v);
        if (v) xyzKey(v);
    }
    const shells = o.shells ?? [],
        force = o.forceShells ?? [];
    k.push(shells.length);
    for (const s of shells) {
        k.push(s.id, s.parent, s.radius, s.reach, s.mass, s.parentMass);
        xyzKey(s.old);
        xyzKey(s.offset);
    }
    k.push(force.length, ...force);
    const veinsKey = (rows) => {
        k.push(rows.length);
        for (const v of rows) k.push(v.id, v.state, v.support, v.x, v.y, v.size, v.base, v.height);
    };
    veinsKey(w.veins);
    if (scanMode === 2) veinsKey(scan.supports);
    k.push(w.barriers.length);
    for (const v of w.barriers) k.push(v.broken, v.x, v.y, v.r, v.kind);
    return k;
}
function sameSolverKey(a, b) {
    return a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
}
export function snakeSolverMemoStats(w) {
    const m = fullSolverMemo.get(w);
    return {
        hits: m?.hits ?? 0,
        misses: m?.misses ?? 0,
        entries: m ? [...m.actors.values()].reduce((n, v) => n + v.length, 0) : 0,
    };
}
export function solveSnakeContact(w, a, opts) {
    const key = nativeSolverKey(w, a, opts);
    if (!key) return solveSnakeContactUncached(w, a, opts);
    let memo = fullSolverMemo.get(w);
    if (!memo) {
        memo = { actors: new Map(), hits: 0, misses: 0 };
        fullSolverMemo.set(w, memo);
    }
    let rows = memo.actors.get(a.id);
    if (rows) memo.actors.delete(a.id);
    else rows = [];
    memo.actors.set(a.id, rows);
    // Bound cache memory, never actor/body size or physical work on a miss.
    if (memo.actors.size > 32) memo.actors.delete(memo.actors.keys().next().value);
    const beforeScan = nativeScanMode(w),
        i = rows.findIndex((row) => sameSolverKey(row.key, key));
    if (i >= 0) {
        const row = rows.splice(i, 1)[0];
        rows.unshift(row);
        memo.hits++;
        if (beforeScan === 1 && row.initializedScan) replayNativeScanInitialization(w);
        return structuredClone(row.result);
    }
    memo.misses++;
    const result = solveSnakeContactUncached(w, a, opts);
    rows.unshift({
        key,
        result: structuredClone(result),
        initializedScan: beforeScan === 1 && nativeScanMode(w) === 2,
    });
    if (rows.length > 4) rows.pop();
    return result;
}
function solveSnakeContactUncached(
    w,
    a,
    {
        old,
        baseX,
        baseY,
        previousBodyZ,
        previousSpacing,
        previousContactScale,
        spacing,
        contactScale,
        shells = [],
        forceShells = [],
        authoredDry = false,
        authoredRootRadius = 0,
    },
) {
    // Native synchronous solver only: terrain and physical support are immutable
    // during this invocation. No cache across actors, solves, or world ticks.
    const memoNative = w.canMemoInsertionGeometry?.() === true && w.canMemoFlatRig?.() === true;
    const nativeFloor = makeNativeFloorQuery(w),
        projectionPure = !!nativeFloor;
    const exactPoint = (p, x, y, z) => Object.is(p.x, x) && Object.is(p.y, y) && Object.is(p.z, z);
    const groundCache = new Map(),
        rowCaches = new Map(),
        bankCaches = new Map(),
        negZero = Symbol();
    const key = (v) => (Object.is(v, -0) ? negZero : v);
    function getXYZ(cache, x, y, z, compute) {
        const i = key(x),
            j = key(y),
            k = key(z);
        let ys = cache.get(i);
        if (!ys) {
            ys = new Map();
            cache.set(i, ys);
        }
        let zs = ys.get(j);
        if (!zs) {
            zs = new Map();
            ys.set(j, zs);
        }
        if (zs.has(k)) return zs.get(k);
        const result = compute();
        zs.set(k, result);
        return result;
    }
    function groundAt(x, y, z) {
        return memoNative
            ? getXYZ(groundCache, x, y, z, () => (nativeFloor ? nativeFloor(x, y, z) : w.groundSupportAt(x, y, z)))
            : w.groundSupportAt(x, y, z);
    }
    function rowAt(site, p) {
        if (!memoNative || !site) return finiteFloorRow(site, p);
        let entries = rowCaches.get(site);
        if (!entries) {
            entries = new Map();
            rowCaches.set(site, entries);
        }
        return getXYZ(entries, p.x, p.y, p.z, () => finiteFloorRow(site, p));
    }
    // Native exact site/XYZ rows stay immutable for a synchronous solve.
    // The sweep still computes every original interior time sample in the
    // original order. Only already queried endpoint geometry is reused.
    function bankRowsAt(site, p) {
        if (!memoNative || site?.id !== 1) return undefined;
        let rows = bankCaches.get(site);
        if (!rows) {
            rows = new Map();
            bankCaches.set(site, rows);
        }
        return getXYZ(rows, p.x, p.y, p.z, () => polyBankRows(site, p));
    }
    function cachedBankContacts(site, p, r) {
        return bankContacts(site, p, r, bankRowsAt(site, p));
    }
    function cachedBankSweep(site, a, b, r) {
        if (!memoNative || site?.id !== 1) return bankSweepContacts(site, a, b, r);
        return bankSweepContacts(
            site,
            a,
            b,
            r,
            bankRowsAt(site, a),
            H(b.x - a.x, b.y - a.y, b.z - a.z) < 1e-8 ? undefined : bankRowsAt(site, b),
        );
    }
    const n = old.length,
        g = a.rig,
        rootOffset = 9 * contactScale,
        oldOffset = 9 * previousContactScale;
    const initial = [{ x: baseX, y: baseY, z: previousBodyZ + oldOffset }, ...old.map(xyz)];
    const proposal = { x: a.x, y: a.y, z: a.z + rootOffset };
    const dx = proposal.x - initial[0].x,
        dy = proposal.y - initial[0].y,
        dz = proposal.z - initial[0].z;
    const rootBudget = Math.max(timeTravel(0.45), H(dx, dy, dz) + timeTravel(0.35)),
        plateBudget = Math.max(timeTravel(5), Math.min(timeTravel(12), rootBudget + timeTravel(5)));
    const coreR = 10 * (1 + 0.11 * Math.sqrt(Math.max(0, a.corePower || 0) / 8));
    function wallDepth(p, r) {
        const tunnel = p.x < 1060 ? Math.max(0, Math.abs(p.y - 1200) + r - w.tunnel(p.x)) : 0;
        return Math.max(0, 32 + r - p.x, p.x - (w.width - 32 - r), 24 + r - p.y, p.y - (w.height - 24 - r), tunnel);
    }
    function projectWalls(p, r) {
        p.x = clamp(p.x, 32 + r, w.width - 32 - r);
        p.y = clamp(p.y, 24 + r, w.height - 24 - r);
        if (p.x < 1060) {
            const t = Math.max(0, w.tunnel(p.x) - r);
            p.y = clamp(p.y, 1200 - t, 1200 + t);
        }
    }
    function drySweepDepth(p, q, v, r) {
        const sd = (x) => {
                const h = H(x.x - v.x, x.y - v.y) - v.size,
                    z = Math.max(v.base - x.z, x.z - v.top);
                return H(Math.max(0, h), Math.max(0, z)) + Math.min(0, Math.max(h, z));
            },
            at = (t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
        let lo = 0,
            hi = 1;
        for (let i = 0; i < 28; i++) {
            const u = (2 * lo + hi) / 3,
                v = (lo + 2 * hi) / 3;
            if (sd(at(u)) <= sd(at(v))) hi = v;
            else lo = u;
        }
        return { old: Math.max(0, r - sd(p)), peak: Math.max(0, r - Math.min(sd(p), sd(q), sd(at((lo + hi) / 2)))) };
    }
    const radii = [
        coreR,
        ...old.map((p, i) => (w.ownedPartRadius(a, a.ids[i], i) * contactScale) / previousContactScale),
    ];
    const solids = [
        ...w.veins
            .filter((v) => v.state)
            .map((v) => ({ x: v.x, y: v.y, size: v.size, base: v.base ?? 0, top: v.height })),
        ...w.barriers
            .filter((v) => !v.broken)
            .map((v) => ({ x: v.x, y: v.y, size: v.r, base: 0, top: v.r * (v.kind ? 0.52 : 0.68) + 4 })),
    ];
    // Attached shell nodes are part of the same physical transaction as the
    // primary chain: a blocked child can constrain its actual parent, never
    // remain behind while its parent proceeds. Preserve each serial and limit.
    const shellBudget = timeTravel(11.8);
    function shellTerrainDepth(s, p) {
        let depth = 0;
        for (const v of s.near) {
            const d = cylinder(p, v, s.radius);
            if (d) depth = Math.max(depth, H(d.x, d.y, d.z));
        }
        const bank = cachedBankContacts(s.bank, p, s.radius);
        for (const h of bank) depth = Math.max(depth, h.depth);
        const f = groundAt(p.x, p.y, p.z - s.radius + 0.03);
        if (f.kind !== 'slab' && (f.kind !== 'bank' || !bank.length))
            depth = Math.max(depth, -floorGap(w, p, f, s.radius, rowAt));
        return depth;
    }
    const force = new Set(forceShells);
    const jointShells = shells.map((s) => {
        const near = solids.filter(
                (v) =>
                    H(v.x - s.old.x, v.y - s.old.y) < v.size + s.radius + shellBudget + 1 &&
                    s.old.z + shellBudget >= v.base - s.radius &&
                    s.old.z - shellBudget <= v.top + s.radius,
            ),
            bank = galleryBankSite(w, s.old, s.radius, shellBudget),
            floorSite = galleryFloorSite(w, s.old, s.radius, shellBudget),
            oldBond = dist(s.old, initial[s.parent]),
            row = { ...s, p: xyz(s.old), near, bank, floorSite };
        // Cheap exact projected carry first; only colliding or strained actual
        // shells join the sparse nonlinear constraint iterations. The final
        // actual parent displacement is independently validated at commit.
        const desired = { x: s.old.x + dx, y: s.old.y + dy, z: s.old.z + dz };
        cap(desired, s.old, shellBudget);
        let risk = 0;
        for (const t of [0, 0.25, 0.5, 0.75, 1])
            risk = Math.max(
                risk,
                shellTerrainDepth(row, {
                    x: s.old.x + (desired.x - s.old.x) * t,
                    y: s.old.y + (desired.y - s.old.y) * t,
                    z: s.old.z + (desired.z - s.old.z) * t,
                }),
            );
        return { ...row, active: force.has(s.id) || risk > 0.1 || oldBond > s.reach - 0.25 };
    });
    const strainedShells = jointShells.filter((s) => s.active);
    // Correct endpoint along the actual contact normal of the swept path.
    // At TOI t the endpoint contributes t of its displacement; the existing
    // particle/parent motion caps decide how much of this correction is legal.
    function sweptBankCorrection(site, from, to, r) {
        if (!site) return null;
        const before = cachedBankContacts(site, from, r),
            hits = cachedBankSweep(site, from, to, r);
        let best = null;
        for (const h of hits) {
            const old = before.find((q) => q.side === h.side)?.depth ?? 0,
                excess = h.depth - old;
            if (h.t <= 1e-8 || excess <= 0.0001) continue;
            const k = (excess + 0.0005) / ((h.depth + 0.0005) * Math.max(0.05, h.t)),
                d = { x: h.delta.x * k, y: h.delta.y * k, z: h.delta.z * k };
            if (!best || excess > best.excess) best = { ...d, excess };
        }
        return best;
    }
    function shellFloor(s) {
        const p = s.p,
            f = groundAt(p.x, p.y, p.z - s.radius + 0.03),
            bank = cachedBankContacts(s.bank, p, s.radius);
        for (const h of bank) add(p, h.delta);
        if (f.kind !== 'slab' && (f.kind !== 'bank' || !bank.length)) {
            const row = rowAt(s.floorSite, p);
            if (row) {
                const hit = finiteFloorContactFromRow(row, s.radius);
                if (hit) add(p, hit.delta);
            } else {
                const slope = floorSlope(w, f),
                    norm = H(1, slope),
                    gap = (p.z - f.z) / norm - s.radius;
                if (gap < 0) {
                    p.y += (slope * gap) / norm;
                    p.z -= gap / norm;
                }
            }
        }
    }
    // Each old material position is immutable for the entire actual solve.
    // Reuse its exact finite-row result for both endpoint and sweep checks.
    const oldRows = new WeakMap();
    function oldFloorRow(site, from) {
        let bySite = oldRows.get(from);
        if (!bySite) {
            bySite = new Map();
            oldRows.set(from, bySite);
        }
        if (!bySite.has(site)) bySite.set(site, rowAt(site, from));
        return bySite.get(site);
    }
    function sweptFloorCorrection(site, from, to, r) {
        if (!site) return null;
        const row = oldFloorRow(site, from),
            old = finiteFloorContactFromRow(row, r)?.depth ?? 0,
            h = finiteFloorSweep(site, from, to, r, row, memoNative ? rowAt(site, to) : undefined),
            excess = h ? h.depth - old : 0;
        if (!h || h.t <= 1e-8 || excess <= 0.0001) return null;
        const k = (excess + 0.0005) / ((h.depth + 0.0005) * Math.max(0.05, h.t));
        return { x: h.delta.x * k, y: h.delta.y * k, z: h.delta.z * k };
    }
    function projectShell(s) {
        const x = s.p.x,
            y = s.p.y,
            z = s.p.z;
        shellFloor(s);
        const unchanged = projectionPure && exactPoint(s.p, x, y, z);
        for (const v of s.near) {
            const d = cylinder(s.p, v, s.radius);
            if (d) add(s.p, d);
        }
        if (!unchanged || !exactPoint(s.p, x, y, z)) shellFloor(s);
        const d = sweptBankCorrection(s.bank, s.old, s.p, s.radius);
        if (d) {
            add(s.p, d);
            shellFloor(s);
        }
        const floorD = sweptFloorCorrection(s.floorSite, s.old, s.p, s.radius);
        if (floorD) {
            add(s.p, floorD);
            shellFloor(s);
        }
        if (authoredDry) projectWalls(s.p, s.radius);
        cap(s.p, s.old, shellBudget);
    }
    function constrainShell(s, shape) {
        const p = s.p,
            parent = nodes[s.parent];
        if (shape) {
            const t = { x: parent.x + s.offset.x, y: parent.y + s.offset.y, z: parent.z + s.offset.z };
            p.x += (t.x - p.x) * 0.08;
            p.y += (t.y - p.y) * 0.08;
            p.z += (t.z - p.z) * 0.08;
        }
        projectShell(s);
        const dx = p.x - parent.x,
            dy = p.y - parent.y,
            dz = p.z - parent.z,
            L = H(dx, dy, dz);
        if (L > s.reach && L > 0) {
            const wp = 1 / s.parentMass,
                ws = 1 / s.mass,
                f = (L - s.reach) / (L * (wp + ws));
            parent.x += dx * f * wp;
            parent.y += dy * f * wp;
            parent.z += dz * f * wp;
            p.x -= dx * f * ws;
            p.y -= dy * f * ws;
            p.z -= dz * f * ws;
            projectShell(s);
            projectNode(s.parent, initial[s.parent]);
        }
    }
    const raisedCore = coreR > 10 * previousContactScale || coreR > 10 * contactScale,
        priorCore = raisedCore ? snakeCoreCenter(initial[0], previousContactScale, coreR) : null,
        proposedCore = raisedCore ? snakeCoreCenter(proposal, contactScale, coreR) : null;
    const near = initial.map((p, i) =>
        solids.filter(
            (v) =>
                H(v.x - p.x, v.y - p.y) < v.size + radii[i] + plateBudget + spacing + 4 &&
                (!i && raisedCore ? Math.max(p.z, priorCore.z, proposedCore.z) : p.z) + plateBudget >=
                    v.base - radii[i] &&
                (!i && raisedCore ? Math.min(p.z, priorCore.z, proposedCore.z) : p.z) - plateBudget <= v.top + radii[i],
        ),
    );
    const floorSites = initial.map((p, i) => (i ? galleryFloorSite(w, p, radii[i], plateBudget) : null));
    const bankSites = initial.map((p, i) =>
        galleryBankSite(
            w,
            i ? p : snakeCoreCenter(p, previousContactScale, coreR),
            radii[i],
            i ? plateBudget : rootBudget + 1,
        ),
    );
    const midpointBankSites = initial.map((p, i) =>
        i
            ? galleryBankSite(
                  w,
                  { x: (p.x + initial[i - 1].x) / 2, y: (p.y + initial[i - 1].y) / 2, z: (p.z + initial[i - 1].z) / 2 },
                  Math.min(radii[i], radii[i - 1]) * 0.65,
                  plateBudget + 1,
              )
            : null,
    );
    const nodes = initial.map(xyz),
        vel = initial.map((p, i) => {
            if (!i) return { x: dx / DT, y: dy / DT, z: dz / DT };
            let v = g.pointVelocity?.[a.ids[i - 1]];
            return v ? { x: v.x * 0.65, y: v.y * 0.65, z: v.z * 0.8 } : { x: 0, y: 0, z: 0 };
        });
    const radiusOf = (i) => radii[i],
        floorOf = (p, offset, from) => groundAt(p.x, p.y, from - offset + 0.03);
    function projectFloor(p, i, from) {
        const off = i ? radiusOf(i) : rootOffset;
        let f = floorOf(p, off, Math.max(p.z, from.z));
        // A body below a sheer bank is constrained horizontally by the actual cut.
        // A ramp is a continuous surface and may lift a contacting particle naturally.
        const actualSite =
            f.kind === 'bank' && p.z - off < f.z - 0.02 && from.z - off < -0.02 ? faultAt(w, from.x, from.y, 2) : null;
        if (
            actualSite &&
            f.kind === 'bank' &&
            p.z - off < f.z - 0.02 &&
            from.z - off < -0.02 &&
            inFault(actualSite, from.x, from.y, 2)
        ) {
            p.y = clamp(p.y, actualSite.y0 + 0.01, actualSite.y1 - 0.01);
            const b = faultBoundsAtY(actualSite, p.y);
            p.x = clamp(p.x, b.left + 0.02, b.right - 0.02);
            f = floorOf(p, off, Math.max(p.z, from.z));
        }
        if (!i) {
            if (p.z < f.z + off) p.z = f.z + off;
        } else {
            const finiteSite = f.kind !== 'slab' ? floorSites[i] : null,
                row = finiteSite ? rowAt(finiteSite, p) : null;
            if (row) {
                const hit = finiteFloorContactFromRow(row, off);
                if (hit) add(p, hit.delta);
                return;
            }
            const slope = floorSlope(w, f),
                norm = DetMath.hypot(1, slope),
                gap = (p.z - f.z) / norm - off;
            if (gap < 0) {
                p.y += (slope * gap) / norm;
                p.z -= gap / norm;
            }
        }
    }
    function projectNode(i, from) {
        let p = nodes[i];
        const bank = () => {
            if (bankSites[i]) {
                const q = i ? p : snakeCoreCenter(p, contactScale, coreR);
                for (const hit of cachedBankContacts(bankSites[i], q, radiusOf(i))) add(p, hit.delta);
            }
        };
        const bx = p.x,
            by = p.y,
            bz = p.z;
        bank();
        const bankUnchanged = projectionPure && exactPoint(p, bx, by, bz),
            fx = p.x,
            fy = p.y,
            fz = p.z;
        projectFloor(p, i, from);
        const floorUnchanged = projectionPure && exactPoint(p, fx, fy, fz);
        for (const v of near[i]) {
            let q = i ? p : snakeCoreCenter(p, contactScale, coreR);
            let d = cylinder(q, v, radiusOf(i));
            if (d) add(p, d);
        }
        // Repeat a projection whenever any actual input changed; only an
        // already exact no-op with identical native geometry is redundant.
        if (!floorUnchanged || !exactPoint(p, fx, fy, fz)) projectFloor(p, i, from);
        if (!bankUnchanged || !exactPoint(p, bx, by, bz)) bank();
        if (authoredDry) {
            projectWalls(p, i ? radiusOf(i) : authoredRootRadius);
            if (!i)
                for (const v of solids) {
                    if (v.top <= 0) continue;
                    const dx = p.x - v.x,
                        dy = p.y - v.y,
                        L = H(dx, dy),
                        need = authoredRootRadius + v.size;
                    if (L < need && L > 1e-8) {
                        p.x = v.x + (dx * need) / L;
                        p.y = v.y + (dy * need) / L;
                    }
                }
        }
        cap(p, initial[i], i ? plateBudget : rootBudget);
        if (!i) {
            const maxH = H(dx, dy) + 0.25,
                m = H(p.x - initial[0].x, p.y - initial[0].y);
            if (m > maxH) {
                p.x = initial[0].x + ((p.x - initial[0].x) * maxH) / m;
                p.y = initial[0].y + ((p.y - initial[0].y) * maxH) / m;
            }
            const hi = Math.max(initial[0].z, proposal.z),
                lo = Math.min(initial[0].z, proposal.z) - 0.66;
            p.z = clamp(p.z, lo, hi);
            const floor = groundAt(p.x, p.y, p.z - rootOffset);
            if (p.z < floor.z + rootOffset) {
                let ramp = floor;
                if (floor.kind === 'bank') {
                    const prior = initial[0],
                        oldFloor = groundAt(prior.x, prior.y, prior.z - oldOffset);
                    if (oldFloor.site?.id === 1 && oldFloor.kind === 'ramp') ramp = oldFloor;
                }
                if (ramp.site?.id === 1 && ramp.kind === 'ramp') {
                    const feasible = feasibleRampRoot(p, initial[0], rootOffset, ramp, rootBudget, maxH, lo, hi);
                    if (feasible) Object.assign(p, feasible);
                }
            }
        }
    }
    const inv = (i) => (i === 0 ? 0.22 : 1);
    function link(i, j, L, onlyMin = false) {
        let p = nodes[i],
            q = nodes[j],
            dx = q.x - p.x,
            dy = q.y - p.y,
            dz = q.z - p.z;
        if (onlyMin && (Math.abs(dx) > L || Math.abs(dy) > L || Math.abs(dz) > L)) return;
        const d = H(dx, dy, dz) || 1e-8;
        if (onlyMin && d >= L) return;
        const w1 = inv(i),
            w2 = inv(j),
            f = (d - L) / d / (w1 + w2);
        p.x += dx * f * w1;
        p.y += dy * f * w1;
        p.z += dz * f * w1;
        q.x -= dx * f * w2;
        q.y -= dy * f * w2;
        q.z -= dz * f * w2;
    }
    function midpoint(i) {
        const p = nodes[i - 1],
            q = nodes[i],
            m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 };
        if (midpointBankSites[i])
            for (const hit of cachedBankContacts(
                midpointBankSites[i],
                m,
                Math.min(radiusOf(i), radiusOf(i - 1)) * 0.65,
            )) {
                const u = inv(i - 1),
                    z = inv(i),
                    sum = u + z;
                add(p, hit.delta, (2 * u) / sum);
                add(q, hit.delta, (2 * z) / sum);
            }
        if (midpointBankSites[i]) {
            const a = initial[i - 1],
                b = initial[i],
                old = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 },
                now = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 },
                hit = sweptBankCorrection(
                    midpointBankSites[i],
                    old,
                    now,
                    Math.min(radiusOf(i), radiusOf(i - 1)) * 0.65,
                );
            if (hit) {
                const u = inv(i - 1),
                    z = inv(i),
                    sum = u + z;
                add(p, hit, (2 * u) / sum);
                add(q, hit, (2 * z) / sum);
            }
        }
        for (const v of near[i]) {
            const d = cylinder(m, v, Math.min(radiusOf(i), radiusOf(i - 1)) * 0.65);
            if (!d) continue;
            const u = inv(i - 1),
                z = inv(i),
                sum = u + z;
            add(p, d, (2 * u) / sum);
            add(q, d, (2 * z) / sum);
        }
    }
    const dt = DT / SUB;
    for (let sub = 0; sub < SUB; sub++) {
        const before = nodes.map(xyz);
        const frac = (sub + 1) / SUB;
        nodes[0].x = initial[0].x + dx * frac;
        nodes[0].y = initial[0].y + dy * frac;
        nodes[0].z = initial[0].z + dz * frac;
        for (let i = 1; i <= n; i++) {
            let p = nodes[i],
                v = vel[i];
            const rock = w.rocks[a.ids[i - 1]],
                water = w.water ? mineralWaterState(w, p, radii[i], rockKind(w, rock)) : null;
            if (water?.immersion) {
                const motion = { vx: v.x, vy: v.y, vz: v.z };
                fluidVelocity(motion, water, dt);
                v.x = motion.vx;
                v.y = motion.vy;
                v.z = motion.vz;
            } else v.z = Math.max(-300, v.z - 590 * dt);
            p.x += v.x * dt + (dx / SUB) * 0.3;
            p.y += v.y * dt + (dy / SUB) * 0.3;
            p.z += v.z * dt;
        }
        let iterations = ITER;
        const rampFloor = sub === SUB - 1 && w.reef ? groundAt(nodes[0].x, nodes[0].y, nodes[0].z - rootOffset) : null,
            localRamp = rampFloor?.site?.id === 1 && rampFloor.kind === 'ramp';
        for (let iter = 0; iter < iterations; iter++) {
            // A finite root-force constraint is softer than rigid local links.
            if (iter < ITER / 2) {
                nodes[0].x += (initial[0].x + dx * frac - nodes[0].x) * 0.12;
                nodes[0].y += (initial[0].y + dy * frac - nodes[0].y) * 0.12;
                nodes[0].z += (initial[0].z + dz * frac - nodes[0].z) * 0.1;
            }
            for (let i = 1; i <= n; i++) {
                link(i - 1, i, spacing);
                projectNode(i, before[i]);
            }
            projectNode(0, before[0]);
            for (let i = n; i > 0; i--) {
                link(i - 1, i, spacing);
                projectNode(i, before[i]);
                if (i === 1) projectNode(0, before[0]);
            }
            for (let i = 1; i <= n; i++) midpoint(i);
            for (let i = 2; i <= n; i++) for (let j = 0; j < i - 1; j++) link(j, i, spacing * 0.72, true);
            for (const s of strainedShells) constrainShell(s, iter < ITER / 2);
            for (let i = 1; i <= n; i++)
                if (floorSites[i]) {
                    const d = sweptFloorCorrection(floorSites[i], initial[i], nodes[i], radiusOf(i));
                    if (d) add(nodes[i], d);
                }
            for (let i = 0; i <= n; i++)
                if (bankSites[i]) {
                    const p = nodes[i],
                        old = initial[i],
                        q = i ? p : snakeCoreCenter(p, contactScale, coreR),
                        prior = i ? old : snakeCoreCenter(old, previousContactScale, coreR),
                        d = sweptBankCorrection(bankSites[i], prior, q, radiusOf(i));
                    if (d) add(p, d);
                }
            for (let i = 0; i <= n; i++) projectNode(i, before[i]);
            // A measured near-convergence at the longer ramp can reject actual
            // movement forever. Continue the same constrained solve, never relax
            // contact thresholds or increase per-particle displacement budgets.
            if (
                localRamp &&
                iter === ITER - 1 &&
                nodes.slice(1).some((p, i) => Math.abs(dist(p, nodes[i]) - spacing) > 0.12)
            )
                iterations = 2 * ITER;
            if (
                iter >= ITER &&
                iter % 4 === 0 &&
                nodes.slice(1).every((p, i) => Math.abs(dist(p, nodes[i]) - spacing) <= 0.12)
            )
                break;
        }
        for (let i = 0; i <= n; i++) {
            const p = nodes[i],
                q = before[i],
                v = vel[i];
            v.x = (p.x - q.x) / dt;
            v.y = (p.y - q.y) / dt;
            v.z = (p.z - q.z) / dt;
            const off = i ? radiusOf(i) : rootOffset,
                f = floorOf(p, off, p.z);
            if ((i ? Math.abs(floorGap(w, p, f, off, rowAt)) : Math.abs(p.z - off - f.z)) < 0.02 && v.z < 0) v.z = 0;
        }
    }
    let error = 0,
        penetration = 0,
        newDepth = 0,
        beforeSum = 0,
        afterSum = 0;
    const check = (now, before) => {
        penetration = Math.max(penetration, now);
        newDepth = Math.max(newDepth, now - before);
        beforeSum += before;
        afterSum += now;
    };
    const checkBank = (site, q, p, r) => {
        if (!site) return;
        const old = cachedBankContacts(site, p, r),
            end = cachedBankContacts(site, q, r),
            sweep = cachedBankSweep(site, p, q, r);
        for (const side of ['left', 'right']) {
            const before = old.find((h) => h.side === side)?.depth ?? 0,
                after = end.find((h) => h.side === side)?.depth ?? 0,
                peak = sweep.find((h) => h.side === side)?.depth ?? 0;
            check(after, before);
            penetration = Math.max(penetration, peak);
            newDepth = Math.max(newDepth, peak - before);
        }
    };
    const checkFloorSweep = (site, p, q, r) => {
        if (!site) return;
        const row = oldFloorRow(site, p),
            old = finiteFloorContactFromRow(row, r)?.depth ?? 0,
            peak = finiteFloorSweep(site, p, q, r, row, memoNative ? rowAt(site, q) : undefined)?.depth ?? 0;
        penetration = Math.max(penetration, peak);
        newDepth = Math.max(newDepth, peak - old);
    };
    const depth = (q, v, r) => {
        const d = cylinder(q, v, r);
        return d ? H(d.x, d.y, d.z) : 0;
    };
    for (let i = 1; i <= n; i++) error = Math.max(error, Math.abs(dist(nodes[i], nodes[i - 1]) - spacing));
    for (let i = 0; i <= n; i++) {
        const p = nodes[i],
            o = initial[i],
            q = i ? p : snakeCoreCenter(p, contactScale, coreR),
            prior = i ? o : snakeCoreCenter(o, previousContactScale, coreR);
        for (const v of near[i]) {
            check(depth(q, v, radiusOf(i)), depth(prior, v, radiusOf(i)));
            if (authoredDry) {
                const d = drySweepDepth(prior, q, v, radiusOf(i));
                check(d.peak, d.old);
            }
        }
        if (authoredDry) {
            check(
                wallDepth(p, i ? radiusOf(i) : authoredRootRadius),
                wallDepth(o, i ? radiusOf(i) : authoredRootRadius),
            );
            if (!i)
                for (const v of solids)
                    if (v.top > 0)
                        check(
                            Math.max(0, authoredRootRadius + v.size - H(p.x - v.x, p.y - v.y)),
                            Math.max(0, authoredRootRadius + v.size - H(o.x - v.x, o.y - v.y)),
                        );
        }
        checkBank(bankSites[i], q, prior, radiusOf(i));
        const off = i ? radiusOf(i) : rootOffset,
            prevOff = i ? radiusOf(i) : oldOffset,
            f = floorOf(p, off, p.z),
            of = floorOf(o, prevOff, o.z);
        check(
            Math.max(0, i ? -floorGap(w, p, f, off, rowAt) : f.z + off - p.z),
            Math.max(0, i ? -floorGap(w, o, of, prevOff) : of.z + prevOff - o.z),
        );
        if (i) checkFloorSweep(floorSites[i], o, p, off);
        if (i) {
            const j = i - 1,
                m = { x: (p.x + nodes[j].x) / 2, y: (p.y + nodes[j].y) / 2, z: (p.z + nodes[j].z) / 2 },
                om = { x: (o.x + initial[j].x) / 2, y: (o.y + initial[j].y) / 2, z: (o.z + initial[j].z) / 2 },
                rr = Math.min(radiusOf(i), radiusOf(j)) * 0.65;
            for (const v of near[i]) {
                check(depth(m, v, rr), depth(om, v, rr));
                if (authoredDry) {
                    const d = drySweepDepth(om, m, v, rr);
                    check(d.peak, d.old);
                }
            }
            checkBank(midpointBankSites[i], m, om, rr);
        }
        for (let j = 0; j < i - 1; j++)
            check(Math.max(0, spacing * 0.72 - dist(p, nodes[j])), Math.max(0, spacing * 0.72 - dist(o, initial[j])));
    }
    // Carry collision-free shell centers with their same actual parent. Permit
    // smooth local shape convergence only within the existing actual step.
    for (const s of jointShells)
        if (!s.active) {
            const parent = nodes[s.parent],
                prior = initial[s.parent],
                carry = {
                    x: s.old.x + parent.x - prior.x,
                    y: s.old.y + parent.y - prior.y,
                    z: s.old.z + parent.z - prior.z,
                },
                target = { x: parent.x + s.offset.x, y: parent.y + s.offset.y, z: parent.z + s.offset.z };
            const blended = {
                x: carry.x + (target.x - carry.x) * timeBlend(0.25),
                y: carry.y + (target.y - carry.y) * timeBlend(0.25),
                z: carry.z + (target.z - carry.z) * timeBlend(0.25),
            };
            cap(blended, s.old, shellBudget);
            s.p = dist(blended, parent) <= s.reach + 0.001 ? blended : carry;
            if (authoredDry) projectWalls(s.p, s.radius);
            cap(s.p, s.old, shellBudget);
        }
    let shellBond = 0,
        shellBondNewDepth = 0,
        shellBondBefore = 0,
        shellBondAfter = 0;
    const shellBlockedIds = [];
    for (const s of jointShells) {
        const p = s.p,
            parent = nodes[s.parent],
            oldParent = initial[s.parent],
            nowBond = Math.max(0, dist(p, parent) - s.reach),
            oldBond = Math.max(0, dist(s.old, oldParent) - s.reach);
        shellBond = Math.max(shellBond, nowBond);
        shellBondNewDepth = Math.max(shellBondNewDepth, nowBond - oldBond);
        shellBondBefore += oldBond;
        shellBondAfter += nowBond;
        check(nowBond, oldBond);
        let actualDepth = Math.max(
            nowBond,
            shellTerrainDepth(s, p),
            ...cachedBankSweep(s.bank, s.old, p, s.radius).map((h) => h.depth),
            finiteFloorSweep(
                s.floorSite,
                s.old,
                p,
                s.radius,
                memoNative && s.floorSite ? oldFloorRow(s.floorSite, s.old) : undefined,
                memoNative && s.floorSite ? rowAt(s.floorSite, p) : undefined,
            )?.depth ?? 0,
        );
        for (const v of s.near) {
            check(depth(p, v, s.radius), depth(s.old, v, s.radius));
            if (authoredDry) {
                const d = drySweepDepth(s.old, p, v, s.radius);
                check(d.peak, d.old);
            }
        }
        if (authoredDry) check(wallDepth(p, s.radius), wallDepth(s.old, s.radius));
        checkBank(s.bank, p, s.old, s.radius);
        const f = groundAt(p.x, p.y, p.z - s.radius + 0.03),
            of = groundAt(s.old.x, s.old.y, s.old.z - s.radius + 0.03),
            fd = (q, x) =>
                x.kind === 'slab' || (x.kind === 'bank' && cachedBankContacts(s.bank, q, s.radius).length)
                    ? 0
                    : Math.max(0, -floorGap(w, q, x, s.radius, rowAt));
        check(fd(p, f), fd(s.old, of));
        checkFloorSweep(s.floorSite, s.old, p, s.radius);
        // Actual frame interpolation follows retained centers, not ideal sockets.
        // Validate intermediate swept samples against the same finite surfaces.
        if (dist(p, s.old) > 0.01)
            for (const t of [0.25, 0.5, 0.75]) {
                const q = {
                    x: s.old.x + (p.x - s.old.x) * t,
                    y: s.old.y + (p.y - s.old.y) * t,
                    z: s.old.z + (p.z - s.old.z) * t,
                };
                for (const v of s.near) check(depth(q, v, s.radius), depth(s.old, v, s.radius));
                const floor = groundAt(q.x, q.y, q.z - s.radius + 0.03);
                if (!s.floorSite) check(fd(q, floor), fd(s.old, of));
                actualDepth = Math.max(actualDepth, shellTerrainDepth(s, q));
            }
        if (!s.active && actualDepth > 0.12) shellBlockedIds.push(s.id);
    }
    const shellParts = Object.fromEntries(jointShells.map((s) => [s.id, xyz(s.p)]));
    const root = nodes[0],
        z = root.z - rootOffset,
        parts = nodes.slice(1).map(xyz),
        floor = groundAt(root.x, root.y, z),
        pointVelocity = {};
    for (let i = 0; i < n; i++) {
        const p = parts[i],
            q = initial[i + 1],
            f = groundAt(p.x, p.y, p.z - radii[i + 1] + 0.03);
        pointVelocity[a.ids[i]] = {
            x: (p.x - q.x) / DT,
            y: (p.y - q.y) / DT,
            z: Math.abs(floorGap(w, p, f, radii[i + 1], rowAt)) < 0.02 ? 0 : (p.z - q.z) / DT,
        };
    }
    return {
        x: root.x,
        y: root.y,
        z,
        parts,
        pointVelocity,
        shellParts,
        shellBond,
        shellBondNewDepth,
        shellBondBefore,
        shellBondAfter,
        shellBlockedIds,
        activeShells: strainedShells.length,
        error,
        penetration,
        newDepth,
        beforeSum,
        afterSum,
        groundZ: floor.z,
        groundId: floor.id,
        grounded: +(Math.abs(z - floor.z) < 0.02),
        vx: (root.x - initial[0].x) / DT,
        vy: (root.y - initial[0].y) / DT,
        vz: Math.abs(z - floor.z) < 0.02 ? 0 : Math.min(a.vz, (z - previousBodyZ) / DT),
    };
}
