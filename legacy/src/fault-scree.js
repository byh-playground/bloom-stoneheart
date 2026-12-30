// Finite natural scree fans below opposite cut banks. Each exposed piece
// is debited from its actual ordinary source; the source still respawns
// with normal random relocation after exhaustion. No player-only access.
export const FAULT_SCREE = Object.freeze([
    Object.freeze({
        x: 1758,
        y: 1340,
        chips: [
            [1810, 1348],
            [1818, 1360],
            [1827, 1354],
            [1820, 1372],
        ],
    }),
    Object.freeze({
        x: 2118,
        y: 1540,
        chips: [
            [2052, 1517],
            [2043, 1531],
            [2054, 1546],
            [2038, 1548],
        ],
    }),
]);
export function isAuthoredScreeSource(v) {
    return v.screeSource === 1 && v.generation === 0 && FAULT_SCREE.some((f) => f.x === v.x && f.y === v.y);
}
export function appendFaultScree(w) {
    const result = [];
    for (const fan of FAULT_SCREE) {
        const dep = w.vein(fan.x, fan.y, 0, 12);
        dep.screeSource = 1;
        const serials = [];
        for (const [x, y] of fan.chips) {
            const floor = w.groundSupportAt(x, y, -0.1);
            if (floor.kind !== 'basin') continue;
            const r = w.rock(x, y, dep.k);
            if (!r) break;
            if (w.rockMotion) w.rockMotion.z[r.id] = floor.z + 3;
            else r.z = floor.z + 3;
            dep.hp--;
            serials.push(r.serial);
        }
        result.push({ dep, serials });
    }
    return result;
}
