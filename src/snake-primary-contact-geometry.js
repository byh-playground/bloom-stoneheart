import { deterministicMath as DetMath } from './gamekit/deterministic.js';

// Shared physical primary center and non-adjacent chain separation. Retain
// the historical nominal height for unconverted ordinary rigs.
export class SnakePrimaryContactGeometry {
    static dryCenterZ(rig, k, rad) {
        return rig?.authoredPhysical || rig?.trueDrySole ? rad : Math.max(9 * k, rad);
    }
    static selfSeparated(parts, x, y, px, py, i, spacing) {
        const sep = spacing * 0.72;
        if (i >= 2 && DetMath.hypot(px - x, py - y) < sep) return false;
        for (let j = 0; j < Math.max(0, i - 1); j++) {
            const q = parts[j];
            if (DetMath.hypot(px - q.x, py - q.y) < sep) return false;
        }
        return true;
    }
}
