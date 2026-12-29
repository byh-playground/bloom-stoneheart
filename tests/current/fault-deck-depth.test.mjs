import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FaultDeckDepth, FaultDeckSamples, FaultDepthProjection } from '../../src/render/fault-deck-depth.js';
import { faultRenderAtlas, renderFault } from '../../src/fault-render.js';
import { FaultCutawayMask } from '../../src/render/fault-cutaway-mask.js';
import { FAULT_SITE, GALLERY_SITE, faultBoundsAtY, groundSupportAt } from '../../src/fault-site.js';

class ByteRaster {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.image = this.createImageData(width, height);
    }
    getContext() {
        return this;
    }
    createImageData(width, height) {
        return { data: new Uint8ClampedArray(width * height * 4), width, height };
    }
    getImageData() {
        return this.image;
    }
    putImageData(image) {
        this.image = image;
    }
    beginPath() {}
    closePath() {}
    moveTo() {}
    lineTo() {}
    fill() {}
    stroke() {}
    save() {}
    restore() {}
    rect() {}
    clip() {}
    drawImage() {}
}
const RASTER = (w, h) => new ByteRaster(w, h);
const code = (a, at) => (a[at] << 16) | (a[at + 1] << 8) | a[at + 2];

test('all dry authored deck color samples have exactly one true depth; gallery receives no new map', () => {
    const pictures = faultRenderAtlas(
        RASTER,
        FAULT_SITE,
        (y) => faultBoundsAtY(FAULT_SITE, y),
        (x, y, z) => groundSupportAt(FAULT_SITE, [], x, y, z).z,
    ).filter((row) => row.name.startsWith('fault-deck-'));
    let top = 0,
        side = 0,
        cast = 0;
    assert.equal(pictures.filter((q) => !q.name.endsWith('-overflow')).length, 15);
    for (const picture of pictures) {
        const hits = new Uint8Array(picture.width * picture.height);
        for (const q of picture.depthRows) {
            for (let y = 0; y < q.height; y++) {
                let rowTopCode = null;
                for (let x = 0; x < q.width; x++) {
                    const i = y * q.width + x,
                        j = (y + q.y) * picture.width + x + q.x,
                        at = i * 4,
                        alpha = picture.source.image.data[j * 4 + 3];
                    if (q.data[at + 3] !== 255) {
                        assert.equal(q.data[at + 3], 0);
                        continue;
                    }
                    hits[j]++;
                    assert.ok(code(q.data, at) > 0 && code(q.data, at) < 0xffffff);
                    assert.ok(alpha > 0);
                    if (q.kind === 'top') {
                        assert.equal(alpha, 255);
                        top++;
                        const C = code(q.data, at);
                        if (rowTopCode === null) rowTopCode = C;
                        else assert.equal(C, rowTopCode);
                    } else if (alpha === 255) {
                        side++;
                        if (q.opaqueSide) assert.ok(q.opaqueSide[i >>> 3] & (1 << (i & 7)));
                    } else {
                        cast++;
                        assert.equal(alpha, 63);
                        if (q.opaqueSide) assert.equal(q.opaqueSide[i >>> 3] & (1 << (i & 7)), 0);
                    }
                }
            }
        }
        for (let i = 0; i < hits.length; i++) assert.equal(hits[i], Number(picture.source.image.data[i * 4 + 3] > 0));
    }
    assert.ok(top > 1000 && side > 1000, JSON.stringify({ top, side, cast }));
    console.log({ top, side, cast });
    const gallery = faultRenderAtlas(
        RASTER,
        GALLERY_SITE,
        (y) => faultBoundsAtY(GALLERY_SITE, y),
        (x, y, z) => groundSupportAt(GALLERY_SITE, [], x, y, z).z,
    );
    assert.ok(gallery.every((q) => !q.depthRows));
});

test('actual opaque receiver is distinct from translucent cast; reveal requires real front-depth sphere occlusion', () => {
    const bake = new FaultDeckSamples(32, 32);
    bake.add(0, 10, 10, 1450, 0, true);
    bake.add(0, 10, 20, 1450, -20, false, true);
    bake.add(0, 11, 20, 1450, -66);
    const row = bake.rows(0)[0];
    const renderer = Object.create(FaultDeckDepth.prototype);
    const source = {
        opacity: 1,
        left: 0,
        top: 0,
        right: 32,
        bottom: 32,
        dx: 1,
        dy: 1,
        row: { ...row, region: { width: 32, height: 32 } },
    };
    const sphere = { x: 10.5, y: 20.5, radius: 1, extent: 1, vertical: 1.2, zoom: 1, depth: 1300 };
    let body = { l: 9.5, r: 11.5, t: 19.3, b: 21.7, depth: FaultDepthProjection.window(1300), spheres: [sphere] };
    assert.equal(renderer.occludesBody(source, body), true);
    renderer.visible = [source];
    renderer.bodyAperture = body;
    renderer.occluded = [];
    assert.deepEqual(renderer.selectOccluded(), [sphere]);
    sphere.depth = 1500;
    assert.deepEqual(renderer.selectOccluded(), []);
    sphere.depth = 1300;
    sphere.x = 11.5;
    body = { ...body, l: 11.4, r: 11.6, spheres: [{ ...sphere, radius: 0.1, extent: 0.1, vertical: 0.12 }] };
    assert.equal(renderer.occludesBody(source, body), false, 'translucent cast cannot open cutaway');
});

