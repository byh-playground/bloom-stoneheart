import { inFault, FAULT_SITE } from '../fault-site.js';
import { FaultDepthProjection } from './fault-deck-depth.js';
import { bipedContactShadow } from '../biped-contact-shadow.js';
class GroundShadowSubmission {
    constructor(f, fx, depth, zoom) {
        this.f = f;
        this.fx = fx;
        this.depth = depth;
        this.zoom = zoom;
        this.count = 0;
    }
    begin() {
        if (this.depth?.active) {
            this.fx.depthShadows.begin();
            this.fx.receiverShadows.begin();
        } else this.fx.shadows.begin();
    }
    add(pose, color, x, y, z) {
        if (!this.depth?.active) return this.fx.shadows.addActor(pose, color);
        if (this.count >= this.fx.shadows.capacity) return false;
        const SUPPORT = this.depth.support(this.f.veins, x, y, z + 0.015);
        const RECEIVER = this.depth.receiver(SUPPORT);
        let accepted;
        if (SUPPORT.kind === 'slab' && Math.abs(SUPPORT.z - z) < 0.03) {
            // An offscreen actual support cannot receive visible ink; suppress the legacy fake foot fallback.
            accepted = RECEIVER ? this.fx.receiverShadows.addActor(pose, color, null, RECEIVER) : true;
        } else
            accepted = this.fx.depthShadows.addActor(
                pose,
                color,
                FaultDepthProjection.supportPlane({ ...SUPPORT, z }, y, this.zoom, FAULT_SITE),
            );
        if (accepted) this.count++;
        return accepted;
    }
    draw() {
        this.fx.drawShadows(!!this.depth?.active);
    }
}
function actorShadows(f, submission, S, vis, zoom) {
    for (const a of f.actors) {
        if (!a.life) continue;
        const [x, y] = S(a.x, a.y, a.groundZ || 0);
        if (a.form !== 3 && vis(x, y, 130))
            submission.add(
                {
                    x,
                    y,
                    height: Math.max(0, a.z - (a.groundZ || 0)) * zoom,
                    radius: (9 + Math.sqrt(a.mass) * 3.4) * zoom,
                },
                null,
                a.x,
                a.y,
                a.groundZ || 0,
            );
    }
}
function mineralShadows(f, submission, S, vis, zoom) {
    // Elevated mineral columns use the shared GameKit height-aware soft shadow,
    // not a new per-object renderer. This is presentation only.
    if (f.phase === 1)
        for (const v of f.veins) {
            if (!v.state || v.height <= v.size * 1.8) continue;
            const BASE = Number.isFinite(v.base) ? v.base : 0;
            const [x, y] = S(v.x, v.y, BASE);
            if (vis(x, y, 180))
                submission.add(
                    {
                        x,
                        y,
                        height: (v.height - BASE) * zoom,
                        radius: v.size * zoom,
                    },
                    null,
                    v.x,
                    v.y,
                    BASE,
                );
        }
}
function appendBipedFootShadow(a, r, submission, S, vis, zoom, showFault, sites, floorAt, contactShadowIds) {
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
        submission.add(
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
            r.x,
            r.y,
            ground,
        )
    )
        contactShadowIds.add(r.id);
}
function bipedShadows(f, submission, S, vis, zoom, showFault, sites, floorAt, pieces) {
    // Same shared ground-shadow batch, after all original actor/ore entries.
    // If the pre-existing batch cannot accept an instance, retain the old
    // foot shadow rather than removing any existing ground geometry.
    const contactShadowIds = new Set();
    if (f.phase === 1)
        for (const a of f.actors) {
            if (a.form !== 0 || !a.life || a.air || a.roll || a.rollAngle || !a.grounded) continue;
            for (const r of pieces[a.id] ?? []) {
                appendBipedFootShadow(a, r, submission, S, vis, zoom, showFault, sites, floorAt, contactShadowIds);
            }
        }
    return contactShadowIds;
}
export function paintGroundShadows(f, fx, ctx, { S, vis, zoom, showFault, sites, floorAt, pieces, faultDepth }) {
    const submission = new GroundShadowSubmission(f, fx, faultDepth, zoom);
    submission.begin();
    actorShadows(f, submission, S, vis, zoom);
    mineralShadows(f, submission, S, vis, zoom);
    const contactShadowIds = bipedShadows(f, submission, S, vis, zoom, showFault, sites, floorAt, pieces);
    ctx.flush('terrain');
    submission.draw();
    return contactShadowIds;
}
