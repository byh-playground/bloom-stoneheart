import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { exactNativeTerrainKey, sameNativeValues, exactNativeValue } from './native-terrain-memo.js';
import { faultBoundsAtY, inFault, faultAt, terrainSites, FAULT_SITE, GALLERY_SITE } from './fault-site.js';
import { BoundsIndex } from './gamekit/geometry.js';

const D = (a, b) => DetMath.hypot(a.x - b.x, a.y - b.y),
    mix = (a, b, t) => a + (b - a) * t,
    clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const RAMP_STEP = 7.2,
    SAMPLE = 5;

// Non-authoritative, bounded pure-result memo, scoped to a particular world
// instance and actor. Custom floor/policy callbacks never opt in. A new world
// cannot see an old world's entries. Geometry revision is exact, not timed.
const routeMemoByWorld = new WeakMap();
const sameValues = (a, b) => a?.length === b.length && b.every((v, i) => Object.is(v, a[i]));
function prepareMemo(w, a, site, r, solids, context) {
    if (!context || !(site === FAULT_SITE || site === GALLERY_SITE)) return null;
    const sites = terrainSites(w);
    if (!sites.every((s) => s === FAULT_SITE || s === GALLERY_SITE)) return null;
    const supports = (w.veins ?? []).filter((v) => v.support),
        scan = w.floorQueryScan;
    // Native ground queries use a synchronous list of actual supports.
    // If a custom/mutated fixture violates that list, do not reuse anything.
    if (
        scan?.veins === w.veins &&
        scan.length === w.veins.length &&
        scan.supports &&
        !sameValues(scan.supports, supports)
    )
        return null;
    const key = [site, w.width, w.height, r, ...context, sites.length, ...sites, supports.length];
    for (const v of supports) key.push(v.id, v.state, v.generation, v.x, v.y, v.size, v.height, v.base);
    key.push(solids.length);
    for (const v of solids) key.push(v.id, v.x, v.y, v.size, v.height, v.base, v.state, v.broken);
    let actors = routeMemoByWorld.get(w);
    if (!actors) {
        actors = new WeakMap();
        routeMemoByWorld.set(w, actors);
    }
    let memo = actors.get(a);
    if (!memo || !sameValues(memo.key, key)) {
        memo = { key, hold: null, edges: new Map() };
        actors.set(a, memo);
    }
    return memo;
}
const pointKey = (p) => [p.x, p.y, p.z].map((v) => (Object.is(v, -0) ? '-0' : String(v))).join(',');
function staticEdge(memo, p, q, calculate) {
    if (!memo || ![p.x, p.y, p.z, q.x, q.y, q.z].every(Number.isFinite)) return calculate();
    const key = pointKey(p) + '>' + pointKey(q);
    if (memo.edges.has(key)) return memo.edges.get(key);
    const result = calculate();
    // One geometry revision only; bounded even with unexpected authored nodes.
    if (memo.edges.size >= 8192) memo.edges.clear();
    memo.edges.set(key, result);
    return result;
}
const nativeRoutePolicies = new WeakMap(),
    fullRouteMemoByWorld = new WeakMap();
