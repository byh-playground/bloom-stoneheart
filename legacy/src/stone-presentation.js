import { PresentationRuntime, RenderObject, createPackedFlatRows } from './gamekit/interpolation.js';
import { refreshRenderTopology, forgetRenderTopology } from './render-topology.js';
import { STEP, tickTime } from './time.js';
import { jointValid, jointValidValues } from './pose-interpolation.js';
import { RK, ROCK_FIELDS as R, packedRockTable, copyPackedRock } from './frame-read.js';
const M = RenderObject,
    actorKeys = ['x', 'y', 'z', 'hz', 'coreX', 'coreY', 'faceAngle', 'bodyAngle', 'rollAngle'],
    rockKeys = ['x', 'y', 'z', 'hipX', 'hipY', 'hipZ', 'kneeX', 'kneeY', 'kneeZ', 'pieceSize'];
class ActorPose extends M {
    static renderSchema = Object.freeze(
        Object.fromEntries(
            actorKeys.map((k) => [k, k === 'faceAngle' || k === 'bodyAngle' || k === 'rollAngle' ? M.ANGLE : M.LINEAR]),
        ),
    );
}
class RockPose extends M {
    static renderSchema = Object.freeze(Object.fromEntries(rockKeys.map((k) => [k, M.LINEAR])));
}
const options = { stepMs: STEP, delayMs: STEP, clock: 'bounded' };
function actorSource(a) {
    return {
        x: a.x,
        y: a.y,
        z: a.z,
        hz: a.hz,
        coreX: a.coreX,
        coreY: a.coreY,
        faceAngle: Math.atan2(a.faceY ?? a.fy, a.faceX ?? a.fx),
        bodyAngle: Math.atan2(a.bodyY ?? a.fy, a.bodyX ?? a.fx),
        rollAngle: a.rollAngle,
    };
}
const packedColumns = rockKeys.map((k) => R[k]),
    stride = RK.length,
    resetPose = Object.freeze(rockKeys.slice()),
    resetSize = Object.freeze(['pieceSize']);
function rockReset(valid, same, sameLeg, previousOwner, owner, previousLimb, limb, previousSize, size, form) {
    if (valid && !sameLeg) return resetPose;
    if (
        !same ||
        previousOwner !== owner ||
        previousLimb !== limb ||
        previousSize <= 0 ||
        size <= 0 ||
        !(form === 1 || form === 2)
    )
        return resetSize;
    return null;
}
function rockDescriptor(serial, generation, source, resetFields) {
    return { id: 'r:' + serial, generation, type: RockPose, source, ...(resetFields ? { resetFields } : {}) };
}
function rockEntity(r, previous, actor) {
    const valid = jointValid(r),
        same = previous && previous.serial === r.serial && previous.generation === r.generation,
        sameLeg = same && previous.owner === r.owner && previous.limb === r.limb && jointValid(previous) && valid;
    return rockDescriptor(
        r.serial,
        r.generation,
        r,
        rockReset(
            valid,
            same,
            sameLeg,
            previous?.owner,
            r.owner,
            previous?.limb,
            r.limb,
            previous?.pieceSize,
            r.pieceSize,
            actor?.form,
        ),
    );
}
function packedJointValid(v, o) {
    return jointValidValues(
        v[o + R.owner],
        v[o + R.limb],
        v[o + R.x],
        v[o + R.y],
        v[o + R.z],
        v[o + R.hipX],
        v[o + R.hipY],
        v[o + R.hipZ],
        v[o + R.kneeX],
        v[o + R.kneeY],
        v[o + R.kneeZ],
    );
}
function packedRockEntity(w, last, table, previousTable, i, source) {
    const v = table.values,
        o = i * stride,
        id = v[o + R.id],
        serial = v[o + R.serial],
        generation = v[o + R.generation],
        owner = v[o + R.owner],
        limb = v[o + R.limb],
        size = v[o + R.pieceSize],
        valid = packedJointValid(v, o);
    let previousSerial,
        previousGeneration,
        previousOwner,
        previousLimb,
        previousSize,
        previousValid = false;
    if (previousTable) {
        if (Number.isInteger(id) && id >= 0 && id < previousTable.count) {
            const z = previousTable.values,
                u = id * stride;
            previousSerial = z[u + R.serial];
            previousGeneration = z[u + R.generation];
            previousOwner = z[u + R.owner];
            previousLimb = z[u + R.limb];
            previousSize = z[u + R.pieceSize];
            previousValid =
                previousSerial === serial &&
                previousGeneration === generation &&
                previousOwner === owner &&
                previousLimb === limb &&
                packedJointValid(z, u);
        }
    } else if (last) {
        const previous = last.rocks[id];
        if (previous) {
            previousSerial = previous.serial;
            previousGeneration = previous.generation;
            previousOwner = previous.owner;
            previousLimb = previous.limb;
            previousSize = previous.pieceSize;
            previousValid =
                previousSerial === serial &&
                previousGeneration === generation &&
                previousOwner === owner &&
                previousLimb === limb &&
                jointValid(previous);
        }
    }
    const same = previousSerial === serial && previousGeneration === generation,
        sameLeg = same && previousOwner === owner && previousLimb === limb && previousValid && valid;
    return rockDescriptor(
        serial,
        generation,
        source,
        rockReset(
            valid,
            same,
            sameLeg,
            previousOwner,
            owner,
            previousLimb,
            limb,
            previousSize,
            size,
            w.actors[owner]?.form,
        ),
    );
}
/** Numeric-only GameKit models unlock its flatNumeric fast path. Actual
 * discrete rows come from the completed snapshot at the same GameKit
 * display time; the ring never estimates a second display clock. */
