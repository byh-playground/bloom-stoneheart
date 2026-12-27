import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectLockedMineral, lockMarkerPose, paintLockedRockCue } from '../../src/render/mineral-lock-cue.js';
import { paintVein } from '../../src/render/terrain-entity-painter.js';
import {
    veinSpriteRect,
    looseSize,
    looseMaterialWidth,
    looseMaterialHeight,
} from '../../src/render/mineral-sprite-layout.js';
import { barrierKey, barrierSprites } from '../../src/barrier-look.js';
const rock = (id, x, y, extra = {}) => ({
    id,
    x,
    y,
    z: 3,
    owner: -1,
    k: 1,
    shot: 0,
    special: 0,
    spent: 0,
    shedSize: 0,
    shedRegion: -1,
    ...extra,
});
const realVein = { id: 26, x: 326, y: 1240, k: 0, hp: 12, maxHp: 12, size: 24, height: 32.4, state: 1 };
const hidden = rock(452, 326.2043686058092, 1223),
    visible = rock(342, 408.75069090335234, 1264.2502303011174);
function actual267(stones = [hidden, visible]) {
    // Actual original 390px f85: t267 authority and captured camera state.
    const zoom = 1.4000000413702838,
        x = 425.7016507692937,
        y = 1123.134476053406;
    return {
        f: { phase: 1 },
        p: { life: 1, coreStage: 0, x: 367.6651611328125, y: 1228.0404052734375 },
        stones,
        veins: [realVein],
        barriers: [],
        barrierLayouts: new Map(),
        S: (px, py, z = 0) => [195 + (px - x) * zoom, 844 * 0.47 + (0.62 * (py - y) - z) * zoom],
        zoom,
        w: 390,
        h: 844,
        mobile: true,
    };
}
function simple(stones, extra = {}) {
    return {
        f: { phase: 1 },
        p: { life: 1, coreStage: 0, x: 195, y: 400 },
        stones,
        veins: [],
        barriers: [],
        barrierLayouts: new Map(),
        S: (x, y, z = 0) => [x, y - z],
        zoom: 1,
        w: 390,
        h: 844,
        mobile: true,
        ...extra,
    };
}
test('actual t267 loose iron452 obscured by ordinary vein26, select actual exposed iron342 instead', () => {
    const view = actual267(),
        before = JSON.stringify(view.stones),
        target = selectLockedMineral(view);
    assert.equal(target, visible);
    assert.equal(JSON.stringify(view.stones), before);
    assert.ok(Math.abs(lockMarkerPose(hidden, view.S, view.zoom).x - 55.703800854890915) < 1e-9);
    assert.ok(Math.abs(lockMarkerPose(target, view.S, view.zoom).badgeY - 498.40647769305144) < 1e-9);
});
test('when actual loose target is obscured or its badge partially overlaps another ore, no false lock is drawn', () => {
    assert.equal(selectLockedMineral(actual267([hidden])), null);
    const r = rock(5, 195, 400),
        ore = { ...realVein, x: 221, y: 414 };
    assert.equal(selectLockedMineral(simple([r], { veins: [ore] })), null);
});
test('actual submitted tall and barrier relief envelopes exclude overlap without changing geometry', () => {
    const r = rock(5, 195, 400),
        tall = { ...realVein, x: 195, y: 465, size: 24, height: 90 };
    assert.equal(selectLockedMineral(simple([r], { veins: [tall] })), null);
    const barrier = { x: 195, y: 422, r: 30, kind: 0, broken: false },
        layout = new Map([[barrierKey(barrier), barrierSprites(barrier)]]);
    assert.equal(selectLockedMineral(simple([r], { barriers: [barrier], barrierLayouts: layout })), null);
    assert.equal(
        selectLockedMineral(simple([r], { barriers: [{ ...barrier, broken: true }], barrierLayouts: layout })),
        r,
    );
});
test('clear near next-tier target stays stable by exact distance and insertion order; no false authority', () => {
    const a = rock(5, 185, 400),
        b = rock(6, 205, 400),
        far = rock(4, 340, 400),
        view = simple([far, a, b]);
    assert.equal(selectLockedMineral(view), a);
    assert.equal(selectLockedMineral({ ...view, stones: [far, b, a] }), b);
    for (const changed of [{ owner: 0 }, { k: 0 }, { spent: 1 }, { special: 1 }, { shot: 1 }, { z: 13 }]) {
        assert.equal(selectLockedMineral(simple([rock(5, 195, 400, changed)])), null);
    }
    assert.equal(selectLockedMineral({ ...view, f: { phase: 0 } }), null);
    assert.equal(selectLockedMineral({ ...view, p: { ...view.p, life: 0 } }), null);
    assert.equal(selectLockedMineral({ ...view, p: { ...view.p, coreStage: 1 } }), null);
});
test('screen boundary and actual HUD safe bands do not paint clipped hint; desktop geometry also valid', () => {
    const r = rock(5, 195, 135),
        p = { life: 1, coreStage: 0, x: 195, y: 135 };
    assert.equal(selectLockedMineral(simple([r], { p })), null);
    assert.equal(selectLockedMineral(simple([r], { p, mobile: false, w: 1280, h: 720 })), r);
    const left = rock(5, 3, 400);
    assert.equal(selectLockedMineral(simple([left], { p: { ...p, x: 3, y: 400 } })), null);
});
test('badge is emitted only in the selected live rock draw and centered directly above that actual sprite', () => {
    const view = actual267(),
        r = visible,
        marks = [],
        noop = () => {},
        draw = { ...view, lock: r, ell: (...args) => marks.push(args), stroke: noop, poly: noop, ring: noop };
    paintLockedRockCue(hidden, draw);
    assert.equal(marks.length, 0);
    paintLockedRockCue(r, draw);
    assert.equal(marks.length, 1);
    const pose = lockMarkerPose(r, view.S, view.zoom);
    assert.equal(marks[0][0], pose.x);
    assert.equal(marks[0][1], pose.badgeY);
    assert.ok(pose.badgeY < pose.y);
});
test('real locked vein retains its own badge; ordinary vein does not get one', () => {
    const marks = [],
        noop = () => {},
        view = {
            f: { phase: 1, actors: [] },
            p: { life: 1, x: 326, y: 1240, coreStage: 0 },
            zoom: 1,
            fadeById: new Map(),
            events: [],
            sceneMs: 0,
            ageMs: noop,
            authoredMs: noop,
            phaseAge: noop,
            miningVfx: { strike: () => null },
            ell: (...v) => marks.push(v),
            stroke: noop,
            poly: noop,
            vis: () => true,
            ring: noop,
            drawTallRelief: noop,
            drawFracturedVein: noop,
        };
    paintVein(realVein, 100, 400, view);
    assert.equal(marks.length, 1);
    marks.length = 0;
    paintVein({ ...realVein, k: 1 }, 100, 400, view);
    assert.equal(marks.length, 2);
    assert.equal(marks[1][0], 100);
    assert.equal(marks[1][1], 400 - 24 * 1.48);
});
test('shared allocation-free submitted sprite dimensions are arithmetically unchanged', () => {
    for (const zoom of [0.56, 1, 1.4, 2])
        for (const tall of [false, true]) {
            const r = 24 * zoom,
                physical = 90,
                x = 100,
                y = 400,
                foot = r * 0.66,
                height = physical * zoom;
            assert.deepEqual(
                veinSpriteRect(x, y, r, physical, tall, zoom),
                tall ? [x, y + (foot - height) * 0.5, r * 2.18, height + foot] : [x, y - r * 0.55, r * 2.45, r * 2.08],
            );
        }
    for (const k of [0, 1, 2, 3, 4]) {
        const a = rock(5, 0, 0, { k }),
            size = looseSize(a, 1.4);
        assert.equal(size, 15 * 1.4);
        assert.equal(looseMaterialWidth(a, size), size * (k === 1 ? 1.36 : 1));
        assert.equal(looseMaterialHeight(a, size), size * (k === 1 ? 1.06 : 0.9));
    }
    const shed = rock(5, 0, 0, { shedSize: 24, shedRegion: 2 }),
        size = looseSize(shed, 1.4);
    assert.equal(looseMaterialWidth(shed, size), size);
    assert.equal(looseMaterialHeight(shed, size), size);
});
