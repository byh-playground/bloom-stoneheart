import { SurfaceDepthRenderer, TextureAtlasArray, estimateTextureAtlasLayers } from '../gamekit/rendering.js';
import { H } from '../world-display-shared.js';
import { SIZE, RK } from '../frame-layout.js';
import { MATERIAL_MASS } from '../mineral-material.js';
import { cameraDepth, PROJECTION_Y } from '../camera-depth.js';
import { FAULT_SITE, groundSupportAt, inFault } from '../fault-site.js';
import { FaultCutawayMask } from './fault-cutaway-mask.js';
import { triangulatePolygon } from '../gamekit/geometry.js';
const PROJECTION_NORM = Math.hypot(1, PROJECTION_Y);
// Bound even the largest representable published shadow, including the
// authored steepest ramp and existing BlobShadow 1.9 maximum expansion.
const MAX_MASS = Math.floor(SIZE / (4 * RK.length)) * Math.max(...MATERIAL_MASS),
    MAX_RADIUS = (9 + Math.sqrt(MAX_MASS) * 3.4) * 1.9,
    RAMP_SLOPE = FAULT_SITE.depth / (FAULT_SITE.y1 - FAULT_SITE.rampY),
    DEPTH_PAD = Math.ceil((MAX_RADIUS * (1 + PROJECTION_Y * RAMP_SLOPE)) / (PROJECTION_Y - RAMP_SLOPE)),
    DEPTH_RANGE = H + 2 * DEPTH_PAD;

// One world-to-depth convention. Only the presentation comparison is clipped;
// every authored deck sample is strictly interior, so saturation outside this
// range preserves its order relative to every actual deck surface.
export class FaultDepthProjection {
    static window(depth) {
        return Math.max(0, Math.min(1, (H + DEPTH_PAD - depth) / DEPTH_RANGE));
    }
    static clip(depth) {
        return 2 * this.window(depth) - 1;
    }
    static point(y, z) {
        return this.window(cameraDepth(y, z));
    }
    static supportPlane(support, y, zoom, site) {
        let slope = 0;
        if (support.kind === 'ramp') {
            slope = support.id === -4 ? -site.depth / (site.northRampY - site.y0) : site.depth / (site.y1 - site.rampY);
        }
        return [
            this.clip(cameraDepth(y, support.z)),
            0,
            (-2 * (1 + PROJECTION_Y * slope)) / (DEPTH_RANGE * (PROJECTION_Y - slope) * zoom),
        ];
    }
}

// The existing deck raster selection calls this owner exactly where it has
// chosen a true top, side or translucent footprint. No second geometry query.
export class FaultDeckSamples {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.data = [new Uint8Array(width * height * 4), new Uint8Array(width * height * 4)];
        this.top = new Uint8Array(width * height * 4);
        this.topBounds = [width, height, 0, 0];
        this.opaqueSide = new Uint8Array(Math.ceil((width * height) / 8));
    }
    add(pass, x, y, worldY, z, top = false, opaqueSide = false) {
        const at = (y * this.width + x) * 4;
        if (top) {
            SurfaceDepthRenderer.encodeDepth(FaultDepthProjection.point(worldY, z), this.top, at);
            const BOX = this.topBounds;
            BOX[0] = Math.min(BOX[0], x);
            BOX[1] = Math.min(BOX[1], y);
            BOX[2] = Math.max(BOX[2], x + 1);
            BOX[3] = Math.max(BOX[3], y + 1);
        } else {
            SurfaceDepthRenderer.encodeDepth(FaultDepthProjection.point(worldY, z), this.data[pass], at);
            if (pass === 0 && opaqueSide) {
                const CELL = y * this.width + x;
                this.opaqueSide[CELL >>> 3] |= 1 << (CELL & 7);
            }
        }
    }
    rows(pass) {
        const ROWS = [
            {
                kind: 'side',
                x: 0,
                y: 0,
                width: this.width,
                height: this.height,
                data: this.data[pass],
                opaqueSide: pass === 0 ? this.opaqueSide : null,
            },
        ];
        if (pass === 0 && this.topBounds[2] > this.topBounds[0]) {
            const [x, y, r, b] = this.topBounds,
                WIDTH = r - x,
                HEIGHT = b - y,
                DATA = new Uint8Array(WIDTH * HEIGHT * 4);
            for (let j = 0; j < HEIGHT; j++) {
                const AT = ((y + j) * this.width + x) * 4;
                DATA.set(this.top.subarray(AT, AT + WIDTH * 4), j * WIDTH * 4);
            }
            ROWS.push({ kind: 'top', x, y, width: WIDTH, height: HEIGHT, data: DATA });
        }
        return ROWS;
    }
}

