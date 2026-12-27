import { selectLockedMineral } from './mineral-lock-cue.js';
import { tickTime } from '../time.js';
import { barrierSprites, barrierKey, barrierOcclusion } from '../barrier-look.js';
import { veinOcclusion, fadeOcclusion } from '../vein-occlusion.js';
import { PROJECTION_Y as PY } from '../camera-depth.js';
export function selectMineralCues({ f, p, stones, events, sceneMs, ageMs, authoredMs, ...visibility }) {
    const lock = selectLockedMineral({ f, p, stones, ...visibility });
    const revealOwner = f.phase === 0 ? 1 : 0,
        revealActor = f.actors[revealOwner];
    const unlocks = events.filter(
            (e) =>
                e.type === 'unlock' &&
                e.who === revealOwner &&
                tickTime(e.tick) <= sceneMs &&
                ageMs(e) < authoredMs(95),
        ),
        unlockMap = new Map(unlocks.map((e) => [e.what, e])),
        unlocked = unlocks.at(-1);

    return { lock, revealActor, unlockMap, unlocked };
}
export function updateVeinFades(veins, p, pieces, veinFades, dt) {
    const fadingVeins = [];
    const liveVeinKeys = new Set(veins.map((v) => v.id + ':' + v.generation));
    for (const key of veinFades.keys()) if (!liveVeinKeys.has(key)) veinFades.delete(key);
    for (const v of veins) {
        const coverage = veinOcclusion(v, p, pieces[0], PY),
            key = v.id + ':' + v.generation,
            opacity = fadeOcclusion(veinFades.get(key) ?? 1, coverage, dt);
        if (opacity < 0.995) {
            veinFades.set(key, opacity);
            fadingVeins.push({ id: v.id, opacity });
        } else veinFades.delete(key);
    }
    const fadeById = new Map(fadingVeins.map((v) => [v.id, v.opacity]));

    return { fadingVeins, fadeById };
}
export function updateBarrierFades(f, p, pieces, barrierFades, dt) {
    const fadingBarriers = [],
        barrierLayouts = new Map();
    const liveBarrierKeys = new Set();
    for (const a of f.barriers) {
        if (a.broken) continue;
        const layout = barrierSprites(a),
            key = barrierKey(a);
        barrierLayouts.set(key, layout);
        liveBarrierKeys.add(key);
        const opacity = fadeOcclusion(barrierFades.get(key) ?? 1, barrierOcclusion(a, p, pieces[0], PY, layout), dt);
        if (opacity < 0.995) {
            barrierFades.set(key, opacity);
            fadingBarriers.push({ key, opacity });
        } else barrierFades.delete(key);
    }
    for (const key of barrierFades.keys()) if (!liveBarrierKeys.has(key)) barrierFades.delete(key);

    return { fadingBarriers, barrierLayouts };
}
