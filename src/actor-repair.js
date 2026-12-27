import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { DT } from './time.js';
import { waterAt } from './water-physics.js';
import { canAttractWorld } from './fault-site.js';
// Actual paid travel recharge uses native Float64 positions and typed
// ownership/material flags, distinct from presentation's recovery hint.
export function advanceActorRepair(a, priorFlags, startedForced, mx, my, run, priorY, deferredWetRepair, api) {
    const { REPAIR, repairMax, coreStage } = api;
    a.repairGain = 0;
    a.repairBlocked = 0;
    if (
        a.repair < repairMax(a) &&
        !startedForced &&
        !priorFlags.air &&
        !priorFlags.roll &&
        !priorFlags.rollAngle &&
        !priorFlags.recover &&
        !priorFlags.hit &&
        (mx || my)
    ) {
        const len = Math.max(0.00001, DetMath.hypot(mx, my)),
            ux = mx / len,
            uy = my / len,
            travel = Math.max(
                0,
                Math.min(
                    run * DT * len,
                    (a.x - a.prevX) * ux + (a.y - priorY) * uy - Math.max(0, (a.recoilX * ux + a.recoilY * uy) * DT),
                ),
            );
        if (travel > 0.015) {
            const near = hasRepairNeighbor.call(this, a, deferredWetRepair, api);
            a.repairGain = Math.min(
                repairMax(a) - a.repair,
                (travel * (1 + coreStage(a) * 0.045)) / (near ? REPAIR.nearTravel : REPAIR.farTravel),
            );
            a.repair += a.repairGain;
        }
    }
}
// Exact original source array early exit and real wet/layer predicates.
function hasRepairNeighbor(a, deferredWetRepair, { REPAIR, dRock, heartPose, canAbsorbMaterial }) {
    const repairHeart = deferredWetRepair ? heartPose(a) : null,
        actorWet = deferredWetRepair && waterAt(this, a.x, a.y, a.z),
        broadReach = REPAIR.near + (repairHeart ? DetMath.hypot(repairHeart.x - a.x, repairHeart.y - a.y) : 0);
    const near = !deferredWetRepair
        ? this.rocks.some(
              (r) =>
                  this.rockMotion.owner[r.id] < 0 &&
                  !this.rockMotion.spent[r.id] &&
                  !this.rockMotion.shot[r.id] &&
                  this.rockMotion.z[r.id] < (a.groundZ || 0) + 20 &&
                  dRock(this, r, a) < REPAIR.near &&
                  canAbsorbMaterial(a, this.rockMotion.k[r.id], this.rockMotion.special[r.id]),
          )
        : this.rocks.some((r) => {
              if (
                  this.rockMotion.owner[r.id] >= 0 ||
                  !!this.rockMotion.spent[r.id] ||
                  this.rockMotion.shot[r.id] ||
                  !canAbsorbMaterial(a, this.rockMotion.k[r.id], this.rockMotion.special[r.id])
              )
                  return false;
              const xy = dRock(this, r, a);
              if (xy >= broadReach) return false;
              if (
                  deferredWetRepair &&
                  (actorWet || waterAt(this, this.rockMotion.x[r.id], this.rockMotion.y[r.id], this.rockMotion.z[r.id]))
              ) {
                  // Same existing proximity radius, actual 3D core location and
                  // reachable floor-layer. A deep distant mineral cannot double
                  // the travel recharge merely because its XY projection is near.
                  return (
                      DetMath.hypot(
                          this.rockMotion.x[r.id] - repairHeart.x,
                          this.rockMotion.y[r.id] - repairHeart.y,
                          this.rockMotion.z[r.id] - repairHeart.z,
                      ) < REPAIR.near &&
                      canAttractWorld(
                          this,
                          a,
                          r,
                          this.groundSupportAt(
                              this.rockMotion.x[r.id],
                              this.rockMotion.y[r.id],
                              this.rockMotion.z[r.id],
                          ).z,
                      )
                  );
              }
              return xy < REPAIR.near && this.rockMotion.z[r.id] < (a.groundZ || 0) + 20;
          });
    return near;
}