test('dry depth ordering uses real y+projection*z and same framebuffer sample under resize/shake', () => {
    assert.ok(FaultDepthProjection.point(1450, 0) < FaultDepthProjection.point(1450, -66));
    const renderer = Object.create(FaultDeckDepth.prototype);
    renderer.width = 487;
    renderer.height = 1055;
    renderer.view = Float32Array.of(
        (2 * 1.25) / 487,
        0,
        0,
        0,
        (-2 * 1.25) / 1055,
        0,
        -1 + (2 * 7) / 487,
        1 - (2 * 5) / 1055,
        1,
    );
    const region = { x: 100, y: 40, width: 20, height: 24, layer: 0 };
    const q = renderer.sampleFor(region, 10, 15, 2, 2);
    assert.deepEqual(Array.from(q.bounds), [100, 40, 120, 64]);
    const pixelX = 7 + 1.25 * (10 + 2 * 3.5),
        pixelY = 1055 - (5 + 1.25 * (15 + 2 * 6.5));
    assert.equal(Math.floor(pixelX * q.transform[0] + q.transform[2]), 103);
    assert.equal(Math.floor(pixelY * q.transform[1] + q.transform[3]), 46);
});

test('live damaged authored support sends its original crack geometry to the same real masked top receiver', () => {
    const SITE = FAULT_SITE,
        VEINS = SITE.centers.map((v, i) => ({
            ...v,
            id: 40 + i,
            support: 1,
            state: 1,
            height: 0,
            base: -SITE.depth,
            hp: i === 2 ? 4 : 12,
            maxHp: 12,
        })),
        S = (x, y, z) => [x - SITE.x0, 0.62 * (y - SITE.y0) - z],
        REGIONS = Object.fromEntries(
            [
                'fault-render-surface',
                'fault-render-overflow',
                ...Array.from({ length: 5 }, (_, i) => 'fault-deck-' + i + '-' + i),
                'fault-deck-0-4',
            ].map((k) => [k, {}]),
        );
    const render = (deck) => {
        const ROWS = [];
        renderFault({
            site: SITE,
            veins: VEINS,
            player: {},
            S,
            poly: (points, color) => {
                if (color[0] === 0.023 && color[1] === 0.043 && color[2] === 0.051) ROWS.push({ points, color });
            },
            w: 500,
            h: 500,
            zoom: 1,
            rgb: (...c) => c,
            cut: 0,
            boundsAt: (y) => faultBoundsAtY(SITE, y),
            floorAt: (x, y, z) => groundSupportAt(SITE, VEINS, x, y, z).z,
            draw: () => {},
            regions: REGIONS,
            depthDeck: deck,
            depthContext: { flush() {} },
        });
        return ROWS;
    };
    const ORIGINAL = render({ queue: () => true, draw: () => {} });
    assert.ok(ORIGINAL.length > 0);
    const GPU = [],
        OWNER = Object.create(FaultDeckDepth.prototype),
        SAMPLE = { layer: 0, transform: [1, -1, 0, 500], bounds: [0, 0, 500, 500] },
        MASK = { texture: {}, x: 0, y: 0, width: 200, height: 200, depth: 1, opacity: 0.32 };
    Object.assign(OWNER, {
        apertureMask: MASK,
        topSamples: [{ supports: [42], sample: SAMPLE }],
        crackRegion: { x: 0, y: 0, layer: 0, atlas: { width: 1, height: 1, texture: {} } },
        crackVertices: new Float32Array(96),
        atlas: { texture: {} },
        view: new Float32Array(9),
        renderer: {
            draw(q) {
                GPU.push({ ...q, vertices: Array.from(q.vertices) });
            },
        },
    });
    const INPUT = [];
    render({
        queue: () => true,
        draw: () => {},
        paintCrack(points, color, alpha, id, S, emit, ctx) {
            INPUT.push({ points: points.map((p) => S(...p)), color: [...color, alpha] });
            OWNER.paintCrack(points, color, alpha, id, S, emit, ctx);
        },
    });
    const area = (q) =>
        Math.abs(
            q.points.reduce((n, p, i) => {
                const r = q.points[(i + 1) % q.points.length];
                return n + p[0] * r[1] - r[0] * p[1];
            }, 0),
        ) * 0.5;
    const base = INPUT.reduce((n, q) => n + area(q), 0),
        next = GPU.reduce((n, q) => {
            assert.equal(q.mask, MASK);
            assert.equal(q.sample, SAMPLE);
            assert.equal(q.pass, 'translucent');
            for (let i = 0; i < q.vertices.length; i += 24)
                n += area({
                    points: [
                        q.vertices.slice(i, i + 2),
                        q.vertices.slice(i + 8, i + 10),
                        q.vertices.slice(i + 16, i + 18),
                    ],
                });
            return n;
        }, 0);
    assert.ok(Math.abs(base - next) < 0.001, JSON.stringify({ base, next }));
    assert.ok(INPUT.every((q) => q.color[3] === 0.85));
    assert.ok(GPU.length > 0);
});

test('GPU cutaway mask bounds are only the occluded sphere feather union, not a vertical corridor', () => {
    const mask = Object.create(FaultCutawayMask.prototype);
    mask.bounds = new Float64Array(4);
    mask.descriptor = { opacity: 0.32 };
    mask.target = { width: 100, height: 100 };
    const spheres = [
        { x: 30, y: 50, extent: 8, vertical: 10 },
        { x: 45, y: 52, extent: 5, vertical: 6 },
    ];
    const view = Float32Array.of(2 / 100, 0, 0, 0, -2 / 100, 0, -1, 1, 1);
    const rect = mask.framebufferRect(spheres, view, 100, 100);
    assert.ok(rect.x >= 17 && rect.x <= 18 && rect.width <= 36 && rect.height <= 32);
    assert.equal(rect.opacity, 0.32);
});
