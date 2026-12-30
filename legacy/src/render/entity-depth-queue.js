import { cameraDepth, overlapGroups, orderCrowdPaint } from '../camera-depth.js';
function actorBounds(a, pieces, S, zoom, pieceSpan) {
    let l = Infinity,
        r = -Infinity,
        t = Infinity,
        b = -Infinity;
    function point(x, y, z, span) {
        const q = S(x, y, z);
        l = Math.min(l, q[0] - span);
        r = Math.max(r, q[0] + span);
        t = Math.min(t, q[1] - span);
        b = Math.max(b, q[1] + span);
    }
    point(a.coreX ?? a.x, a.coreY ?? a.y, a.hz, 13 * (a.coreScale ?? 1) * zoom);
    for (const q of pieces[a.id]) {
        const span = pieceSpan(a, q) * 0.72;
        point(q.x, q.y, q.z, span);
        if (q.jointValid !== false && q.limb >= 0 && Number.isFinite(q.hipX) && Number.isFinite(q.kneeX)) {
            point(q.hipX, q.hipY, q.hipZ, span * 0.6);
            point(q.kneeX, q.kneeY, q.kneeZ, span * 0.6);
        }
    }
    return { l, r, t, b };
}
function collectCrowdBounds(entity, f, pieces, S, vis, zoom, pieceSpan) {
    // Group only visible actors whose real published projected silhouettes
    // can overlap. Unrelated terrain/actors retain their original paint path.
    const crowdBounds = [];
    for (let i = 0; i < entity.length; i++) {
        const e = entity[i],
            a = e.a;
        if (e.kind !== 2 || !f.phase) continue;
        const root = S(a.x, a.y);
        if (!vis(root[0], root[1], 190)) continue;
        crowdBounds.push({ i, ...actorBounds(a, pieces, S, zoom, pieceSpan) });
    }
    return crowdBounds;
}
function hiddenPrequelEntity(f, kind, sceneMs, authoredMs) {
    return !f.phase && ((kind === 2 && sceneMs < authoredMs(41)) || (kind === 1 && sceneMs < authoredMs(50)));
}
function createCrowdPaintQueue(drawDepth) {
    let rows = [];
    function flush() {
        for (const q of orderCrowdPaint(rows)) {
            if (drawDepth) drawDepth(q.depth, q.paint, q.layer, q.kind, q.actor);
            else q.paint();
        }
        rows = [];
    }
    function emitter(crowded, kind, a) {
        let ordinal = 0;
        return (depth, paint, layer = 'surface') => {
            if (crowded || kind === 2) rows.push({ depth, paint, layer, kind, id: a.id, ordinal: ordinal++, actor: a });
            else if (drawDepth) drawDepth(depth, paint, layer, kind, a);
            else paint();
        };
    }
    return { flush, emitter };
}
function visitEntity(kind, a, crowded, f, view, emitter, flush, paintNonActor, queueActor) {
    const { S, vis, sceneMs, authoredMs } = view;
    const emit = emitter(crowded, kind, a);
    if (hiddenPrequelEntity(f, kind, sceneMs, authoredMs)) return;
    const [x, y] = S(a.x, a.y);
    if (!vis(x, y, kind === 0 ? 230 : 190)) return;
    if (kind !== 2) {
        emit(kind === 1 ? cameraDepth(a.y, a.z) : a.y, () => paintNonActor(kind, a, x, y));
        return;
    }
    queueActor(a, x, y, emit);
    if (!crowded) flush();
}
export function paintOrderedEntities(entity, f, view, paintNonActor, queueActor) {
    const { pieces, S, vis, zoom, pieceSpan } = view;
    const crowdBounds = collectCrowdBounds(entity, f, pieces, S, vis, zoom, pieceSpan);
    const groups = overlapGroups(crowdBounds);
    let crowdIndex = 0;
    const { flush, emitter } = createCrowdPaintQueue(view.drawDepth);
    for (let entityIndex = 0; entityIndex < entity.length; entityIndex++) {
        while (groups[crowdIndex] && entityIndex > groups[crowdIndex][1]) {
            flush();
            crowdIndex++;
        }
        const group = groups[crowdIndex],
            crowded = !!(group && entityIndex >= group[0]),
            { kind, a } = entity[entityIndex];
        visitEntity(kind, a, crowded, f, view, emitter, flush, paintNonActor, queueActor);
    }
    flush();
}
