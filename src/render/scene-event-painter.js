import { REFERENCE_TPS } from '../time.js';
import { materialContact, sourceReleaseCue } from '../combat-vfx.js';
import { rebuildContactFx } from '../sacrifice-vfx.js';
import { contactDust } from '../brace-feedback.js';
import { paintMineralEvent } from './mineral-event-painter.js';
const rgb = (r, g, b, a = 1) => [r, g, b, a];
export function paintEvent(
    e,
    age,
    { f, events, sceneMs, S, zoom, ring, ell, stroke, poly, vis, floorAt, sacrificeVfx, ageMs },
) {
    if (e.type === 'impact') {
        materialContact(e, sceneMs, S, zoom, { ring, ell, stroke, poly, vis }, floorAt);
        return;
    }
    if (e.type === 'spaceDenied' || e.type === 'repairDenied') return paintDenied(e, age, { f, S, zoom, ring });
    if (e.type === 'land') paintLandRing(e, age, { f, S, zoom, ring, sacrificeVfx });
    if (e.type === 'shot') return;
    if (e.type === 'chip' || e.type === 'shatter') return paintChip(e, { events, S, vis, ageMs, zoom, stroke });
    if (!['break', 'death', 'land', 'fall'].includes(e.type)) return;
    if (e.type === 'land' && sacrificeVfx.land(f.actors[e.who])) return;
    const [ex, ey] = S(e.hitX ?? e.x, e.hitY ?? e.y, e.hitZ ?? 5);
    if (!vis(ex, ey)) return;
    for (
        let i = 0;
        i <
        (e.type === 'shatter' || e.type === 'chip'
            ? Math.min(15, 5 + Math.max(0, e.what || 0))
            : e.type === 'fall'
              ? 14
              : 5);
        i++
    ) {
        const ang = i * 2.39996 + e.tick * 0.41,
            rad = (4 + age * 1.55) * zoom;
        ell(
            ex + Math.cos(ang) * rad,
            ey + Math.sin(ang) * rad * 0.56 - age * (1 - age / 17) * zoom,
            2.2 * zoom,
            1.35 * zoom,
            rgb(0.9, 0.56, 0.22, (1 - age / 17) * 0.75),
        );
    }
    if (['chip', 'shatter'].includes(e.type) && age < 5) {
        const r = (4 + age * 5 + Math.min(6, (e.what || 0) * 0.4)) * zoom;
        ring(ex, ey, r, [1, 0.82, 0.35], 0.83 * (1 - age / 5));
    }
}
export function paintSceneEvents(view, lastEvent) {
    const { combatVfx, sceneMs, S, zoom, poly, stroke, vis, events, f, phaseAge, deathPresentationMs, fx } = view;
    sourceReleaseCue(combatVfx, sceneMs, S, zoom, { poly, stroke, vis });
    paintRebuildEvents(view);
    for (const e of events) {
        const age =
            phaseAge(e) +
            (f.phase === 2 && e.type === 'death' && e.who === 0 ? (deathPresentationMs * REFERENCE_TPS) / 1000 : 0);
        if (age < 0 || age > 16) continue;
        if (e.tick > lastEvent && e.who === 0 && ['chip', 'shatter'].includes(e.type)) fx.feel.addTrauma(0.18);
        if (e.type === 'mine' || e.type === 'veinBreak') paintMineralEvent(e, age, view);
        else paintEvent(e, age, view);
    }
    paintContactDust(view);
}

function paintDenied(e, age, { f, S, zoom, ring }) {
    if (e.type === 'spaceDenied') {
        if (e.who !== 0 || age > 10) return;
        const r = f.rocks[e.what];
        if (!r || r.owner >= 0 || r.spent || (e.serial != null && r.serial !== e.serial)) return;
        const [rx, ry] = S(r.x, r.y, r.z);
        // An eligible shard stays physically on the ground. A brief
        // cool outward ripple is distinct from orange repair depletion.
        ring(rx, ry, (5 + age * 0.9) * zoom, [0.67, 0.89, 0.86], 0.5 * (1 - age / 11));
        return;
    }
    if (e.type === 'repairDenied') {
        if (e.who !== 0 || age > 10) return;
        const r = f.rocks[e.what];
        if (!r || r.owner >= 0) return;
        const [rx, ry] = S(r.x, r.y, r.z);
        ring(rx, ry, 10 * zoom, [0.97, 0.58, 0.33], 0.6 * (1 - age / 11));
        return;
    }
}

function paintChip(e, { events, S, vis, ageMs, zoom, stroke }) {
    if (e.type === 'chip' || e.type === 'shatter') {
        if (
            events.some(
                (q) =>
                    q.type === 'impact' &&
                    q.tick === e.tick &&
                    q.what === e.who &&
                    (!Number.isFinite(e.rock) || q.rock === e.rock),
            )
        )
            return;
        const [x, y] = S(e.hitX ?? e.x, e.hitY ?? e.y, e.hitZ ?? 0);
        if (vis(x, y) && ageMs(e) < 120) {
            const q = 1 - ageMs(e) / 120;
            for (let j = 0; j < 3; j++) {
                const phi = j * 2.399 + e.tick * 0.17,
                    d = (4 + ageMs(e) * 0.04) * zoom;
                stroke(
                    x + Math.cos(phi) * d * 0.4,
                    y + Math.sin(phi) * d * 0.4,
                    x + Math.cos(phi) * d,
                    y + Math.sin(phi) * d,
                    0.85 * zoom,
                    [0.92, 0.84, 0.68, 0.65 * q],
                );
            }
        }
        return;
    }
}

function paintRebuildEvents({
    events,
    ageMs,
    f,
    sacrificeVfx,
    topology,
    sceneMs,
    S,
    zoom,
    stroke,
    ell,
    vis,
    pieceSpan,
}) {
    for (const e of events) {
        if (e.type !== 'attach' || ageMs(e) < 0 || ageMs(e) > 340) continue;
        const r = f.rocks[e.what],
            a = f.actors[e.who],
            q = sacrificeVfx.seat(e, r);
        if (q && a) {
            const parent = r.parent >= 0 ? topology.parts[a.id].parent(r.parent) : null;
            rebuildContactFx(q, r, a, parent, sceneMs, S, zoom, { stroke, ell, vis }, pieceSpan(a, r));
        }
    }
}
function paintContactDust({ f, contactCues, S, vis, ell, zoom }) {
    for (const a of f.actors) {
        const cue = contactCues.get(a.id);
        if (!cue?.active) continue;
        for (const q of contactDust(a, cue)) {
            const [x, y] = S(q.x, q.y, q.z);
            if (vis(x, y)) ell(x, y, q.size * zoom, q.size * 0.68 * zoom, [0.58, 0.53, 0.42, q.alpha]);
        }
    }
}

function paintLandRing(e, age, { f, S, zoom, ring, sacrificeVfx }) {
    if (e.type === 'land') {
        const a = f.actors[e.who],
            z = a?.coreScale ?? 1,
            [lx, ly] = S(e.x, e.y, 0);
        if (age < 9 && a?.life && !sacrificeVfx.land(a)) {
            const r = (5 + age * 2.3) * z * zoom;
            ring(lx, ly, r, [0.78, 0.69, 0.39], 0.62 * (1 - age / 9));
        }
    }
}
