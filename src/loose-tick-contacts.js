import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { rockPoint, assignRockPose, setRockOffset, setRockOffsetXYZ } from './rock-motion-columns.js';
import { ARTICULATED_RECEIVER_ARRIVAL, articulatedGrowthZone } from './gallery-articulation.js';
import { coreRadius, clamp } from './world-display-shared.js';
import { idFilter, idSlice, moveLastOwnerId } from './owner-id-table.js';
import { receiverIdentity } from './magnetic-arrival.js';
import { rememberMagneticFailure } from './magnetic-reservation.js';
import { stoneRegion } from './rig.js';
import { supportedByWater } from './water-physics.js';
import { usesGalleryShellJoint } from './snake-shell-joint.js';
// One ordered actual time-of-impact transaction for loose acquisition,
// active projectiles, debris and ramming. Same physical event ordering as
// the previous authority tick; every proposal is revalidated at its real hit.
export function resolveLooseTickContacts(
    { motions, receiving },
    { oldActors, oldCenters, oldGalleryPoses, oldParts, tickPoses },
    api,
) {
    const { actorWaterState, arcTOI, canRepair, contactRadius, d, heartPose, partSize, radius, socket } = api;
    const lerp = (u, v, t) => ({
            x: u.x + (v.x - u.x) * t,
            y: u.y + (v.y - u.y) * t,
            z: u.z + (v.z - u.z) * t,
        }),
        newPart = tickPoses.attach;
    const makeShape = () => ({
            old: null,
            end: null,
            r: 0,
            h: 0,
            prior: { x: 0, y: 0, z: 0 },
            endPoint: { x: 0, y: 0, z: 0 },
            at: { x: 0, y: 0, z: 0, t: 0 },
        }),
        shapeA = makeShape(),
        shapeB = makeShape();
    const swept = (u, v, q, s, rad, zr, lo) => {
        let rel = arcTOI(lerp(u, v, lo), v, lerp(q, s, lo), s, rad, zr);
        return Number.isFinite(rel) ? lo + (1 - lo) * rel : Infinity;
    };
    const shapeFor = (a, id, lo, out) => {
        if (id < 0) {
            out.old = oldActors[a.id];
            out.end = heartPose(a);
            out.r = coreRadius(a);
            out.h = coreRadius(a);
            return out;
        }
        const q = this.rocks[id];
        if (this.rockMotion.owner[q.id] !== a.id) return null;
        const rad = partSize(a, id, this.rockMotion.slot[q.id]) * 0.48;
        const center = rockPoint(this, q, out.endPoint);
        let old = oldParts.getInto(id, out.prior) || center,
            at = newPart.getInto(id, out.at);
        if (at) {
            if (lo < at.t - 1e-8) return null;
            const n = Math.max(0.0001, 1 - at.t);
            old = out.prior;
            old.x = (at.x - this.rockMotion.x[q.id] * at.t) / n;
            old.y = (at.y - this.rockMotion.y[q.id] * at.t) / n;
            old.z = (at.z - this.rockMotion.z[q.id] * at.t) / n;
        }
        out.old = old;
        out.end = center;
        out.r = rad;
        out.h = rad * 0.95;
        return out;
    };
    let lo = 0;
    const spent = new Set(),
        snakeAttached = new Set();
    const discovery = {
        canRepair,
        contactRadius,
        d,
        motions,
        oldCenters,
        radius,
        receiving,
        shapeA,
        shapeB,
        shapeFor,
        snakeAttached,
        socket,
        spent,
        swept,
    };
    const commitContext = {
        actorWaterState,
        newPart,
        oldGalleryPoses,
        partSize,
        snakeAttached,
        socket,
        heartPose,
        spent,
    };
    for (let iteration = 0; iteration <= motions.length + DetMath.pow(this.actors.length, 2); iteration++) {
        const best = nextOrderedContact.call(this, lo, discovery);
        if (!best) break;
        lo = best.t;
        if (best.m.ram) {
            commitRam.call(this, best, d);
            continue;
        }
        const r = best.m.r,
            hit = lerp(best.m.start, best.m.end, best.t);
        spent.add(r.id);
        if (best.kind === -3 || best.kind === -4) commitIronDebris.call(this, best, r, hit);
        else if (best.kind === 1) commitPaidAttachment.call(this, best, r, hit, commitContext);
        else commitProjectile.call(this, best, r, hit, commitContext);
    }
}

