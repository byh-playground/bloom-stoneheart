import { cameraDepth as depthPoint } from '../camera-depth.js';
import { scale } from '../world-display-shared.js';
import { miningMotion } from '../mining-motion.js';
import { windCue } from '../combat-vfx.js';
import { paintActorGround } from './actor-ground-effects.js';
import { queueActorJoints } from './actor-joints.js';
import { queueActorSurfaces } from './actor-owned-painter.js';
function paintActorStatus(a, hx, hy, { f, zoom, stroke, S, sign }) {
    if (f.phase === 1 && a.id === 0 && a.repairBlocked) {
        const d = 13 * zoom;
        stroke(hx - d * 0.4, hy + d * 0.77, hx + d * 0.4, hy + d * 0.77, 1.4 * zoom, [0.92, 0.47, 0.22, 0.86]);
        const rf = Math.max(0, Math.min(1, a.repair || 0));
        if (rf > 0)
            stroke(
                hx - d * 0.4,
                hy + d * 0.77,
                hx - d * 0.4 + d * 0.8 * rf,
                hy + d * 0.77,
                1.4 * zoom,
                [0.34, 0.91, 0.83, 0.93],
            );
    }
    if (a.id === 1 && f.rocks[0].owner === 1) {
        const [xx, yy] = S(a.x, a.y, a.hz + 23 * scale(a.n));
        sign(xx, yy, 4.5 * zoom);
    }
}
function queueActorCues(a, hx, hy, view, emit) {
    const { f, S, zoom, stroke, poly, vis } = view;
    if (a.wind > 0) {
        const rock = f.rocks[a.throwId];
        emit(rock ? depthPoint(rock.y, rock.z) : depthPoint(a.coreY ?? a.y, a.hz), () =>
            windCue(a, rock, f.actors[a.target], S, zoom, { stroke, poly, vis }),
        );
    }
    emit(depthPoint(a.coreY ?? a.y, a.hz), () => paintActorStatus(a, hx, hy, view));
}
export function queueActorPaint(a, x, y, emit, view) {
    const { visualArtScale, zoom, pieces, topology, S, f, events, sceneMs } = view;
    const physicalVisualScale = visualArtScale(a);
    const s = physicalVisualScale * zoom,
        arr = pieces[a.id],
        partTopology = topology.parts[a.id];
    emit(a.y, () => paintActorGround(a, x, y, physicalVisualScale, view), 'ground');
    const [hx, hy] = S(a.coreX ?? a.x, a.coreY ?? a.y, a.hz);
    queueActorJoints(a, arr, partTopology, hx, hy, s, view, emit);
    // Actual automatic extraction is remote mineral effort, not a
    // non-existent physical arm reaching to the vein. Rotation only:
    // every real spherical mineral center, support and link stays true.
    const minePose = miningMotion(a, f, events, sceneMs);
    queueActorSurfaces(a, arr, partTopology, hx, hy, minePose, view, emit);
    queueActorCues(a, hx, hy, view, emit);
}
