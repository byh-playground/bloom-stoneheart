import { nativeRock } from './rock-native-identity.js';
import { resetSpentShedMeta, writeNativeSpentMeta } from './rock-spent-lifecycle.js';
export { nativeRock } from './rock-native-identity.js';
export {
    rockSpentBy,
    setRockSpentBy,
    rockSpentSlot,
    setRockSpentSlot,
    rockSpentSize,
    setRockSpentSize,
    rockSpentForm,
    setRockSpentForm,
    rockSpentLimb,
    setRockSpentLimb,
    rockSpentRegion,
    setRockSpentRegion,
    rockSpentAt,
    setRockSpentAt,
    rockShedSize,
    setRockShedSize,
    rockShedRegion,
    setRockShedRegion,
} from './rock-spent-lifecycle.js';

// First authoritative numeric column group. A slot's lifetime is assigned by
// the existing real allocator; no alternate inventory or numeric object copy.
// Missing historical motion is NaN in the hot lane plus explicit presence.
export class RockMotionColumns {
    shot = new Float64Array(0);
    grace = new Float64Array(0);
    from = new Int32Array(0);
    spentBy = new Int32Array(0);
    spentSlot = new Int32Array(0);
    spentSize = new Float64Array(0);
    spentForm = new Int32Array(0);
    spentLimb = new Int32Array(0);
    spentRegion = new Int32Array(0);
    spentAt = new Float64Array(0);
    shedSize = new Float64Array(0);
    shedRegion = new Int32Array(0);
    spentAtPresent = new Uint8Array(0);
    shedSizePresent = new Uint8Array(0);
    shedRegionPresent = new Uint8Array(0);
    limb = new Int32Array(0);
    segment = new Int32Array(0);
    parent = new Int32Array(0);
    region = new Int32Array(0);
    planted = new Uint8Array(0);
    owner = new Int32Array(0);
    slot = new Int32Array(0);
    claim = new Int32Array(0);
    k = new Uint8Array(0);
    special = new Uint8Array(0);
    spent = new Uint8Array(0);
    // Offset storage has its own presence; a zero vector is still a live offset.
    offsetState = new Uint8Array(0);
    offsetX = new Float64Array(0);
    offsetY = new Float64Array(0);
    offsetZ = new Float64Array(0);
    x = new Float64Array(0);
    y = new Float64Array(0);
    z = new Float64Array(0);
    pieceSize = new Float64Array(0);
    vx = new Float64Array(0);
    vy = new Float64Array(0);
    vz = new Float64Array(0);
    hipX = new Float64Array(0);
    hipY = new Float64Array(0);
    hipZ = new Float64Array(0);
    kneeX = new Float64Array(0);
    kneeY = new Float64Array(0);
    kneeZ = new Float64Array(0);
    poseVX = new Float64Array(0);
    poseVY = new Float64Array(0);
    poseVZ = new Float64Array(0);
    present = new Uint8Array(0);
    generation = new Float64Array(0);
    length = 0;
    allocate(id, generation, kind) {
        if (
            !Number.isSafeInteger(id) ||
            id < 0 ||
            !Number.isSafeInteger(generation) ||
            generation < 0 ||
            !Number.isInteger(kind) ||
            kind < 0 ||
            kind > 4
        )
            throw RangeError('rock motion identity/material');
        if (id >= this.present.length) this.grow(Math.max(32, id + 1, this.present.length * 2));
        this.length = Math.max(this.length, id + 1);
        this.generation[id] = generation;
        resetSpentShedMeta(this, id);
        this.shot[id] = this.grace[id] = 0;
        this.from[id] = -1;
        this.offsetState[id] = 0;
        this.offsetX[id] = this.offsetY[id] = this.offsetZ[id] = NaN;
        this.limb[id] = this.segment[id] = this.parent[id] = this.region[id] = -1;
        this.planted[id] = 0;
        this.owner[id] = this.slot[id] = this.claim[id] = -1;
        this.k[id] = kind;
        this.special[id] = this.spent[id] = 0;
        this.pieceSize[id] = 8;
        this.vx[id] = this.vy[id] = this.vz[id] = 0;
        this.present[id] = 0;
        this.poseVX[id] = this.poseVY[id] = this.poseVZ[id] = NaN;
    }
    grow(size) {
        for (const k of [
            'shot',
            'grace',
            'offsetX',
            'offsetY',
            'offsetZ',
            'spentSize',
            'spentAt',
            'shedSize',
            'x',
            'y',
            'z',
            'pieceSize',
            'vx',
            'vy',
            'vz',
            'poseVX',
            'poseVY',
            'poseVZ',
            'hipX',
            'hipY',
            'hipZ',
            'kneeX',
            'kneeY',
            'kneeZ',
            'generation',
        ]) {
            const q = new Float64Array(size);
            q.fill(NaN);
            q.set(this[k]);
            this[k] = q;
        }
        for (const k of [
            'from',
            'owner',
            'slot',
            'claim',
            'limb',
            'segment',
            'parent',
            'region',
            'spentBy',
            'spentSlot',
            'spentForm',
            'spentLimb',
            'spentRegion',
            'shedRegion',
        ]) {
            const q = new Int32Array(size);
            q.fill(-1);
            q.set(this[k]);
            this[k] = q;
        }
        for (const k of [
            'k',
            'special',
            'spent',
            'present',
            'planted',
            'offsetState',
            'spentAtPresent',
            'shedSizePresent',
            'shedRegionPresent',
        ]) {
            const q = new Uint8Array(size);
            q.set(this[k]);
            this[k] = q;
        }
    }
    setPosition(id, x, y, z) {
        this.x[id] = x;
        this.y[id] = y;
        this.z[id] = z;
    }
    setJoints(id, hx, hy, hz, kx, ky, kz) {
        this.hipX[id] = hx;
        this.hipY[id] = hy;
        this.hipZ[id] = hz;
        this.kneeX[id] = kx;
        this.kneeY[id] = ky;
        this.kneeZ[id] = kz;
    }
    setLinear(id, x, y, z) {
        this.vx[id] = x;
        this.vy[id] = y;
        this.vz[id] = z;
    }
    setPose(id, x, y, z) {
        this.poseVX[id] = x;
        this.poseVY[id] = y;
        this.poseVZ[id] = z;
        this.present[id] = 1;
    }
}
// Existing non-Valley pure geometry fixture world contract. Production Valley
// supplies columns; no live rock object has a redundant pose-velocity field.
export function poseX(w, r) {
    return nativeRock(w, r) ? (w.rockMotion.present[r.id] ? w.rockMotion.poseVX[r.id] : undefined) : r.poseVX;
}
export function poseY(w, r) {
    return nativeRock(w, r) ? (w.rockMotion.present[r.id] ? w.rockMotion.poseVY[r.id] : undefined) : r.poseVY;
}
export function poseZ(w, r) {
    return nativeRock(w, r) ? (w.rockMotion.present[r.id] ? w.rockMotion.poseVZ[r.id] : undefined) : r.poseVZ;
}
export function setPoseMotion(w, r, x, y, z) {
    if (nativeRock(w, r)) w.rockMotion.setPose(r.id, x, y, z);
    else {
        r.poseVX = x;
        r.poseVY = y;
        r.poseVZ = z;
    }
}