// Finds the next actual ordered contact. Invalidated claims retain their original immediate invalidation.
function nextOrderedContact(
    lo,
    {
        canRepair,
        contactRadius,
        d,
        motions,
        oldCenters,
        radius,
        receiving,
        shapeA,
        shapeB,
        shapeFor,
        snakeAttached,
        socket,
        spent,
        swept,
    },
) {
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
        const { r, start, end, to, wasShot, debris } = m;
        if (spent.has(r.id) || this.rockMotion.owner[r.id] >= 0) continue;
        if (debris && this.validIronDebris(r, debris)) {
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
            if (end.z <= floor && end.z < start.z)
                offer(-4, Math.max(0, (start.z - floor) / (start.z - end.z)), m, null);
        } else if (wasShot && this.rockMotion.shot[r.id]) {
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
            for (const o of this.barriers) {
                if (o.broken || DetMath.hypot(end.x - o.x, end.y - o.y) > o.r + 7 + d(start, end)) continue;
                const h = o.r * (o.kind ? 0.52 : 0.68);
                const c = { x: o.x, y: o.y, z: h / 2 };
                offer(-1, swept(start, end, c, c, o.r + 5, h / 2 + 4, lo), m, null, -1, o);
            }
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
        } else if (
            to &&
            canRepair(to) &&
            this.rockMotion.claim[r.id] === to.id &&
            !(to.form === 3 && snakeAttached.has(to.id))
        ) {
            const prospective = articulatedGrowthZone(this, to, radius),
                s = prospective
                    ? receiving(to, r)
                    : to.form === 3 && !this.rockMotion.special[r.id]
                      ? m.pickup
                      : socket(to, to.ids.length, !!this.rockMotion.special[r.id]);
            if (!s) continue;
            if (
                this.phase === 1 &&
                (m.magnetic?.key !== receiverIdentity(to, s, r, this.rockMotion) ||
                    !Object.is(s.x, m.pickup.x) ||
                    !Object.is(s.y, m.pickup.y) ||
                    !Object.is(s.z, m.pickup.z))
            ) {
                this.rockMotion.claim[r.id] = -1;
                continue;
            }
            const old =
                m.magnetic?.continuous && m.magnetic.key === receiverIdentity(to, s, r, this.rockMotion)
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
    }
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
    }
    return best;
}

function commitRam(best, d) {
    const { a, m, part, t } = best;

    const b = a,
        ram = m.ram,
        dist = Math.max(1, d(ram, b));
    ram.rammed.add(b.id);
    this.hurt(
        b,
        (b.x - ram.x) / dist,
        (b.y - ram.y) / dist,
        Math.min(3.4, 1.15 + (ram.mass / Math.max(24, b.mass)) * 1.05),
        ram.id,
        part,
    );
    const e = this.events.at(-1);
    if (e) {
        e.toi = t;
        e.hitPart = part;
    }
    this.event('ram', b.x, b.y, ram.id, b.id);
    Object.assign(this.events.at(-1), {
        form: ram.form,
        hitPart: part,
        toi: t,
    });
    return;
}

function commitIronDebris(best, r, hit) {
    const { kind, m, t } = best;

    const token = m.debris;
    if (!this.validIronDebris(r, token)) return;
    assignRockPose(this, r, hit);
    // A bounce consumes this shard's witness, not its physical
    // flight. All later contacts remain solid with no ore entitlement.
    const mayFracture = token.witness;
    token.witness = false;
    let nx = 0,
        ny = 0,
        inward = 0;
    if (kind === -3) {
        const c = best.b,
            v = c.v;
        nx = c.nx;
        ny = c.ny;
        inward = -(this.rockMotion.vx[r.id] * nx + this.rockMotion.vy[r.id] * ny);
        // Signed finite cylinder sweep; a side touch is a real rock
        // collision, not an overlapping start or a top graze.
        const sideGap = DetMath.hypot(hit.x - v.x, hit.y - v.y) - v.size - token.radius;
        if (
            mayFracture &&
            t > 1e-5 &&
            inward >= 48 &&
            Math.abs(sideGap) < 0.02 &&
            hit.z >= 0 &&
            hit.z <= v.height &&
            this.spendIronCredit(
                token.credit,
                v,
                Math.min(3, Math.max(1, Math.floor(inward / 48))),
                nx,
                ny,
                'debrisImpact',
                hit.z,
            )
        ) {
            const e = this.events.findLast((e) => e.type === 'mine' && e.what === v.id && e.cause === 'debrisImpact');
            Object.assign(e, {
                victim: token.credit.victim,
                contactPart: r.id,
                contactSerial: r.serial,
                contactGeneration: r.generation,
                sourceRock: token.credit.rock,
                sourceSerial: token.credit.serial,
                sourceGeneration: token.credit.generation,
                impactKey: token.credit.key,
                contactX: e.hitX,
                contactY: e.hitY,
                contactZ: e.hitZ,
                normalX: nx,
                normalY: ny,
                impulse: inward,
                contactGap: sideGap,
                toi: t,
                pieceRadius: token.radius,
                centerX: hit.x,
                centerY: hit.y,
                centerZ: hit.z,
            });
        }
        if (hit.z > v.height) this.rockMotion.vz[r.id] = Math.max(0, -this.rockMotion.vz[r.id] * 0.19);
    } else if (best.b) {
        const o = best.b,
            len = DetMath.hypot(this.rockMotion.x[r.id] - o.x, this.rockMotion.y[r.id] - o.y) || 1;
        nx = (this.rockMotion.x[r.id] - o.x) / len;
        ny = (this.rockMotion.y[r.id] - o.y) / len;
        inward = -(this.rockMotion.vx[r.id] * nx + this.rockMotion.vy[r.id] * ny);
    } else {
        r.debrisImpact = null;
        this.rockMotion.z[r.id] =
            this.groundSupportAt(this.rockMotion.x[r.id], this.rockMotion.y[r.id], this.rockMotion.z[r.id]).z +
            Math.max(3, token.radius * 0.95);
        this.rockMotion.vz[r.id] = Math.max(0, -this.rockMotion.vz[r.id] * 0.19);
        this.rockMotion.vx[r.id] *= 0.79;
        this.rockMotion.vy[r.id] *= 0.79;
    }
    if (inward > 0) {
        this.rockMotion.vx[r.id] += nx * inward * 1.14;
        this.rockMotion.vy[r.id] += ny * inward * 1.14;
    }
    return;
}

