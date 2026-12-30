import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import {
    assignRockPose,
    rockPoint,
    rockSpecial,
    setRockSlot,
    setRockOffset,
    setRockOffsetXYZ,
} from './rock-motion-columns.js';
import { DT, timeRetain, timeTravel } from './time.js';
import { clamp, coreRadius, scale } from './world-display-shared.js';
import { applySnakeLossMetadata, recoverSnakeLoss } from './snake-loss-reflow.js';
import {
    FORM,
    bipedParent,
    legArmorParent,
    snakeSegmentFor,
    snakeWrapRole,
    resolveSnakeWrapAngles,
    rigMetadata,
    stoneRegion,
    actualSnakeSupport,
} from './rig.js';
import { idSlice } from './owner-id-table.js';
import { makeShellEnvironment, resolveShellContact } from './snake-shell-contact.js';
import { galleryArticulationZone, recomputeGalleryPlant } from './gallery-articulation.js';

// Commit the accepted true pose to retained owned stones and actual support
// metadata. This is the single existing reflow/settlement path, not a second
// solver, copy, or presentation correction. Repair/ore events still run next.
export function finalizeOwnedPose(
    a,
    priorY,
    priorZ,
    bodyContact,
    holdWalkingPose,
    galleryPose,
    oldGalleryPose,
    oldWalkingPose,
    { partSize, heartPose, socket, d, radius },
) {
    let unsettledSnake = false;
    const poseContinuous =
        (!a.poseReady && a.snakeReflow) ||
        (a.poseReady && DetMath.hypot(a.prevX - a.poseCenterX, priorY - a.poseCenterY) < 80);
    // The ordinary dry pending solver cannot carry disconnected plates
    // across an inaccessible lower layer. Transfer the real unreachable
    // material to the existing loose-stone lifecycle without changing its
    // position, actual velocity, size, repair, core growth or damage budget.
    this.releaseUnreachableSnakeLoss(a);
    const lossPose = a.snakeLoss
        ? recoverSnakeLoss(this, a, {
              scale,
              partSize,
              heartPose,
              coreRadius,
              socket,
              role: snakeWrapRole,
              actorContact: bodyContact,
          })
        : null;
    if (!lossPose && !holdWalkingPose && !a.rigidChainStep && !a.rig?.holdAuthoredPose && !a.physicalFlat)
        resolveSnakeWrapAngles(this, a, poseContinuous, DetMath.hypot(a.x - a.prevX, a.y - priorY));
    const primaryReflow =
        !lossPose && poseContinuous && !holdWalkingPose && !a.rigidChainStep && !a.unifiedLocal && !a.physicalFlat
            ? this.snakePrimaryReflow(a, { x: a.prevX, y: priorY, z: priorZ })
            : null;
    const flatPhysicalPose = a.physicalFlat ? a.rig?.flatPhysicalPose : null;
    const jointShellPose = a.unifiedLocal ? a.rig?.shellTransaction : null;
    const shellEnv =
        !jointShellPose && poseContinuous && a.unifiedLocal && a.ids.length > 12 && !a.roll && !a.rollAngle && !a.air
            ? makeShellEnvironment(this)
            : null;
    const oldPrimary = shellEnv
        ? idSlice(a.ids, 0, 12).map((id) => {
              const p = this.rocks[id];
              return { x: this.rockMotion.x[p.id], y: this.rockMotion.y[p.id], z: this.rockMotion.z[p.id] };
          })
        : null;
    for (let j = 0; j < a.ids.length; j++) {
        const r = this.rocks[a.ids[j]],
            prior = { x: this.rockMotion.x[r.id], y: this.rockMotion.y[r.id], z: this.rockMotion.z[r.id] },
            priorSize = this.rockMotion.pieceSize[r.id];
        if (lossPose) {
            const q = lossPose.rows.get(r.id);
            if (q) {
                assignRockPose(this, r, q.p);
                this.rockMotion.pieceSize[r.id] = q.size;
            }
            setRockOffset(this, r, null);
            setRockSlot(this, r, j);
            this.rockMotion.region[r.id] = stoneRegion(a, j, rockSpecial(this, r));
            if (lossPose.done) {
                rigMetadata(a, j, r, this.rockMotion);
                this.rockMotion.parent[r.id] = j >= 12 ? snakeSegmentFor(a, j) : j > 0 ? j - 1 : -1;
            } else {
                this.rockMotion.segment[r.id] = -2;
                this.rockMotion.limb[r.id] = -1;
                this.rockMotion.planted[r.id] = 0;
                const e = a.snakeLoss.parts[r.id];
                this.rockMotion.parent[r.id] = e.parent != null ? a.ids.indexOf(e.parent) : -1;
            }
            this.rockMotion.setPose(
                r.id,
                (this.rockMotion.x[r.id] - prior.x) / DT,
                (this.rockMotion.y[r.id] - prior.y) / DT,
                (this.rockMotion.z[r.id] - prior.z) / DT,
            );
            continue;
        }
        assignRockPose(this, r, socket(a, j, rockSpecial(this, r)));
        this.rockMotion.pieceSize[r.id] = partSize(a, r.id, j);
        rigMetadata(a, j, r, this.rockMotion);
        this.rockMotion.region[r.id] = stoneRegion(a, j, rockSpecial(this, r));
        this.rockMotion.parent[r.id] =
            a.form === 3
                ? j >= 12
                    ? snakeSegmentFor(a, j)
                    : j > 0
                      ? j - 1
                      : -1
                : a.form === 1 || a.form === 2
                  ? legArmorParent(a, j)
                  : bipedParent(a, j);
        if (
            this.rockMotion.offsetState[r.id] === 2 &&
            (a.form === 1 || a.form === 2) &&
            this.rockMotion.limb[r.id] >= 0
        )
            setRockOffset(this, r, null);
        if (flatPhysicalPose?.[r.id] && !holdWalkingPose) {
            assignRockPose(this, r, flatPhysicalPose[r.id]);
            setRockOffset(this, r, null);
        } else if (primaryReflow?.[j]) {
            const q = primaryReflow[j];
            setRockOffsetXYZ(
                this,
                r,
                q.x - this.rockMotion.x[r.id],
                q.y - this.rockMotion.y[r.id],
                q.z - this.rockMotion.z[r.id],
            );

            if (
                DetMath.hypot(
                    this.rockMotion.offsetX[r.id],
                    this.rockMotion.offsetY[r.id],
                    this.rockMotion.offsetZ[r.id],
                ) < 0.12
            )
                setRockOffset(this, r, null);
            else unsettledSnake = true;
            assignRockPose(this, r, q);
            if (this.rockMotion.offsetState[r.id] === 2) this.rockMotion.planted[r.id] = 0;
        } else if (this.rockMotion.offsetState[r.id] === 2) {
            this.rockMotion.x[r.id] += this.rockMotion.offsetX[r.id];
            this.rockMotion.y[r.id] += this.rockMotion.offsetY[r.id];
            this.rockMotion.z[r.id] += this.rockMotion.offsetZ[r.id];
            this.rockMotion.offsetX[r.id] *= timeRetain(0.68);
            this.rockMotion.offsetY[r.id] *= timeRetain(0.68);
            this.rockMotion.offsetZ[r.id] *= timeRetain(0.68);
            if (
                DetMath.hypot(
                    this.rockMotion.offsetX[r.id],
                    this.rockMotion.offsetY[r.id],
                    this.rockMotion.offsetZ[r.id],
                ) < 0.12
            )
                setRockOffset(this, r, null);
        }
        // Retained physical stones cannot teleport when a socket changes role,
        // a hit resets gait, or a new mineral changes overall anatomy. Keep
        // true rotation during roll; constrain the reassembly on exit.
        if (flatPhysicalPose?.[r.id] && !holdWalkingPose) {
            assignRockPose(this, r, flatPhysicalPose[r.id]);
            setRockOffset(this, r, null);
        } else if (j >= 12 && jointShellPose?.[r.id] && !holdWalkingPose && !a.rigidChainStep) {
            assignRockPose(this, r, jointShellPose[r.id]);
            setRockOffset(this, r, null);
            this.rockMotion.planted[r.id] = 0;
        } else if (shellEnv && j >= 12 && !holdWalkingPose && !a.rigidChainStep) {
            const parentIndex = snakeSegmentFor(a, j),
                parent = this.rocks[a.ids[parentIndex]],
                oldParent = oldPrimary[parentIndex],
                ideal = socket(a, j, rockSpecial(this, r)),
                span = DetMath.hypot(
                    ideal.x - this.rockMotion.x[parent.id],
                    ideal.y - this.rockMotion.y[parent.id],
                    ideal.z - this.rockMotion.z[parent.id],
                );
            assignRockPose(
                this,
                r,
                resolveShellContact(
                    shellEnv,
                    prior,
                    rockPoint(this, r),
                    rockPoint(this, parent),
                    oldParent,
                    partSize(a, r.id, j) * 0.48,
                    partSize(a, parent.id, parentIndex) * 0.48,
                    span,
                ),
            );
            this.rockMotion.planted[r.id] = 0;
        } else if (!galleryPose && poseContinuous && !a.roll && !a.rollAngle) {
            const dx = this.rockMotion.x[r.id] - prior.x,
                dy = this.rockMotion.y[r.id] - prior.y,
                dz = this.rockMotion.z[r.id] - prior.z,
                dist = DetMath.hypot(dx, dy, dz),
                bodyTravel = DetMath.hypot(a.x - a.prevX, a.y - priorY),
                limit =
                    a.unifiedLocal && a.form === 3 && j < 12
                        ? timeTravel(12)
                        : a.form === 3 && a.snakeReflow
                          ? Math.max(timeTravel(7), bodyTravel + timeTravel(5))
                          : Math.max(timeTravel(16), bodyTravel + timeTravel(9));
            if (dist > limit) {
                const u = limit / dist;
                this.rockMotion.x[r.id] = prior.x + dx * u;
                this.rockMotion.y[r.id] = prior.y + dy * u;
                this.rockMotion.z[r.id] = prior.z + dz * u;
                this.rockMotion.planted[r.id] = 0;
                unsettledSnake = true;
            }
        }
        if (galleryPose?.coords.has(r.id)) {
            assignRockPose(this, r, galleryPose.coords.get(r.id));
            if (galleryPose.held) {
                setRockOffset(this, r, oldGalleryPose.rows.get(r.id)?.offset ?? null);
                if (bodyContact && priorSize > 0) this.rockMotion.pieceSize[r.id] = priorSize;
            } else if (galleryPose.offsets?.has(r.id)) {
                const offset = galleryPose.offsets.get(r.id);
                setRockOffset(this, r, DetMath.hypot(offset.x, offset.y, offset.z) > 0.0001 ? offset : null);
            }
            // rigMetadata's foot origin and committed stone are the same here.
        } else if (holdWalkingPose) {
            assignRockPose(this, r, prior);
            if ((bodyContact || oldWalkingPose?.barrierContact) && priorSize > 0)
                this.rockMotion.pieceSize[r.id] = priorSize;
        } else if (a.rigidChainStep) {
            assignRockPose(this, r, { x: prior.x + a.rigidChainStep.x, y: prior.y + a.rigidChainStep.y, z: prior.z });
            if (a.physicalFlat && bodyContact && priorSize > 0) this.rockMotion.pieceSize[r.id] = priorSize;
        }
        this.rockMotion.setPose(
            r.id,
            (this.rockMotion.x[r.id] - prior.x) / DT,
            (this.rockMotion.y[r.id] - prior.y) / DT,
            (this.rockMotion.z[r.id] - prior.z) / DT,
        );
    }
    if (a.form === FORM.SNAKE && a.rig && !a.snakeLoss && (a.faultMotion || a.rig.heightAware)) {
        // A primary plate may still be migrating after a paid local insertion.
        // Keep the rig solution and the real plate contact labels distinct.
        let contacts = 0;
        for (let j = 0; j < Math.min(12, a.ids.length); j++) {
            const r = this.rocks[a.ids[j]];
            this.rockMotion.planted[r.id] = +(
                !a.air &&
                !a.roll &&
                !a.rollAngle &&
                !a.recover &&
                !(a.faultMotion && !a.grounded) &&
                actualSnakeSupport(this, a, r)
            );
            contacts += this.rockMotion.planted[r.id];
        }
        a.contactCount = contacts;
        a.traction = clamp(contacts / (a.rig.blocked ? Math.max(2, Math.min(12, a.ids.length)) : 2), 0, 1);
    }
    if (a.snakeLoss) {
        applySnakeLossMetadata(this, a);
        a.rigSpan = Math.max(0, ...Array.from(a.ids, (id) => d(a, rockPoint(this, this.rocks[id]))));
    }
    if (!a.roll && !a.rollAngle) a.snakeReflow = !!a.snakeLoss || unsettledSnake;
    if (galleryPose || galleryArticulationZone(this, a, radius)) recomputeGalleryPlant(this, a, radius);
}
