import { Body } from './src/body.js';
const rows = [];
for (const [form, name] of ['이족', '사족', '거미', '뱀'].entries()) {
    const b = new Body(form),
        out = new Float32Array(b.length);
    const a = [];
    for (let i = -300; i < 3600; i++) {
        if (i === 0 || i === 1800) b.reset();
        const h = b.field.heading;
        if (b.field.reserved < b.slots.length && Number.isFinite(h)) b.rig.move(Math.sin(h), Math.cos(h));
        else if (i % 180 === 0) b.rig.move(Math.sin(i), Math.cos(i));
        if (i % 1800 === 1400) b.rig.impulse();
        const start = performance.now();
        b.tick();
        b.tick();
        b.write(out);
        if (i >= 0) a.push(performance.now() - start);
    }
    if (b.count !== b.slots.length) throw new Error(name);
    a.sort((x, y) => x - y);
    rows.push({
        name,
        field: b.stones.length,
        capacity: b.slots.length,
        joints: b.rig.nodes.length,
        constraints: b.rig.links.length,
        bytes: out.byteLength,
        meanMs: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3),
        p95Ms: +a[3420].toFixed(3),
        p99Ms: +a[3564].toFixed(3),
    });
}
console.table(rows);
