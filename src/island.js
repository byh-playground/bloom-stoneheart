export const RADIUS = 48,
    LIMIT = 40,
    ACTIVE = 6,
    META = 2100,
    MAP = META + 16,
    INST = MAP + LIMIT * 5,
    WIDTH = 16,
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
export const PARTS = ['몸통', '머리', '왼팔', '오른팔', '왼다리', '오른다리', '꼬리'];
export const DENSITY = [1, 1.85, 0.55];
export const STRENGTH = [1, 1.45, 0.72];
export const ORE_COLOR = ['#859399', '#ae5938', '#dbedf5'];
export const HUD = 1900,
    CAP = 144;

export const ROCK_IDS = HUD + 24;
export const TALE = ROCK_IDS + CAP;
export const marks = [places[1], places[2], [-5, -5], [5, -5], [0, -13], [-14, 10], [14, 10]];
