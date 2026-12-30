import { MAX, MAP, META, HUD } from './island.js';
import { Matrix4 } from 'three';

// Keep the last displayed pose independent of worker buffers, which are recycled
// between pointer events. The game uses an orthographic camera.
export class Targets {
    data = new Float32Array(MAX * 10);
    matrix = new Matrix4();
    count = 0;
    begin(frame) {
        this.count = 0;
        this.reach = frame[HUD + 19];
        this.mapStart = MAP;
        this.mapEnd = MAP + 5 * (frame[META + 1] + 1);
        this.lastId = 0;
    }
    add(frame, k, index) {
        if (!frame[k + 12] || frame[k + 13] === -2) return;
        const i = this.count++ * 10,
            d = this.data;
        if (this.lastId !== frame[k + 12]) {
            this.lastId = frame[k + 12];
            this.distance2 = Infinity;
            for (let j = this.mapStart; j < this.mapEnd; j += 5)
                if (frame[j + 4] === this.lastId) {
                    this.distance2 = (frame[j] - frame[0]) ** 2 + (frame[j + 1] - frame[1]) ** 2;
                    break;
                }
        }
        d[i + 8] = this.distance2;
        d[i] = index;
        d[i + 1] = frame[k + 12];
        d[i + 2] = frame[k + 13];
        d[i + 3] = frame[k + 14];
        d[i + 4] = frame[k + 15];
    }
    project(mesh, cam, width, height) {
        const m = this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
        const a = mesh.instanceMatrix.array,
            d = this.data;
        for (let i = 0; i < this.count * 10; i += 10) {
            const j = d[i] * 16,
                px = a[j + 12],
                py = a[j + 13],
                pz = a[j + 14];
            d[i + 5] = ((1 + m[0] * px + m[4] * py + m[8] * pz + m[12]) * width) / 2;
            d[i + 6] = ((1 - m[1] * px - m[5] * py - m[9] * pz - m[13]) * height) / 2;
            d[i + 7] = m[2] * px + m[6] * py + m[10] * pz + m[14];

            const scale2 = Math.max(
                a[j] ** 2 + a[j + 1] ** 2 + a[j + 2] ** 2,
                a[j + 4] ** 2 + a[j + 5] ** 2 + a[j + 6] ** 2,
                a[j + 8] ** 2 + a[j + 9] ** 2 + a[j + 10] ** 2,
            );
            d[i + 9] = (Math.sqrt(scale2) * height) / (cam.top - cam.bottom);
        }
    }
    pick(x, y, touch = false) {
        const d = this.data,
            pad = touch ? 25 : 14;
        let best = -1,
            gap = Infinity;
        for (let i = 0; i < this.count * 10; i += 10) {
            const dist2 = (d[i + 5] - x) ** 2 + (d[i + 6] - y) ** 2,
                r = d[i + 9];
            if (dist2 > (r + pad) ** 2) continue;
            // Actual coverage wins over aim assistance. Pick the front layer on overlap.
            const edge = Math.max(0, Math.sqrt(dist2) - r);
            if (edge > gap || (edge === gap && d[i + 7] >= d[best + 7])) continue;
            best = i;
            gap = edge;
        }
        if (best < 0) return null;
        return {
            target: d[best + 1],
            slot: d[best + 2],
            zone: d[best + 3],
            mood: d[best + 4],
            far: d[best + 8] > this.reach * this.reach,
        };
    }
}
