import { BlobShadowBatch } from '../gamekit/blob-shadow.js';

const FEATHER_SCALE = 1.5; // full visibility over the true sphere; feather outside its silhouette.

// Owns a small, grow-only reusable GPU mask for actual local occluding
// rock silhouettes. It is never a terrain path or authority change.
export class FaultCutawayMask {
    constructor(device) {
        this.device = device;
        this.target = null;
        this.batch = null;
        this.view = new Float32Array(9);
        this.descriptor = { texture: null, x: 0, y: 0, width: 0, height: 0, depth: 0, opacity: 0.32 };
        this.bounds = new Float64Array(4);
    }
    extent(spheres) {
        const B = this.bounds;
        B[0] = B[1] = Infinity;
        B[2] = B[3] = -Infinity;
        for (const q of spheres) {
            B[0] = Math.min(B[0], q.x - q.extent * FEATHER_SCALE);
            B[1] = Math.min(B[1], q.y - q.vertical * FEATHER_SCALE);
            B[2] = Math.max(B[2], q.x + q.extent * FEATHER_SCALE);
            B[3] = Math.max(B[3], q.y + q.vertical * FEATHER_SCALE);
        }
        return B;
    }
    prepare(spheres, width, height, cssWidth, cssHeight) {
        if (!spheres.length) return;
        const B = this.extent(spheres),
            W = Math.min(width, Math.ceil(((B[2] - B[0]) * width) / cssWidth) + 4),
            H = Math.min(height, Math.ceil(((B[3] - B[1]) * height) / cssHeight) + 4);
        if (!this.target || this.target.width < W || this.target.height < H) {
            const NEXT = this.device.createRenderTarget(
                Math.max(W, this.target?.width ?? 1),
                Math.max(H, this.target?.height ?? 1),
            );
            if (this.target) this.device.deleteRenderTarget(this.target);
            this.target = NEXT;
        }
        if (!this.batch || this.batch.capacity < spheres.length) {
            let cap = 1;
            while (cap < spheres.length) cap *= 2;
            const NEXT = new BlobShadowBatch(this.device, { capacity: cap, color: [1, 1, 1] });
            this.batch?.dispose();
            this.batch = NEXT;
        }
    }
    framebufferRect(spheres, sceneView, width, height) {
        const B = this.extent(spheres),
            SX = sceneView[0] * width * 0.5,
            SY = sceneView[4] * height * 0.5,
            OX = (sceneView[6] + 1) * width * 0.5,
            OY = (sceneView[7] + 1) * height * 0.5,
            X = Math.max(0, Math.floor(OX + SX * B[0])),
            Y = Math.max(0, Math.floor(OY + SY * B[3])),
            RIGHT = Math.min(width, Math.ceil(OX + SX * B[2])),
            TOP = Math.min(height, Math.ceil(OY + SY * B[1]));
        if (RIGHT <= X || TOP <= Y) return null;
        const D = this.descriptor;
        D.texture = this.target;
        D.x = X;
        D.y = Y;
        D.width = RIGHT - X;
        D.height = TOP - Y;
        return D;
    }
    project(sceneView, width, height, rect) {
        const V = this.view,
            T = this.target;
        V[0] = (sceneView[0] * width) / T.width;
        V[1] = (sceneView[1] * height) / T.height;
        V[2] = 0;
        V[3] = (sceneView[3] * width) / T.width;
        V[4] = (sceneView[4] * height) / T.height;
        V[5] = 0;
        V[6] = ((sceneView[6] + 1) * width - 2 * rect.x) / T.width - 1;
        V[7] = ((sceneView[7] + 1) * height - 2 * rect.y) / T.height - 1;
        V[8] = 1;
    }
    draw(ctx, spheres, sceneView, width, height, depth) {
        if (!spheres.length) return null;
        const RECT = this.framebufferRect(spheres, sceneView, width, height);
        if (!RECT) return null;
        if (
            !this.target ||
            RECT.width > this.target.width ||
            RECT.height > this.target.height ||
            this.batch.capacity < spheres.length
        )
            throw new Error('Fault cutaway mask exceeds prepared actual body footprint');
        RECT.depth = depth;
        this.project(sceneView, width, height, RECT);
        ctx.flush('faultCutawayMask');
        this.device.bindRenderTarget(this.target);
        try {
            this.device.clear({ color: [0, 0, 0, 0] });
            this.batch.begin();
            for (const q of spheres) {
                this.batch.add({
                    visible: true,
                    x: q.x,
                    y: q.y,
                    radiusX: q.extent * FEATHER_SCALE,
                    radiusY: q.vertical * FEATHER_SCALE,
                    alpha: 1,
                    softness: 1 - 1 / FEATHER_SCALE,
                });
            }
            this.batch.draw(this.view);
        } finally {
            this.device.unbindRenderTarget(this.target);
        }
        return RECT;
    }
}
