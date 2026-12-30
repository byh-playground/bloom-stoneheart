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
        assert.equal(r.feet.length, 0);
        step(b, 300);
        for (let i = 0; i < 1900; i++) {
            if (b.field.reserved < b.slots.length) r.move(Math.sin(b.field.heading), Math.cos(b.field.heading));
            else r.move(0, 0);
            b.tick();
        }
        assert.equal(b.count, b.slots.length);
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
    for (const chain of b.rig.plan.feet.filter((c) => !c.foot)) {
        assert.ok(b.stones.some((s) => s.stage === 2 && s.slot.a === chain.base));
    }
});
for (const [f, name] of names.entries()) {
    test(name + ' · 선점만으로는 관절이 생기지 않으며 다리 없이 도약하고 착지한다', () => {
        const b = new Body(f),
            r = b.rig;
        step(b, 35);
        assert.deepEqual([r.nodes.length, r.links.length, r.feet.length], [1, 0, 0]);
        step(b, 300);
        assert.equal(r.nodes.length, [5, 3, 3, 3][f]);
        assert.ok(r.core.massWeight < r.core.baseWeight);
        for (const s of b.stones) if (!s.slot) s.p.x += 100;
        const y = r.core.p.y;
        let peak = y,
            pauses = 0;
        r.move(1, 0);
        for (let j = 0; j < 240; j++) {
            const x = r.origin.x;
            b.tick();
            if (r.origin.x === x) pauses++;
            peak = Math.max(peak, r.core.p.y);
            assert.equal(r.phase, 0);
            assert.equal(r.mode, 'hop');
        }
        assert.ok(peak > y + 0.09 && pauses > 15 && r.origin.x > 1);
        assert.equal(b.count, 14);
        assert.equal(r.feet.length, 0);
    });
    test(name + ' · 실제 연결과 장착이 일치하고 분해 시 활성 뼈대가 사라진다', () => {
        const b = new Body(f),
            r = b.rig,
            out = new Float32Array(b.length),
            modes = new Set();
        for (let i = 0; i < 2300; i++) {
            const h = b.field.heading;
            if (i > 300 && Number.isFinite(h) && b.field.reserved < b.slots.length) r.move(Math.sin(h), Math.cos(h));
            else r.move(0, 0);
            const count = b.count;
            b.tick();
            modes.add(r.mode);
            if (b.count === count) continue;
            const parts = new Set([r.plan.core]);
            for (const s of b.stones) if (s.stage === 2) parts.add(s.slot.b || s.slot.a);
            assert.deepEqual(new Set(r.nodes), new Set([...parts].map((p) => p.live)));
            for (const c of r.links) assert.ok(r.nodes.includes(c.a) && r.nodes.includes(c.b));
            assert.equal(r.feet.length, r.plan.feet.filter((p) => p.joint.capped && p.tip.capped).length);
            b.write(out);
            assert.deepEqual([...out.slice(13, 16)], [r.nodes.length, r.links.length, r.support]);
        }
        assert.ok(modes.has('hop') && modes.has(f === 3 ? 'slither' : 'walk'));
        if (f === 2) assert.ok(modes.has('crawl'));
        assert.equal(b.count, b.slots.length);
        assert.equal(r.nodes.length, [15, 15, 27, 17][f]);
        b.reset();
        b.write(out);
        assert.deepEqual([...out.slice(13, 17)], [1, 0, 0, 0]);
        assert.equal(r.phase, 0);
        assert.equal(r.feet.length + r.tail.length, 0);
    });
}
function partial(count) {
    const b = new Body(0);
    b.stones.forEach((s, i) => s.p.set(i < count ? 0.5 : 100, s.floor, 0));
    step(b, 1050);
    assert.equal(b.count, count);
    return b;
}
test('이족 · 한 발과 반대 손으로 체중을 교대하고 양발이 닿으면 일어선다', () => {
    const b = partial(37),
        r = b.rig,
        a = r.balance;
    assert.equal(r.mode, 'limp');
    assert.equal(r.support, 1);
    assert.ok(a.brace.offset.x * a.leg.offset.x < 0);
    assert.ok(a.brace.load > 0 && a.leg.load > 0);
    let swings = 0,
        previous = false,
        hands = 0,
        feet = 0;
    r.move(1, 0);
    for (let i = 0; i < 600; i++) {
        b.tick();
        assert.equal(r.air, 0);
        assert.equal(r.mode, 'limp');
        let total = 0;
        for (const c of r.feet) {
            assert.ok(c.load >= -1e-8 && c.load <= c.capacity + 1e-8);
            if (c.swing < 1 || c.tip.p.y > c.tip.r + 0.018) assert.equal(c.load, 0);
            total += c.load;
        }
        assert.ok(Math.abs(total - a.force) < 1e-7);
        assert.ok(total > 0);
        if (!a.feet && a.hands) hands++;
        if (a.feet && !a.hands) feet++;
        if (!previous && a.leg.swing < 1) swings++;
        previous = a.leg.swing < 1;
    }
    assert.ok(hands > 30 && feet > 30 && swings >= 3);
    assert.ok(r.origin.x > 3 && r.origin.x < 10);
    assert.equal(r.phase, 0);
    r.move(0, 0);
    step(b, 180);
    for (let i = 37; i < 46; i++) b.stones[i].p.copy(r.origin);
    let rising = false;
    for (let i = 0; i < 420; i++) {
        b.tick();
        if (r.mode === 'rise' && r.rise > 0) {
            assert.equal(r.support, 2);
            rising = true;
        }
    }
    assert.ok(rising);
    assert.equal(r.mode, 'walk');
});
test('무게중심과 지지 반력 · 한쪽 하중이 늘면 같은 쪽 발이 더 받는다', () => {
    const b = partial(46),
        r = b.rig,
        a = r.balance;
    const left = r.feet.find((c) => c.foot && c.offset.x < 0);
    const load = left.load,
        mass = a.mass;
    const x = a.center.x,
        z = a.center.z;
    left.tip.massWeight *= 0.2;
    a.measure(r);
    assert.ok(a.mass > mass);
    assert.ok((a.center.x - x) * r.cos - (a.center.z - z) * r.sin < -0.01);
    assert.ok(left.load > load + 0.01);
    assert.ok(Math.abs(a.pressure.x - a.center.x) < 0.02);
});
test('접촉 상실 · 공중에서는 반력이 사라지고 충격 후 접지로 복구한다', () => {
    const b = partial(37),
        r = b.rig,
        a = r.balance;
    r.impulse();
    assert.equal(a.force, 0);
    assert.ok(r.feet.every((c) => c.load === 0));
    step(b, 90);
    assert.equal(a.hands + a.feet, 0);
    step(b, 300);
    assert.equal(r.mode, 'limp');
    assert.ok(a.feet && a.hands && a.force > 0.99);
    b.reset();
    assert.equal(r.balance.contacts.length, 0);
    assert.equal(r.balance.sink, 0);
});
for (const [form, count] of [
    [1, 31],
    [2, 40],
]) {
    test(names[form] + ' · 한 발로 바닥을 밀고 지지를 풀어 다음 발을 짚는다', () => {
        const b = new Body(form),
            r = b.rig;
        b.stones.forEach((s, i) => s.p.set(i < count ? 0.5 : 100, s.floor, 0));
        step(b, 980);
        assert.equal(r.feet.length, 1);
        let contact = 0;
        r.move(0, 1);
        for (let i = 0; i < 400; i++) {
            b.tick();
            assert.equal(r.mode, 'crawl');
            assert.equal(r.air, 0);
            if (r.feet[0].load > 0) contact++;
        }
        assert.ok(contact > 50 && contact < 380);
        assert.ok(r.origin.z > 1);
    });
}

