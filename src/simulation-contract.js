import { DETERMINISTIC_MATH_VERSION } from './gamekit/deterministic.js';

// Technical compatibility identity for authoritative replay/worker builds.
// Product version is still package.json. Prior recordings belong to their
// prior immutable artifact, not a fallback numerical path in this runtime.
export const SIMULATION_VERSION = 'stoneheart-sim-5-math-1';
if (DETERMINISTIC_MATH_VERSION !== '1') throw Error('Unexpected deterministic math version');

export function assertSimulationVersion(version) {
    if (version !== SIMULATION_VERSION) throw Error('Incompatible StoneHeart simulation version: ' + version);
}
