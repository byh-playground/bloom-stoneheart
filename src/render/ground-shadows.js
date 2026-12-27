import { inFault } from '../fault-site.js';
import { bipedContactShadow } from '../biped-contact-shadow.js';
function actorShadows(f, fx, S, vis, zoom) {
    for (const a of f.actors) {
        if (!a.life) continue;
        const [x, y] = S(a.x, a.y, a.groundZ || 0);
        if (a.form !== 3 && vis(x, y, 130))
            fx.shadows.addActor({
                x,
                y,
                height: Math.max(0, a.z - (a.groundZ || 0)) * zoom,
                radius: (9 + Math.sqrt(a.mass) * 3.4) * zoom,
            });
    }
}
function mineralShadows(f, fx, S, vis, zoom) {
    // Elevated mineral columns use the shared GameKit height-aware soft shadow,
    // not a new per-object renderer. This is presentation only.
    if (f.phase === 1)
        for (const v of f.veins) {
            if (!v.state || v.height <= v.size * 1.8) continue;
            const [x, y] = S(v.x, v.y);
            if (vis(x, y, 180))
                fx.shadows.addActor({
                    x,
                    y,
                    height: v.height * zoom,
                    radius: v.size * zoom,
                });
        }
}
function appendBipedFootShadow(a, r, fx, S, vis, zoom, showFault, sites, floorAt, contactShadowIds) {
    if (r.slot > 1 || r.special || !(r.pieceSize > 0)) return;
    const radius = r.pieceSize * 0.48,
        nearFault =
            showFault &&
            sites.some((site) => inFault(site, r.x, r.y, radius + 4) || inFault(site, a.x, a.y, radius + 4)),
        ground = floorAt(r.x, r.y, r.z - radius + 0.03),
        q = bipedContactShadow(a, r, ground, zoom, nearFault);
    if (!q) return;
    const [x, y] = S(r.x, r.y, ground);
    if (!vis(x, y, 24)) return;
    if (
        fx.shadows.addActor(
            {
                x,
                y,
                height: q.height,
                radius: q.radius,
                squash: q.squash,
                alpha: q.alpha,
                softness: q.softness,
                heightScale: q.heightScale,
                maxGrowth: q.maxGrowth,
                softnessGain: q.softnessGain,
            },
            [0.035, 0.05, 0.035],
        )
    )
        contactShadowIds.add(r.id);
}
function bipedShadows(f, fx, S, vis, zoom, showFault, sites, floorAt, pieces) {
    // Same shared ground-shadow batch, after all original actor/ore entries.
    // If the pre-existing batch cannot accept an instance, retain the old
    // foot shadow rather than removing any existing ground geometry.
    const contactShadowIds = new Set();
    if (f.phase === 1)
        for (const a of f.actors) {
            if (a.form !== 0 || !a.life || a.air || a.roll || a.rollAngle || !a.grounded) continue;
            for (const r of pieces[a.id] ?? []) {
                appendBipedFootShadow(a, r, fx, S, vis, zoom, showFault, sites, floorAt, contactShadowIds);
            }
        }
    return contactShadowIds;
}
export function paintGroundShadows(f, fx, ctx, { S, vis, zoom, showFault, sites, floorAt, pieces }) {
    fx.shadows.begin();
    actorShadows(f, fx, S, vis, zoom);
    mineralShadows(f, fx, S, vis, zoom);
    const contactShadowIds = bipedShadows(f, fx, S, vis, zoom, showFault, sites, floorAt, pieces);
    ctx.flush('terrain');
    fx.drawShadows();
    return contactShadowIds;
}
