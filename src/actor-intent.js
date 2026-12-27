import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { countSupportIds } from './owner-id-table.js';
import {
    rockPoint,
    rockX,
    rockY,
    rockOwner,
    rockSpecial,
    rockSpent,
    rockShot,
    rockGrace,
} from './rock-motion-columns.js';
import { TPS, referenceTick, tickDeadline } from './time.js';
import { footSlots } from './rig.js';
import { faultRouteIntent, nativeFaultRouteContext } from './fault-route-ai.js';
import { combatIntent } from './combat-intent.js';
const dRock = (w, r, p) => DetMath.hypot(rockX(w, r) - p.x, rockY(w, r) - p.y);
// Existing authored/player/AI goal choice. Changes only current actor intent;
// actual route, leap and evade mutations remain in the original order.
function selectActorIntent(
    a,
    p,
    out,
    { Valley, attackRange, canAbsorb, canAbsorbRock, canRoll, d, radius, sacrificeValue },
) {
    let mx = 0,
        my = 0,
        routeSpeed = 1,
        routeUsed = false;
    if (this.phase === 0) {
        if (a.id === 1 && referenceTick(this.t) >= 150 && referenceTick(this.t) < 234) {
            const q = this.wedge;
            const len = Math.max(1, dRock(this, q, a));
            if (rockOwner(this, q) !== 1) {
                mx = (this.rockMotion.x[q.id] - a.x) / len;
                my = (this.rockMotion.y[q.id] - a.y) / len;
            }
        } else if (a.id === 1 && referenceTick(this.t) >= 234) {
            mx = 0.85;
            my = a.y > 1127 ? -0.53 : 0;
        }
    } else if (!a.id) {
        mx = this.input.x;
        my = this.input.y;
    } else {
        let goal = null,
            enemy = null,
            near = Infinity;
        const humanNear = d(a, p) < 780;
        if (!humanNear && a.id !== 1 && this.t % (TPS / 10) !== a.id % (TPS / 10)) {
            mx = a.aiX || 0;
            my = a.aiY || 0;
        } else {
            for (const b of this.actors) {
                if (a === b || !b.life || !this.engageIntent(a, b)) continue;
                const dist = d(a, b);
                if (dist < near && dist < 285) {
                    near = dist;
                    enemy = b;
                }
            }
            const home = a.id === 1 ? { x: 1580, y: 1090 } : { x: a.hx, y: a.hy },
                range = a.id === 1 ? 215 : 170;
            let best = Infinity;
            for (const r of this.rocks) {
                if (
                    rockOwner(this, r) >= 0 ||
                    rockSpent(this, r) ||
                    rockShot(this, r) ||
                    !canAbsorbRock(this, a, r) ||
                    this.rockMotion.z[r.id] > 40 ||
                    rockGrace(this, r) > 0
                )
                    continue;
                const z = dRock(this, r, a);
                if (z < best && z < range) {
                    best = z;
                    goal = rockPoint(this, r);
                }
            }
            if (
                (a.footIds
                    ? countSupportIds(a.footIds) >= 2 && this.projectile(a) >= 0
                    : a.ids.length >= Math.max(4, footSlots(a) + 1)) &&
                !a.escapeGoal
            ) {
                for (const v of this.veins) {
                    if (!v.state || !canAbsorb(a, v) || (v.support && a.z > v.height - 8)) continue;
                    const dist = d(a, v) - v.size;
                    if (dist < best && dist < 480 && (!a.territorial || d(v, home) < a.territory)) {
                        best = dist;
                        goal = v;
                    }
                }
            }
            // A threatened light shell can trade all of its armor for a mineral patch behind it.
            if (
                !a.territorial &&
                enemy &&
                near < 105 &&
                a.ids.length >= 2 &&
                a.ids.length <= 8 &&
                enemy.mass > a.mass * 1.9 &&
                !a.leapCd &&
                !a.air &&
                !a.roll &&
                !(a.id === 1 && a.x < 1300)
            ) {
                let safe = null,
                    score = 0;
                const landingCore = {
                    corePower: a.corePower + sacrificeValue(this, a).gain,
                };
                for (const s of this.rocks) {
                    if (
                        rockOwner(this, s) >= 0 ||
                        rockSpent(this, s) ||
                        rockShot(this, s) ||
                        !canAbsorbRock(this, landingCore, s) ||
                        this.rockMotion.z[s.id] > 20
                    )
                        continue;
                    const away = dRock(this, s, enemy) - near,
                        dist = dRock(this, s, a);
                    if (dist < 90 || dist > 246 || away < 65) continue;
                    const res = away - Math.abs(172 - dist) * 0.75;
                    if (res > score) {
                        score = res;
                        safe = rockPoint(this, s);
                    }
                }
                if (safe) {
                    const len = d(a, safe);
                    a.fx = (safe.x - a.x) / len;
                    a.fy = (safe.y - a.y) / len;
                    this.leap(a);
                }
            }
            if (a.escapeGoal) goal = a.escapeGoal;
            else if (a.territorial) {
                if (enemy && a.repair < 1 && a.ids.length <= 5)
                    goal = { x: a.x + (a.x - enemy.x), y: a.y + (a.y - enemy.y) };
                else if (enemy && near < 190 && d(enemy, home) < Math.max(155, a.territory - 1))
                    goal = near < 85 ? { x: a.x + (a.x - enemy.x), y: a.y + (a.y - enemy.y) } : enemy;
                else if (!goal) goal = home;
            } else if (a.id === 1 && a.x < 1300) goal = home;
            else if (enemy && a.ids.length >= 4 && near < 260 && a.repair >= 2) {
                const clear = (x, y) => this.tacticalClear(a, x, y);
                const armed = a.ids.some(
                    (id, i) =>
                        !rockSpecial(this, this.rocks[id]) && (a.footIds ? !a.footIds.includes(id) : i >= footSlots(a)),
                );
                const intent = armed && combatIntent(a, enemy, clear, attackRange(a));
                if (intent) {
                    goal = intent;
                    if (intent.evade && canRoll(a, this)) {
                        const len = Math.max(1, d(a, intent));
                        a.fx = (intent.x - a.x) / len;
                        a.fy = (intent.y - a.y) / len;
                        this.roll(a);
                    }
                }
            }
            const ironLane = this.ironLaneIntent(a, enemy, home);
            if (ironLane) goal = ironLane;
            if (!a.escapeGoal && a.repair < 2 && !a.roll && !a.air) {
                if (!a.chargeGoal || d(a, a.chargeGoal) < 24 || a.chargeUntil < this.t) {
                    let bestScore = -Infinity,
                        safe = null;
                    for (const r of this.rocks) {
                        if (
                            rockOwner(this, r) >= 0 ||
                            rockSpent(this, r) ||
                            rockShot(this, r) ||
                            !canAbsorbRock(this, a, r) ||
                            this.rockMotion.z[r.id] > 20
                        )
                            continue;
                        const dist = dRock(this, r, a);
                        if (dist < 95 || dist > 360 || (a.territorial && dRock(this, r, home) > a.territory - 30))
                            continue;
                        const score = -Math.abs(dist - 155) + (enemy ? Math.min(240, dRock(this, r, enemy)) * 0.55 : 0);
                        if (score > bestScore) {
                            bestScore = score;
                            safe = rockPoint(this, r);
                        }
                    }
                    a.chargeGoal = safe
                        ? { x: safe.x, y: safe.y }
                        : {
                              x: a.x + DetMath.cos(referenceTick(this.t) * 0.031 + a.id) * 130,
                              y: a.y + DetMath.sin(referenceTick(this.t) * 0.031 + a.id) * 130,
                          };
                    a.chargeUntil = tickDeadline(this.t, 70);
                }
                goal = a.chargeGoal;
            } else if (a.repair >= 2) a.chargeGoal = null;
            if (!goal && a.ids.length < 2) {
                let best = Infinity;
                for (const r of this.rocks) {
                    if (
                        rockOwner(this, r) >= 0 ||
                        rockSpent(this, r) ||
                        rockShot(this, r) ||
                        !canAbsorbRock(this, a, r) ||
                        rockSpecial(this, r)
                    )
                        continue;
                    const dist = dRock(this, r, a);
                    if (dist < best) {
                        best = dist;
                        goal = rockPoint(this, r);
                    }
                }
            }
            if (!goal)
                goal = {
                    x: home.x + DetMath.sin(referenceTick(this.t) * 0.007 + a.id) * 88,
                    y: home.y + DetMath.cos(referenceTick(this.t) * 0.006 + a.id) * 65,
                };
            if (a.territorial) {
                const len = d(goal, home),
                    edge = a.territory - 55;
                if (len > edge) {
                    goal = {
                        x: home.x + ((goal.x - home.x) * edge) / len,
                        y: home.y + ((goal.y - home.y) * edge) / len,
                    };
                }
            }
            const allowed = a.territorial ? (p) => d(p, home) <= a.territory - 55 + 0.01 : () => true;
            const route =
                goal.support && a.z < goal.height - 8 && d(a, goal) <= radius(a) + goal.size + 10
                    ? null
                    : faultRouteIntent(
                          this,
                          a,
                          goal,
                          radius(a),
                          allowed,
                          false,
                          this.groundSupportAt === Valley.prototype.groundSupportAt
                              ? nativeFaultRouteContext(allowed, [a.territorial, home.x, home.y, a.territory, a.mass])
                              : null,
                      );
            a.faultRoute = route?.cache ?? null;
            if (route) {
                goal = route;
                routeSpeed = route.speed ?? 1;
                routeUsed = true;
                a.routeKind = route.route;
            } else a.routeKind = null;
            const dist = Math.max(1, d(a, goal));
            mx = (goal.x - a.x) / dist;
            my = (goal.y - a.y) / dist;
            a.aiX = mx;
            a.aiY = my;
        }
    }

    out.mx = mx;
    out.my = my;
    out.routeSpeed = routeSpeed;
    out.routeUsed = routeUsed;
}
// Existing geometric steering corridor; not a motion or collision commit.
function steerClearance(a, out, radius) {
    let { mx, my, routeUsed } = out;
    if (this.phase === 1 && a.id > 0 && (mx || my) && !a.roll && !a.air && !routeUsed) {
        // Sample an actual clearance corridor rather than drive the same steering ray into a rock forever.
        const rr = radius(a),
            probe = rr + 65;
        let pick = null;
        for (const ang of [0, 0.43, -0.43, 0.83, -0.83, 1.3, -1.3, 1.72, -1.72, 2.3, -2.3]) {
            const ca = DetMath.cos(ang),
                sa = DetMath.sin(ang),
                ux = mx * ca - my * sa,
                uy = mx * sa + my * ca,
                px = a.x + ux * probe,
                py = a.y + uy * probe;
            const open = !this.barriers.some(
                (o) =>
                    !o.broken &&
                    (!o.kind || a.mass < o.need) &&
                    DetMath.hypot(px - o.x, py - o.y) < rr + o.r + 4 &&
                    DetMath.hypot(px - o.x, py - o.y) < DetMath.hypot(a.x - o.x, a.y - o.y),
            );
            if (open) {
                pick = [ux, uy];
                break;
            }
        }
        if (pick) [mx, my] = pick;
    }

    out.mx = mx;
    out.my = my;
}
// Normalized desired movement; physical motion/recovery remains in authority tick.
export function resolveActorIntent(a, p, out, api) {
    selectActorIntent.call(this, a, p, out, api);
    steerClearance.call(this, a, out, api.radius);
    let { mx, my } = out;
    if ((mx || my) && !a.roll && !a.rollAngle && !a.air) {
        const m = Math.max(1, DetMath.hypot(mx, my));
        mx /= m;
        my /= m;
        a.fx = mx;
        a.fy = my;
    }

    out.mx = mx;
    out.my = my;
}
