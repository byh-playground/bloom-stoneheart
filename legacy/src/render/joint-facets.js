import { jointHullOutside } from '../joint-hull-visibility.js';
const midpointDepth = (u, v) => (u[2] + v[2]) * 0.5;
function jointTones(k) {
    return (
        [
            [
                [0.062, 0.048, 0.039],
                [0.132, 0.105, 0.082],
                [0.235, 0.194, 0.153],
            ],
            [
                [0.023, 0.036, 0.05],
                [0.047, 0.085, 0.122],
                [0.108, 0.166, 0.215],
            ],
            [
                [0.036, 0.023, 0.063],
                [0.095, 0.058, 0.146],
                [0.174, 0.117, 0.245],
            ],
            [
                [0.042, 0.022, 0.016],
                [0.11, 0.052, 0.03],
                [0.215, 0.087, 0.034],
            ],
            [
                [0.06, 0.045, 0.022],
                [0.145, 0.104, 0.05],
                [0.22, 0.171, 0.089],
            ],
        ][k] || [
            [0.02, 0.04, 0.03],
            [0.05, 0.1, 0.08],
            [0.11, 0.2, 0.15],
        ]
    );
}
function paintBeam(u, v, half, col, poly) {
    let dx = v[0] - u[0],
        dy = v[1] - u[1],
        m = Math.hypot(dx, dy) || 1,
        nx = (-dy / m) * half,
        ny = (dx / m) * half;
    poly(
        [
            [u[0] + nx, u[1] + ny],
            [v[0] + nx * 0.65, v[1] + ny * 0.65],
            [v[0] - nx * 0.65, v[1] - ny * 0.65],
            [u[0] - nx, u[1] - ny],
        ],
        col,
    );
}
function paintJointHull(u, v, wide, narrow, k, { poly, trans, canvas }) {
    const dx = v[0] - u[0],
        dy = v[1] - u[1],
        d = Math.hypot(dx, dy);
    if (d < 0.5) return;
    if (jointHullOutside(u, v, wide, narrow, trans, canvas.width, canvas.height)) return;
    const nx = -dy / d,
        ny = dx / d,
        pt = (t, w) => [u[0] + dx * t + nx * w, u[1] + dy * t + ny * w];
    const [dark, mid, light] = jointTones(k);
    poly(
        [
            pt(0, -wide * 0.68),
            pt(0.22, -wide),
            pt(0.75, -narrow * 1.1),
            pt(1, -narrow * 0.65),
            pt(1, narrow * 0.66),
            pt(0.78, narrow),
            pt(0.2, wide * 0.82),
            pt(0, wide * 0.65),
        ],
        [...dark, 1],
    );
    poly(
        [
            pt(0.04, -wide * 0.5),
            pt(0.22, -wide * 0.8),
            pt(0.75, -narrow * 0.85),
            pt(0.96, -narrow * 0.48),
            pt(0.88, narrow * 0.2),
            pt(0.34, wide * 0.3),
            pt(0.1, wide * 0.2),
        ],
        [...mid, 1],
    );
    poly(
        [
            pt(0.07, -wide * 0.48),
            pt(0.22, -wide * 0.78),
            pt(0.62, -narrow * 0.64),
            pt(0.77, -narrow * 0.46),
            pt(0.4, -wide * 0.04),
            pt(0.15, wide * 0.1),
        ],
        [...light, 1],
    );
}
export function createJointEmitter(emit, view) {
    return {
        beam: (u, v, half, col) => emit(midpointDepth(u, v), () => paintBeam(u, v, half, col, view.poly), 'joint'),
        jointHull: (u, v, wide, narrow, k) =>
            emit(midpointDepth(u, v), () => paintJointHull(u, v, wide, narrow, k, view), 'joint'),
    };
}
