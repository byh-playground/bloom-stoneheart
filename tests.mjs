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
test('생태 · 야생만 분열할 때 돌 14개 이전 후 주변으로 돌아가고 수명 종료 시 회수된다', () => {
    const w = new World(),
        p = w.spawn(0, 0, 0);
    assert.ok(!w.split());
    assert.ok(!w.split(w.player));
    while (p.count < p.slots.length) {
        const s = w.nearest(p.p, 10);
        w.take(s);
        p.seat(s);
    }
    const n = w.creatures.length;
    assert.ok(w.split(p));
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
test('포식 · 공격 예고와 타격 후 돌 방출', () => {
    const w = new World(),
        snake = w.creatures.find((c) => c.rig.form === 3);
    while (w.player.count < 21) {
        const s = w.nearest(w.player.p, 10);
        w.take(s);
        w.player.seat(s);
    }
    snake.p.set(0.45, 0, 0);
    snake.hunt = 0;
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
test('위험에 처한 개체만 구조를 기억하고 동료 상태와 연구가 저장된다', () => {
    const { w, a, b } = duel(1),
        predator = w.spawn(3, 2, 1);
    w.refresh();
    predator.action = { b };
    w.hunt.rescue(predator, false);
    assert.equal(b.bond, 1);
    const xp = w.hunt.xp;
    predator.action = null;
    w.hunt.rescue(predator, true);
    assert.equal(b.bond, 2);
    assert.equal(w.hunt.xp, xp);
    assert.ok(w.creatures.filter((c) => c !== b).every((c) => !c.bond));
    for (let i = 0; i < 100; i++) w.hunt.observe();
    const copy = World.restore(JSON.parse(JSON.stringify(w.save())), 0);
    assert.equal(copy.creatures.at(-2).bond, 2);
    assert.equal(copy.hunt.study[1], 100);
    assert.equal(copy.hunt.xp, xp + 14);
    assert.equal(a.count, a.base);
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

function leap(form, count, dodge, ore = 0) {
    const w = new World(form),
        a = w.player,
        r = a.rig;
    a.field.cooldown = 100;
    while (a.count < (count ?? a.base)) {
        const stone = w.nearest(a.p, 60, ore);
        w.take(stone);
        a.seat(stone);
    }
    step(a, 340);
    const start = r.core.p.y,
        mode = r.mode;
    r.move(1, 0);
    w.hunt.evade(dodge);
    assert.ok(r.flight);
    const roll = r.flight.roll;
    r.move(0, 0);
    let height = 0,
        frames = 0;
    while (r.flight && frames++ < 150) {
        a.tick();
        height = Math.max(height, r.core.p.y - start);
        if (r.flight) {
            assert.equal(r.balance.contacts.length, 0);
            assert.ok(r.feet.every((c) => c.tip.weight > 0));
            assert.equal(r.launch(!dodge), false);
        }
    }
    assert.ok(!r.flight && frames > 10);
    assert.equal(r.launch(dodge), false);
    step(a, 210);
    assert.equal(r.mode, mode);
    assert.ok(r.nodes.every((n) => n.p.y >= n.r && Number.isFinite(n.p.length())));
    intact(w);
    return { height, x: a.p.x, roll };
}
for (const [i, name] of names.entries())
    test(name + ' · 접지 해제와 착지 복구, 공중 재입력 방지', () => {
        const j = leap(i, null, false),
            d = leap(i, null, true);
        assert.ok(j.height > d.height && d.x > j.x);
    });
test('심장과 외발, 양발의 지지 차이 및 다리 없는 구르기', () => {
    const heart = leap(0, 0, false),
        one = leap(0, 43, false),
        both = leap(0, 86, false);
    assert.ok(heart.height < one.height && one.height < both.height);
    assert.ok(leap(0, 14, true).roll);
    assert.ok(!leap(0, 43, true).roll);
});
test('광맥에서 주운 철광석의 질량은 도약 높이와 회피 거리를 줄인다', () => {
    for (const dodge of [true, false]) {
        const iron = leap(0, 86, dodge, 1),
            light = leap(0, 86, dodge, 2);
        assert.ok(iron.x < light.x && iron.height < light.height);
    }
});
test('실제 옆 회피로 강타 사거리 이탈', () => {
    const { w, a, b } = duel();
    w.hunt.attack(b, a, -1, 1);
    a.rig.move(0, 1);
    w.hunt.evade(true);
    a.rig.move(0, 0);
    fight(w, a, b, 110);
    assert.equal(a.count, a.base);
    assert.equal(a.freeze, 0);
    assert.ok(a.p.z > 2);
});
test('심장 이동 중 입력하면 자동 통통 이동 착지에서 한 번만 회피한다', () => {
    const w = new World(),
        r = w.rig;
    r.move(1, 0);
    step(w, 9);
    assert.ok(r.hopping && r.air > 0);
    w.hunt.evade(true);
    assert.ok(w.hunt.pending);
    for (let i = 0; i < 50 && !r.flight; i++) w.tick();
    assert.ok(r.flight?.roll);
    assert.equal(w.hunt.pending, null);
    w.hunt.evade(false);
    assert.equal(w.hunt.pending, null);
    step(w, 100);
    assert.equal(r.flight, null);
});
test('구조 후 나란히 이동한 시간만 동료 신뢰에 반영한다', () => {
    const { w, a, b } = duel(1);
    b.bond = 1;
    a.rig.velocity.set(1, 0, 0);
    b.rig.velocity.set(-1, 0, 0);
    for (let i = 0; i < 30; i++) w.hunt.observe();
    assert.equal(b.bond, 1);
    b.rig.velocity.copy(a.rig.velocity);
    for (let i = 0; i < 24; i++) w.hunt.observe();
    assert.equal(b.bond, 2);
});

import { StoneHistory, View } from './src/view.js';
import { HEADER, STRIDE } from './src/field.js';
import { ROCK_IDS, WIDTH, MAX, CAP } from './src/island.js';
import { InstancedMesh, Object3D, OrthographicCamera, Vector3 } from 'three';

test('바닥 돌이 몸으로 넘어갈 때 이전 프레임의 위치, 회전, 크기와 색을 유지한다', () => {
    const w = new World(),
        a = new Float32Array(w.length),
        b = new Float32Array(w.length);
    w.write(a);
    w.tick();
    w.write(b);
    const id = b[ROCK_IDS],
        h = new StoneHistory(w.rocks.length);
    assert.equal(b[META], 1);
    h.index(a);
    const prev = h.previous(id, a, b, HEADER);
    assert.ok(prev >= INST);
    assert.equal(a[prev + 11], id);
    a.fill(77, HEADER, HEADER + STRIDE);
    const view = testView(w, h, 800, 600);
    view.render(a, b, 0, 16);
    const e = view.stones.instanceMatrix.array,
        colors = view.stones.instanceColor.array,
        scale = w.rocks[id].scale;
    for (let j = 0; j < 3; j++) {
        assert.equal(e[12 + j], a[prev + j]);
        assert.ok(Math.abs(Math.hypot(...e.slice(j * 4, j * 4 + 3)) - scale[j]) < 0.00001);
    }
    const initial = colors.slice(0, 3);
    view.render(a, b, 1, 16);
    assert.deepEqual(colors.slice(0, 3), initial);
    let emitted = 0;
    for (let k = INST; k < b[META + 8]; k += WIDTH) if (b[k + 11] === id) emitted++;
    assert.equal(emitted, 0);
});
test('돌 소유권 변경과 스냅숏 버퍼 재사용 후에도 이전 돌 ID만 추적한다', () => {
    const w = new World(),
        a = new Float32Array(w.length),
        b = new Float32Array(w.length),
        history = new StoneHistory(w.rocks.length);
    step(w, 236);
    w.write(a);
    history.index(a);
    const id = a[ROCK_IDS + 1];
    assert.equal(history.offsets[id], HEADER + STRIDE);
    const p = w.player,
        s = p.stones[0];
    for (const part of p.breakOff(new Set([s]))) {
        part.eject(p.random);
        w.drop(part);
    }
    w.write(b);
    assert.equal(b[ROCK_IDS], id);
    assert.equal(history.previous(id, a, b, HEADER), HEADER + STRIDE);
    w.tick();
    w.write(a);
    history.index(a);
    assert.equal(history.offsets[id], HEADER);
});
test('차지 중 회피와 점프가 우선하고 마우스를 놓아도 공격이 뒤늦게 나가지 않는다', () => {
    for (const dodge of [true, false]) {
        const { w, a, b } = duel();
        w.hunt.start();
        w.hunt.evade(dodge);
        w.hunt.release(b.id, -1);
        assert.equal(a.rig.flight?.dodge, dodge);
        assert.equal(w.hunt.charge, -1);
        assert.ok(!a.action);
    }
});
test('착지 경직이 끝나면 마지막 이동 입력 하나만 원래 방향으로 실행한다', () => {
    const { w, a } = duel();
    const r = a.rig;
    r.rest = 0.09;
    r.move(1, 0);
    w.hunt.evade(false);
    w.hunt.evade(true);
    r.move(0, 0);
    fight(w, a, w.creatures.at(-1), 16);
    assert.equal(r.flight?.dodge, true);
    assert.ok(r.velocity.x > 0);
    assert.equal(w.hunt.pending, null);
});
test('재조립 중 연속 전환과 재접속에도 붙는 중인 광물은 같은 소유자를 유지한다', () => {
    const { w, a } = duel();
    w.hunt.study.fill(100);
    const ids = a.stones.map((s) => s.id);
    w.change(1);
    step(w, 30);
    w.change(2);
    assert.deepEqual(
        w.player.stones.map((s) => s.id),
        ids,
    );
    step(w, 86);
    const copy = World.restore(JSON.parse(JSON.stringify(w.save())), 0);
    assert.equal(copy.player.rig.form, 2);
    assert.deepEqual(
        copy.player.stones.map((s) => s.id),
        w.player.stones.map((s) => s.id),
    );
    assert.equal(copy.player.count, w.player.count);
    intact(copy);
    step(copy, 450);
    intact(copy);
    assert.ok(copy.player.count >= ids.length);
});
test('119개로 성장한 거미의 재접속 직후 점프는 실제 돌과 발을 지면에서 들어 올린다', () => {
    const w = new World(2),
        a = w.player;
    w.hunt.reward(132);
    while (a.count < a.slots.length) {
        const s = w.nearest(a.p, 50);
        w.take(s);
        a.seat(s);
    }
    assert.equal(a.count, 119);
    const copy = World.restore(JSON.parse(JSON.stringify(w.save())), 0);
    step(copy.player, 145);
    const r = copy.rig;
    const y = copy.player.stones[0].p.y;
    copy.hunt.evade(false);
    step(copy.player, 40);
    assert.ok(copy.player.stones[0].p.y > y + 0.7);
    assert.equal(r.balance.contacts.length, 0);
    assert.ok(r.feet.every((c) => c.tip.p.y > c.tip.r + 0.3));
    step(copy.player, 160);
    assert.equal(r.mode, 'walk');
});
test('급한 교전 중 공격 직후에도 점프가 시작되고 미리 입력한 착지 회피는 한 번만 수행된다', () => {
    const { w, a, b } = duel();
    w.hunt.attack(a, b, -1, 0.3);
    fight(w, a, b, 45);
    assert.ok(a.action?.hit);
    w.hunt.evade(false);
    assert.ok(a.rig.flight);
    assert.ok(!a.action);
    while (a.rig.flight && a.rig.flight.phase < 0.92) fight(w, a, b, 1);
    assert.ok(a.rig.flight);
    w.hunt.evade(true);
    assert.ok(w.hunt.pending);
    fight(w, a, b, 25);
    assert.ok(a.rig.flight?.dodge);
    fight(w, a, b, 120);
    assert.ok(!a.rig.flight && !w.hunt.pending);
});
test('신체에 아직 붙지 않은 돌은 조준 대상에서 제외한다', () => {
    const w = new World(),
        b = w.near[0];
    const s = w.nearest(b.p, 30);
    w.take(s);
    s.launch(b.slots[b.field.reserved++], b.rig);
    b.stones.push(s);
    const out = new Float32Array(w.length);
    w.write(out);
    let k = INST;
    while (k < out[META + 8] && out[k + 11] !== s.id) k += WIDTH;
    assert.ok(k < out[META + 8]);
    assert.equal(out[k + 13], -2);
});
for (const role of ['공격자', '피격자'])
    test(role + ' · 명중 후 타격 정지 종료, 점프와 회피를 반복해도 움직인다', () => {
        const { w, a, b } = duel();
        const [attacker, target] = role === '공격자' ? [a, b] : [b, a];
        assert.ok(w.hunt.attack(attacker, target, -1, 1));
        let hit = false;
        for (let tick = 0; tick < 330; tick++) {
            fight(w, a, b, 1);
            if (a.freeze > 0 && b.freeze > 0) hit = true;
            assert.ok(a.freeze >= 0 && b.freeze >= 0);
        }
        assert.ok(hit);
        assert.equal(a.freeze, 0);
        assert.equal(b.freeze, 0);
        for (const dodge of [true, false, true, false]) {
            a.rig.move(1, 0);
            w.hunt.evade(dodge);
            a.rig.move(0, 0);
            assert.equal(a.rig.flight?.dodge, dodge);
            const x = a.p.x;
            fight(w, a, b, 180);
            assert.ok(a.p.x > x + 0.3);
            assert.equal(a.rig.flight, null);
        }
        intact(w);
    });

import { SolidBatch } from './src/batch.js';
import { Targets } from './src/targets.js';
import { HUD, MAP } from './src/island.js';
import { Color, DodecahedronGeometry, PlaneGeometry, Matrix4 } from 'three';

for (const geometry of [new DodecahedronGeometry(1), new PlaneGeometry(1, 1)]) {
    test(geometry.type + ' · 묶음 렌더링의 모든 삼각형 좌표, 색, 감소한 표시 개수를 검증한다', () => {
        const mesh = new InstancedMesh(geometry, undefined, 2),
            o = new Object3D();
        const batch = new SolidBatch(mesh);
        for (let i = 0; i < 2; i++) {
            o.position.set(i * 3, 1, -2);
            o.rotation.set(0.8, -i, 0.3);
            o.scale.set(1, 2.3, 0.4);
            o.updateMatrix();
            mesh.setMatrixAt(i, o.matrix);
            mesh.setColorAt(i, new Color(i, 1, 0));
        }
        batch.update(mesh);
        const g = batch.geometry,
            n = geometry.index?.count ?? geometry.attributes.position.count;
        assert.equal(g.drawRange.count, n * 2);
        for (let i = 0; i < 2; i++) {
            const m = new Matrix4();
            mesh.getMatrixAt(i, m);
            for (let j = 0; j < n; j++) {
                const v = new Vector3()
                    .fromBufferAttribute(geometry.attributes.position, geometry.index?.getX(j) ?? j)
                    .applyMatrix4(m);
                const ix = g.index.getX(i * n + j);
                assert.ok(v.distanceTo(new Vector3().fromBufferAttribute(g.attributes.position, ix)) < 1e-5);
                assert.equal(g.attributes.color.getX(ix), i);
            }
        }
        mesh.count = 1;
        batch.update(mesh);
        assert.equal(g.drawRange.count, n);
    });
}
function targetScene(items) {
    const targets = new Targets(),
        cam = new OrthographicCamera(-4, 4, 3, -3, 0.1, 30);
    cam.position.z = 10;
    cam.updateMatrixWorld();
    const frame = new Float32Array(INST + WIDTH * items.length),
        mesh = new InstancedMesh(undefined, undefined, items.length);
    frame[HUD + 19] = 3.3;
    frame[META + 1] = items.length - 1;
    targets.begin(frame);
    items.forEach(([id, slot, x, z], i) => {
        const k = INST + i * WIDTH;
        frame.set([id, 0, 0, 0, id], MAP + i * 5);
        frame.set([id, slot, 2, 3], k + 12);
        mesh.setMatrixAt(i, new Matrix4().makeScale(0.1, 0.1, 0.1).setPosition(x, 0, z));
        targets.add(frame, k, i);
    });
    targets.project(mesh, cam, 800, 600);
    frame.fill(-1);
    return targets;
}
test('표시된 돌의 좌표로 고르고 워커 버퍼 재사용 후에도 부위를 유지한다', () => {
    const t = targetScene([
        [2, 17, 0, 0],
        [4, 3, 1, 0],
    ]);
    assert.deepEqual(t.pick(400, 300), { target: 2, slot: 17, zone: 2, mood: 3, far: false });
    assert.equal(t.pick(500, 300).far, true);
    assert.equal(t.pick(421, 300).slot, 17);
    assert.equal(t.pick(432, 300), null);
    assert.equal(t.pick(432, 300, true).slot, 17);
    assert.equal(t.pick(450, 300, true), null);
});
test('겹친 돌은 앞쪽 우선, 직접 클릭이 가장자리 보정보다 우선이다', () => {
    const t = targetScene([
        [2, 12, 0, 0],
        [3, 13, 0.05, 1],
        [4, 14, 0.2, 2],
    ]);
    assert.equal(t.pick(400, 300).slot, 13);
    assert.equal(t.pick(420, 300).slot, 14);
});
test('바닥과 흡수 중인 돌은 선택하지 않고 노출된 심장은 선택한다', () => {
    const t = targetScene([
        [0, -1, 0, 0],
        [2, -2, 0, 1],
        [3, -1, 1, 1],
    ]);
    assert.equal(t.pick(400, 300), null);
    assert.equal(t.pick(500, 300).slot, -1);
});
test('표시된 공격 거리가 실제 기본 공격 진입 경계와 일치한다', () => {
    const { w, a, b } = duel(),
        frame = new Float32Array(w.length);
    w.write(frame);
    const reach = frame[HUD + 19];
    assert.ok(reach > 0);
    b.p.copy(a.p);
    b.p.x += reach + 0.01;
    assert.equal(w.hunt.attack(a, b, -1), false);
    b.p.x -= 0.02;
    assert.equal(w.hunt.attack(a, b, -1), true);
});

function testView(w, h, width, height) {
    const mesh = () => new InstancedMesh(undefined, undefined, MAX + CAP);
    return Object.assign(Object.create(View.prototype), {
        desc: w.description,
        history: h,
        targets: new Targets(),
        stones: mesh(),
        shadow: mesh(),
        width,
        height,
        aspect: width / height,
        zoom: 1,
        span: 0,
        focus: new Vector3(),
        cam: new OrthographicCamera(-1, 1, 1, -1, 0.1, 90),
        joints: {},
        lines: {},
        heart: new Object3D(),
        renderer: {
            render(scene, camera) {
                camera.updateMatrixWorld();
            },
        },
        fx: { begin() {}, burst() {} },
        terrain: { ripple() {} },
    });
}
test('이동 중인 사족에 접근해 화면 좌표로 머리를 고르고 강타까지 같은 부위를 유지한다', () => {
    const w = new World(),
        view = testView(w, new StoneHistory(w.rocks.length), 1280, 720);
    let a = new Float32Array(w.length),
        b = new Float32Array(w.length);
    const play = (ticks) => {
        for (let i = 0; i < ticks; i++) {
            w.tick();
            if (i % 2 === 1 || i === ticks - 1) {
                w.write(b);
                view.render(a, b, 0.5, 16);
                [a, b] = [b, a];
            }
        }
    };
    play(320);
    w.rig.move(-1, 0);
    w.hunt.evade(true);
    play(75);
    w.rig.move(0, 0);
    play(30);
    const clicked = view.pick(a, 567, 394);
    assert.equal(clicked.zone, 1);
    assert.equal(clicked.far, false);
    w.hunt.start();
    play(90);
    w.hunt.release(clicked.target, clicked.slot);
    assert.equal(w.player.action.b.id, clicked.target);
    assert.equal(w.player.action.id, clicked.slot);
    play(55);
    assert.ok(w.hunt.xp > 0);
    assert.match(w.hunt.event, /머리 파손/);
});

test('귀향 · 실제 이동과 도약, 강타 입력으로 양쪽 새끼를 구하고 사슬을 끊어 두 결말까지 간다', () => {
    const w = new World();
    const travel = (x, z, t) => {
        w.rig.move(x, z);
        step(w, t);
        intact(w);
    };
    const smash = (i) => {
        w.rig.move(0, 0);
        w.hunt.start();
        step(w, 90);
        w.hunt.release(-10 - i, -1);
        step(w, 110);
        assert.ok(w.tide.bits & (1 << i), i + '번 닻 · ' + w.hunt.event);
        intact(w);
    };
    travel(-1, -1, 350);
    travel(-1, 0, 1650);
    travel(0, 0, 220);
    assert.equal(w.tide.open, 1);
    smash(0);
    const resume = World.restore(w.save(), 0);
    assert.equal(resume.tide.bits, 1);
    intact(resume);
    travel(1, -1, 950);
    travel(1, 0, 4300);
    travel(0, 0, 150);
    assert.equal(w.tide.open, 1);
    w.hunt.evade(false);
    step(w, 140);
    assert.equal(w.tide.open, 3);
    smash(1);
    travel(-1, 0, 1450);
    travel(-1, 1, 980);
    smash(3);
    travel(-1, 0, 1080);
    smash(2);
    travel(1, -1, 870);
    travel(0, -1, 180);
    smash(4);
    assert.equal(w.tide.bits, 31);
    const alt = World.restore(w.save(), 0);
    travel(-1, 1, 1600);
    travel(0, 1, 750);
    travel(-1, 1, 500);
    assert.equal(w.tide.ending, 1);
    assert.ok(World.restore(w.save(), 0).tide.paused);
    for (let i = 0; i < 300 && !alt.tide.ending; i++) {
        const p = alt.player.p;
        alt.rig.move(
            Math.sign(14 - p.x) * (Math.abs(14 - p.x) > 0.5),
            Math.sign(10 - p.z) * (Math.abs(10 - p.z) > 0.5),
        );
        step(alt, 30);
    }
    assert.equal(alt.tide.ending, 2);
    intact(alt);
});
test('봉인이 남거나 사거리가 멀면 공격이 닻을 깨지 않는다', () => {
    const w = new World();
    step(w, 300);
    w.tide.strike(0, 1);
    assert.equal(w.tide.bits, 0);
    w.tide.open = 1;
    w.hunt.start();
    step(w, 90);
    w.hunt.release(-10, -1);
    step(w, 100);
    assert.equal(w.tide.bits, 0);
    assert.equal(w.tide.cracks[0], 0);
    const legacy = w.save();
    delete legacy.tide;
    assert.equal(World.restore(legacy, 0).tide.open, 0);
});
test('파동은 유도 후 이탈해야 닻을 깨고 피격하면 돌을 땅으로 돌려보낸다', () => {
    const w = new World();
    step(w, 220);
    const t = w.tide;
    t.bits = 3;
    t.open = 3;
    const p = w.player,
        n = p.count;
    t.pulse = { x: p.p.x, z: p.p.z, left: 1 };
    w.tick();
    assert.ok(p.count < n);
    intact(w);
    assert.equal(t.bits, 3);
    t.pulse = { x: 5, z: -5, left: 1 };
    w.tick();
    assert.equal(t.bits, 11);
    intact(w);
});
for (const [form, name] of names.entries())
    test(name + ' · 신경망 구동과 실제 타격 끝점의 접근을 검증한다', () => {
        const w = new World(form),
            a = w.player;
        a.field.cooldown = 100;
        while (a.count < a.base) {
            const s = w.nearest(a.p, 60, 0);
            w.take(s);
            a.seat(s);
        }
        step(a, 340);
        const b = w.tide.posts[0];
        w.tide.open = 1;
        b.p.set(0, 0, 2.6);
        b.rig.core.p.set(0, 1, 2.6);
        assert.ok(w.hunt.attack(a, b, -1, 1));
        const strike = a.action.strike;
        assert.equal(!!strike.limb, form !== 3);
        let gap = Infinity,
            blend = 0;
        for (let i = 0; i < 150; i++) {
            w.hunt.step(a);
            gap = Math.min(gap, strike.node.p.distanceTo(b.rig.core.p));
            blend = Math.max(blend, strike.weight);
        }
        assert.ok(gap < 0.65 && blend > 0.8);
        assert.equal(w.tide.bits, 1);
        assert.equal(a.rig.strike, null);
    });
import { Reef } from './src/reef.js';
import { TALE } from './src/island.js';
import { Scene } from 'three';
test('고래, 닻과 파동이 두 묶음에 들어가며 빈 장면에 이전 메시가 남지 않는다', () => {
    const scene = new Scene(),
        reef = new Reef(scene),
        d = new Float32Array(2200);
    d[TALE] = 3;
    d[TALE + 2] = 28;
    d[TALE + 5] = 110;
    reef.update(d);
    assert.equal(scene.children.length, 2);
    for (const m of [reef.mesh, reef.rings]) {
        assert.ok(m.count && m.count <= m.instanceMatrix.count);
        assert.equal(m.stream.geometry.drawRange.count, m.count * m.stream.stride);
    }
    d[0] = 45;
    d[TALE + 5] = 0;
    reef.update(d);
    assert.ok(scene.children.every((m) => !m.visible));
});