export function setLinearMotion(w, r, x, y, z) {
    if (nativeRock(w, r)) w.rockMotion.setLinear(r.id, x, y, z);
    else {
        r.vx = x;
        r.vy = y;
        r.vz = z;
    }
}

export function actualPieceSize(w, r) {
    return nativeRock(w, r) ? w.rockMotion.pieceSize[r.id] : r.pieceSize;
}
export function setPieceSize(w, r, size) {
    if (nativeRock(w, r)) w.rockMotion.pieceSize[r.id] = size;
    else r.pieceSize = size;
}

// Explicit detached geometry snapshot at an existing read/transaction boundary.
// The live rock record carries metadata only; no persistent position mirror.
export function rockX(w, r) {
    return nativeRock(w, r) ? w.rockMotion.x[r.id] : r.x;
}
export function rockY(w, r) {
    return nativeRock(w, r) ? w.rockMotion.y[r.id] : r.y;
}
export function rockZ(w, r) {
    return nativeRock(w, r) ? w.rockMotion.z[r.id] : r.z;
}
export function rockPoint(w, r, out = {}) {
    out.x = rockX(w, r);
    out.y = rockY(w, r);
    out.z = rockZ(w, r);
    return out;
}
export function setRockPoint(w, r, x, y, z) {
    if (nativeRock(w, r)) w.rockMotion.setPosition(r.id, x, y, z);
    else {
        r.x = x;
        r.y = y;
        r.z = z;
    }
}
export function assignRockPose(w, r, source) {
    if (!nativeRock(w, r)) return Object.assign(r, source);
    const m = w.rockMotion,
        id = r.id;
    for (const k of Object.keys(source)) {
        if (k === 'x' || k === 'y' || k === 'z') m[k][id] = source[k];
        else if (k === 'offset') setRockOffset(w, r, source[k]);
        else if (
            k === 'owner' ||
            k === 'slot' ||
            k === 'claim' ||
            k === 'k' ||
            k === 'special' ||
            k === 'spent' ||
            k === 'limb' ||
            k === 'segment' ||
            k === 'parent' ||
            k === 'region' ||
            k === 'planted' ||
            k === 'shot' ||
            k === 'grace' ||
            k === 'from' ||
            k === 'spentBy' ||
            k === 'spentSlot' ||
            k === 'spentSize' ||
            k === 'spentForm' ||
            k === 'spentLimb' ||
            k === 'spentRegion' ||
            k === 'spentAt' ||
            k === 'shedSize' ||
            k === 'shedRegion'
        )
            writeNativeRockMeta(m, id, k, source[k]);
        else r[k] = source[k];
    }
    return r;
}
export function rockGeometry(w, r) {
    if (!nativeRock(w, r)) return { ...r, ...rockPoint(w, r) };
    return {
        ...r,
        ...rockPoint(w, r),
        ...(w.rockMotion.offsetState[r.id] ? { offset: rockOffset(w, r) } : {}),
        owner: rockOwner(w, r),
        slot: rockSlot(w, r),
        claim: rockClaim(w, r),
        k: rockKind(w, r),
        special: rockSpecial(w, r),
        spent: rockSpent(w, r),
        limb: rockLimb(w, r),
        segment: rockSegment(w, r),
        parent: rockParent(w, r),
        region: rockRegion(w, r),
        planted: rockPlanted(w, r),
        spentBy: w.rockMotion.spentBy[r.id],
        spentSlot: w.rockMotion.spentSlot[r.id],
        spentSize: w.rockMotion.spentSize[r.id],
        spentForm: w.rockMotion.spentForm[r.id],
        spentLimb: w.rockMotion.spentLimb[r.id],
        spentRegion: w.rockMotion.spentRegion[r.id],
        ...(w.rockMotion.spentAtPresent[r.id] ? { spentAt: w.rockMotion.spentAt[r.id] } : {}),
        ...(w.rockMotion.shedSizePresent[r.id] ? { shedSize: w.rockMotion.shedSize[r.id] } : {}),
        ...(w.rockMotion.shedRegionPresent[r.id] ? { shedRegion: w.rockMotion.shedRegion[r.id] } : {}),
        shot: rockShot(w, r),
        grace: rockGrace(w, r),
        from: rockFrom(w, r),
    };
}