import { World } from './src/world.js';
import { ACTIVE, INST, META, RADIUS } from './src/island.js';
function intact(w) {
    const found = new Set();
    const mark = (s) => {
        assert.ok(!found.has(s.id));
        found.add(s.id);
    };
    for (const cell of w.cells)
        for (const s of cell) {
            assert.equal(s.slot, null);
            assert.ok(!s.flying);
            mark(s);
        }
    if (w.hunt.exchange) mark(w.hunt.exchange.fresh);
    for (const s of w.flying) {
        assert.equal(s.slot, null);
        mark(s);
    }
    for (const c of w.creatures) {
        assert.ok(c.p.length() <= RADIUS + 0.001);
        assert.equal(c.stones.length, c.field.reserved);
        assert.equal(c.stones.filter((s) => s.stage === 2).length, c.count);
        for (const [i, s] of c.stones.entries()) {
            assert.equal(c.slots[i], s.slot);
            mark(s);
        }
    }
    assert.equal(found.size, w.rocks.length);
    assert.ok(w.near.length <= ACTIVE);
}
test('공유 광물 · 먼저 당긴 개체가 선점하고 분해 시 다른 개체도 흡수한다', () => {
    const w = new World(),
        p = w.player,
        c = w.spawn(0, 0, 0);
    const rock = w.nearest(c.p, 1.8);
    c.tick();
    p.tick();
    assert.equal(c.stones[0], rock);
    assert.notEqual(p.stones[0], rock);
    c.release();
    assert.ok(w.flying.has(rock));
    step(w, 225);
    assert.ok(!w.flying.has(rock));
    intact(w);
});
test('생태 · 분열할 때 돌 14개 이전 후 주변으로 돌아가고 수명 종료 시 회수된다', () => {
    const w = new World(),
        p = w.player;
    assert.ok(!w.split());
    while (p.count < p.slots.length) {
        const s = w.nearest(p.p, 10);
        w.take(s);
        p.seat(s);
    }
    const n = w.creatures.length;
    assert.ok(w.split());
    const child = w.creatures.at(-1);
    assert.equal(child.count, 14);
    assert.equal(p.count, 72);
    assert.equal(w.creatures.length, n + 1);
    intact(w);
    child.life = child.span;
    step(w, 30);
    assert.ok(!w.creatures.includes(child));
    assert.equal(w.deaths, 1);
    intact(w);
});
test('섬 · 원거리 생태와 근거리 물리 전환, 해안, 형태 변경, 저장과 복원', () => {
    const w = new World(),
        out = new Float32Array(w.length);
    for (let i = 0; i < 4200; i++) {
        w.rig.move(1, 0);
        w.tick();
        if (i % 180 === 0) {
            intact(w);
            w.write(out);
            assert.ok(out[META + 8] > INST && out[META + 8] <= w.length);
            assert.ok(out.every(Number.isFinite));
        }
    }
    assert.ok(w.visited & 4);
    assert.ok(w.player.p.x > 45);
    const x = w.player.p.x;
    w.hunt.study[3] = 0;
    w.change(3);
    assert.equal(w.rig.form, 0);
    w.hunt.study[3] = 100;
    w.change(3);
    assert.equal(w.player.p.x, x);
    step(w, 120);
    const copy = World.restore(JSON.parse(JSON.stringify(w.save())), 0);
    assert.equal(copy.ticks, w.ticks);
    assert.equal(copy.player.rig.form, 3);
    assert.equal(copy.creatures.length, w.creatures.length);
    assert.equal(copy.player.count, w.player.count);
    intact(copy);
    assert.equal(World.restore({ version: 1, actors: [] }, 0).ticks, 0);
});
test('포식 · 파동으로 쫓아내기와 공격 후 돌 방출', () => {
    const w = new World(),
        snake = w.creatures.find((c) => c.rig.form === 3);
    while (w.player.count < 21) {
        const s = w.nearest(w.player.p, 10);
        w.take(s);
        w.player.seat(s);
    }
    snake.p.set(0.45, 0, 0);
    snake.hunt = 0;
    w.hit();
    w.steer(snake);
    assert.equal(w.player.count, 21);
    assert.ok(snake.rig.input.x > 0);
    snake.scared = 0;
    snake.kick.setScalar(0);
    snake.rig.move(0, 0);
    step(snake, 175);
    snake.p.set(1.7, 0, 0);
    w.steer(snake);
    assert.ok(snake.action);
    assert.equal(w.player.count, 21);
    for (let i = 0; i < 90; i++) w.hunt.step(snake);
    assert.ok(w.player.count > 0 && w.player.count < 21);
    assert.equal(w.flying.size, 21 - w.player.count);
    intact(w);
});
function duel(form = 0) {
    const w = new World(),
        a = w.player,
        b = w.spawn(form, 2, 0);
    for (const c of [a, b]) {
        while (c.count < c.base) {
            const s = w.nearest(c.p, 30);
            w.take(s);
            c.seat(s);
        }
        c.wake();
        step(c, 180);
    }
    w.refresh();
    return { w, a, b };
}
function fight(w, a, b, n) {
    for (let i = 0; i < n; i++) {
        w.ticks++;
        w.hunt.step(a);
        w.hunt.step(b);
    }
}
test('조준 · 무릎 연결이 끊기면 반대 발과 손으로 버티고 빈 다리부터 복구한다', () => {
    const { w, a, b } = duel();
    const leg = b.rig.plan.feet[1],
        knee = b.stones.find((s) => s.slot.a === leg.joint && !s.slot.b);
    const arm = b.stones.filter((s) => s.slot.zone === 2);
    assert.ok(w.hunt.attack(a, b, knee.slot.id, 1));
    fight(w, a, b, 255);
    assert.equal(b.rig.mode, 'limp');
    assert.ok(arm.every((s) => b.stones.includes(s)));
    assert.ok(w.flying.has(knee));
    assert.equal(b.rig.feet.filter((c) => c.foot).length, 1);
    assert.ok(!b.stones.some((s) => s.slot.a === leg.tip));
    intact(w);
    const copy = World.restore(JSON.parse(JSON.stringify(w.save())), 0);
    assert.equal(copy.creatures.at(-1).rig.feet.filter((c) => c.foot).length, 1);
    while (b.count < b.base) {
        const s = w.nearest(b.p, 38);
        w.take(s);
        b.seat(s);
    }
    step(b, 300);
    assert.equal(b.rig.mode, 'walk');
    intact(w);
});
test('공격 예고 중 회피 가능 · 빗나간 후 회복 중 추가 입력 폐기', () => {
    const { w, a, b } = duel();
    assert.ok(w.hunt.attack(a, b, -1, 1));
    b.p.x += 3;
    fight(w, a, b, 42);
    assert.ok(a.action.hit);
    assert.equal(b.count, b.base);
    assert.equal(w.hunt.attack(a, b, -1, 1), false);
    fight(w, a, b, 120);
    assert.ok(!a.action);
});
test('부위 교체 · 같은 팔의 철광석이 부석보다 느리게 가속하고 늦게 복귀', () => {
    const times = [];
    for (const ore of [1, 2]) {
        const { w, a, b } = duel();
        for (let i = 0; i < 37; i++) {
            const stone = w.nearest({ x: ore === 1 ? -30 : 28, z: 0 }, 20, ore);
            w.take(stone);
            stone.p.copy(a.p);
            w.bucket(stone.p).add(stone);
        }
        for (const zone of [2, 3]) {
            w.hunt.tune(zone, ore);
            for (let i = 0; i < 1450; i++) {
                w.ticks++;
                w.hunt.swap();
            }
            assert.ok(a.stones.filter((s) => s.slot.zone === zone).every((s) => s.ore === ore));
        }
        assert.ok(a.stones.filter((s) => s.slot.zone === 1).every((s) => s.ore === 0));
        w.hunt.attack(a, b, -1, 1);
        times.push(a.action);
        intact(w);
    }
    assert.ok(times[0].wind > times[1].wind && times[0].recovery > times[1].recovery);
    assert.ok(times[0].speed < times[1].speed);
});
test('공명 · 같은 개체만 기억하고 연구와 동료 상태가 저장된다', () => {
    const { w, a, b } = duel(1);
    for (const s of b.detach(12)) {
        s.eject(b.random);
        w.drop(s);
    }
    w.hunt.resonate(b.id);
    b.settle();
    assert.equal(b.bond, 1);
    w.hunt.resonate(b.id);
    assert.equal(b.bond, 1);
    w.ticks += 961;
    w.hunt.resonate(b.id);
    b.settle();
    assert.equal(b.bond, 2);
    assert.ok(w.creatures.filter((c) => c !== b).every((c) => !c.bond));
    assert.ok(w.hunt.xp > 0);
    for (let i = 0; i < 40; i++) w.hunt.observe();
    assert.equal(w.hunt.study[1], 100);
    const copy = World.restore(JSON.parse(JSON.stringify(w.save())), 0);
    assert.equal(copy.creatures.at(-1).bond, 2);
    assert.equal(copy.hunt.xp, w.hunt.xp);
    assert.equal(copy.hunt.study[1], 100);
    assert.equal(a.count, a.base - 6);
    intact(copy);
});
test('심장 성장과 사망 · 질량 한도 체감 증가와 70% 계승, 기존 광물 보존', () => {
    const { w, a, b } = duel();
    w.hunt.reward(90);
    const mid = a.slots.length;
    w.hunt.reward(90);
    assert.ok(mid - a.base > a.slots.length - mid);
    while (a.count < a.slots.length) {
        const s = w.nearest(a.p, 30);
        w.take(s);
        a.seat(s);
    }
    step(a, 100);
    assert.ok(a.rig.scale > 1.1);
    w.hunt.study[2] = 100;
    a.release();
    w.hunt.attack(b, a, -1, 1);
    fight(w, a, b, 110);
    assert.equal(w.hunt.fallen, 1);
    assert.equal(w.hunt.xp, 126);
    assert.equal(w.hunt.study[2], 100);
    intact(w);
});
test('철광석 과중량 · 공명으로 부담이 줄고 저장 뒤에도 한도와 광물이 유지된다', () => {
    const w = new World(),
        a = w.player;
    while (a.count < a.base) {
        const s = w.nearest({ x: -30, z: 0 }, 20, 1);
        w.take(s);
        a.seat(s);
    }
    a.wake();
    a.field.cooldown = 10;
    step(a, 80);
    const slow = a.rig.pace;
    assert.ok(a.excess > 0);
    w.hunt.reward(180);
    step(a, 80);
    assert.equal(a.excess, 0);
    assert.ok(a.rig.pace > slow);
    const copy = World.restore(JSON.parse(JSON.stringify(w.save())), 0);
    assert.equal(copy.player.limit, a.limit);
    assert.ok(copy.player.stones.every((s) => s.ore === 1));
    assert.deepEqual(
        copy.player.stones.map((s) => s.id),
        a.stones.map((s) => s.id),
    );
    intact(copy);
});
