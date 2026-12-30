import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Valley } from '../../src/world.js';
import { initOwnerIds, ownerTopologyRevision } from '../../src/owner-id-table.js';

// Explicit isolated controlled terrain: real native motion and ordered contacts,
// not synthetic terminal placement or fake paid events.
function fixture(form, n = 16, spread = false) {
    const w = new Valley(79, { form: 0, gallery: true, reef: true }),
        a = w.p;
    Object.assign(w, {
        phase: 1,
        surface: true,
        rocks: [],
        veins: [],
        barriers: [],
        actors: [a],
        fault: null,
        faultSites: [],
        water: null,
        reef: true,
    });
    Object.assign(a, {
        form,
        x: 1700,
        y: 1200,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        groundZ: 0,
        mass: 0,
        fx: 1,
        fy: 0,
        bodyX: 1,
        bodyY: 0,
        faceX: 1,
        faceY: 0,
        bodyYaw: 0,
        yaw: 0,
        rig: null,
        gait: null,
        footIds: undefined,
        poseReady: false,
        physicalFlat: false,
        unifiedLocal: false,
        snakeLoss: null,
        snakeWrap: undefined,
        articulatedSlots: undefined,
        bipedSlots: undefined,
        life: 1,
    });
    initOwnerIds(a);
    w.give(a, n, 0);
    w.input = { x: 0, y: 0 };
    for (let i = 0; i < 3; i++) {
        w.tick();
        w.events = [];
    }
    const seeds = spread
        ? [1, 4, 7, 10].map((j, i) =>
              w.rock(a.rig.segments[j].x + (i % 2 ? -5 : 5), a.rig.segments[j].y + (i % 2 ? -1 : 1) * (28 + i * 5), 0),
          )
        : [w.rock(1640, 1170, 0), w.rock(1640, 1230, 0)];
    if (!spread)
        for (let i = 0; i < 12; i++) {
            const q = (i * Math.PI * 2) / 12;
            seeds.push(w.rock(a.x + Math.cos(q) * 55, a.y + Math.sin(q) * 55, 0));
        }
    return { w, a, seeds };
}

function auditClaims(w, a, leases = new Map()) {
    const m = w.rockMotion,
        slots = new Set(),
        targets = new Set();
    const claims = w.rocks.filter((r) => m.claim[r.id] === a.id);
    for (const r of claims) {
        const st = r.magnetArrival,
            q = st.reservation,
            f = st.future,
            previous = leases.get(r.id);
        assert.equal(m.owner[r.id], -1);
        assert.ok(!m.spent[r.id] && !m.shot[r.id]);
        assert.equal(st.owner, a.id);
        assert.equal(q.serial, r.serial);
        assert.equal(q.generation, r.generation);
        assert.ok(Number.isFinite(q.deadline));
        const slot = f?.slot ?? a.ids.length;
        const target = [st.target.x, st.target.y, st.target.z].join('/');
        assert.ok(!slots.has(slot), 'distinct actual reserved slot');
        assert.ok(!targets.has(target), 'distinct real receive point');
        slots.add(slot);
        targets.add(target);
        if (f) {
            assert.equal(f.revision, ownerTopologyRevision(a));
            assert.equal(f.count, a.ids.length);
            assert.equal(f.slot, f.count + f.prefix.length);
            for (const predecessor of f.prefix) {
                const source = w.rocks[predecessor.id];
                assert.equal(source.serial, predecessor.serial);
                assert.equal(source.generation, predecessor.generation);
                assert.equal(m.claim[source.id], a.id);
                assert.equal(m.owner[source.id], -1);
            }
        }
        if (previous?.tick === w.t - 1 && previous.key === st.key && previous.deadline !== q.deadline)
            assert.ok(q.checkpoint + q.window < previous.checkpoint, 'continuing lease renews only by real approach');
        leases.set(r.id, { tick: w.t, key: st.key, deadline: q.deadline, checkpoint: q.checkpoint });
    }
    assert.equal(claims.length, targets.size, 'one real target per claim');
    for (let j = 0; j < a.ids.length; j++) {
        const id = a.ids[j];
        assert.equal(m.owner[id], a.id);
        assert.equal(m.slot[id], j);
        assert.equal(m.claim[id], -1);
    }
    assert.equal(new Set(a.ids).size, a.ids.length);
    return claims;
}

function collectPaid(w, seeds, paid) {
    for (const e of w.events)
        if (e.type === 'attach' && seeds.some((r) => r.serial === e.serial)) {
            assert.ok(!paid.has(e.serial), 'same actual loose serial paid once');
            assert.equal(e.seated, true);
            paid.add(e.serial);
        }
    w.events = [];
}

for (const form of [0, 1, 2, 3])
    test('mature form ' + form + ' pulls distinct real stones and pays actual contacts', () => {
        const { w, a, seeds } = fixture(form, 16, form === 3),
            paid = new Set(),
            leases = new Map();
        let peak = 0;
        for (let i = 0; i < 60; i++) {
            w.tick();
            peak = Math.max(peak, auditClaims(w, a, leases).length);
            if (form === 3) assert.ok(w.events.filter((e) => e.type === 'attach' && e.who === a.id).length <= 1);
            collectPaid(w, seeds, paid);
        }
        assert.ok(peak >= 2);
        assert.ok(paid.size >= (form === 3 ? 4 : 2));
        assert.ok(a.life);
    });

