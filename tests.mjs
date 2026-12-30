import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Body } from './src/body.js';
const names = ['이족', '사족', '거미', '뱀'];
const step = (b, n) => {
    for (let j = 0; j < n; j++) b.tick();
};
for (const [f, name] of names.entries()) {
    test(name + ' · 정지 조립과 동일 개체 재결합', () => {
        const b = new Body(f),
            ids = b.stones.slice();
        assert.equal(b.count, 0);
        step(b, 160);
        assert.ok(b.count > 0 && b.count < ids.length);
        assert.ok(ids.some((s) => s.stage === 1));
        step(b, 300);
        assert.equal(b.count, ids.length);
        b.reset();
        step(b, 70);
        assert.equal(b.count, 0);
        step(b, 500);
        assert.equal(b.count, ids.length);
        for (let i = 0; i < ids.length; i++) assert.equal(b.stones[i], ids[i]);
    });
    test(name + ' · 이동, 급회전, 충격과 복구', () => {
        const b = new Body(f),
            r = b.rig,
            buf = new Float32Array(b.length);
        assert.equal(r.feet.filter((c) => c.foot).length, [2, 4, 8, 0][f]);
        step(b, 430);
        const before = r.core.p.y;
        r.impulse();
        step(b, 92);
        assert.ok(r.core.p.y < before * 0.72);
        step(b, 200);
        assert.ok(Math.abs(r.core.p.y - before) < 0.1);
        let err = 0,
            planted = 0;
        for (const [dx, dz] of [
            [1, 0],
            [-1, 0.2],
            [0, 1],
            [0, -1],
        ]) {
            r.move(dx, dz);
            for (let i = 0; i < 230; i++) {
                b.tick();
                for (const n of r.nodes) assert.ok(n.p.y >= n.r);
                for (const c of r.links) err = Math.max(err, Math.abs(c.a.p.distanceTo(c.b.p) - c.len));
                for (const c of r.feet)
                    if (c.foot && c.swing === 1) {
                        planted++;
                        assert.ok(c.tip.p.distanceTo(c.tip.target) < 1e-5);
                    }
                if (i % 10 === 0) assert.ok(b.write(buf).every(Number.isFinite));
            }
            assert.ok(r.velocity.x * dx + r.velocity.z * dz > 2);
        }
        assert.ok(err < 0.04, 'link error ' + err);
        if (f === 3) assert.ok(r.tail.at(-1).p.distanceTo(r.head.p) > 3);
        else assert.ok(planted > 0);
    });
}