// Register the exact native world closure together with its complete policy
// values. Existing external callers/nativeContext arrays retain old routing.
export function nativeFaultRouteContext(allowed, values) {
    const ctx = values.slice();
    nativeRoutePolicies.set(ctx, allowed);
    return ctx;
}
function nativeFullRouteMemo(w, a, goal, clearance, directOnly, allowed, context, site) {
    if (!context || nativeRoutePolicies.get(context) !== allowed || w.actors[a.id] !== a) return null;
    const terrain = exactNativeTerrainKey(w);
    if (!terrain) return null;
    let memo = fullRouteMemoByWorld.get(w);
    if (!memo) {
        memo = { terrain, actors: new Map(), hits: 0, misses: 0 };
        fullRouteMemoByWorld.set(w, memo);
    } else if (!sameNativeValues(memo.terrain, terrain)) {
        memo.terrain = terrain;
        memo.actors.clear();
    }
    let rows = memo.actors.get(a.id);
    if (rows) memo.actors.delete(a.id);
    else rows = [];
    memo.actors.set(a.id, rows);
    if (memo.actors.size > 32) memo.actors.delete(memo.actors.keys().next().value);
    const key = [
        site,
        a.x,
        a.y,
        a.z,
        a.mass,
        goal.x,
        goal.y,
        goal.z,
        clearance,
        directOnly,
        ...context,
        exactNativeValue(a.faultRoute),
    ];
    const i = rows.findIndex((row) => sameNativeValues(row.key, key));
    if (i >= 0) {
        const row = rows.splice(i, 1)[0];
        rows.unshift(row);
        memo.hits++;
        return { hit: true, result: structuredClone(row.result) };
    }
    memo.misses++;
    return {
        hit: false,
        store(result) {
            rows.unshift({ key, result: structuredClone(result) });
            if (rows.length > 4) rows.pop();
            return result;
        },
    };
}
export function faultRouteFullMemoStats(w) {
    const m = fullRouteMemoByWorld.get(w);
    return {
        hits: m?.hits ?? 0,
        misses: m?.misses ?? 0,
        entries: m ? [...m.actors.values()].reduce((n, r) => n + r.length, 0) : 0,
    };
}
// Pure, local walk guidance. A route is a request, never a new collision,
// unlock, damage rule, or forced movement. All samples use the same ground
// support query as the actual physics integrator, including live slab state.
export function faultRouteIntent(
    w,
    a,
    goal,
    clearance = 0,
    allowed = () => true,
    directOnly = false,
    nativeContext = null,
) {
    const site = w.faultSites
        ? (faultAt(w, a.x, a.y, 360) ?? faultAt(w, goal?.x ?? a.x, goal?.y ?? a.y, 120) ?? w.fault)
        : w.fault;
    if (
        !site ||
        !goal ||
        !w.groundSupportAt ||
        a.air ||
        a.recover ||
        a.roll ||
        a.rollAngle ||
        a.evade ||
        a.escapeGoal ||
        a.grounded === 0
    )
        return null;
    const r = Math.max(0, clearance),
        margin = Math.max(12, r + 6),
        dist = D(a, goal);
    if (dist < 1) return directOnly ? { x: goal.x, y: goal.y, route: 'direct', cost: 0, speed: 1 } : null;
    const ys = site.sections?.map((s) => s.y) ?? [site.y0, site.y1],
        bounds = ys.map((y) => faultBoundsAtY(site, y)),
        left = Math.min(...bounds.map((b) => b.left)),
        right = Math.max(...bounds.map((b) => b.right));
    // Far actors never enter the local search; ordinary AI remains unchanged.
    if (!directOnly && (a.x < left - 360 || a.x > right + 360 || a.y < site.y0 - 360 || a.y > site.y1 + 360))
        return null;
    const intersects = (p, q, pad = 0) => {
        const n = Math.max(1, Math.ceil(D(p, q) / 18));
        for (let i = 0; i <= n; i++) if (inFault(site, mix(p.x, q.x, i / n), mix(p.y, q.y, i / n), pad)) return true;
        return false;
    };
    if (!directOnly && !intersects(a, goal, Math.max(6, Math.min(30, r * 0.65 + 5)))) return null;
    const exactMemo = nativeFullRouteMemo(w, a, goal, clearance, directOnly, allowed, nativeContext, site);
    if (exactMemo?.hit) return exactMemo.result;
    const finish = (result) => (exactMemo ? exactMemo.store(result) : result);
    const floor = (x, y, from = Infinity) => w.groundSupportAt(x, y, from),
        solids = [
            ...(w.barriers ?? [])
                .filter((o) => !o.broken && (!o.kind || a.mass < o.need))
                .map((o) => ({ ...o, size: o.r, height: o.r * (o.kind ? 0.52 : 0.68) + 5 })),
            ...(w.veins ?? []).filter((v) => v.state),
        ];
    const depth = (p, list) => {
        let z = 0;
        for (const o of list) {
            if (!(p.z < o.height - 0.015)) continue;
            const reach = o.size + r,
                dx = p.x - o.x,
                dy = p.y - o.y;
            // Only a positive penetration can affect the original max(0,...).
            if (Math.abs(dx) > reach + 1e-7 || Math.abs(dy) > reach + 1e-7) continue;
            z = Math.max(z, reach - DetMath.hypot(dx, dy));
        }
        return Math.max(0, z);
    };
    // Direct and retained path checks are cheap; create a conservative actor-local
    // index only before the expensive graph build. Keep the original exact
    // edge rectangle tests and stable solid order after each broad-phase query.
    let edgeIndex = null;
    const nodeFloors = new Map();
    function indexedSolids(p, q) {
        return edgeIndex
            ? edgeIndex
                  .query(p.x, p.y, q.x, q.y, r + 1e-7)
                  .slice()
                  .sort((a, b) => a.ordinal - b.ordinal)
                  .map((b) => b.solid)
            : solids;
    }
    function initialFloor(p) {
        if (!nodeFloors.has(p)) nodeFloors.set(p, floor(p.x, p.y, p.z + 0.03));
        return nodeFloors.get(p);
    }
    function edge(p, q, initial = false) {
        if (
            !allowed(q) ||
            p.x < 32 + r ||
            p.x > w.width - 32 - r ||
            p.y < 24 + r ||
            p.y > w.height - 24 - r ||
            q.x < 32 + r ||
            q.x > w.width - 32 - r ||
            q.y < 24 + r ||
            q.y > w.height - 24 - r
        )
            return Infinity;
        const len = D(p, q);
        if (len < 0.05) return Infinity;
        const minX = Math.min(p.x, q.x),
            maxX = Math.max(p.x, q.x),
            minY = Math.min(p.y, q.y),
            maxY = Math.max(p.y, q.y);
        const near = indexedSolids(p, q).filter(
            (o) =>
                o.x >= minX - o.size - r &&
                o.x <= maxX + o.size + r &&
                o.y >= minY - o.size - r &&
                o.y <= maxY + o.size + r,
        );
        const nx = -(q.y - p.y) / len,
            ny = (q.x - p.x) / len,
            footMargin = Math.min(10, Math.max(3, r * 0.32));
        const edgeRisk = (x, y, f) => {
            if (f.kind !== 'slab' && !(f.kind === 'bank' && inFault(site, x, y, footMargin + 2))) return 0;
            const left = floor(x + -1 * nx * footMargin, y + -1 * ny * footMargin, f.z + 0.03).z < f.z - 0.08 ? 1 : 0;
            const right = floor(x + 1 * nx * footMargin, y + 1 * ny * footMargin, f.z + 0.03).z < f.z - 0.08 ? 1 : 0;
            return left + right;
        };
        let old = initialFloor(p),
            prevDepth = depth({ ...p, z: old.z }, near),
            prevRisk = initial ? edgeRisk(p.x, p.y, old) : 0,
            rise = 0;
        if (!initial && (prevDepth > 0.01 || edgeRisk(p.x, p.y, old) > 0)) return Infinity;
        const n = Math.max(1, Math.ceil(len / SAMPLE));
        for (let i = 1; i <= n; i++) {
            const x = mix(p.x, q.x, i / n),
                y = mix(p.y, q.y, i / n),
                f = floor(x, y, old.z + 0.03),
                dz = f.z - old.z;
            // A gradual real ramp is traversable; sheer drops and high steps are
            // rejected for cautious AI. Replacing a live slab with void changes
            // the sampled floor immediately, not an extra gate bit.
            if (Math.abs(dz) > 0.08 && (!(f.kind === 'ramp' || old.kind === 'ramp') || Math.abs(dz) > RAMP_STEP))
                return Infinity;
            const d = depth({ x, y, z: f.z }, near),
                risk = edgeRisk(x, y, f);
            if (d > Math.max(0.01, prevDepth + 1e-5) || risk > prevRisk) return Infinity;
            prevDepth = d;
            prevRisk = risk;
            rise += Math.abs(dz);
            old = f;
        }
        if (Math.abs(old.z - q.z) > 0.05 || prevDepth > 0.01) return Infinity;
        return len + rise * 0.55;
    }
    const start = { x: a.x, y: a.y, z: floor(a.x, a.y, a.z + 0.03).z },
        target = {
            x: goal.x,
            y: goal.y,
            z: floor(goal.x, goal.y, Number.isFinite(goal.z) ? goal.z + 0.03 : Infinity).z,
        };
    const direct = edge(start, target, true);
    if (Number.isFinite(direct)) {
        const top =
            start.z === 0 &&
            target.z === 0 &&
            (w.veins ?? []).some((v) => v.support && v.state && D(v, start) + D(v, target) < dist + 2 * v.size);
        return finish({ x: goal.x, y: goal.y, route: top ? 'bridge' : 'direct', cost: direct, speed: 1 });
    }
    if (directOnly) return finish(null);
    const signature = (w.veins ?? [])
        .filter((v) => v.support)
        .map((v) => `${v.id}:${v.state}:${v.generation ?? 0}:${v.x}:${v.y}:${v.size}`)
        .join('|');
    // Cache is purely caller-owned deterministic AI state. Revalidate the next
    // physical edge every decision, and invalidate on any support topology or
    // meaningful target/body change. No hidden module state survives a reset.
    const cached = a.faultRoute;
    const follow = (path, route, cost) => {
        const remaining = path.slice();
        while (remaining.length > 1 && D(a, remaining[0]) <= 5) remaining.shift();
        const next = remaining[0] ?? target;
        if (!Number.isFinite(edge(start, next, true))) return null;
        return {
            x: next.x,
            y: next.y,
            route,
            cost,
            speed: Math.min(1, Math.max(0.2, D(a, next) / 22)),
            cache: { signature, r, target, route, cost, path: remaining },
        };
    };
    if (
        cached?.signature === signature &&
        Math.abs(cached.r - r) < 2 &&
        D(cached.target, target) < 18 &&
        Math.abs(cached.target.z - target.z) < 3
    ) {
        const kept = follow([...cached.path.slice(0, -1), target], cached.route, cached.cost);
        if (kept) return finish(kept);
    }
    // Always revalidate direct and any existing path first. Only then may an
    // exactly identical failed graph or a static directed edge be reused.
    const memo = prepareMemo(w, a, site, r, solids, nativeContext);
    const pose = [start.x, start.y, start.z, target.x, target.y, target.z];
    const hold = () => {
        if (memo) memo.hold = pose;
        return { x: a.x, y: a.y, route: 'hold', speed: 0, cost: Infinity };
    };
    if (memo && !cached && sameValues(memo.hold, pose)) return finish(hold());
    edgeIndex = new BoundsIndex(
        solids.map((solid, ordinal) => ({
            minX: solid.x - solid.size - 1e-7,
            maxX: solid.x + solid.size + 1e-7,
            minY: solid.y - solid.size - 1e-7,
            maxY: solid.y + solid.size + 1e-7,
            solid,
            ordinal,
        })),
        128,
    );
    const nodes = [start, target],
        keys = new Set();
    const add = (x, y, from = Infinity, kind = 'bank') => {
        const f = floor(x, y, from),
            key = `${Math.round(x * 2)},${Math.round(y * 2)},${Math.round(f.z * 2)}`;
        if (
            keys.has(key) ||
            !allowed({ x, y }) ||
            x < 32 + r ||
            x > w.width - 32 - r ||
            y < 24 + r ||
            y > w.height - 24 - r ||
            depth({ x, y, z: f.z }, indexedSolids({ x, y }, { x, y })) > 0.01
        )
            return;
        keys.add(key);
        nodes.push({ x, y, z: f.z, kind: f.kind === 'slab' ? 'bridge' : kind });
    };
    for (let k = 0; k < ys.length; k++) {
        const y = ys[k],
            b = bounds[k];
        add(b.left - margin, y);
        add(b.right + margin, y);
    }
    // Four actual outside corners of the two broad bypasses, not arbitrary
    // world coordinates. The varying bank contour gets its own waypoints above.
    for (const y of [site.y0, site.y1]) {
        const b = faultBoundsAtY(site, y),
            yy = y === site.y0 ? y - margin : y + margin;
        add(b.left - margin, yy, Infinity, 'detour');
        add(b.right + margin, yy, Infinity, 'detour');
    }
    // Only live tops are candidates. If an intermediate support is lost, the
    // bridge graph splits naturally because the edges sample the lowered floor.
    for (const v of (w.veins ?? []).filter((v) => v.support && v.state).sort((a, b) => a.id - b.id)) {
        const b = faultBoundsAtY(site, v.y);
        add(v.x, v.y, Infinity, 'bridge');
        add(b.left - margin, v.y, Infinity, 'bridge');
        add(b.right + margin, v.y, Infinity, 'bridge');
    }
    // A rival knocked into the lower basin gets a real ramp route back up.
    // Add lower nodes only when one endpoint is actually below ground, keeping
    // ordinary upper-bank route queries small.
    if (start.z < -0.1 || target.z < -0.1) {
        for (const [y, edgeY] of [
            [site.northRampY, site.y0],
            [site.rampY, site.y1],
        ]) {
            if (!Number.isFinite(y)) continue;
            const b = faultBoundsAtY(site, y),
                c = (b.left + b.right) / 2,
                outer = faultBoundsAtY(site, edgeY),
                co = (outer.left + outer.right) / 2;
            add(c, y, -Infinity, 'ramp');
            add(co, edgeY + (edgeY === site.y0 ? -margin : margin), Infinity, 'ramp');
            for (const x of [
                b.left + Math.min(margin, (b.right - b.left) * 0.45),
                b.right - Math.min(margin, (b.right - b.left) * 0.45),
            ])
                add(x, y, -Infinity, 'ramp');
        }
    }
    // Dijkstra over bounded local physical waypoints. At most the authored
    // section/column count, no world-grid pathfinding or actor state cache.
    const costs = nodes.map(() => Infinity),
        prev = nodes.map(() => -1),
        done = new Set();
    costs[0] = 0;
    for (let k = 0; k < nodes.length; k++) {
        let i = -1,
            best = Infinity;
        for (let j = 0; j < nodes.length; j++)
            if (!done.has(j) && costs[j] < best) {
                best = costs[j];
                i = j;
            }
        if (i < 0 || i === 1) break;
        done.add(i);
        for (let j = 1; j < nodes.length; j++) {
            if (done.has(j) || j === i) continue;
            const d = D(nodes[i], nodes[j]);
            if (d > Math.max(220, site.y1 - site.y0 + 2 * margin) && i !== 0 && j !== 1) continue;
            const c =
                i === 0 && j === 1
                    ? direct
                    : i > 1 && j > 1
                      ? staticEdge(memo, nodes[i], nodes[j], () => edge(nodes[i], nodes[j], false))
                      : edge(nodes[i], nodes[j], i === 0);
            if (costs[i] + c < costs[j]) {
                costs[j] = costs[i] + c;
                prev[j] = i;
            }
        }
    }
    if (!Number.isFinite(costs[1])) return finish(hold());
    const path = [];
    for (let i = 1; i > 0; i = prev[i]) path.unshift(nodes[i]);
    const route = path.some((p) => p.kind === 'detour' || p.y <= site.y0 + 1 || p.y >= site.y1 - 1)
        ? 'detour'
        : path.some((p) => p.kind === 'bridge')
          ? 'bridge'
          : path.some((p) => p.z < -0.1 || p.kind === 'ramp')
            ? 'ramp'
            : 'detour';
    // Ordinary acceleration handles braking. Short corner approaches request
    // reduced intent, preventing a full-speed diagonal plunge off the top.
    const result = follow(path, route, costs[1]);
    if (result) {
        if (memo) memo.hold = null;
        return finish(result);
    }
    return finish(hold());
}
