import { scale, plateSize, articulatedPartNominal } from '../world-display-shared.js';
import { braceVisual } from '../brace-feedback.js';
import { headSurfaceHosts } from '../head-look.js';
import { canonicalFaceHost } from '../sculpted-face-look.js';
export function createActorVisualContext(f, pieces, zoom, dt, sceneMs, braceBlend) {
    const formPart = (a, r) => {
        const j = r.slot % 14;
        if (a.form === 3) return r.segment <= 1 ? 'shoulder' : 'chest';
        if (a.form === 1 || a.form === 2) return r.limb >= 0 ? 'boot' : r.slot % 3 === 0 ? 'shoulder' : 'chest';
        return j < 2 ? 'boot' : j === 4 || j === 5 ? 'shoulder' : j === 6 || j === 7 || j >= 12 ? 'arm' : 'chest';
    };
    const pieceSpan = (a, r) =>
        (Number.isFinite(r.pieceSize) && r.pieceSize > 0 ? r.pieceSize : plateSize(r.slot, a.n, a.form || 0)) * zoom;
    // Derive the presentation scale from authoritative published physical
    // stone size, not the instantaneous target count after a chip.
    const visualArtScale = (a) => {
        if (a.form !== 1 && a.form !== 2) return scale(a.n);
        for (const r of pieces[a.id] ?? []) {
            if (r.owner !== a.id || !(r.pieceSize > 0)) continue;
            const nominal = articulatedPartNominal(r.region, r.limb, r.special);
            return r.pieceSize / nominal;
        }
        return scale(a.n);
    };
    const contactCues = new Map();
    for (const a of f.actors) {
        const cue = braceVisual(a, f.tick, braceBlend.get(a.id) ?? 0, dt, sceneMs);
        braceBlend.set(a.id, cue.amount);
        contactCues.set(a.id, cue);
    }
    // Actual per-frame head hosts are selected from real owned physical rows.
    // The visible eye recess travels with its actual rock and obeys depth.
    const headHosts = new Map(f.actors.map((a) => [a.id, headSurfaceHosts(a, pieces[a.id] ?? [])]));
    const sculptedMain = new Map(
        f.actors.map((a) => [a.id, canonicalFaceHost(a, pieces[a.id] ?? [], headHosts.get(a.id))]),
    );

    return { formPart, pieceSpan, visualArtScale, contactCues, headHosts, sculptedMain };
}
