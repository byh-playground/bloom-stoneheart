// Disassembly history and shed metadata on the existing authoritative columns.
// Presence is distinct from zero; no new storage or mirrored objects.
import { nativeRock } from './rock-native-identity.js';

export function resetSpentShedMeta(m, id) {
    m.spentBy[id] = m.spentSlot[id] = m.spentLimb[id] = m.spentRegion[id] = -1;
    m.spentSize[id] = m.spentForm[id] = 0;
    m.spentAtPresent[id] = m.shedSizePresent[id] = m.shedRegionPresent[id] = 0;
    m.spentAt[id] = 0;
    m.shedSize[id] = 0;
    m.shedRegion[id] = -1;
}

export function writeNativeSpentMeta(m, id, k, v) {
    switch (k) {
        case 'spentSize':
        case 'shedSize':
            if (!Number.isFinite(v) || v < 0) throw RangeError('native rock finite size');
            m[k][id] = v;
            if (k === 'shedSize') m.shedSizePresent[id] = 1;
            return true;
        case 'spentAt':
            if (!Number.isSafeInteger(v) || v < 0 || Object.is(v, -0)) throw RangeError('native spent tick');
            m.spentAt[id] = v;
            m.spentAtPresent[id] = 1;
            return true;
        case 'spentBy':
        case 'spentSlot':
        case 'spentForm':
        case 'spentLimb':
        case 'spentRegion':
        case 'shedRegion':
            if (
                !Number.isInteger(v) ||
                Object.is(v, -0) ||
                v < -1 ||
                v > 2147483647 ||
                (k === 'spentForm' && (v < 0 || v > 3))
            )
                throw RangeError('native rock spent/shed integer');
            m[k][id] = v;
            if (k === 'shedRegion') m.shedRegionPresent[id] = 1;
            return true;
        default:
            return false;
    }
}

export function rockSpentBy(w, r) {
    return nativeRock(w, r) ? w.rockMotion.spentBy[r.id] : r?.spentBy;
}
export function setRockSpentBy(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'spentBy', v);
    else r.spentBy = v;
}

export function rockSpentSlot(w, r) {
    return nativeRock(w, r) ? w.rockMotion.spentSlot[r.id] : r?.spentSlot;
}
export function setRockSpentSlot(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'spentSlot', v);
    else r.spentSlot = v;
}

export function rockSpentSize(w, r) {
    return nativeRock(w, r) ? w.rockMotion.spentSize[r.id] : r?.spentSize;
}
export function setRockSpentSize(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'spentSize', v);
    else r.spentSize = v;
}

export function rockSpentForm(w, r) {
    return nativeRock(w, r) ? w.rockMotion.spentForm[r.id] : r?.spentForm;
}
export function setRockSpentForm(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'spentForm', v);
    else r.spentForm = v;
}

export function rockSpentLimb(w, r) {
    return nativeRock(w, r) ? w.rockMotion.spentLimb[r.id] : r?.spentLimb;
}
export function setRockSpentLimb(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'spentLimb', v);
    else r.spentLimb = v;
}

export function rockSpentRegion(w, r) {
    return nativeRock(w, r) ? w.rockMotion.spentRegion[r.id] : r?.spentRegion;
}
export function setRockSpentRegion(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'spentRegion', v);
    else r.spentRegion = v;
}

export function rockSpentAt(w, r) {
    return nativeRock(w, r) ? (w.rockMotion.spentAtPresent[r.id] ? w.rockMotion.spentAt[r.id] : undefined) : r?.spentAt;
}
export function setRockSpentAt(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'spentAt', v);
    else r.spentAt = v;
}

export function rockShedSize(w, r) {
    return nativeRock(w, r)
        ? w.rockMotion.shedSizePresent[r.id]
            ? w.rockMotion.shedSize[r.id]
            : undefined
        : r?.shedSize;
}
export function setRockShedSize(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'shedSize', v);
    else r.shedSize = v;
}

export function rockShedRegion(w, r) {
    return nativeRock(w, r)
        ? w.rockMotion.shedRegionPresent[r.id]
            ? w.rockMotion.shedRegion[r.id]
            : undefined
        : r?.shedRegion;
}
export function setRockShedRegion(w, r, v) {
    if (nativeRock(w, r)) writeNativeSpentMeta(w.rockMotion, r.id, 'shedRegion', v);
    else r.shedRegion = v;
}
