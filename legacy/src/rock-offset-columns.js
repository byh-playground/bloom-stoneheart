import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { nativeRock } from './rock-native-identity.js';

export function resetRockOffset(m, id) {
    m.offsetState[id] = 0;
    m.offsetX[id] = m.offsetY[id] = m.offsetZ[id] = NaN;
}

// Native offset lane contract: 0 absent, 1 explicit null, 2 actual vector,
// 3 explicitly assigned undefined. The fourth state preserves JS own-key
// semantics at assignRockPose even though ordinary gameplay never writes it.
export function hasRockOffset(w, r) {
    return nativeRock(w, r) ? w.rockMotion.offsetState[r.id] === 2 : !!r?.offset;
}
// Explicit detached snapshot at a data boundary. The native vector cannot
// alias a reusable proposal, old pose row, or a historical QA witness.
export function rockOffset(w, r) {
    if (!nativeRock(w, r)) return r?.offset;
    const m = w.rockMotion,
        id = r.id,
        state = m.offsetState[id];
    if (state === 2) return { x: m.offsetX[id], y: m.offsetY[id], z: m.offsetZ[id] };
    return state === 1 ? null : undefined;
}
export function rockOffsetComponent(w, r, k) {
    if (!nativeRock(w, r)) return r?.offset?.[k];
    const m = w.rockMotion,
        id = r.id;
    if (m.offsetState[id] !== 2) return undefined;
    return k === 'x' ? m.offsetX[id] : k === 'y' ? m.offsetY[id] : m.offsetZ[id];
}
export function rockOffsetMagnitude(w, r) {
    if (!nativeRock(w, r)) return r?.offset ? DetMath.hypot(r.offset.x, r.offset.y, r.offset.z) : 0;
    const m = w.rockMotion,
        id = r.id;
    return m.offsetState[id] === 2 ? DetMath.hypot(m.offsetX[id], m.offsetY[id], m.offsetZ[id]) : 0;
}
export function setRockOffsetXYZ(w, r, x, y, z) {
    if (!nativeRock(w, r)) {
        r.offset = { x, y, z };
        return;
    }
    if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number')
        throw TypeError('native offset components');
    const m = w.rockMotion,
        id = r.id;
    m.offsetX[id] = x;
    m.offsetY[id] = y;
    m.offsetZ[id] = z;
    m.offsetState[id] = 2;
}
export function setRockOffset(w, r, value) {
    if (!nativeRock(w, r)) {
        r.offset = value;
        return;
    }
    if (value == null) {
        const m = w.rockMotion,
            id = r.id;
        m.offsetState[id] = value === null ? 1 : 3;
        m.offsetX[id] = m.offsetY[id] = m.offsetZ[id] = NaN;
        return;
    }
    setRockOffsetXYZ(w, r, value.x, value.y, value.z);
}
export function clearRockOffset(w, r) {
    if (!nativeRock(w, r)) {
        delete r.offset;
        return;
    }
    const m = w.rockMotion,
        id = r.id;
    resetRockOffset(m, id);
}
// Exactly the original x,y,z loop order, once per real caller.
export function addRockOffset(w, r, p, factor = 1) {
    if (nativeRock(w, r)) {
        const m = w.rockMotion,
            id = r.id;
        if (m.offsetState[id] !== 2) return;
        p.x += m.offsetX[id] * factor;
        p.y += m.offsetY[id] * factor;
        p.z += m.offsetZ[id] * factor;
    } else if (r?.offset) {
        p.x += r.offset.x * factor;
        p.y += r.offset.y * factor;
        p.z += r.offset.z * factor;
    }
}
