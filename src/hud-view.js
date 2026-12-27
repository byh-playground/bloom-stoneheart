import { HudDom } from './hud-dom.js';
import { createRegionReadout } from './region-readout.js';
import { splitStoryGoal } from './story-goal.js';
import { mineralName } from './mineral-look.js';
import { MAT, MINERAL } from './world-display-shared.js';
import { tickTime } from './time.js';
import { rockAt } from './frame-read.js';
const regionNames = ['빛바랜 갱도', '거인의 갈비뼈', '유리갈대 습지', '호박빛 채석장', '거인의 들판', '침수 갱도'];

export class HudView {
    constructor(lookup, document, formNames) {
        this.dom = new HudDom(lookup);
        this.lookup = lookup;
        this.document = document;
        this.formNames = formNames;
        this.regionReadout = createRegionReadout();
        this.bannerKind = '';
        this.bannerEnd = 0;
        this.unlockEvent = null;
        this.firstNewPart = new Set();
    }
    resetRegion() {
        this.regionReadout.reset();
    }
    reset() {
        this.unlockEvent = null;
        this.firstNewPart.clear();
        this.regionReadout.reset();
        this.bannerKind = '';
        this.bannerEnd = 0;
        delete this.dom.node('goal').dataset.reclaimed;
        this.dom.hidden('context-goal', true);
    }
    onEvent(e, current) {
        if (e.who === 0 && e.type === 'unlock') {
            if (this.unlockEvent?.tick === e.tick) {
                if (!this.unlockEvent.materials.includes(e.what)) this.unlockEvent.materials.push(e.what);
            } else {
                this.unlockEvent = { tick: e.tick, materials: [e.what] };
                this.firstNewPart.clear();
            }
        } else if (
            e.type === 'attach' &&
            e.who === 0 &&
            e.what !== 0 &&
            !rockAt(current, e.what)?.special &&
            this.unlockEvent?.materials.includes(e.mat)
        ) {
            this.firstNewPart.add(e.mat);
        }
    }
    update(w, rebuild, { playing, started, lab }) {
        const p = w.actors[0],
            hudDom = this.dom;

        hudDom.hidden('skip', !playing || w.phase !== 0);
        hudDom.hidden('hud', !started || w.phase === 0);
        hudDom.toggle('bar', 'visible', !!(started && w.phase === 1));
        hudDom.text('count', p.n);
        if (lab) {
            hudDom.hidden('lab-form', false);
            hudDom.text('lab-form', this.formNames[p.form || 0]);
        }
        this.repairMeter(p);
        const upgradeReady = this.growthMeter(p);
        this.controls(p, upgradeReady);
        if (!w.phase) {
            hudDom.hidden('context-goal', true);
            return;
        }
        this.banner(w, p, playing);
        this.goal(w, p, rebuild, upgradeReady);
    }
    repairMeter(p) {
        const $ = this.lookup,
            hudDom = this.dom;
        const repair = $('repair'),
            value = p.repair,
            max = p.repairMax;
        hudDom.hidden('repair', !(Number.isFinite(value) && max > 0));
        if (!repair.hidden) {
            const ratio = Math.max(0, Math.min(1, value / max));
            hudDom.toggle('repair', 'charging', p.repairGain > 0);
            hudDom.data(
                'repair',
                'state',
                p.repairBlocked ? 'blocked' : value < 1 ? 'empty' : !p.canRepair ? 'paused' : 'ready',
            );
            hudDom.attr('repair', 'aria-valuemax', String(max));
            hudDom.attr('repair', 'aria-valuenow', String(Math.round(value * 10) / 10));
            hudDom.style('repair-track', '--repair-max', String(max));
            hudDom.style('repair-fill', 'transform', 'scaleX(' + ratio + ')');
            hudDom.text('repair-value', Math.floor(value + 1e-5));
        }
    }
    growthMeter(p) {
        const $ = this.lookup,
            hudDom = this.dom;
        const g = $('growth'),
            power = p.corePower,
            nextPower = p.coreNext,
            gain = p.sacrificeGain ?? 0;
        let upgradeReady = false;
        hudDom.hidden('growth', !(Number.isFinite(power) && Number.isFinite(nextPower) && nextPower > 0));
        if (!g.hidden) {
            const ratio = Math.max(0, Math.min(1, power / nextPower)),
                preview = Math.max(ratio, Math.min(1, (power + gain) / nextPower));
            upgradeReady = !!(p.canLeap && gain > 0 && power + gain >= nextPower);
            hudDom.data('growth', 'ready', String(upgradeReady));
            hudDom.attr('growth', 'aria-valuemax', String(nextPower));
            hudDom.attr('growth', 'aria-valuenow', String(Math.round(power * 10) / 10));
            hudDom.text('core-level', String(1 + (p.coreStage || 0)));
            hudDom.style('growth-fill', 'transform', 'scaleX(' + ratio + ')');
            hudDom.style('growth-preview', 'transform', 'scaleX(' + preview + ')');
            hudDom.text('growth-value', Math.floor(power + 1e-5) + '/' + nextPower);
        }
        return upgradeReady;
    }
    controls(p, upgradeReady) {
        const $ = this.lookup,
            hudDom = this.dom;
        hudDom.data('leap', 'growth', String(upgradeReady && (!p.leapLandingTicks || p.leapLandingBuild > 0)));
        const action = [
            ['구르기', '⟳', '자동 투척'],
            ['돌진', '⇢', '자동 발차기'],
            ['옆걸음', '↔', '자동 다리치기'],
            ['급가속', '»', '자동 꼬리치기'],
        ][p.form || 0];
        const button = $('roll');
        if (button.dataset.actionForm !== String(p.form || 0)) {
            button.dataset.actionForm = String(p.form || 0);
            button.firstChild.textContent = action[1];
            button.querySelector('small').textContent = action[0];
            button.setAttribute('aria-label', action[0]);
            this.document.querySelector('.hint').textContent =
                'WASD 이동 · J ' + action[0] + ' · K 도약 · ' + action[2];
        }
        hudDom.attr('roll', 'aria-disabled', String(!p.canRoll));
        hudDom.attr('leap', 'aria-disabled', String(!p.canLeap));
        const nextMineral = MINERAL.findIndex((m) => m.stage === p.coreStage + 1),
            med = $('next-material');
        hudDom.hidden('next-material', nextMineral < 0);
        if (nextMineral >= 0 && med.dataset.mat !== String(nextMineral)) {
            hudDom.data('next-material', 'mat', nextMineral);
            $('min-icon').src =
                nextMineral === 1 ? globalThis.STONE_ORE_ICON : globalThis.STONE_ASSETS['material-' + MAT[nextMineral]];
            hudDom.text('min-name', mineralName[nextMineral]);
        }
    }
    banner(w, p, playing) {
        const $ = this.lookup,
            hudDom = this.dom;
        let bannerText = $('banner').textContent;
        const nowMs = tickTime(w.tick),
            arrival = this.regionReadout.update(p, w.tick, { waterSiteId: w.waterSiteId });
        const region = regionNames[arrival.region];
        hudDom.text('region', region);
        if (arrival.changed && (this.bannerKind !== 'reclaimed' || nowMs >= this.bannerEnd)) {
            bannerText = region;
            this.bannerKind = 'region';
            this.bannerEnd = nowMs + 1933;
        }
        if (w.reclaimed && !$('goal').dataset.reclaimed) {
            hudDom.data('goal', 'reclaimed', '1');
            bannerText = '거인의 파편을 되찾았다';
            this.bannerKind = 'reclaimed';
            this.bannerEnd = nowMs + 3333;
        }
        const fresh =
            this.unlockEvent && w.tick >= this.unlockEvent.tick && nowMs - tickTime(this.unlockEvent.tick) < 2600;
        if (fresh) {
            bannerText = this.unlockText();
            hudDom.data('banner', 'unlock', '1');
        } else if ($('banner').dataset.unlock) {
            delete $('banner').dataset.unlock;
            bannerText = region;
            this.bannerEnd = 0;
            this.bannerKind = '';
        }
        hudDom.text('banner', bannerText);
        hudDom.toggle('banner', 'on', !!(nowMs < this.bannerEnd || fresh) && playing);
    }
    unlockText() {
        return this.unlockEvent.materials.length === 1
            ? mineralName[this.unlockEvent.materials[0]] + (this.firstNewPart.size ? ' · 첫 결합' : ' · 결속 해금')
            : this.unlockEvent.materials
                  .map((k) => mineralName[k] + (this.firstNewPart.has(k) ? ' ✓' : ''))
                  .join(' · ') + (this.firstNewPart.size === this.unlockEvent.materials.length ? '' : ' 해금');
    }
    baseGoal(w, p, targetPt, prior) {
        let storyText = null,
            goalText = prior;
        if (!w.surface) {
            goalText = p.x < 360 ? '흩어진 돌을 모으기' : '갱도 밖으로  ›';
        } else if (w.giantFelled) {
            goalText = '거인의 들판 · 자유 탐험';
        } else if (targetPt) {
            const dx = targetPt.x - p.x,
                dy = targetPt.y - p.y,
                ang = Math.atan2(dy, dx);
            const glyph = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][(Math.round(ang / (Math.PI / 4)) + 8) % 8];
            goalText = (w.reclaimed ? '산맥 골렘  ' : '푸른 파편  ') + glyph;
            if (w.reclaimed) storyText = goalText;
        }
        return { goalText, storyText };
    }
    growthHint(p) {
        return p.leapLandingTicks > 0 && p.leapLandingBuild <= 0
            ? '◇ 광물 쪽으로'
            : MINERAL.some((m) => m.stage === p.coreStage + 1)
              ? '➶ 도약 · ' + mineralName[p.coreStage + 1] + ' 해금'
              : '➶ 도약해 심장 성장';
    }
    needsRepairHint(w, p, mining, upgradeReady) {
        return (
            (!upgradeReady || mining) &&
            (p.repairBlocked || (!p.n && !w.surface) || mining) &&
            p.repair < 1 &&
            p.repairGain <= 0 &&
            p.life
        );
    }
    goal(w, p, rebuild, upgradeReady) {
        const $ = this.lookup,
            hudDom = this.dom;
        const wedge = rockAt(w, 0),
            target = w.reclaimed ? w.actors.find((a) => a.rank === 72) : wedge;
        const targetPt = target?.owner >= 0 ? w.actors[target.owner] : target;
        const base = this.baseGoal(w, p, targetPt, $('goal').textContent);
        const storyText = base.storyText;
        let goalText = base.goalText;
        if (upgradeReady && !p.air && p.life) goalText = this.growthHint(p);
        const mining = p.mineTarget >= 0 && (w.veins || []).find((v) => v.id === p.mineTarget && v.state === 1);
        if (mining && p.life && !p.air && p.repair >= 1) goalText = '◆ ' + mineralName[mining.k] + ' 채굴';
        if (this.needsRepairHint(w, p, mining, upgradeReady)) goalText = '↗ 움직여 수복력 충전';
        if (rebuild) {
            const glyph = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][
                (Math.round(Math.atan2(rebuild.y - p.y, rebuild.x - p.x) / (Math.PI / 4)) + 8) % 8
            ];
            goalText = '◇ 재구성 ' + glyph;
        }
        const labels = splitStoryGoal(w, p, target, goalText, storyText);
        hudDom.text('goal', labels.primary);
        hudDom.hidden('context-goal', !labels.secondary);
        if (labels.secondary) hudDom.text('context-goal', labels.secondary);
    }
}
