import { tickTime, REFERENCE_TPS } from '../time.js';
export function createFrameClock(f) {
    // Display time is the common GameKit playhead in milliseconds. Authored
    // visual curves are evaluated in their original 30-frame reference phase,
    // never in authority ticks or a second simulation clock.
    const sceneMs = f.timeMs ?? tickTime(f.tick),
        authoredMs = (phase) => (phase * 1000) / REFERENCE_TPS;
    const animationPhase = (sceneMs * REFERENCE_TPS) / 1000,
        ageMs = (e) => (Number.isSafeInteger(e.tick) && e.tick >= 0 ? sceneMs - tickTime(e.tick) : Infinity),
        phaseAge = (e) => (ageMs(e) * REFERENCE_TPS) / 1000;
    return { sceneMs, authoredMs, animationPhase, ageMs, phaseAge };
}