function commitPaidAttachment(
    best,
    r,
    hit,
    { actorWaterState, newPart, oldGalleryPoses, partSize, snakeAttached, socket },
) {
    const { a, m, t } = best;

    const beforeIds = a.form === 3 ? idSlice(a.ids) : null;
    const admission =
        this.phase === 1
            ? this.magneticAdmission(a, r, hit, m.pickup, oldGalleryPoses.get(a.id))
            : { dryAppendPlan: null, galleryPlan: null };
    const { dryAppendPlan, galleryPlan } = admission ?? {};
    if (!admission || !this.attach(r, a, false, m.pickup, galleryPlan, hit, dryAppendPlan)) {
        if (!admission) this.noticeSpaceDenied(a, r, hit, m.pickup);
        if (this.phase === 1 && m.magnetic)
            rememberMagneticFailure(r, a.id, m.magnetic.key, m.pickup, 'terminal-rejected', this.rockMotion);
        this.rockMotion.claim[r.id] = -1;
        return;
    }
    if (a.form === 3) {
        snakeAttached.add(a.id);
        if (
            !dryAppendPlan &&
            !m.pickup?.pending &&
            !this.rockMotion.special[r.id] &&
            a.rig &&
            m.pickup &&
            beforeIds.length
        ) {
            const idx = beforeIds.length >= 12 ? beforeIds.length : Math.min(m.pickup.index, beforeIds.length);
            moveLastOwnerId(a, idx, r.id);
            a.relicSlot = a.ids.findIndex((id) => !!this.rockMotion.special[id]);
            for (let j = 0; j < a.ids.length; j++) {
                const q = this.rocks[a.ids[j]];
                this.rockMotion.slot[q.id] = j;
                this.rockMotion.region[q.id] = stoneRegion(a, j, !!this.rockMotion.special[q.id]);
                this.rockMotion.pieceSize[q.id] = partSize(a, q.id, j);
            }
            if (m.pickup.insertion) {
                a.rig.segments = beforeIds.map((id) => {
                    return rockPoint(this, this.rocks[id]);
                });
                a.rig.segments.splice(idx, 0, { ...hit });
                a.rig.validContacts?.splice(idx, 0, false);
                if (a.rig.pointVelocity) a.rig.pointVelocity[r.id] = { x: 0, y: 0, z: 0 };
                a.rig.trail = [{ x: a.x, y: a.y }, ...a.rig.segments.map((p) => ({ x: p.x, y: p.y }))];
            } else if (m.pickup.tail && a.rig.segments.length < 12) {
                a.rig.segments.push({ ...m.pickup.tail });
                a.rig.validContacts ??= [];
                a.rig.validContacts.push(true);
            }
            // Preserve live old serial positions at contact. Their physical collision
            // centers follow one constrained segment of the chain during reflow.
            for (let j = idx + 1; j < a.ids.length; j++) {
                const q = this.rocks[a.ids[j]],
                    dest = socket(a, j, !!this.rockMotion.special[q.id]);
                setRockOffsetXYZ(
                    this,
                    q,
                    this.rockMotion.x[q.id] - dest.x,
                    this.rockMotion.y[q.id] - dest.y,
                    this.rockMotion.z[q.id] - dest.z,
                );
            }
        }
    }
    if (m.pickup?.insertion && !dryAppendPlan) {
        for (const id of beforeIds) setRockOffset(this, this.rocks[id], null);
    }
    if (!galleryPlan && !dryAppendPlan && !m.pickup?.pending) {
        const end = socket(a, this.rockMotion.slot[r.id], !!this.rockMotion.special[r.id]);
        a.snakeReflow = true;
        setRockOffsetXYZ(this, r, hit.x - end.x, hit.y - end.y, hit.z - end.z);
        assignRockPose(this, r, hit);
    }
    // Further contacts in the same ordered timeline must observe the new
    // actual mass and displaced physical geometry, not stale buoyancy from
    // before this paid attachment. Ground contacts are never fabricated.
    let waterSupportAfter = null;
    if (this.water && a.waterborne && !a.grounded) {
        const actualFluid = actorWaterState(this, a);
        a.waterborne = +supportedByWater(actualFluid, a);
        waterSupportAfter = { waterborneAfter: a.waterborne, buoyancyRatioAfter: actualFluid?.ratio ?? 0 };
    }
    newPart.set(r.id, dryAppendPlan?.p ?? hit, t);
    for (let j = this.events.length - 1; j >= 0; j--) {
        const e = this.events[j];
        if (e.type === 'reclaim' && e.what === r.id) {
            e.toi = t;
            continue;
        }
        if (e.type === 'attach' && e.what === r.id) {
            e.toi = t;
            if (dryAppendPlan)
                Object.assign(e, {
                    actualHit: dryAppendPlan.hit,
                    appendCorrection: dryAppendPlan.correction,
                });
            if (waterSupportAfter) Object.assign(e, waterSupportAfter);
        }
        break;
    }
}

