// Native owner lists are dense Int32 ID arrays. Capacity grows only as
// needed, no count cap. The active view is the sole inventory authority;
// consumers needing a snapshot intentionally copy to ordinary arrays.
const buffers = new WeakMap(),
    revisions = new WeakMap();
export const ownerTopologyRevision = (a) => revisions.get(a) ?? 0;
const revise = (a) => revisions.set(a, ownerTopologyRevision(a) + 1);
export function initOwnerIds(a) {
    revise(a);
    const v = new Int32Array(0);
    a.ids = v;
    buffers.set(a, v);
}
function capacity(a, length) {
    let b = buffers.get(a),
        ids = a.ids;
    if (!b || b.buffer !== ids.buffer) b = ids;
    if (b.length < length) {
        const q = new Int32Array(Math.max(length, 8, b.length * 2));
        q.set(ids);
        b = q;
    }
    buffers.set(a, b);
    return b;
}
export function appendOwnerId(a, id) {
    revise(a);
    if (!(a.ids instanceof Int32Array)) {
        a.ids.push(id);
        return;
    }
    const length = a.ids.length,
        b = capacity(a, length + 1);
    b[length] = id;
    a.ids = b.subarray(0, length + 1);
}
export function removeOwnerId(a, index) {
    revise(a);
    if (!(a.ids instanceof Int32Array)) {
        a.ids.splice(index, 1);
        return;
    }
    const ids = a.ids,
        n = ids.length,
        b = capacity(a, n);
    b.copyWithin(index, index + 1, n);
    a.ids = b.subarray(0, n - 1);
}
export function moveLastOwnerId(a, index, id) {
    revise(a);
    if (!(a.ids instanceof Int32Array)) {
        a.ids.pop();
        a.ids.splice(index, 0, id);
        return;
    }
    const ids = a.ids,
        n = ids.length,
        b = capacity(a, n);
    b.copyWithin(index + 1, index, n - 1);
    b[index] = id;
    a.ids = b.subarray(0, n);
}
// Preserve original array semantics for heterogeneous geometry maps and
// durable/proposal copies; native hot ID loops/lookup remain typed.
export const idSlice = (ids, ...args) => Array.prototype.slice.call(ids, ...args);
export const idFilter = (ids, fn) => Array.prototype.filter.call(ids, fn);

// Fixed anatomical support slots are real owned IDs, -1 means missing.
export function createSupportIds(count) {
    return new Int32Array(count).fill(-1);
}
export function countSupportIds(ids) {
    let n = 0;
    for (let i = 0; i < ids.length; i++) if (ids[i] >= 0) n++;
    return n;
}