export function createStonePresentation() {
    let runtime = new PresentationRuntime(options),
        revision = 0,
        sequence = 0,
        last = null,
        history = [],
        discrete = null;
    const result = { actors: [], rocks: [], veins: [], barriers: [], timeMs: 0 },
        actors = [],
        rocks = [],
        aModels = [],
        rModels = [];
    function reset() {
        forgetRenderTopology(result);
        runtime = new PresentationRuntime(options);
        revision++;
        sequence = 0;
        last = null;
        history = [];
        discrete = null;
        actors.length = rocks.length = 0;
    }
    function accept(w, now) {
        if (last && w.tick <= last.tick) return;
        const entities = [];
        for (const a of w.actors)
            entities.push({ id: 'a:' + a.id, generation: 0, type: ActorPose, source: actorSource(a) });
        const table = packedRockTable(w);
        if (table) {
            const previousTable = packedRockTable(last),
                sources = createPackedFlatRows(RockPose, table.values, stride, packedColumns);
            captureNearby(entities, w, last, table, previousTable, sources);
        } else for (const r of w.rocks) entities.push(rockEntity(r, last?.rocks[r.id], w.actors[r.owner]));
        runtime.capture(
            { revision, sequence: sequence++, timeMs: tickTime(w.tick), mode: last ? 'continuous' : 'reset', entities },
            now,
        );
        history.push(w);
        while (history.length > 8) history.shift();
        last = w;
    }
    function sample(now) {
        if (!last) return null;
        const f = runtime.frame(now);
        let base = null;
        for (let i = history.length - 1; i >= 0; i--)
            if (tickTime(history[i].tick) <= f.timeMs + 1e-7) {
                base = history[i];
                break;
            }
        if (!base) return null;
        // Validate the currently displayed real identities before mutating reused
        // rows. A lost track never silently falls back to authoritative future pose.
        aModels.length = rModels.length = 0;
        for (const a of base.actors) {
            const m = f.sample('a:' + a.id, 0);
            if (!m) return null;
            aModels.push(m);
        }
        const table = packedRockTable(base);
        if (table) {
            if (!sampleNearby(f, table, rModels)) return null;
        } else
            for (const r of base.rocks) {
                const m = f.sample('r:' + r.serial, r.generation);
                if (!m) return null;
                rModels.push(m);
            }
        if (discrete !== base) {
            for (const k of [
                'tick',
                'phase',
                'surface',
                'best',
                'reclaimed',
                'giantFelled',
                'waterSurface',
                'waterSiteId',
            ])
                result[k] = base[k];
            result.veins = base.veins;
            result.barriers = base.barriers;
            result.actors.length = base.actors.length;
            result.rocks.length = table ? table.count : base.rocks.length;
            for (const a of base.actors) {
                const o = actors[a.id] ?? (actors[a.id] = {});
                Object.assign(o, a);
                result.actors[a.id] = o;
            }
            if (table) {
                const v = table.values;
                for (let i = 0; i < table.count; i++) {
                    const id = v[i * stride + R.id],
                        o = rocks[id] ?? (rocks[id] = {});
                    copyPackedRock(table, i, o);
                    o.jointValid = packedJointValid(v, i * stride);
                    result.rocks[id] = o;
                }
            } else
                for (const r of base.rocks) {
                    const o = rocks[r.id] ?? (rocks[r.id] = {});
                    Object.assign(o, r);
                    o.jointValid = jointValid(r);
                    result.rocks[r.id] = o;
                }
            refreshRenderTopology(result);
            discrete = base;
        }
        for (let i = 0; i < aModels.length; i++) {
            const m = aModels[i],
                a = result.actors[i];
            for (const k of ['x', 'y', 'z', 'hz', 'coreX', 'coreY', 'rollAngle']) a[k] = m[k];
            a.faceX = Math.cos(m.faceAngle);
            a.faceY = Math.sin(m.faceAngle);
            a.bodyX = Math.cos(m.bodyAngle);
            a.bodyY = Math.sin(m.bodyAngle);
        }
        for (let i = 0; i < rModels.length; i++) {
            const m = rModels[i],
                r = result.rocks[i];
            if (m) for (const k of rockKeys) r[k] = m[k];
            if (!r.jointValid && r.limb >= 0) {
                r.hipX = r.kneeX = r.x;
                r.hipY = r.kneeY = r.y;
                r.hipZ = r.kneeZ = r.z;
            }
        }
        result.timeMs = f.timeMs;
        return result;
    }
    return {
        accept,
        reset,
        sample,
        get tick() {
            return last?.tick ?? -1;
        },
        setPlaying(playing, now) {
            if (last) runtime.setRate(playing ? 1 : 0, now);
        },
    };
}

