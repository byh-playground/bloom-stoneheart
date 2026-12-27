import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { tickTime as makeTickTime } from './gamekit/deterministic.js';
// One authoritative simulation rate. Rendering consumes STEP independently.
export const TPS = 20;
export const gameTime = makeTickTime({ tickRate: TPS });
export const STEP = gameTime.stepMs;
export const DT = STEP / 1000;
// Legacy authored animation curves/duration fields remain in reference
// frame units (NOT authoritative tick counters). This keeps the original
// wind/evade/gait curves intact while advancing them by elapsed real time.
export const REFERENCE_TPS = 30,
    REFERENCE_STEP_MS = 1000 / REFERENCE_TPS;
export const REF_TICK = STEP / REFERENCE_STEP_MS;
export const tickTime = (tick) => gameTime.tickToMs(tick);
export const tickSeconds = (tick) => tickTime(tick) / 1000;
export const referenceTick = (tick) => tick * REF_TICK;
export const legacyDurationMs = (frames) => frames * REFERENCE_STEP_MS;
export const tickDeadline = (tick, frames) => tick + gameTime.ceilTicks(Math.ceil(legacyDurationMs(frames) - 1e-9));
export const crossedReferenceTick = (tick, frames) => referenceTick(tick - 1) < frames && referenceTick(tick) >= frames;
export const advanceReference = (remaining) => Math.max(0, remaining - REF_TICK);
// A physically time-based multiplicative filter; impact coefficients and
// constraint tolerances are deliberately NOT converted.
export const timeRetain = (factor) => DetMath.pow(factor, REF_TICK);
export const timeBlend = (factor) => 1 - timeRetain(1 - factor);
export const timeTravel = (distance) => distance * REF_TICK;