export function rockOwner(w, r) {
    return nativeRock(w, r) ? w.rockMotion.owner[r.id] : r?.owner;
}
export function rockSlot(w, r) {
    return nativeRock(w, r) ? w.rockMotion.slot[r.id] : r?.slot;
}
export function rockClaim(w, r) {
    return nativeRock(w, r) ? w.rockMotion.claim[r.id] : r?.claim;
}
export function rockKind(w, r) {
    return nativeRock(w, r) ? w.rockMotion.k[r.id] : r?.k;
}
export function rockSpecial(w, r) {
    return nativeRock(w, r) ? !!w.rockMotion.special[r.id] : r?.special;
}
export function rockSpent(w, r) {
    return nativeRock(w, r) ? !!w.rockMotion.spent[r.id] : r?.spent;
}
function writeNativeRockMeta(m, id, k, v) {
    if (writeNativeSpentMeta(m, id, k, v)) return;
    if (k === 'shot' || k === 'grace') {
        if (!Number.isFinite(v) || v < 0) throw RangeError('native rock finite timer');
        m[k][id] = v;
        return;
    }
    if (k === 'special' || k === 'spent') {
        if (typeof v !== 'boolean') throw TypeError('native rock boolean');
        m[k][id] = +v;
        return;
    }
    if (
        !Number.isInteger(v) ||
        v < (k === 'segment' ? -2 : -1) ||
        v > 2147483647 ||
        (k === 'planted' && v !== 0 && v !== 1) ||
        (k === 'k' && (v < 0 || v > 4))
    )
        throw RangeError('native rock integer');
    m[k][id] = v;
}
export function setRockOwner(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'owner', v);
    else r.owner = v;
}
export function setRockSlot(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'slot', v);
    else r.slot = v;
}
export function setRockClaim(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'claim', v);
    else r.claim = v;
}
export function setRockKind(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'k', v);
    else r.k = v;
}
export function setRockSpecial(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'special', v);
    else r.special = v;
}
export function setRockSpent(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'spent', v);
    else r.spent = v;
}