// Keep complete discrete rows for topology and wide views. Only nearby rocks,
// the player body and projectiles need continuous tracks. Sample membership
// from the displayed snapshot, even when the latest camera has moved.
const tracked = new WeakMap();
function captureNearby(entities, w, last, table, previousTable, sources) {
    const v = table.values,
        p = w.actors[0],
        mask = new Uint8Array(table.count);
    tracked.set(table, mask);
    for (let i = 0; i < table.count; i++) {
        const o = i * stride;
        if (
            w.phase === 1 &&
            p &&
            v[o + R.owner] !== p.id &&
            !v[o + R.shot] &&
            (v[o + R.x] - p.x) ** 2 + (v[o + R.y] - p.y) ** 2 > 780 ** 2
        )
            continue;
        mask[i] = 1;
        entities.push(packedRockEntity(w, last, table, previousTable, i, sources.row(i)));
    }
}
function sampleNearby(f, table, models) {
    const v = table.values,
        mask = tracked.get(table);
    for (let i = 0; i < table.count; i++) {
        if (!mask[i]) {
            models.push(null);
            continue;
        }
        const o = i * stride,
            m = f.sample('r:' + v[o + R.serial], v[o + R.generation]);
        if (!m) return false;
        models.push(m);
    }
    return true;
}
