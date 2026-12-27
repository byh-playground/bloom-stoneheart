import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Valley, canLeap, forecastLeap } from '../../src/world.js';
import { receiverIdentity } from '../../src/magnetic-arrival.js';
import {
    actualContactReentry,
    reservationMayAcquire,
    rememberMagneticFailure,
    startingReservation,
    reservationProgress,
} from '../../src/magnetic-reservation.js';
import {
    RockMotionColumns,
    rockOwner,
    rockSlot,
    rockClaim,
    rockSpent,
    rockShot,
} from '../../src/rock-motion-columns.js';
import { ownerTopologyRevision, initOwnerIds, appendOwnerId, removeOwnerId } from '../../src/owner-id-table.js';
const controls = JSON.parse(
    fs.readFileSync(new URL('./attachment-input-fixture.json', import.meta.url), 'utf8'),
).commands;
test('failed actual receiver is not perpetually reacquired: generation, real contact and true progress guards', () => {
    const a = { id: 0, form: 1 },
        r = { id: 0, serial: 9, generation: 2, x: 0.05, y: 0, z: 0.05 },
        s = { x: 0, y: 0, z: 0, articulatedReceiver: true };
    initOwnerIds(a);
    const k = receiverIdentity(a, s, r);
    appendOwnerId(a, 1);
    removeOwnerId(a, 0);
    const key = receiverIdentity(a, s, r);
    assert.notEqual(k, key);
    rememberMagneticFailure(r, 0, key, s, 'terminal-rejected');
    assert.equal(reservationMayAcquire(r, 0, key, s, 0.1), false);
    let calls = 0;
    assert.equal(
        actualContactReentry(r, s, 0.1, () => {
            calls++;
            return false;
        }),
        false,
    );
    assert.equal(
        actualContactReentry(r, s, 0.1, () => {
            calls++;
            return true;
        }),
        true,
    );
    r.x = 0.101;
    assert.equal(
        actualContactReentry(r, s, 0.1, () => {
            calls++;
            return true;
        }),
        false,
    );
    r.x = 0.05;
    r.z = 0.101;
    assert.equal(
        actualContactReentry(r, s, 0.1, () => {
            calls++;
            return true;
        }),
        false,
    );
    assert.equal(calls, 2);
    r.generation++;
    assert.equal(reservationMayAcquire(r, 0, key, s, 0.1), true);
    r.generation--;
    r.x = 10;
    r.z = 0;
    const state = { owner: 0, key, tick: 10, omega: 12, target: s, targetVelocity: { vx: 0, vy: 0, vz: 0 } },
        m = { vx: new Float64Array(1), vy: new Float64Array(1), vz: new Float64Array(1) };
    startingReservation(r, state, null, 0.1, 0.05, m);
    state.tick = Math.ceil(state.reservation.deadline / 0.05) + 1;
    assert.equal(reservationProgress(r, state, 0.05, m), false);
    assert.equal(reservationMayAcquire(r, 0, key, s, 0.1), false);
    // Natural approach is a new actual opportunity; no time-based forced retry.
    r.x = 9;
    assert.equal(reservationMayAcquire(r, 0, key, s, 0.1), true);
});
test('native Float64 center drives the same failed receiver/re-entry/progress policy', () => {
    const r = { id: 0, serial: 9, generation: 2 },
        s = { x: 0, y: 0, z: 0, articulatedReceiver: true },
        key = 'native-slot',
        m = new RockMotionColumns();
    m.allocate(r.id, r.generation, 0);
    m.setPosition(r.id, 0.05, 0, 0.05);
    rememberMagneticFailure(r, 0, key, s, 'terminal-rejected', m);
    assert.equal(reservationMayAcquire(r, 0, key, s, 0.1, m), false);
    let calls = 0;
    assert.equal(
        actualContactReentry(
            r,
            s,
            0.1,
            () => {
                calls++;
                return false;
            },
            m,
        ),
        false,
    );
    assert.equal(
        actualContactReentry(
            r,
            s,
            0.1,
            () => {
                calls++;
                return true;
            },
            m,
        ),
        true,
    );
    m.setPosition(r.id, 0.101, 0, 0.05);
    assert.equal(
        actualContactReentry(
            r,
            s,
            0.1,
            () => {
                calls++;
                return true;
            },
            m,
        ),
        false,
    );
    m.setPosition(r.id, 0.05, 0, 0.101);
    assert.equal(
        actualContactReentry(
            r,
            s,
            0.1,
            () => {
                calls++;
                return true;
            },
            m,
        ),
        false,
    );
    assert.equal(calls, 2);
    m.setPosition(r.id, 10, 0, 0);
    const state = { owner: 0, key, tick: 10, omega: 12, target: s, targetVelocity: { vx: 0, vy: 0, vz: 0 } };
    startingReservation(r, state, null, 0.1, 0.05, m);
    state.tick = Math.ceil(state.reservation.deadline / 0.05) + 1;
    assert.equal(reservationProgress(r, state, 0.05, m), false);
    assert.equal(reservationMayAcquire(r, 0, key, s, 0.1, m), false);
    m.setPosition(r.id, 9, 0, 0);
    assert.equal(reservationMayAcquire(r, 0, key, s, 0.1, m), true);
    for (const k of ['x', 'y', 'z']) assert.ok(!Object.hasOwn(r, k));
    // A detached same numeric ID may not read the authoritative row by accident.
    const detached = { ...r, x: 0.05, y: 0, z: 0.05 };
    assert.equal(
        actualContactReentry(detached, s, 0.1, () => true),
        true,
    );
    assert.equal(
        actualContactReentry(r, s, 0.1, () => true, m),
        false,
    );
});
test('growable ordered ownership has no reservation-imposed body count cap', () => {
    const a = {};
    initOwnerIds(a);
    for (let i = 0; i < 1000; i++) appendOwnerId(a, i);
    assert.equal(a.ids.length, 1000);
    assert.ok(a.ids instanceof Int32Array);
    assert.equal(ownerTopologyRevision(a), 1001);
    assert.deepEqual(
        Array.from(a.ids),
        Array.from({ length: 1000 }, (_, i) => i),
    );
});
for (const form of [0, 1, 2, 3])
    test(
        'real ordinary ' + form + ' movement, competing actor reservations, paid IDs and voluntary loss/rebuild',
        () => {
            const w = new Valley(79, { form: 0, gallery: true, reef: true });
            w.command({ type: 'form', form });
            let ci = 0,
                prePaid = 0,
                postPaid = 0,
                leap = null,
                land = false,
                maxN = 0,
                multiactor = 0,
                checks = 0;
            const spent = new Set();
            while (w.t < 500 && w.p.life) {
                while (ci < controls.length && controls[ci].tick === w.t) {
                    w.command(controls[ci++]);
                }
                if (w.t === 410) {
                    assert.equal(canLeap(w.p), true, 'actual legal sacrifice');
                    if (form === 0 || form === 3) {
                        // The captured legacy heading crosses the actual tunnel wall.
                        // Batch growth changes earlier ecology/shape. Current source replay
                        // proves this exact original trajectory invalid for forms 0 and 3.
                        // Require atomic rejection before the verified ordinary east choice.
                        const state = () => ({
                            ids: Array.from(w.p.ids),
                            mass: w.p.mass,
                            repair: w.p.repair,
                            corePower: w.p.corePower,
                            leapCd: w.p.leapCd,
                            air: w.p.air,
                            x: w.p.x,
                            y: w.p.y,
                            z: w.p.z,
                            vx: w.p.vx,
                            vy: w.p.vy,
                            vz: w.p.vz,
                            events: structuredClone(w.events),
                            rocks: w.rocks.map((r) => [
                                r.id,
                                r.serial,
                                r.generation,
                                rockOwner(w, r),
                                rockSlot(w, r),
                                rockClaim(w, r),
                                rockSpent(w, r),
                                rockShot(w, r),
                            ]),
                        });
                        const before = state();
                        assert.equal(
                            forecastLeap(w, w.p).valid,
                            false,
                            'captured original trajectory is physically forbidden',
                        );
                        w.command({ type: 'leap' });
                        assert.deepEqual(
                            state(),
                            before,
                            'forbidden original command must not spend or alter ownership/authority',
                        );
                        w.command({ type: 'move', x: 1, y: 0 });
                        const alternate = forecastLeap(w, w.p);
                        assert.equal(alternate.valid, true, 'actual east-facing trajectory is legal');
                        assert.ok(alternate.build > 0);
                    } else {
                        const original = forecastLeap(w, w.p);
                        assert.equal(original.valid, true, 'current original legal trajectory');
                        assert.ok(original.build > 0);
                    }
                    w.command({ type: 'leap' });
                }
                if (w.t === 420) w.command({ type: 'move', x: -1, y: 0 });
                const commandEvents = [...w.events];
                w.tick();
                if (w.phase === 1) {
                    const owners = new Set(),
                        reservations = new Map();
                    for (const r of w.rocks) {
                        if (rockClaim(w, r) >= 0) {
                            assert.equal(rockOwner(w, r), -1);
                            assert.ok(!rockSpent(w, r) && !rockShot(w, r));
                            assert.equal(r.magnetArrival.reservation.serial, r.serial);
                            assert.equal(r.magnetArrival.reservation.generation, r.generation);
                            const owner = rockClaim(w, r),
                                a = w.actors[owner],
                                state = r.magnetArrival;
                            const future = state.future,
                                slot = future?.slot ?? a.ids.length;
                            const row = reservations.get(owner) ?? { slots: new Set(), targets: new Set() };
                            const target = [state.target.x, state.target.y, state.target.z].join('/');
                            assert.equal(state.owner, owner);
                            assert.ok(!row.slots.has(slot), 'distinct actual receiver slot');
                            assert.ok(!row.targets.has(target), 'distinct actual receiver position');
                            row.slots.add(slot);
                            row.targets.add(target);
                            reservations.set(owner, row);
                            if (future) {
                                assert.equal(future.revision, ownerTopologyRevision(a));
                                assert.equal(future.count, a.ids.length);
                                assert.equal(future.slot, a.ids.length + future.prefix.length);
                                for (const f of future.prefix) {
                                    const predecessor = w.rocks[f.id];
                                    assert.equal(predecessor.serial, f.serial);
                                    assert.equal(predecessor.generation, f.generation);
                                    assert.equal(rockClaim(w, predecessor), owner);
                                    assert.equal(rockOwner(w, predecessor), -1);
                                }
                            }
                            owners.add(owner);
                        }
                        if (spent.has(r.serial)) {
                            assert.equal(rockOwner(w, r), -1);
                            assert.equal(rockSpent(w, r), true);
                            assert.equal(rockClaim(w, r), -1);
                        }
                    }
                    for (const [id, row] of reservations)
                        assert.ok(
                            row.slots.size <= Math.floor(w.actors[id].repair + 1e-8),
                            'actual repair-backed reservation prefix',
                        );
                    if (owners.size > 1) multiactor++;
                    for (const a of w.actors) {
                        assert.equal(new Set(a.ids).size, a.ids.length);
                        for (let i = 0; i < a.ids.length; i++) {
                            const r = w.rocks[a.ids[i]];
                            assert.equal(rockOwner(w, r), a.id);
                            assert.equal(rockSlot(w, r), i);
                            assert.equal(rockClaim(w, r), -1);
                            assert.ok(!rockSpent(w, r) && !rockShot(w, r));
                            checks++;
                        }
                    }
                    for (const e of [...commandEvents, ...w.events])
                        if (e.who === 0) {
                            if (e.type === 'leap') {
                                assert.ok(!leap);
                                leap = e;
                                assert.ok(e.consumedSerials.length > 0);
                                for (const serial of e.consumedSerials) spent.add(serial);
                                assert.ok(Math.abs(e.coreAfter - e.coreBefore - e.gain) < 1e-8);
                            }
                            if (e.type === 'land') land = true;
                            if (e.type === 'attach') {
                                assert.ok(Math.abs(e.repairBefore - e.repairAfter - 1) < 1e-8);
                                assert.ok(!spent.has(e.serial));
                                if (leap) postPaid++;
                                else prePaid++;
                            }
                        }
                    maxN = Math.max(maxN, w.p.ids.length);
                }
                w.events = [];
            }
            assert.ok(w.p.life);
            assert.ok(prePaid > 0);
            assert.ok(maxN >= 4);
            assert.ok(multiactor > 0 && checks > 1000);
            assert.ok(leap && land);
            assert.ok(postPaid > 0, 'actual post-landing paid reconstruction in bounded controlled route');
            console.log({ form, prePaid, postPaid, maxN, spent: spent.size, multiactor, checks });
        },
    );
