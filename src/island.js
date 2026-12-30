export const RADIUS = 48,
    LIMIT = 40,
    ACTIVE = 6,
    META = 1400,
    MAP = META + 16,
    INST = MAP + LIMIT * 5,
    WIDTH = 12,
    MAX = 1400;
export const names = ['이끼 들판', '붉은 협곡', '수정 분지'];
export const species = ['이족', '사족', '거미', '뱀'];
export const places = [
    [0, 0],
    [-26, -5],
    [23, -13],
];
export function region(x, z) {
    const u = x + 4 * Math.sin(z * 0.17);
    return u < -13 || z > 27 ? 1 : u > 14 || z < -25 ? 2 : 0;
}
