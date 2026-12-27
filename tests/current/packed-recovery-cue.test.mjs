import assert from 'node:assert/strict';
import * as A from '../../src/recovery-cue.js';
import * as B from '../../src/recovery-cue.js';
import { SIZE, AK, RK, BK, VK, read, readPacked, packedRockTable, rockAt } from '../../src/frame-read.js';
let checks = 0;
const equal = (a, b, m) => {
    assert.deepStrictEqual(a, b, m);
    checks++;
};
const player = {
    id: 0,
    x: 900,
    y: 900,
    z: 0,
    groundZ: 0,
    grounded: 1,
    coreScale: 1,
    attractRange: 60,
    coreStage: 2,
    n: 0,
    life: 1,
    air: 0,
    mass: 1,
};
const rock = (id, extra = {}) => ({
    id,
    x: 900 + id * 2,
    y: 900,
    z: 4,
    k: 0,
    owner: -1,
    spent: 0,
    shot: 0,
    special: 0,
    claim: -1,
    serial: 1000 + id,
    generation: 1,
    ...extra,
});
function packet(actors, rocks, tick = 12, veins = [], barriers = [], waterSiteId = -1, phase = 1) {
    const bytes = new Uint8Array(SIZE),
        f = new Float32Array(bytes.buffer);
    let i = 0;
    for (const v of [
        tick,
        phase,
        0,
        0,
        0,
        0,
        actors.length,
        rocks.length,
        barriers.length,
        veins.length,
        waterSiteId === 1 ? -18 : -9999,
        waterSiteId,
    ])
        f[i++] = v;
    for (const [rows, fields] of [
        [actors, AK],
        [rocks, RK],
        [barriers, BK],
        [veins, VK],
    ])
        for (const row of rows) for (const key of fields) f[i++] = Object.hasOwn(row, key) ? row[key] : 0;
    return bytes;
}
function frames(rocks, opts = {}) {
    const bytes = packet(
        opts.actors ?? [player],
        rocks,
        opts.tick ?? 12,
        opts.veins ?? [],
        opts.barriers ?? [],
        opts.waterSiteId ?? -1,
        opts.phase ?? 1,
    );
    const plain = read(bytes),
        packed = readPacked(bytes),
        packedA = readPacked(bytes);
    // Same physical buffer returned/recycled. Both snapshots must remain owned.
    bytes.fill(0xff);
    return { plain, packed, packedA };
}
const count = (f) => packedRockTable(f).rows.filter(Boolean).length;
let denseStats = null;
const compare = (rocks, options = {}, prev = null) => {
    const { plain, packed, packedA } = frames(rocks, options);
    const expected = A.recoveryCue(plain, plain.actors[0], prev);
    const actual = B.recoveryCue(packed, packed.actors[0], prev);
    equal(actual, expected, 'packed vs old plain');
    equal(A.recoveryCue(packedA, packedA.actors[0], prev), expected, 'old packed vs plain');
    equal(B.recoveryCue(plain, plain.actors[0], prev), expected, 'generic fixture path');
    if (actual) assert.ok(packedRockTable(packed).rows.includes(actual));
    return { expected, actual, materialized: count(packed), baseline: count(packedA), packed };
};
// Dense, eligible actual numeric rows: closest valid target, 1 needed row.
let rocks = Array.from({ length: 1100 }, (_, i) => rock(i, { x: 930 + i * 0.4, y: 900 + (i % 5) * 0.25 }));
let d = compare(rocks);
assert.ok(d.expected);
assert.equal(d.materialized, 1);
denseStats = { rows: 1100, new: d.materialized, materializedFieldsNew: d.materialized * RK.length };
compare(rocks, {}, rocks[6]); // retained within hysteresis
compare(rocks, {}, { ...rocks[6], generation: 2 }); // stale generation
compare(rocks, {}, { ...rocks[6], serial: 7878 }); // stale serial
// Eligible height but actual floor route rejects, then valid next.
d = compare([rock(0, { x: 902, z: 35 }), rock(1, { x: 970, z: 4 }), rock(2, { x: 977, z: 4 })]);
equal(d.expected?.id, 1);
equal(d.materialized, 2);
// Body not bare, dead, airborne, wrong phase all avoid any materialization.
for (const p of [
    { ...player, n: 2 },
    { ...player, air: 1 },
    { ...player, life: 0 },
]) {
    d = compare(rocks, { actors: [p] });
    equal(d.actual, null);
    equal(d.materialized, 0);
}
d = compare(rocks, { phase: 0 });
equal(d.actual, null);
equal(d.materialized, 0);
d = compare([
    rock(0, { owner: 4 }),
    rock(1, { spent: 1 }),
    rock(2, { shot: 1 }),
    rock(3, { special: 1 }),
    rock(4, { z: 41 }),
    rock(5, { k: 3 }),
    rock(6, { claim: 2 }),
]);
equal(d.actual, null);
equal(d.materialized, 0);
d = compare([rock(0, { claim: 0 }), rock(1, { claim: 4 }), rock(2, { claim: NaN })]);
equal(d.expected?.id, 0);
compare([]);
compare([rock(2, { x: 925 }), rock(0, { x: 925 }), rock(1, { x: 925 })]); // score tie id
compare([rock(1, { x: 925, serial: 1 }), rock(1, { x: 925, serial: 2 })]); // exact tie stable ordinal
// Preserve materialized row identity and legacy read-only behavior if a caller had already read one.
{
    const { plain, packed } = frames([rock(0, { x: 930 }), rock(1, { x: 932 })]);
    const row = rockAt(packed, 0);
    assert.equal(B.recoveryCue(packed, packed.actors[0]), row);
    equal(row, A.recoveryCue(plain, plain.actors[0]));
}
// Restore generic fixtures without terrain arrays.
{
    const frame = { phase: 1, actors: [player], rocks: [rock(3, { x: 900 }), rock(4, { x: 899 })] };
    equal(B.recoveryCue(frame, player), A.recoveryCue(frame, player));
    equal(B.recoveryCue(frame, player, frame.rocks[1]), A.recoveryCue(frame, player, frame.rocks[1]));
}
const old = A.createRecoveryReadout(),
    next = B.createRecoveryReadout();
