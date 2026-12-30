import { World } from './src/world.js';
const w = new World(),
    out = new Float32Array(w.length),
    samples = [];
let maxNearby = 0;
for (let frame = 0; frame < 3600; frame++) {
    if (frame % 160 === 0) w.rig.move(Math.sin(frame), Math.cos(frame));
    const start = performance.now();
    w.tick();
    w.tick();
    w.write(out);
    samples.push(performance.now() - start);
    maxNearby = Math.max(maxNearby, w.near.length);
}
samples.sort((a, b) => a - b);
console.table({
    maxNearby,
    actors: w.creatures.length,
    stones: w.rocks.length,
    snapshotBytes: out.byteLength,
    p50Ms: samples[1800],
    p95Ms: samples[3420],
    p99Ms: samples[3564],
    maxMs: samples.at(-1),
});