// Loading-only raw data atlas and per-frame presentation owner. Top samples
// are separately compacted; side/footprint masks exclude every top texel.
export class FaultDeckDepth {
    constructor(device, pictures) {
        const ROWS = [];
        for (const picture of pictures) {
            for (const row of picture.depthRows ?? []) ROWS.push({ ...row, name: picture.name });
        }
        ROWS.sort((a, b) => b.height - a.height || b.width - a.width);
        const WIDTH = 1024,
            HEIGHT = 512,
            LAYERS = estimateTextureAtlasLayers(ROWS, { width: WIDTH, height: HEIGHT, gutter: 0 });
        this.atlas = new TextureAtlasArray(device, {
            width: WIDTH,
            height: HEIGHT,
            layers: LAYERS,
            gutter: 0,
            filter: 'nearest',
            contentKind: 'data',
        });
        this.rows = new Map();
        for (const row of ROWS) {
            const REGION = this.atlas.allocate(row.width, row.height, { filter: 'nearest' });
            this.atlas.upload(REGION, { width: row.width, height: row.height, data: row.data });
            const GROUP = this.rows.get(row.name) ?? [];
            GROUP.push({
                kind: row.kind,
                x: row.x,
                y: row.y,
                region: REGION,
                opaqueSide: row.opaqueSide ?? null,
                data: row.data,
            });
            this.rows.set(row.name, GROUP);
        }
        this.renderer = new SurfaceDepthRenderer(device, { capacityVertices: 12, apertureMask: true });
        this.crackRegion = device.textureAtlas.allocate(1, 1, { filter: 'nearest' });
        device.textureAtlas.upload(this.crackRegion, { width: 1, height: 1, data: Uint8Array.of(6, 11, 13, 217) });
        this.crackVertices = new Float32Array(96);
        this.maskOwner = new FaultCutawayMask(device);
        this.occluded = [];
        this.vertices = new Float32Array(48);
        this.visible = [];
        this.topSamples = [];
        this.apertureMask = null;
        this.active = false;
    }
    prepare(player, pieces, S, zoom, width, height, cssWidth, cssHeight) {
        this.bodyAperture = this.localAperture(player, pieces, S, zoom);
        if (this.bodyAperture) this.maskOwner.prepare(this.bodyAperture.spheres, width, height, cssWidth, cssHeight);
    }
    begin(view, width, height, cssWidth, cssHeight) {
        this.view = view;
        this.width = width;
        this.height = height;
        this.cssWidth = cssWidth;
        this.cssHeight = cssHeight;
        this.visible.length = 0;
        this.topSamples.length = 0;
        this.active = false;
        this.apertureMask = null;
    }
    localAperture(player, pieces, S, zoom) {
        if (!player.life || player.z >= -2 || !inFault(FAULT_SITE, player.x, player.y)) return null;
        let l = Infinity,
            r = -Infinity,
            t = Infinity,
            b = -Infinity,
            far = -Infinity;
        const spheres = [];

        const add = (x, y, z, radius) => {
            const [px, py] = S(x, y, z);
            const extent = radius * zoom,
                vertical = extent * PROJECTION_NORM;
            spheres.push({ x: px, y: py, radius, extent, vertical, depth: cameraDepth(y, z), zoom });
            l = Math.min(l, px - extent);
            r = Math.max(r, px + extent);
            t = Math.min(t, py - vertical);
            b = Math.max(b, py + vertical);
            far = Math.max(far, FaultDepthProjection.point(y, z));
        };
        add(player.coreX ?? player.x, player.coreY ?? player.y, player.hz, 10 * (player.coreScale ?? 1));
        for (const rock of pieces ?? []) add(rock.x, rock.y, rock.z, rock.pieceSize * 0.48);
        return { l, r, t, b, depth: far, spheres };
    }
    queue(name, color, x, y, width, height, opacity, supports) {
        const ROWS = this.rows.get(name);
        if (!ROWS || !color || opacity <= 0) return false;
        const L = x - width * 0.5,
            T = y - height * 0.5;
        if (L > this.cssWidth || T > this.cssHeight || L + width < 0 || T + height < 0) return true;
        this.active = true;
        for (const row of ROWS) {
            const REGION = row.region,
                DX = width / color.width,
                DY = height / color.height,
                LEFT = L + row.x * DX,
                TOP = T + row.y * DY,
                RIGHT = LEFT + REGION.width * DX,
                BOTTOM = TOP + REGION.height * DY,
                SAMPLE = this.sampleFor(REGION, LEFT, TOP, DX, DY);
            const ROW = {
                color,
                row,
                left: LEFT,
                top: TOP,
                right: RIGHT,
                bottom: BOTTOM,
                opacity,
                sample: SAMPLE,
                dx: DX,
                dy: DY,
            };
            this.visible.push(ROW);
            if (row.kind === 'top' && opacity === 1) this.topSamples.push({ supports, sample: SAMPLE });
        }
        return true;
    }
    sampleFor(region, left, top, dx, dy) {
        // Mat3 maps CSS draw coordinates to clip; convert actual framebuffer
        // pixel centers back to the same atlas coordinates (bottom-left GL).
        const V = this.view,
            SX = (V[0] * this.width) / 2,
            SY = (V[4] * this.height) / 2,
            X0 = ((V[6] + 1) * this.width) / 2,
            Y0 = ((V[7] + 1) * this.height) / 2,
            TX = 1 / (SX * dx),
            TY = 1 / (SY * dy);
        return {
            transform: Float32Array.of(TX, TY, region.x - (X0 + SX * left) * TX, region.y - (Y0 + SY * top) * TY),
            bounds: Int32Array.of(region.x, region.y, region.x + region.width, region.y + region.height),
            layer: region.layer,
        };
    }
    occludesBody(row, body) {
        if (row.opacity !== 1 || row.right < body.l || row.left > body.r || row.bottom < body.t || row.top > body.b)
            return false;
        return body.spheres.some((sphere) => this.occludesSphere(row, sphere));
    }
    occludesSphere(row, sphere) {
        const WIDTH = row.row.region.width,
            HEIGHT = row.row.region.height,
            L = Math.max(0, Math.floor((sphere.x - sphere.extent - row.left) / row.dx)),
            R = Math.min(WIDTH, Math.ceil((sphere.x + sphere.extent - row.left) / row.dx)),
            T = Math.max(0, Math.floor((sphere.y - sphere.vertical - row.top) / row.dy)),
            B = Math.min(HEIGHT, Math.ceil((sphere.y + sphere.vertical - row.top) / row.dy));
        for (let y = T; y < B; y++)
            for (let x = L; x < R; x++) if (this.foregroundSample(row, sphere, x, y, WIDTH)) return true;
        return false;
    }
    foregroundSample(row, sphere, x, y, width) {
        const DATA = row.row.data,
            MASK = row.row.opaqueSide,
            CELL = y * width + x,
            AT = CELL * 4,
            NORM = PROJECTION_NORM;
        if (DATA[AT + 3] !== 255 || (MASK && !(MASK[CELL >>> 3] & (1 << (CELL & 7))))) return false;
        const DX = (row.left + (x + 0.5) * row.dx - sphere.x) / sphere.zoom,
            DY = (row.top + (y + 0.5) * row.dy - sphere.y) / (sphere.zoom * NORM),
            Q = sphere.radius * sphere.radius - DX * DX - DY * DY;
        if (Q <= 0) return false;
        const CODE = (DATA[AT] << 16) | (DATA[AT + 1] << 8) | DATA[AT + 2],
            FRONT = FaultDepthProjection.window(sphere.depth + NORM * Math.sqrt(Q));
        return CODE + 1 < FRONT * 16777215;
    }
    selectOccluded() {
        this.occluded.length = 0;
        const BODY = this.bodyAperture;
        if (!BODY) return this.occluded;
        for (const sphere of BODY.spheres) {
            if (this.visible.some((row) => row.opacity === 1 && this.occludesSphere(row, sphere)))
                this.occluded.push(sphere);
        }
        return this.occluded;
    }
    completeAperture(ctx) {
        const SPHERES = this.selectOccluded();
        if (!SPHERES.length) return null;
        const DEPTH = Math.max(...SPHERES.map((s) => FaultDepthProjection.window(s.depth)));
        return this.maskOwner.draw(ctx, SPHERES, this.view, this.width, this.height, DEPTH);
    }
    draw(ctx, pass) {
        if (!this.active) return;
        if (pass === 'opaque') this.apertureMask = this.completeAperture(ctx);
        ctx.flush('faultDepth');
        for (const q of this.visible) {
            if (pass === 'opaque' && q.opacity < 1) continue;
            const { row, color, left, right, top, bottom, opacity, sample } = q,
                DEPTH = row.region,
                C = color.atlas,
                U0 = (color.x + row.x) / C.width,
                V0 = (color.y + row.y) / C.height,
                U1 = (color.x + row.x + DEPTH.width) / C.width,
                V1 = (color.y + row.y + DEPTH.height) / C.height,
                D = this.atlas,
                DU0 = DEPTH.x / D.width,
                DV0 = DEPTH.y / D.height,
                DU1 = (DEPTH.x + DEPTH.width) / D.width,
                DV1 = (DEPTH.y + DEPTH.height) / D.height,
                VERTICES = this.vertices;
            this.vertex(0, left, top, U0, V0, DU0, DV0, color.layer, DEPTH.layer);
            this.vertex(8, right, top, U1, V0, DU1, DV0, color.layer, DEPTH.layer);
            this.vertex(16, right, bottom, U1, V1, DU1, DV1, color.layer, DEPTH.layer);
            VERTICES.copyWithin(24, 0, 8);
            VERTICES.copyWithin(32, 16, 24);
            this.vertex(40, left, bottom, U0, V1, DU0, DV1, color.layer, DEPTH.layer);
            this.renderer.draw({
                vertices: VERTICES,
                projection: this.view,
                colorTexture: C.texture,
                depthTexture: D.texture,
                opacity,
                pass,
                mask: this.apertureMask,
                sample,
            });
        }
    }
    paintCrack(points, color, alpha, supportId, S, emit, ctx) {
        const RECEIVER = this.topSamples.find((q) => q.supports.includes(supportId));
        if (!this.apertureMask || !RECEIVER) {
            emit(points, color, alpha);
            return;
        }
        const REGION = this.crackRegion,
            C = REGION.atlas,
            PROJECTED = points.map((q) => {
                const [x, y] = S(...q);
                return { x, y };
            }),
            { triangles } = triangulatePolygon(PROJECTED),
            DATA = this.crackVertices,
            U = (REGION.x + 0.5) / C.width,
            V = (REGION.y + 0.5) / C.height;
        let at = 0;
        for (const tri of triangles)
            for (const i of tri) {
                const P = PROJECTED[i];
                DATA[at++] = P.x;
                DATA[at++] = P.y;
                DATA[at++] = U;
                DATA[at++] = V;
                DATA[at++] = 0;
                DATA[at++] = 0;
                DATA[at++] = REGION.layer;
                DATA[at++] = RECEIVER.sample.layer;
            }
        ctx.flush('faultCrack');
        this.renderer.draw({
            vertices: DATA.subarray(0, at),
            projection: this.view,
            colorTexture: C.texture,
            depthTexture: this.atlas.texture,
            pass: 'translucent',
            mask: this.apertureMask,
            sample: RECEIVER.sample,
        });
    }
    vertex(at, x, y, u, v, du, dv, color, depth) {
        const A = this.vertices;
        A[at] = x;
        A[at + 1] = y;
        A[at + 2] = u;
        A[at + 3] = v;
        A[at + 4] = du;
        A[at + 5] = dv;
        A[at + 6] = color;
        A[at + 7] = depth;
    }
    beginEntities(ctx) {
        if (this.active) {
            ctx.depthTest = true;
            ctx.depthWrite = false;
        }
    }
    paintEntity(ctx, depth, paint, layer, kind, actor) {
        ctx.depth = FaultDepthProjection.clip(layer === 'ground' ? cameraDepth(actor.y, actor.groundZ || 0) : depth);
        paint();
    }
    endEntities(ctx) {
        if (this.active) {
            ctx.depthTest = false;
            ctx.depth = 0;
        }
    }
    support(veins, x, y, z) {
        return groundSupportAt(FAULT_SITE, veins, x, y, z);
    }
    receiver(support) {
        if (support.kind !== 'slab') return null;
        return this.topSamples.find((q) => q.supports.includes(support.id))?.sample ?? null;
    }
}
