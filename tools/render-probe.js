// Development entry point. Never bundled into the browser release.
import { World } from '../src/world.js';
import { View } from '../src/view.js';

const w = new World(),
    v = new View(),
    b = new Float32Array(w.length),
    pixel = new Uint8Array(4),
    gl = v.renderer.getContext();
for (let i = 0; i < 480; i++) w.tick();
w.write(b);
v.load(w.description);
const log = (...args) => {
    console.log('BENCH', ...args);
    document.querySelector('pre').textContent += args.join(' ') + '\n';
};
log(innerWidth, innerHeight, devicePixelRatio);
log('path scale stones calls triangles submitP50 totalP50 totalP95');
for (const path of ['default', 'compact']) {
    if (path === 'compact') {
        if (!v.compactBatches) continue;
        v.compactBatches();
    }
    for (const scale of [1, 0.5]) {
        v.resolution = scale;
        v.size();
        const times = [],
            submit = [];
        for (let i = 0; i < 46; i++) {
            const start = performance.now();
            v.render(b, b, 1, 16);
            v.pick(b, 400, 300);
            const cpu = performance.now() - start;
            // Include completion cost in both builds. This synchronization is benchmark-only.
            gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            if (i >= 6) {
                times.push(performance.now() - start);
                submit.push(cpu);
            }
        }
        times.sort((a, b) => a - b);
        submit.sort((a, b) => a - b);
        log(
            path,
            scale,
            v.stones.count,
            v.renderer.info.render.calls,
            v.renderer.info.render.triangles,
            ...[submit[19], times[19], times[37]].map((x) => x.toFixed(2)),
        );
    }
}
log('done');