export function rockLimb(w, r) {
    return nativeRock(w, r) ? w.rockMotion.limb[r.id] : r?.limb;
}
export function setRockLimb(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'limb', v);
    else r.limb = v;
}

export function rockSegment(w, r) {
    return nativeRock(w, r) ? w.rockMotion.segment[r.id] : r?.segment;
}
export function setRockSegment(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'segment', v);
    else r.segment = v;
}

export function rockParent(w, r) {
    return nativeRock(w, r) ? w.rockMotion.parent[r.id] : r?.parent;
}
export function setRockParent(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'parent', v);
    else r.parent = v;
}

export function rockRegion(w, r) {
    return nativeRock(w, r) ? w.rockMotion.region[r.id] : r?.region;
}
export function setRockRegion(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'region', v);
    else r.region = v;
}

export function rockPlanted(w, r) {
    return nativeRock(w, r) ? w.rockMotion.planted[r.id] : r?.planted;
}
export function setRockPlanted(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'planted', v);
    else r.planted = v;
}

export function rockShot(w, r) {
    return nativeRock(w, r) ? w.rockMotion.shot[r.id] : r?.shot;
}
export function setRockShot(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'shot', v);
    else r.shot = v;
}

export function rockGrace(w, r) {
    return nativeRock(w, r) ? w.rockMotion.grace[r.id] : r?.grace;
}
export function setRockGrace(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'grace', v);
    else r.grace = v;
}

export function rockFrom(w, r) {
    return nativeRock(w, r) ? w.rockMotion.from[r.id] : r?.from;
}
export function setRockFrom(w, r, v) {
    if (nativeRock(w, r)) writeNativeRockMeta(w.rockMotion, r.id, 'from', v);
    else r.from = v;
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
    if (!nativeRock(w, r)) return r?.offset ? Math.hypot(r.offset.x, r.offset.y, r.offset.z) : 0;
    const m = w.rockMotion,
        id = r.id;
    return m.offsetState[id] === 2 ? Math.hypot(m.offsetX[id], m.offsetY[id], m.offsetZ[id]) : 0;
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
    m.offsetState[id] = 0;
    m.offsetX[id] = m.offsetY[id] = m.offsetZ[id] = NaN;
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