function commitProjectile(best, r, hit, { heartPose, spent }) {
    const { a, kind, part, t } = best;

    const len = DetMath.hypot(this.rockMotion.vx[r.id], this.rockMotion.vy[r.id]) || 1,
        dx = this.rockMotion.vx[r.id] / len,
        dy = this.rockMotion.vy[r.id] / len;
    if (kind === -2) {
        const v = best.b;
        // A physical impact can crack even an incompatible mineral; its
        // pieces remain gated for absorption. Existing HP is the only source.
        const pieces = this.fractureVein(
            v,
            this.rockMotion.from[r.id],
            Math.min(4, Math.max(1, Math.ceil(r.power || 1))),
            hit.x - v.x,
            hit.y - v.y,
            'projectile',
            hit.z,
        );
        if (pieces) {
            const e = this.events.findLast((e) => e.type === 'mine' && e.what === v.id && e.cause === 'projectile');
            Object.assign(e, {
                sourceRock: r.id,
                sourceSerial: r.serial,
                sourceGeneration: r.generation,
                toi: t,
            });
        }
    }
    if (a) {
        r.hitActors ??= new Set();
        r.hitActors.add(a.id);
        this.impact(r, a, part, hit, dx, dy, t);
        if (this.rockMotion.k[r.id] === 2 && r.hitActors.size < 2) {
            spent.delete(r.id);
            return;
        }
        if (this.rockMotion.k[r.id] === 3) {
            // Shock runs from the real first contact, is stopped by solid ridges, and never
            // double-hits the primary recipient. Vertical reach excludes high flying cores.
            for (const b of this.actors) {
                if (b === a || b.id === this.rockMotion.from[r.id] || !b.life) continue;
                let chosen = null;
                // The shock reaches actual exposed anatomy, not only a raised head.
                for (const part of [-1, ...b.ids]) {
                    const h = part < 0 ? heartPose(b) : rockPoint(this, this.rocks[part]),
                        ox = h.x - hit.x,
                        oy = h.y - hit.y,
                        dist = DetMath.hypot(ox, oy),
                        dz = h.z - hit.z;
                    if (dist > 82 || Math.abs(dz) > 48) continue;
                    const blocked = this.barriers.some((o) => {
                        if (o.broken || !dist) return false;
                        const u = clamp(((o.x - hit.x) * ox + (o.y - hit.y) * oy) / (dist * dist), 0, 1);
                        return (
                            DetMath.hypot(hit.x + ox * u - o.x, hit.y + oy * u - o.y) < o.r &&
                            hit.z + dz * u < o.r * (o.kind ? 0.52 : 0.68)
                        );
                    });
                    if (!blocked && (!chosen || DetMath.hypot(dist, dz) < chosen.score))
                        chosen = { part, h, score: DetMath.hypot(dist, dz) };
                }
                if (chosen) {
                    const dx = b.x - hit.x,
                        dy = b.y - hit.y,
                        len = DetMath.hypot(dx, dy) || 1;
                    this.impact(r, b, chosen.part, chosen.h, dx / len, dy / len, t, true);
                }
            }
        }
    }
    assignRockPose(this, r, hit);
    this.rockMotion.shot[r.id] = 0;
    this.rockMotion.grace[r.id] = 12;
    r.hitActors = null;
    this.rockMotion.vx[r.id] *= -0.14;
    this.rockMotion.vy[r.id] *= -0.14;
    this.rockMotion.vz[r.id] = 65;
}
