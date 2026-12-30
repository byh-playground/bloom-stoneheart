import { discoverStrikes } from './body-strike.js';
import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint } from './rock-motion-columns.js';
import { ARTICULATED_RECEIVER_ARRIVAL, articulatedGrowthZone } from './gallery-articulation.js';
import { idFilter } from './owner-id-table.js';
import { receiverIdentity } from './magnetic-arrival.js';
import { usesGalleryShellJoint } from './snake-shell-joint.js';
// One min-time accumulator across every actual swept participant; preserve
// discovery order, exact ties, immediate invalidation and the existing TOI.
export function nextOrderedContact(lo, context) {
    const { motions, spent } = context;
    let best = null;
    const offer = (kind, t, m, a, part = -1, b = null) => {
        if (t < lo - 1e-8 || t > 1 || !Number.isFinite(t)) return;
        let h = { kind, t, m, a, part, b, rock: m.r.id, actor: a?.id ?? -1 };
        if (
            !best ||
            t < best.t - 1e-7 ||
            (Math.abs(t - best.t) < 1e-7 &&
                (kind < best.kind ||
                    (kind === best.kind &&
                        (h.rock < best.rock || (h.rock === best.rock && part >= 0 && best.part < 0)))))
        )
            best = h;
    };

    for (const m of motions) {
        const { r, wasShot, debris } = m;
        if (spent.has(r.id) || this.rockMotion.owner[r.id] >= 0) continue;
        if (debris && this.validIronDebris(r, debris)) discoverDebris.call(this, m, lo, context, offer);
        else if (wasShot && this.rockMotion.shot[r.id]) discoverProjectile.call(this, m, lo, context, offer);
        else discoverAttachment.call(this, m, lo, context, offer);
    }
    discoverStrikes(this, lo, context, offer);
    discoverRams.call(this, lo, context, offer);
    return best;
}
function discoverDebris(m, lo, { d, swept }, offer) {
    const { start, end, debris } = m;
    const rad = debris.radius;
    const contact = this.veinPartSweep(start, end, rad);
    if (contact) offer(-3, contact.t, m, null, -1, contact);
    for (const o of this.barriers) {
        if (o.broken || d(start, o) > o.r + rad + d(start, end)) continue;
        const h = o.r * (o.kind ? 0.52 : 0.68),
            c = { x: o.x, y: o.y, z: h / 2 };
        offer(-4, swept(start, end, c, c, o.r + rad, h / 2 + rad * 0.95, lo), m, null, -1, o);
    }
    const floor = this.groundSupportAt(end.x, end.y, Math.max(start.z, end.z)).z + Math.max(3, rad * 0.95);
    if (end.z <= floor && end.z < start.z) offer(-4, Math.max(0, (start.z - floor) / (start.z - end.z)), m, null);
}
function discoverProjectile(m, lo, context, offer) {
    discoverProjectileActors.call(this, m, lo, context, offer);
    discoverProjectileBarriers.call(this, m, lo, context, offer);
    discoverProjectileTerrain.call(this, m, lo, context, offer);
}
function discoverProjectileActors(m, lo, { d, contactRadius, shapeFor, shapeA, swept }, offer) {
    const { r, start, end } = m;
    for (const a of this.actors) {
        if (
            !a.life ||
            a.id === this.rockMotion.from[r.id] ||
            r.hitActors?.has(a.id) ||
            d(rockPoint(this, r), a) > contactRadius(a) * 3 + 50 + d(start, end)
        )
            continue;
        for (const part of [-1, ...a.ids]) {
            const sh = shapeFor(a, part, lo, shapeA);
            if (!sh) continue;
            offer(0, swept(start, end, sh.old, sh.end, sh.r + 5, sh.h + 4, lo), m, a, part);
        }
    }
}
function discoverProjectileBarriers(m, lo, { d, swept }, offer) {
    const { start, end } = m;
    for (const o of this.barriers) {
        if (o.broken || DetMath.hypot(end.x - o.x, end.y - o.y) > o.r + 7 + d(start, end)) continue;
        const h = o.r * (o.kind ? 0.52 : 0.68);
        const c = { x: o.x, y: o.y, z: h / 2 };
        offer(-1, swept(start, end, c, c, o.r + 5, h / 2 + 4, lo), m, null, -1, o);
    }
}
function discoverProjectileTerrain(m, lo, { d, swept }, offer) {
    const { start, end } = m;
    if (this.phase === 1)
        for (const v of this.veins) {
            if (!v.state || d(end, v) > v.size + 6 + d(start, end)) continue;
            // The rendered mineral mound's solid footprint and height.
            const base = v.support ? v.base : 0,
                height = v.height - base;
            const c = { x: v.x, y: v.y, z: base + height / 2 };
            offer(-2, swept(start, end, c, c, v.size + 5, height / 2 + 4, lo), m, null, -1, v);
        }
    const ground = this.groundSupportAt(end.x, end.y, Math.max(start.z, end.z)).z + 3;
    if (end.z <= ground && start.z > ground) offer(-1, (start.z - ground) / (start.z - end.z), m, null);
}
function discoverAttachment(m, lo, context, offer) {
    const { canReceiveStone, snakeAttached, coordinator } = context,
        { to, r } = m;
    if (
        !to ||
        !canReceiveStone(to) ||
        this.rockMotion.claim[r.id] !== to.id ||
        (to.form === 3 && snakeAttached.has(to.id))
    )
        return;
    const future = m.magnetic?.future;
    if (future) {
        const status = coordinator.contactStatus(m);
        if (status === 'waiting' || status === 'progress') return;
        if (status !== 'ready') {
            coordinator.invalidateContact(m);
            return;
        }
    }

    const s = currentReceivingSurface.call(this, m, context, future);
    if (!s) return;
    offerReceivingContact.call(this, m, lo, context, offer, s, future);
}
function currentReceivingSurface(m, { radius, receiving, socket }, future) {
    const { to, r } = m;
    const prospective = articulatedGrowthZone(this, to, radius),
        s = prospective
            ? receiving(to, r)
            : to.form === 3 && !this.rockMotion.special[r.id]
              ? m.pickup
              : socket(to, to.ids.length, !!this.rockMotion.special[r.id]);
    if (!s) return null;
    if (
        this.phase === 1 &&
        ((!future && m.magnetic?.key !== receiverIdentity(to, s, r, this.rockMotion)) ||
            !Object.is(s.x, m.pickup.x) ||
            !Object.is(s.y, m.pickup.y) ||
            !Object.is(s.z, m.pickup.z))
    ) {
        this.rockMotion.claim[r.id] = -1;
        return null;
    }

    return s;
}
function offerReceivingContact(m, lo, { oldCenters, swept }, offer, s, future) {
    const { start, end, to, r } = m;
    const old = future
        ? s
        : m.magnetic?.continuous && m.magnetic.key === receiverIdentity(to, s, r, this.rockMotion)
          ? m.magnetic.previous
          : {
                x: s.x + oldCenters[to.id].x - to.x,
                y: s.y + oldCenters[to.id].y - to.y,
                z: s.z,
            };
    offer(
        1,
        s.articulatedReceiver || s.insertion || (s.wrap && usesGalleryShellJoint(this, to))
            ? swept(start, end, s, s, ARTICULATED_RECEIVER_ARRIVAL, ARTICULATED_RECEIVER_ARRIVAL, lo)
            : swept(start, end, old, s, 6, 6, lo),
        m,
        to,
    );
}
function discoverRams(lo, context, offer) {
    const { d, contactRadius } = context;
    // Ramming, mineral pickup and shots share the same sorted physical timeline.
    for (const ram of this.actors) {
        if (
            !ram.life ||
            !(ram.roll || (ram.form === 1 && ram.evade && DetMath.hypot(ram.vx, ram.vy) > 200)) ||
            !ram.rammed
        )
            continue;
        for (const b of this.actors) {
            if (
                ram === b ||
                !b.life ||
                ram.rammed.has(b.id) ||
                d(ram, b) > (contactRadius(ram) + contactRadius(b)) * 2.6
            )
                continue;

            discoverRamPair.call(this, ram, b, lo, context, offer);
        }
    }
}
function discoverRamPair(ram, b, lo, { shapeFor, shapeA, shapeB, swept }, offer) {
    const m = { r: { id: -2 - ram.id }, ram };
    for (const mine of ram.form === 1
        ? idFilter(ram.ids, (id) => [2, 3, 8, 9].includes(this.rockMotion.region[id]))
        : [-1, ...ram.ids]) {
        const s = shapeFor(ram, mine, lo, shapeA);
        if (!s) continue;
        for (const id of [-1, ...b.ids]) {
            const q = shapeFor(b, id, lo, shapeB);
            if (!q) continue;
            offer(0, swept(s.old, s.end, q.old, q.end, s.r + q.r, s.h + q.h, lo), m, b, id);
        }
    }
}