for (const form of [1, 2])
    test('form ' + form + ' releases invalid moving prefix after real vein, rival, or ownership loss', () => {
        for (const adverse of ['vein', 'rival', 'loss']) {
            const { w, a, seeds } = fixture(form, 24),
                paid = new Set(),
                leases = new Map();
            w.command({ type: 'move', x: 1, y: 0 });
            for (let i = 0; i < 3; i++) {
                w.tick();
                auditClaims(w, a, leases);
                collectPaid(w, seeds, paid);
            }
            const before = auditClaims(w, a, leases);
            const future = before.find((r) => r.magnetArrival.future);
            assert.ok(future && before.length > 1, 'actual active prefix before obstruction');
            const target = future.magnetArrival.target;
            const revision = ownerTopologyRevision(a);
            if (adverse === 'vein') w.vein(target.x, target.y, 1, 17);
            if (adverse === 'rival') w.actor(target.x, target.y, '#abc', 1);
            if (adverse === 'loss') w.detach(a, a.ids.at(-1));
            w.tick();
            const after = auditClaims(w, a, leases);
            if (adverse === 'vein' || adverse === 'rival') {
                assert.ok(after.length < before.length);
                assert.equal(w.rockMotion.claim[future.id], -1, 'invalid actual target released same tick');
            } else {
                assert.notEqual(ownerTopologyRevision(a), revision);
                for (const r of after)
                    if (r.magnetArrival.future) assert.notEqual(r.magnetArrival.future.revision, revision);
            }
            collectPaid(w, seeds, paid);
            w.command({ type: 'move', x: 0, y: 0 });
            for (let i = 0; i < 30; i++) {
                w.tick();
                auditClaims(w, a, leases);
                collectPaid(w, seeds, paid);
            }
        }
    });

test('actual recorded safe stock route visibly useful batch cadence without invented repair or duplicate slot', () => {
    const w = new Valley(79, { form: 0, gallery: true, reef: true });
    const controls = [
        [193, 0.9473684210526315, 0],
        [248, -0.6578947368421053, 0.6578947368421053],
        [261, 0, 0],
        [273, -0.9473684210526315, 0],
        [310, 0.9473684210526315, 0],
        [350, 0, 0],
    ];
    let ci = 0,
        peak = 0,
        sameTick = 0,
        paid = 0;
    const leases = new Map();
    while (w.t < 375) {
        if (controls[ci]?.[0] === w.t) {
            const [, x, y] = controls[ci++];
            w.command({ type: 'move', x, y });
        }
        w.tick();
        if (w.phase === 1) {
            peak = Math.max(peak, auditClaims(w, w.p, leases).length);
            const events = w.events.filter((e) => e.type === 'attach' && e.who === 0);
            sameTick = Math.max(sameTick, events.length);
            for (const e of events) assert.equal(e.seated, true);
            paid += events.length;
            assert.ok(!w.events.some((e) => e.type === 'chip' && e.who === 0));
        }
    }
    assert.equal(ci, controls.length);
    assert.ok(w.p.life);
    assert.ok(
        peak >= 3 && sameTick >= 3,
        'real simultaneous attraction and actual sequential physical arrivals in one tick',
    );
    assert.ok(paid >= 20 && w.p.ids.length >= 19, 'ordinary useful growth without chip in recorded route');
});

test('idle pickup needs no charge and admits multiple distinct contacts on all four forms', () => {
    for (const form of [0, 1, 2, 3]) {
        const { w, a, seeds } = fixture(form, 16, form === 3),
            paid = new Set(),
            leases = new Map();
        const initial = a.ids.length;
        assert.equal('repair' in a, false);
        for (let i = 0; i < 40; i++) {
            w.tick();
            auditClaims(w, a, leases);
            collectPaid(w, seeds, paid);
        }
        assert.ok(paid.size >= 2);
        assert.equal(a.ids.length, initial + paid.size);
        assert.equal('repair' in a, false);
    }
});

test('earlier pull survives closer rival then transfers on range exit and commits only once', () => {
    const w = new Valley(79),
        a = w.p;
    Object.assign(w, {
        phase: 1,
        surface: true,
        rocks: [],
        veins: [],
        barriers: [],
        actors: [a],
        fault: null,
        faultSites: [],
        water: null,
        reef: true,
    });
    Object.assign(a, { x: 1700, y: 1200, z: 0, mass: 0, grounded: true, groundZ: 0, life: 1, form: 0, corePower: 60 });
    initOwnerIds(a);
    const b = w.actor(1860, 1200, 1, 0);
    Object.assign(b, { corePower: 60, grounded: true, groundZ: 0, life: 1, form: 0 });
    const r = w.rock(1760, 1200, 0),
        m = w.rockMotion;
    w.tick();
    assert.equal(m.claim[r.id], a.id);
    b.x = 1790;
    w.tick();
    assert.equal(m.claim[r.id], a.id);
    w.tick();
    assert.equal(m.claim[r.id], a.id);
    a.x = 1550;
    w.tick();
    assert.equal(m.claim[r.id], b.id);
    let contacts = 0;
    for (let i = 0; i < 12; i++) {
        w.events = [];
        w.tick();
        contacts += w.events.filter((e) => e.type === 'attach' && e.serial === r.serial).length;
    }
    assert.equal(contacts, 1);
    assert.equal(m.owner[r.id], b.id);
    assert.ok(!a.ids.includes(r.id) && b.ids.includes(r.id));
});