let maxMaterialized = 0;
for (let i = 0; i < 80; i++) {
    const water = i % 4 === 3,
        fault = i % 4 === 2;
    const p = {
        ...player,
        x: water ? 2515 : fault ? 1750 : 900,
        y: water ? 1280 : fault ? 1450 : 900,
        z: 0,
        groundZ: 0,
        coreStage: i % 5,
    };
    const foes = Array.from({ length: 3 }, (_, j) => ({
        ...player,
        id: j + 1,
        n: 3 + j,
        life: 1,
        x: p.x + j * 27,
        y: p.y + 45 - j * 12,
    }));
    let n = [14, 113, 1100, 30, 100, 2, 777, 0][i % 8];
    const rs = Array.from({ length: n }, (_, j) =>
        rock(j, {
            x: p.x + 7 + ((j * 19.241) % 111),
            y: p.y - 46 + ((j * 11.51) % 94),
            z: j % 9 === 0 ? 35 : 4,
            k: j % 5,
            claim: j % 11 === 0 ? 2 : -1,
            owner: j % 13 === 0 ? 2 : -1,
            spent: j % 17 === 0 ? 1 : 0,
            shot: j % 19 === 0 ? 1 : 0,
            generation: 1 + Math.floor(i / 8),
            serial: 1000 + j + 10000 * Math.floor(i / 8),
        }),
    );
    const { plain, packed } = frames(rs, {
        actors: [p, ...foes],
        tick: i === 51 ? 3 : i,
        waterSiteId: water ? 1 : -1,
        barriers: [{ x: p.x + 36, y: p.y - 20, r: 12, need: 99, kind: 0, broken: 0 }],
        veins: water
            ? [{ id: 50, x: 2597, y: 1180, size: 28, support: 1, state: 1, height: 0, base: -66 }]
            : fault
              ? [{ id: 40, x: 1848, y: 1441, size: 31, support: 1, state: 1, height: 0, base: -66 }]
              : [],
    });
    const expected = old.update(plain, plain.actors[0]),
        actual = next.update(packed, packed.actors[0]);
    equal(actual, expected, 'readout scratch growth/shrink/rewind');
    assert.equal(next.update(packed, packed.actors[0]), actual);
    checks++;
    maxMaterialized = Math.max(maxMaterialized, count(packed));
    if (i === 34) {
        old.reset();
        next.reset();
    }
}
console.log(
    JSON.stringify({ exact: true, checks, denseStats, maxMaterialized, readoutFrames: 80, transportRecycled: true }),
);
