/* global document */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium, executablePath } from './qa-browser.mjs';

// Source-level real WebGL witness. For CI without a physical GPU explicitly
// select STONE_QA_SOFTWARE_GL=1; neither path measures play performance.
const SOURCES = new Set(['/src/gamekit/rendering.js', '/src/render/stone-mesh.js', '/src/render/stone-geometry.js']);
const SERVER = createServer(async (req, res) => {
    if (req.url === '/') return res.end('<!doctype html><title>Stone depth witness</title>');
    if (!SOURCES.has(req.url)) return res.writeHead(404).end();
    try {
        res.setHeader('Content-Type', 'text/javascript');
        res.end(await readFile(new URL('..' + req.url, import.meta.url)));
    } catch {
        res.writeHead(500).end();
    }
});
await new Promise((ready) => SERVER.listen(0, '127.0.0.1', ready));
let browser;
try {
    const args =
        process.env.STONE_QA_SOFTWARE_GL === '1'
            ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--in-process-gpu']
            : [];
    browser = await chromium.launch({ executablePath, args });
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + SERVER.address().port);
    const result = await page.evaluate(async () => {
        const { WebGLDevice, SurfaceDepthRenderer, configureRenderingContract } =
            await import('/src/gamekit/rendering.js');
        const { StoneRenderContext } = await import('/src/render/stone-mesh.js');
        configureRenderingContract({ strict: true });
        const canvas = document.createElement('canvas');
        canvas.width = 80;
        canvas.height = 24;
        const dev = new WebGLDevice(canvas, {
            alpha: false,
            antialias: false,
            depth: false,
            checkGLErrors: true,
            preserveDrawingBuffer: true,
            textureAtlas: { width: 256, height: 256, layers: 1, filter: 'nearest' },
        });
        const ctx = new StoneRenderContext(dev);
        const region = dev.textureAtlas.allocate(8, 8);
        const data = new Uint8ClampedArray(8 * 8 * 4);
        for (let i = 0; i < data.length; i += 4) data.set([0, 0, 255, 255], i);
        ctx.stones.add(region, 'native-rock-0-block', { width: 8, height: 8, data });
        ctx.stones.upload();
        dev.textureAtlas.upload(region, { width: 8, height: 8, data });
        const target = dev.createRenderTarget(80, 24, { depth: true });
        const surface = new SurfaceDepthRenderer(dev, { capacityVertices: 6 });
        const ink = dev.createTextureArray(1, 1, 1, { filter: 'nearest' });
        const depth = dev.createTextureArray(1, 1, 1, { filter: 'nearest', contentKind: 'data' });
        const code = new Uint8Array(4);
        SurfaceDepthRenderer.encodeDepth(0.5, code, 0);
        dev.updateTextureLayer(ink, 0, { width: 1, height: 1, data: Uint8Array.of(255, 0, 0, 255) });
        dev.updateTextureLayer(depth, 0, { width: 1, height: 1, data: code });
        const vertices = Float32Array.from(
            [
                [0, 0],
                [80, 0],
                [80, 24],
                [0, 0],
                [80, 24],
                [0, 24],
            ].flatMap(([x, y]) => [x, y, 0.5, 0.5, 0.5, 0.5, 0, 0]),
        );
        ctx.beginFrame({ width: 80, height: 24, clearColor: [0, 0, 0, 1] });
        dev.bindRenderTarget(target);
        dev.clear({ color: [0, 0, 0, 1], depth: 1 });
        surface.draw({
            vertices,
            projection: ctx.vector.projection,
            colorTexture: ink,
            depthTexture: depth,
            pass: 'opaque',
            aperture: { x: 45, y: 12, radiusX: 3, radiusY: 5, depth: 0.9, opacity: 0 },
        });
        const rock = (x, z) => {
            ctx.depth = z;
            ctx.stones.draw(ctx, region, x, 12, 8, 8, 1, 1, null, null, 0);
        };
        const paint = (x, z) => {
            ctx.depth = z;
            ctx.fillStyle = [0, 1, 0, 1];
            ctx.beginPath();
            ctx.rect(x - 3, 9, 6, 6);
            ctx.fill();
        };
        ctx.depthTest = true;
        // Two consecutively instanced solids have different terrain outcomes.
        rock(5, +0.4);
        rock(15, -0.4);
        // Vector after mesh must win without a mesh depth write. The vector
        // is farther than the rock but nearer than the opaque terrain.
        rock(25, -0.7);
        paint(25, -0.1);
        paint(35, -0.1);
        rock(35, -0.7);
        rock(45, +0.4);
        // Change policy while a mesh is still queued; no state retroactively
        // changes earlier instances. A depth-off solid may cover terrain.
        rock(55, +0.7);
        ctx.depthTest = false;
        rock(65, +0.7);
        // Changing the world depth on return must not leak a prior depth-off.
        ctx.depthTest = true;
        rock(75, +0.7);
        ctx.flush('read');
        const pixels = new Uint8Array(80 * 24 * 4),
            gl = dev.gl;
        gl.readPixels(0, 0, 80, 24, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const samples = Array.from({ length: 8 }, (_, i) => [
            ...pixels.slice((12 * 80 + i * 10 + 5) * 4, (12 * 80 + i * 10 + 5) * 4 + 4),
        ]);
        dev.unbindRenderTarget(target);
        ctx.depthTest = false;
        ctx.endFrame();
        return { samples, gl: gl.getError() };
    });
    const red = [255, 0, 0, 255],
        green = [0, 255, 0, 255],
        blue = result.samples[1];
    assert.ok(blue[2] > 80 && blue[0] < blue[2] / 3 && blue[1] < blue[2] / 3, 'actual lit solid is blue: ' + blue);
    assert.deepEqual(result.samples, [red, blue, green, blue, blue, red, blue, red]);
    assert.equal(result.gl, 0);
    console.log('Mesh/terrain depth: eight actual pixels, GL 0.', JSON.stringify(result.samples));
} finally {
    await browser?.close();
    await new Promise((done) => SERVER.close(done));
}
