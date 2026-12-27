import test from 'node:test';
import assert from 'node:assert/strict';
import { HudDom } from '../../src/hud-dom.js';
import { HudView } from '../../src/hud-view.js';
function fixture() {
    let writes = 0;
    const nodes = new Map();
    const lookup = (id) => {
        if (nodes.has(id)) return nodes.get(id);
        let text = '',
            hidden = false;
        const attr = new Map(),
            styles = new Map(),
            classes = new Set();
        const node = {
            get textContent() {
                return text;
            },
            set textContent(v) {
                writes++;
                text = String(v);
            },
            get hidden() {
                return hidden;
            },
            set hidden(v) {
                writes++;
                hidden = Boolean(v);
            },
            dataset: new Proxy(
                {},
                {
                    set(o, k, v) {
                        writes++;
                        o[k] = String(v);
                        return true;
                    },
                },
            ),
            getAttribute: (k) => attr.get(k) ?? null,
            setAttribute(k, v) {
                writes++;
                attr.set(k, String(v));
            },
            style: {
                getPropertyValue: (k) => styles.get(k) ?? '',
                setProperty(k, v) {
                    writes++;
                    styles.set(k, String(v));
                },
            },
            classList: {
                contains: (k) => classes.has(k),
                toggle(k, v) {
                    writes++;
                    if (v) classes.add(k);
                    else classes.delete(k);
                },
            },
            firstChild: { textContent: '' },
            querySelector: () => lookup(id + '-child'),
        };
        nodes.set(id, node);
        return node;
    };
    return { lookup, document: { querySelector: lookup }, count: () => writes };
}

test('HUD writer compares live DOM values and never replaces unchanged text, style or accessibility state', () => {
    const f = fixture(),
        h = new HudDom(f.lookup);
    const update = () => {
        h.text('count', 4);
        h.hidden('count', true);
        h.attr('meter', 'aria-valuenow', 3.2);
        h.data('meter', 'state', 'ready');
        h.style('fill', 'transform', 'scaleX(0.25)');
        h.toggle('meter', 'charging', true);
    };
    update();
    const count = f.count();
    assert.equal(count, 6);
    update();
    assert.equal(f.count(), count);
    f.lookup('count').textContent = 'external';
    update();
    assert.equal(f.lookup('count').textContent, '4');
    assert.equal(f.count(), count + 2);
});

test('HUD view writes one final actual goal with persistent story and contextual repair, reset keeps original lifecycle', () => {
    const f = fixture(),
        h = new HudView(f.lookup, f.document, ['a', 'b', 'c', 'd']);
    const oldAssets = globalThis.STONE_ASSETS,
        oldOre = globalThis.STONE_ORE_ICON;
    globalThis.STONE_ASSETS = {};
    globalThis.STONE_ORE_ICON = 'ore.png';
    try {
        const p = {
                id: 0,
                n: 4,
                form: 0,
                x: 1200,
                y: 1200,
                life: 1,
                repair: 0.5,
                repairMax: 12,
                repairBlocked: 1,
                repairGain: 0,
                canRepair: false,
                canRoll: false,
                canLeap: false,
                corePower: 0,
                coreNext: 8,
                coreStage: 0,
                mineTarget: -1,
                region: 1,
            },
            w = {
                tick: 200,
                phase: 1,
                actors: [p, { id: 1, rank: 72, life: 1, x: 1800, y: 1200 }],
                rocks: [],
                veins: [],
                reclaimed: true,
                surface: true,
            };
        h.update(w, null, { playing: true, started: true, lab: false });
        assert.match(f.lookup('goal').textContent, /산맥 골렘/);
        assert.match(f.lookup('context-goal').textContent, /수복/);
        assert.equal(f.lookup('repair').dataset.state, 'blocked');
        assert.equal(f.lookup('repair-value').textContent, '0');
        const writes = f.count();
        h.update(w, null, { playing: true, started: true, lab: false });
        assert.equal(f.count(), writes);
        h.onEvent({ type: 'unlock', who: 0, tick: 200, what: 1 }, w);
        h.onEvent({ type: 'attach', who: 0, tick: 200, what: 2, mat: 1 }, w);
        h.update(w, null, { playing: true, started: true, lab: false });
        assert.match(f.lookup('banner').textContent, /첫 결합/);
        h.reset();
        assert.equal(h.unlockEvent, null);
        assert.equal(h.firstNewPart.size, 0);
        assert.equal(f.lookup('context-goal').hidden, true);
        assert.equal(f.lookup('goal').dataset.reclaimed, undefined);
    } finally {
        globalThis.STONE_ASSETS = oldAssets;
        globalThis.STONE_ORE_ICON = oldOre;
    }
});
