import { paintVein, paintBarrier } from './terrain-entity-painter.js';
import { paintLooseRock } from './loose-rock-painter.js';
export function paintNonActor(kind, a, x, y, view) {
    if (kind === 3) return paintVein(a, x, y, view);
    if (kind === 0) return paintBarrier(a, x, y, view);
    if (kind === 1) return paintLooseRock(a, x, y, view);
}
