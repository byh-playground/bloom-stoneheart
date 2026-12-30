import { ironWallCue } from './iron-wall-hint.js';
// Fixed transport budget covers the renewable world reserve, not any per-heart cap.
// Every extant rock slot (including settled debris) retains its serial/generation.
import {
    heartPose,
    canRoll,
    canLeap,
    coreStage,
    coreNext,
    coreScale,
    attractionRange,
    leapSpeed,
    leapRise,
    forecastLeap,
    sacrificeValue,
} from './world.js';
import { SIZE, AK, RK, VK, BK } from './frame-layout.js';
export { SIZE } from './frame-layout.js';
export { STEP } from './time.js';
export { read, readTick } from './frame-read.js';
const OPTIONAL_NEGATIVE = new Set([
    'limb',
    'segment',
    'parent',
    'spentLimb',
    'region',
    'spentRegion',
    'shedRegion',
    'attackLimb',
    'claim',
    'bracePart',
    'braceTick',
    'braceVein',
    'ironWall',
    'ironVictim',
    'ironShot',
    'ironShotSerial',
]);
export function publish(w, bytes) {
    const f = new Float32Array(bytes.buffer, bytes.byteOffset, SIZE / 4);
    let i = 0;
    const veins = w.veins ?? [];
    const required =
        12 +
        w.actors.length * AK.length +
        w.rocks.length * RK.length +
        w.barriers.length * BK.length +
        veins.length * VK.length;
    if (required > f.length) throw Error('World frame exceeds renewable reserve transport');
    for (const v of [
        w.t,
        w.phase,
        +w.surface,
        w.best,
        +w.reclaimed,
        +w.giantFelled,
        w.actors.length,
        w.rocks.length,
        w.barriers.length,
        veins.length,
        w.water?.surface ?? -9999,
        w.water?.siteId ?? (w.water ? 0 : -1),
    ])
        f[i++] = v;
    for (const a of w.actors) {
        a.n = a.ids.length;
        a.rollFX ??= a.fx;
        a.rollFY ??= a.fy;
        const h = heartPose(a);
        a.coreX = h.x;
        a.coreY = h.y;
        a.hz = h.z;
        a.canRoll = +canRoll(a, w);
        a.canLeap = +canLeap(a);
        a.coreStage = coreStage(a);
        a.coreNext = coreNext(a);
        a.coreScale = coreScale(a);
        a.attractRange = attractionRange(a);
        a.leapSpeed = leapSpeed(a);
        a.leapRise = leapRise(a);
        a.leapDistance = (a.leapSpeed * 2 * a.leapRise) / 590;
        a.sacrificeGain = sacrificeValue(w, a).gain;
        const forecast =
            a.id === 0
                ? forecastLeap(w, a)
                : { x: a.x, y: a.y, z: a.z, supportId: a.groundId ?? -1, ore: 0, build: 0, ticks: 0 };
        if (a.id === 0 && w.phase === 1 && !forecast.valid) a.canLeap = 0;
        a.leapLandingX = forecast.x;
        a.leapLandingY = forecast.y;
        a.leapLandingZ = forecast.z;
        a.leapLandingSupport = forecast.supportId;
        a.leapLandingOre = forecast.ore;
        a.leapLandingBuild = forecast.build;
        a.leapLandingTicks = forecast.ticks;
        a.attackCommitted = +!!a.attackCommit;
        a.attackCommitX = a.attackCommit?.x ?? 0;
        a.attackCommitY = a.attackCommit?.y ?? 0;
        a.attackCommitZ = a.attackCommit?.z ?? 0;
        const cue = a.id === 0 ? ironWallCue(w, a) : null;
        a.ironWall = cue?.vein ?? -1;
        a.ironVictim = cue?.victim ?? -1;
        a.ironShot = cue?.shot ?? -1;
        a.ironShotSerial = cue?.serial ?? -1;
        a.ironWallX = cue?.x ?? 0;
        a.ironWallY = cue?.y ?? 0;
        a.ironWallZ = cue?.z ?? 0;
        for (const k of AK) f[i++] = a[k] ?? (OPTIONAL_NEGATIVE.has(k) ? -1 : 0);
    }
    const motion = w.rockMotion,
        lanes = RK.map((k) =>
            motion &&
            [
                'shot',
                'from',
                'owner',
                'slot',
                'claim',
                'k',
                'special',
                'spent',
                'spentBy',
                'spentSlot',
                'spentSize',
                'spentForm',
                'spentLimb',
                'spentRegion',
                'shedSize',
                'shedRegion',
                'limb',
                'segment',
                'parent',
                'region',
                'planted',
                'x',
                'y',
                'z',
                'pieceSize',
                'vx',
                'vy',
                'vz',
                'hipX',
                'hipY',
                'hipZ',
                'kneeX',
                'kneeY',
                'kneeZ',
            ].includes(k)
                ? motion[k]
                : null,
        );
    i = packMinerals(w.rocks, lanes, f, i);
    for (const b of w.barriers) for (const k of BK) f[i++] = b[k];
    for (const v of veins) for (const k of VK) f[i++] = v[k] ?? 0;
    if (i > f.length) throw Error('World frame exceeds transport; increase layout size, never drop physical entities');
    return i * 4;
}

// Keep the transport row layout while walking one typed source lane per pass.
function packMinerals(rocks, lanes, f, offset) {
    for (let j = 0; j < RK.length; j++) {
        const k = RK[j],
            lane = lanes[j],
            fallback = OPTIONAL_NEGATIVE.has(k) ? -1 : 0;
        let index = offset + j;
        if (lane) {
            for (const r of rocks) {
                f[index] = lane[r.id];
                index += RK.length;
            }
        } else {
            for (const r of rocks) {
                f[index] = rockProperty(r, k, fallback);
                index += RK.length;
            }
        }
    }
    return offset + rocks.length * RK.length;
}

function rockProperty(r, k, fallback) {
    return k === 'shedFlight' ? +!!r.debrisImpact : (r[k] ?? fallback);
}
