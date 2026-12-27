import { deterministicMath as DetMath } from './gamekit/deterministic.js';
// The snake spring uses one physical action phase, not a second animation
// timer. Existing authored duration, maximum compression and peak force
// are unchanged: axial tightening leads the brief release instead of
// peaking at the same instant as the propulsion.
export const SNAKE_SPRING_FRAMES = 18;
const clamp = (x) => Math.max(0, Math.min(1, x)),
    smooth = (x) => {
        x = clamp(x);
        return x * x * (3 - 2 * x);
    };
export function snakeSpringPhase(remaining) {
    const phase = clamp(1 - remaining / SNAKE_SPRING_FRAMES);
    if (!(remaining > 0)) return { phase: 1, compression: 0, boost: 1 };
    const compression = 0.1 * DetMath.sin(Math.PI * clamp(phase / 0.74));
    const boost =
        phase < 0.25
            ? 1 - 0.22 * DetMath.sin((Math.PI * phase) / 0.25)
            : phase < 0.5
              ? 1 + 2 * smooth((phase - 0.25) / 0.25)
              : phase < 0.86
                ? 3
                : 1 + 2 * smooth((1 - phase) / 0.14);
    return { phase, compression, boost };
}
