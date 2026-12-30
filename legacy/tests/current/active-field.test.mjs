import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RuntimeSession } from '../../src/runtime-session.js';
import { ActiveField } from '../../src/active-field.js';
import { Valley, attractionRange } from '../../src/world.js';

test('instant entry assembles real stones while stationary in every form', () => {
    for (let form = 0; form < 4; form++) {
        const session = new RuntimeSession(79, 0, false, false, true);
        session.frames = { boundary() {}, flush() {} };
        const w = session.w;
        let calls = 0;
        const tick = w.tick.bind(w);
        w.tick = () => {
            calls++;
            tick();
        };
        session.control({ type: 'form', form });
        assert.equal(calls, 0);
        assert.equal(w.phase, 1);
        assert.equal(w.p.form, form);
        assert.equal(w.p.ids.length, 0);
        for (let i = 0; i < 35; i++) w.tick();
        assert.ok(w.p.ids.length > 0);
        for (const id of w.p.ids) assert.equal(w.rockMotion.owner[id], w.p.id);
        assert.ok(w.field.actors.length < w.actors.length);
        assert.ok(w.field.minerals.length < w.rocks.length);
    }
});
test('wake band prevents toggling and a pending pull keeps its first receiver awake', () => {
    const w = new Valley(79);
    ActiveField.start(w);
    const a = w.rival,
        f = w.field;
    a.y = w.p.y;
    for (const [dx, expected] of [
        [600, false],
        [500, true],
        [600, true],
        [650, false],
    ]) {
        a.x = w.p.x + dx;
        assert.equal(f.select(w).includes(a), expected);
    }
    w.rockMotion.claim[w.wedge.id] = a.id;
    assert.ok(f.select(w).includes(a));
    assert.ok(f.loose(w, attractionRange).includes(w.wedge));
});
test('distant resting stones sleep while flights and impacts remain physical', () => {
    const w = new Valley(79);
    ActiveField.start(w);
    const r = w.rock(3100, 1300, 0),
        m = w.rockMotion;
    const active = () => w.field.loose(w, attractionRange).includes(r);
    m.vx[r.id] = m.vy[r.id] = m.vz[r.id] = m.grace[r.id] = 0;
    assert.equal(active(), false);
    m.shot[r.id] = 1;
    assert.ok(active());
    m.shot[r.id] = 0;
    m.vz[r.id] = -2;
    assert.ok(active());
    m.vz[r.id] = 0;
    r.debrisImpact = {};
    assert.ok(active());
});
