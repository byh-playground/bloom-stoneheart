/** Select a real nearby aperture, not a scripted marker.  Tall paired solids
 * that present a walkable gap are included only in the approach view. */
export function nearbyAperture(frame, player) {
    const local = frame.veins.filter(
        (v) => v.state && v.height > v.size * 1.8 && Math.hypot(v.x - player.x, v.y - player.y) < 190,
    );
    let best = null,
        nearest = Infinity;
    for (let i = 0; i < local.length; i++)
        for (let j = i + 1; j < local.length; j++) {
            const a = local[i],
                b = local[j],
                gap = Math.hypot(a.x - b.x, a.y - b.y) - a.size - b.size;
            if (gap < 15 || gap > 60) continue;
            const x = (a.x + b.x) / 2 - player.x,
                y = (a.y + b.y) / 2 - player.y,
                d = Math.hypot(x, y);
            const vx = player.vx ?? player.fx ?? 0,
                vy = player.vy ?? player.fy ?? 0;
            if (d > 150 || (d > 65 && x * vx + y * vy <= 0)) continue;
            if (d < nearest) {
                nearest = d;
                best = [a, b];
            }
        }
    return best;
}
/** Portrait combat/approach composition from presentation snapshots, never simulation state. */
export function combatCamera(frame, player, view, previous = -1,playerParts=frame.rocks) {
    const { w, h, zoom, py, cx, cy } = view;
    if (frame.phase !== 1 || !player.life || player.air || w >= h) return null;
    const range = 260,
        dist = (a) => Math.hypot(a.x - player.x, a.y - player.y);
    let rival = null,
        score = Infinity;
    const nearby = [];
    for (const a of frame.actors) {
        if (a.id === player.id || !a.life || dist(a) > range || (!a.n && a.id !== player.aim)) continue;
        const aimed = a.target === player.id && a.wind > 0,
            preparing = a.aim === player.id || aimed,
            outgoing = player.aim === a.id || player.target === a.id;
        if (!preparing && !outgoing && dist(a) > 185) continue;
        const s = dist(a) - (aimed ? 180 : preparing ? 92 : outgoing ? 38 : 0) - (a.id === previous ? 24 : 0);
        nearby.push({ a, preparing, score: s });
        if (s < score) {
            rival = a;
            score = s;
        }
    }
    const aperture = nearbyAperture(frame, player);
    if (!rival && !aperture) return null;
    const sx = player.coreX ?? player.x,
        sy = (player.coreY ?? player.y) * py - player.hz;
    const points = [
        { x: sx, y: sy, r: 12 },
        { x: player.x, y: player.y * py, r: 12 },
    ];
    for (const r of playerParts)
        if (r.owner === player.id) {
            const size = Math.min(27, Math.max(5, (r.pieceSize || 14) * 0.55));
            points.push({ x: r.x, y: r.y * py - r.z, r: size });
        }
    // Include the actual attack-ready challenger before wind starts. A second
    // challenger is admitted only if there is room at a legible zoom.
    const rivalPoints = (a) => [
        { x: a.x, y: a.y * py, r: Math.min(38, 12 + Math.sqrt(Math.max(0, a.mass)) * 3.4) },
        { x: a.coreX ?? a.x, y: (a.coreY ?? a.y) * py - a.hz, r: 15 },
    ];
    if (rival) points.push(...rivalPoints(rival));
    const dx = (rival?.x ?? player.x) - player.x,
        dy = (rival?.y ?? player.y) - player.y,
        len = dx * dx + dy * dy || 1;
    let cover = null,
        coverScore = Infinity;
    for (const v of rival ? frame.veins : []) {
        if (!v.state) continue;
        const u = ((v.x - player.x) * dx + (v.y - player.y) * dy) / len;
        if (u < 0.05 || u > 0.95) continue;
        const d = Math.hypot(v.x - player.x - u * dx, v.y - player.y - u * dy);
        if (d > v.size + 32) continue;
        if (d < coverScore) {
            cover = v;
            coverScore = d;
        }
    }
    if (cover) {
        points.push({ x: cover.x, y: cover.y * py, r: cover.size });
        points.push({ x: cover.x, y: cover.y * py - (cover.height ?? cover.size * 1.35), r: cover.size });
    }
    const pad = 26,
        top = 125,
        bottom = h - 155,
        usable = bottom - top;
    if (usable < 80) return null;
    const bounds = (ps) => {
        const l = Math.min(...ps.map((p) => p.x - p.r)),
            r = Math.max(...ps.map((p) => p.x + p.r)),
            t = Math.min(...ps.map((p) => p.y - p.r)),
            b = Math.max(...ps.map((p) => p.y + p.r));
        return { l, r, t, b, fit: Math.min((w - 2 * pad) / Math.max(1, r - l), usable / Math.max(1, b - t)) };
    };
    const floor = Math.min(zoom, Math.max(0.69, w / 560));
    const gapPoints =
        aperture?.flatMap((v) => [
            { x: v.x, y: v.y * py, r: v.size * 1.1 },
            { x: v.x, y: v.y * py - v.height, r: v.size * 1.1 },
        ]) ?? [];
    const passageIds = aperture && bounds([...points, ...gapPoints]).fit >= floor ? aperture.map((v) => v.id) : [];
    if (passageIds.length) points.push(...gapPoints);
    if (!rival && !passageIds.length) return null;
    // When the available iron strike has a real far-side ore opportunity, fit
    // the mineral only if it fits at readable zoom. Never snap or trade the
    // player's silhouette for a distant hint, and keep cover semantics intact.
    let ironWall = rival?.id === player.ironVictim ? frame.veins.find(v=>v.state && v.id===player.ironWall) : null;
    // Compose the possible surface before commitment, not just during the short
    // cue. This uses normal scene geometry and never places a misleading glint.
    if (!ironWall && rival && playerParts.some(r=>r.owner===player.id && r.k===1 && !r.special)) {
        const length=Math.sqrt(len);
        let best=Infinity;
        for (const v of frame.veins) {
            if (!v.state || v.height<72 || length<1) continue;
            const ahead=((v.x-rival.x)*dx+(v.y-rival.y)*dy)/length;
            const side=Math.abs((v.x-rival.x)*dy-(v.y-rival.y)*dx)/length;
            const gap=Math.hypot(v.x-rival.x,v.y-rival.y)-v.size;
            if (ahead<0 || gap>85 || side>v.size+26 || gap+side>best) continue;
            best=gap+side; ironWall=v;
        }
    }
    if (ironWall) {
        const pp = [{x:ironWall.x,y:ironWall.y*py,r:ironWall.size},{x:ironWall.x,y:ironWall.y*py-ironWall.height,r:ironWall.size}];
        if (bounds([...points,...pp]).fit>=floor) points.push(...pp);
    }
    const extra = nearby.filter((q) => q.a !== rival && q.preparing).sort((a, b) => a.score - b.score)[0];
    if (extra) {
        const supplemental = rivalPoints(extra.a);
        if (bounds([...points, ...supplemental]).fit >= floor) points.push(...supplemental);
    }
    const { l, r, t, b, fit } = bounds(points);
    // If a giant or distant opponent cannot fit, prioritize player size; the existing
    // direction-of-attack glyph remains the fallback rather than shrinking to a dot.
    if (fit < floor)
        return { cx, cy, zoom, threatId: rival?.id ?? -1, coverId: cover?.id ?? -1, passageIds: [], fit: false };
    const z = Math.min(zoom, fit),
        mx = (l + r) * 0.5,
        my = (t + b) * 0.5;
    // The renderer's projection places camera centre at h*.47. Use the usable
    // interaction band's centre so HUD/touch controls do not occlude the participants.
    const pyCenter = my + (h * 0.47 - (top + bottom) * 0.5) / z;
    return {
        cx: mx,
        cy: pyCenter,
        zoom: z,
        threatId: rival?.id ?? -1,
        coverId: cover?.id ?? -1,
        passageIds,
        fit: true,
    };
}
