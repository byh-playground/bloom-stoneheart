import { RANGE } from './src/field.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Body } from './src/body.js';
const names = ['이족', '사족', '거미', '뱀'];
const step = (b, n) => {
    for (let j = 0; j < n; j++) b.tick();
};
for (const [f, name] of names.entries()) {
    test(name + ' · 정지 시 범위 안에 있는 돌만 장착하고 주변이 비면 멈춘다', () => {
        const b = new Body(f),
            ids = b.stones.slice();
        const near = b.stones.filter((r) => Math.hypot(r.p.x, r.p.z) <= RANGE);
        assert.equal(near.length, 14);
        step(b, 35);
        assert.equal(b.count, 0);
        assert.ok(b.field.reserved > 0);
        step(b, 80);
        assert.ok(b.count > 0 && b.count < near.length);
        step(b, 420);
        assert.equal(b.count, near.length);
        const attached = b.stones.filter((r) => r.stage === 2);
        assert.deepEqual(
            attached.map((r) => r.id),
            near.map((r) => r.id),
        );
        const far = b.stones.find((r) => !r.slot),
            point = far.p.clone();
        step(b, 450);
        assert.equal(b.count, near.length);
        assert.deepEqual(far.p, point);
        b.reset();
        step(b, 70);
        assert.equal(b.count, 0);
        assert.deepEqual(far.p, point);
        step(b, 550);
        const landed = attached.filter((r) => r.stage === 2);
        assert.ok(landed.length > 0 && landed.length < near.length);
        assert.equal(b.count, landed.length);
        for (let i = 0; i < ids.length; i++) assert.equal(b.stones[i], ids[i]);
    });
    test(name + ' · 이동하며 수집하면 고유한 슬롯에 한 개씩 장착하고 완성되면 멈춘다', () => {
        const b = new Body(f);
        step(b, 300);
        for (let i = 0; i < 1900; i++) {
            if (b.field.reserved < b.slots.length) b.rig.move(Math.sin(b.field.heading), Math.cos(b.field.heading));
            else b.rig.move(0, 0);
            b.tick();
            if (i % 40 !== 0) continue;
            assert.equal(b.count, b.stones.filter((r) => r.stage === 2).length);
            const taken = b.stones.filter((r) => r.slot);
            assert.equal(new Set(taken.map((r) => r.slot)).size, taken.length);
        }
        assert.equal(b.count, [86, 86, 98, 76][f]);
        assert.equal(b.field.reserved, b.slots.length);
        assert.ok(b.stones.some((r) => r.stage === 0));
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
test('경계 밖의 돌은 기다려도 붙지 않고 한 개를 더 넣으면 한 개만 자란다', () => {
    const b = new Body();
    for (const r of b.stones) r.p.set(20, r.floor, 20);
    const [far, near, third] = b.stones;
    far.p.x = RANGE + 0.001;
    far.p.z = 0;
    step(b, 500);
    assert.equal(b.count, 0);
    near.p.x = RANGE;
    near.p.z = 0;
    step(b, 250);
    assert.equal(b.count, 1);
    assert.equal(near.slot, b.slots[0]);
    assert.equal(far.slot, null);
    third.p.x = 0.6;
    third.p.z = 0.1;
    b.tick();
    assert.equal(b.count, 1);
    assert.equal(third.stage, 1);
    step(b, 180);
    assert.equal(b.count, 2);
    assert.equal(third.slot, b.slots[1]);
});
test('먼저 당긴 돌의 슬롯은 이동 중에도 유지하며 접촉 순간에만 카운트한다', () => {
    const b = new Body();
    b.tick();
    const selected = b.stones.find((s) => s.stage === 1),
        slot = selected.slot;
    b.rig.move(1, 0);
    for (let i = 0; i < 100; i++) {
        b.tick();
        assert.equal(selected.slot, slot);
        if (selected.stage === 2) break;
        assert.equal(b.count, 0);
    }
    assert.equal(b.count, 1);
    assert.equal(selected.stage, 2);
    assert.ok(selected.impact > 0);
    assert.ok(selected.p.distanceTo(slot.point) < 0.001);
    assert.ok(selected.q.angleTo(slot.rotation) < 0.001);
    step(b, 90);
    assert.equal(selected.impact, 0);
});
test('분해는 흡수 중 선점도 취소하고 멀리 있는 돌을 소환하지 않는다', () => {
    const b = new Body();
    step(b, 110);
    assert.ok(b.field.reserved > b.count && b.count > 0);
    b.reset();
    assert.equal(b.field.reserved, 0);
    assert.equal(b.count, 0);
    assert.ok(b.stones.every((r) => !r.slot && r.stage === 0));
    b.rig.origin.x = 60;
    step(b, 480);
    assert.equal(b.count, 0);
});
test('이족은 초반에 양쪽 어깨를 모두 구성한다', () => {
    const b = new Body(0);
    step(b, 350);
    for (const chain of b.rig.feet.filter((c) => !c.foot)) {
        assert.ok(b.stones.some((s) => s.stage === 2 && s.slot.a === chain.base));
    }
});
