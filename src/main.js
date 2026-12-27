import { SIMULATION_VERSION } from './simulation-contract.js';
import { createDeathReveal } from './death-reveal.js';
import { createStonePresentation } from './stone-presentation.js';
import { createStoneInput } from './stone-input.js';
import { FramePacer } from './gamekit/simloop.js';
import { tickTime } from './time.js';
import { MAT, MINERAL } from './world-display-shared.js';
import { version as gameVersion } from '../package.json';
import { createRecoveryReadout } from './recovery-cue.js';
import { createRegionReadout } from './region-readout.js';
import { splitStoryGoal } from './story-goal.js';
import { mineralName } from './mineral-look.js';
import { createSimulationHost } from './gamekit/simulation-host.js';
import { renderer } from './render.js';
import { SIZE, readPacked, readTick, rockAt } from './frame-read.js';
export async function startGame() {
    const $ = (id) => document.getElementById(id),
        can = $('game'),
        render = await renderer(can),
        diagnostic = new URLSearchParams(location.search).has('diagnostics'),
        lab = globalThis.STONE_FORM_LAB === true,
        formNames = ['이족', '사족', '거미', '뱀'];
    const regionReadout = createRegionReadout(),
        recoveryReadout = createRecoveryReadout();
    const presentation = createStonePresentation(),
        pacer = new FramePacer({ minHz: 60 }),
        deathReveal = createDeathReveal();
    let selectedForm = 0;
    let f = null,
        current = null,
        input = null,
        hudTick = -1,
        hudPlaying = null,
        playing = false,
        started = false,
        dead = false,
        raf = 0,
        last = performance.now(),
        events = [],
        ready = false,
        bannerKind = '',
        bannerEnd = 0,
        unlockEvent = null,
        firstNewPart = new Set(),
        lastTouch = null,
        gaps = [],
        lastRenderedAt = null,
        renderedFrames = 0,
        lastDisplayMs = null,
        lastPoseSignature = null,
        inputSequence = 0,
        inputIngress = [],
        inputEffects = [],
        presentationFrames = [],
        screen = null,
        summary = [],
        qaSummary = [],
        mainPerf = [],
        qaLongTasks = [],
        cueEpisodes = [],
        activeCue = null;
    const host = await createSimulationHost({
        runtimeModuleUrl: globalThis.STONE_RUNTIME,
        workerUrl: globalThis.STONE_WORKER,
        frameBytes: 2 * SIZE,
        mode: 'auto',
        init: {
            seed: 79,
            simulationVersion: SIMULATION_VERSION,
            diagnostic,
            gallery: globalThis.STONE_WATER_GALLERY === true,
            reef: globalThis.STONE_WATER_REEF === true,
        },
        onEvent(e) {
            if (e.type === 'frameBoundary') {
                presentation.reset();
                current = null;
                hudTick = -1;
                regionReadout.reset();
                recoveryReadout.reset();
                return;
            }
            if (e.type === 'qaPerf' || e.type === 'qaControl') {
                if (diagnostic) {
                    qaSummary.push({ ...e, receiveWall: performance.timeOrigin + performance.now() });
                    if (qaSummary.length > 1000) qaSummary.shift();
                }
                return;
            }
            if (diagnostic && e.who === 0 && e.type === 'leap' && e.qaInputSeq != null) {
                inputEffects.push({
                    inputSequence: e.qaInputSeq,
                    ingressWall: e.qaIngressWall,
                    commitWall: e.authorityCommitWall,
                    eventReceiveWall: performance.timeOrigin + performance.now(),
                    appliedTick: e.appliedTick,
                    launch: { x: e.x, y: e.y },
                    consumedIds: e.consumedIds,
                    consumedSerials: e.consumedSerials,
                    firstRender: null,
                });
            }
            if (e.who === 0 && e.type === 'unlock') {
                if (unlockEvent?.tick === e.tick) {
                    if (!unlockEvent.materials.includes(e.what)) unlockEvent.materials.push(e.what);
                } else {
                    unlockEvent = { tick: e.tick, materials: [e.what] };
                    firstNewPart.clear();
                }
            } else if (
                e.type === 'attach' &&
                e.who === 0 &&
                e.what !== 0 &&
                !rockAt(current, e.what)?.special &&
                unlockEvent?.materials.includes(e.mat)
            ) {
                firstNewPart.add(e.mat);
            }
            events.push(e);
            if (events.length > 150) events.shift();
            if (diagnostic) {
                summary.push(e);
                if (summary.length > 700) summary.shift();
            }
        },
        onError(e) {
            $('headline').textContent = '광산을 열지 못했어요';
            $('caption').textContent = e.message;
            $('begin').hidden = true;
            console.error(e);
        },
    });
    document.body.dataset.simulation = host.mode;
    if (diagnostic && globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) {
        new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
                qaLongTasks.push([performance.timeOrigin + e.startTime, e.duration]);
                if (qaLongTasks.length > 2000) qaLongTasks.shift();
            }
        }).observe({ type: 'longtask', buffered: true });
    }
    function go(c) {
        if (diagnostic && ['move', 'roll', 'leap'].includes(c.type)) {
            const ingressWall = performance.timeOrigin + performance.now(),
                seq = ++inputSequence;
            inputIngress.push({
                seq,
                command: { ...c },
                ingressWall,
                authoritySeenTick: f?.tick ?? null,
                axisFeedbackDOM: c.type === 'move' ? input?.axes : null,
            });
            if (inputIngress.length > 5000) inputIngress.shift();
            c = { ...c, qaInputSeq: seq, qaIngressWall: ingressWall };
        }
        host.send(c);
    }
    function clear() {
        input?.clear();
    }
    function overlay(h, cap, btn, k) {
        if (lab) $('form-picker').hidden = !dead;
        $('headline').textContent = h;
        $('caption').textContent = cap;
        $('begin').textContent = btn;
        $('eyebrow').textContent = k;
        $('scrim').hidden = false;
    }
    function close() {
        $('scrim').hidden = true;
    }
    function pause() {
        if (!started || dead) return;
        if (playing) {
            clear();
            go({ type: 'pause' });
            playing = false;
            overlay('숨 고르기', '', '이어하기', 'PAUSED');
        } else {
            close();
            playing = true;
            go({ type: 'resume' });
        }
    }
    function begin() {
        if (!ready || (dead && deathReveal.pending)) return;
        const opening = !started || dead;
        if (dead) {
            clear();
            go({ type: 'restart' });
            dead = false;
            deathReveal.reset();
            events = [];
            summary = [];
            unlockEvent = null;
            firstNewPart.clear();
            regionReadout.reset();
            recoveryReadout.reset();
            bannerKind = '';
            bannerEnd = 0;
            delete $('goal').dataset.reclaimed;
            $('context-goal').hidden = true;
            f = current = null;
            hudTick = -1;
            presentation.reset();
        }
        if (lab && opening) go({ type: 'form', form: selectedForm });
        close();
        playing = started = true;
        go({ type: 'resume' });
        can.focus();
        $('pause').hidden = false;
    }
    function press(el, fn) {
        el.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch' || e.pointerType === 'pen') {
                e.preventDefault();
                lastTouch = performance.now();
                fn();
            }
        });
        el.addEventListener('click', (e) => {
            if (
                e.pointerType === 'touch' ||
                e.pointerType === 'pen' ||
                (lastTouch !== null && performance.now() - lastTouch < 320 && e.detail)
            )
                return;
            fn();
        });
    }
    if (lab) {
        $('form-picker').hidden = false;
        document.querySelectorAll('[data-form]').forEach((el) =>
            press(el, () => {
                if (started && !dead) return;
                selectedForm = Number(el.dataset.form);
                document
                    .querySelectorAll('[data-form]')
                    .forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
            }),
        );
    }
    press($('begin'), begin);
    press($('pause'), pause);
    press($('skip'), () => {
        if (playing && f?.phase === 0) go({ type: 'skip' });
    });
    input = createStoneInput({
        canvas: can,
        stick: $('stick'),
        nub: $('nub'),
        canMove: () => playing && f?.phase === 1,
        onMove: (x, y) => go({ type: 'move', x, y }),
        onAction(action) {
            if (action === 'pause') {
                pause();
                return;
            }
            if (!playing) return;
            if (action === 'skipOrLeap') {
                if (f?.phase === 0) {
                    go({ type: 'skip' });
                    return;
                }
                action = 'leap';
            }
            if (f?.phase === 1 && (action === 'roll' || action === 'leap')) go({ type: action });
        },
    });
    for (const k of ['roll', 'leap']) press($(k), () => input.pulse(k));
    addEventListener('blur', () => {
        if (playing && !dead) pause();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && playing && !dead) pause();
    });
    const regionNames = ['빛바랜 갱도', '거인의 갈비뼈', '유리갈대 습지', '호박빛 채석장', '거인의 들판', '침수 갱도'];
    function hud(w, rebuild) {
        let p = w.actors[0];
        $('skip').hidden = !playing || w.phase !== 0;
        $('hud').hidden = !started || w.phase === 0;
        $('bar').classList.toggle('visible', !!(started && w.phase === 1));
        $('count').textContent = p.n;
        if (lab) {
            $('lab-form').hidden = false;
            $('lab-form').textContent = formNames[p.form || 0];
        }
        const repair = $('repair'),
            value = p.repair,
            max = p.repairMax;
        repair.hidden = !(Number.isFinite(value) && max > 0);
        if (!repair.hidden) {
            const ratio = Math.max(0, Math.min(1, value / max));
            repair.classList.toggle('charging', p.repairGain > 0);
            repair.dataset.state = p.repairBlocked
                ? 'blocked'
                : value < 1
                  ? 'empty'
                  : !p.canRepair
                    ? 'paused'
                    : 'ready';
            repair.setAttribute('aria-valuemax', String(max));
            repair.setAttribute('aria-valuenow', String(Math.round(value * 10) / 10));
            $('repair-track').style.setProperty('--repair-max', String(max));
            $('repair-fill').style.transform = 'scaleX(' + ratio + ')';
            $('repair-value').textContent = Math.floor(value + 1e-5);
        }
        const g = $('growth'),
            power = p.corePower,
            nextPower = p.coreNext,
            gain = p.sacrificeGain ?? 0;
        let upgradeReady = false;
        g.hidden = !(Number.isFinite(power) && Number.isFinite(nextPower) && nextPower > 0);
        if (!g.hidden) {
            const ratio = Math.max(0, Math.min(1, power / nextPower)),
                preview = Math.max(ratio, Math.min(1, (power + gain) / nextPower));
            upgradeReady = !!(p.canLeap && gain > 0 && power + gain >= nextPower);
            g.dataset.ready = String(upgradeReady);
            g.setAttribute('aria-valuemax', String(nextPower));
            g.setAttribute('aria-valuenow', String(Math.round(power * 10) / 10));
            $('core-level').textContent = String(1 + (p.coreStage || 0));
            $('growth-fill').style.transform = 'scaleX(' + ratio + ')';
            $('growth-preview').style.transform = 'scaleX(' + preview + ')';
            $('growth-value').textContent = Math.floor(power + 1e-5) + '/' + nextPower;
        }
        $('leap').dataset.growth = String(upgradeReady && (!p.leapLandingTicks || p.leapLandingBuild > 0));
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
            document.querySelector('.hint').textContent = 'WASD 이동 · J ' + action[0] + ' · K 도약 · ' + action[2];
        }
        button.setAttribute('aria-disabled', String(!p.canRoll));
        $('leap').setAttribute('aria-disabled', String(!p.canLeap));
        const nextMineral = MINERAL.findIndex((m) => m.stage === p.coreStage + 1),
            med = $('next-material');
        med.hidden = nextMineral < 0;
        if (nextMineral >= 0 && med.dataset.mat !== String(nextMineral)) {
            med.dataset.mat = nextMineral;
            $('min-icon').src =
                nextMineral === 1 ? globalThis.STONE_ORE_ICON : globalThis.STONE_ASSETS['material-' + MAT[nextMineral]];
            $('min-name').textContent = mineralName[nextMineral];
        }
        if (!w.phase) {
            $('context-goal').hidden = true;
            return;
        }
        const nowMs = tickTime(w.tick),
            arrival = regionReadout.update(p, w.tick, { waterSiteId: w.waterSiteId });
        const region = regionNames[arrival.region];
        $('region').textContent = region;
        if (arrival.changed && (bannerKind !== 'reclaimed' || nowMs >= bannerEnd)) {
            $('banner').textContent = region;
            bannerKind = 'region';
            bannerEnd = nowMs + 1933;
        }
        if (w.reclaimed && !$('goal').dataset.reclaimed) {
            $('goal').dataset.reclaimed = '1';
            $('banner').textContent = '거인의 파편을 되찾았다';
            bannerKind = 'reclaimed';
            bannerEnd = nowMs + 3333;
        }
        const fresh = unlockEvent && w.tick >= unlockEvent.tick && nowMs - tickTime(unlockEvent.tick) < 2600;
        if (fresh) {
            $('banner').textContent =
                unlockEvent.materials.length === 1
                    ? mineralName[unlockEvent.materials[0]] + (firstNewPart.size ? ' · 첫 결합' : ' · 결속 해금')
                    : unlockEvent.materials.map((k) => mineralName[k] + (firstNewPart.has(k) ? ' ✓' : '')).join(' · ') +
                      (firstNewPart.size === unlockEvent.materials.length ? '' : ' 해금');
            $('banner').dataset.unlock = '1';
        } else if ($('banner').dataset.unlock) {
            delete $('banner').dataset.unlock;
            $('banner').textContent = region;
            bannerEnd = 0;
            bannerKind = '';
        }
        $('banner').classList.toggle('on', !!(nowMs < bannerEnd || fresh) && playing);
        let storyText = null;
        const wedge = rockAt(w, 0),
            target = w.reclaimed ? w.actors.find((a) => a.rank === 72) : wedge;
        const targetPt = target?.owner >= 0 ? w.actors[target.owner] : target;
        if (!w.surface) {
            $('goal').textContent = p.x < 360 ? '흩어진 돌을 모으기' : '갱도 밖으로  ›';
        } else if (w.giantFelled) {
            $('goal').textContent = '거인의 들판 · 자유 탐험';
        } else if (targetPt) {
            const dx = targetPt.x - p.x,
                dy = targetPt.y - p.y,
                ang = Math.atan2(dy, dx);
            const glyph = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][(Math.round(ang / (Math.PI / 4)) + 8) % 8];
            $('goal').textContent = (w.reclaimed ? '산맥 골렘  ' : '푸른 파편  ') + glyph;
            if (w.reclaimed) storyText = $('goal').textContent;
        }
        if (upgradeReady && !p.air && p.life) {
            $('goal').textContent =
                p.leapLandingTicks > 0 && p.leapLandingBuild <= 0
                    ? '◇ 광물 쪽으로'
                    : MINERAL.some((m) => m.stage === p.coreStage + 1)
                      ? '➶ 도약 · ' + mineralName[p.coreStage + 1] + ' 해금'
                      : '➶ 도약해 심장 성장';
        }
        const mining = p.mineTarget >= 0 && (w.veins || []).find((v) => v.id === p.mineTarget && v.state === 1);
        if (mining && p.life && !p.air && p.repair >= 1) $('goal').textContent = '◆ ' + mineralName[mining.k] + ' 채굴';
        if (
            (!upgradeReady || mining) &&
            (p.repairBlocked || (!p.n && !w.surface) || mining) &&
            p.repair < 1 &&
            p.repairGain <= 0 &&
            p.life
        ) {
            $('goal').textContent = '↗ 움직여 수복력 충전';
        }
        if (rebuild) {
            const glyph = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][
                (Math.round(Math.atan2(rebuild.y - p.y, rebuild.x - p.x) / (Math.PI / 4)) + 8) % 8
            ];
            $('goal').textContent = '◇ 재구성 ' + glyph;
        }
        const existingGoal = $('goal'),
            contextual = $('context-goal');
        const labels = splitStoryGoal(w, p, target, existingGoal.textContent, storyText);
        existingGoal.textContent = labels.primary;
        contextual.hidden = !labels.secondary;
        if (labels.secondary) contextual.textContent = labels.secondary;
        if (w.phase === 2 && !dead) {
            clear();
            go({ type: 'pause' });
            playing = false;
            dead = true;
            deathReveal.begin(performance.now());
        }
    }
    function draw(now) {
        if (!pacer.accept(now)) {
            raf = requestAnimationFrame(draw);
            return;
        }
        const m0 = performance.now();
        let dt = now - last;
        last = now;
        host.readFrame((b) => {
            // GameKit callback is only invoked for a new unconsumed sample. A
            // same-tick lifecycle frame is admitted by explicit frameBoundary.
            const nextTick = readTick(b, SIZE),
                prevTick = readTick(b);
            if (current && nextTick === current.tick) return;
            if (current && nextTick < current.tick) {
                presentation.reset();
                hudTick = -1;
            }
            if (nextTick < presentation.tick) presentation.reset();
            if (prevTick < nextTick && prevTick > presentation.tick)
                presentation.accept(readPacked(b.subarray(0, SIZE)), now);
            const next = readPacked(b.subarray(SIZE));
            if (next.tick > presentation.tick) presentation.accept(next, now);
            current = next;
        });
        const m1 = performance.now();
        if (current) {
            f = current;
            const rebuild = recoveryReadout.update(f, f.actors[0]);
            const m2 = performance.now();
            const display = presentation.sample(now),
                mPresent = performance.now();
            const reveal = deathReveal.sample(now, display?.phase === 2);
            if (display) {
                screen = render(display, Math.max(1, dt), events, rebuild, reveal.ageMs);
                renderedFrames++;
                if (diagnostic && playing && f.phase === 1 && lastRenderedAt !== null) {
                    gaps.push(now - lastRenderedAt);
                    if (gaps.length > 300) gaps.shift();
                }
                lastRenderedAt = now;
                if (diagnostic) {
                    const latestMs = tickTime(f.tick),
                        displayMs = display.timeMs,
                        headroomMs = latestMs - displayMs,
                        held = lastDisplayMs !== null && Math.abs(displayMs - lastDisplayMs) < 1e-7;
                    const p = display.actors[0],
                        moving = display.rocks.find((r) => r.owner === 0 && r.serial >= 0);
                    const poseSignature = [
                        p.coreX,
                        p.coreY,
                        p.hz,
                        p.faceAngle,
                        p.bodyAngle,
                        p.rollAngle,
                        moving?.serial,
                        moving?.x,
                        moving?.y,
                        moving?.z,
                    ].join(':');
                    if (playing)
                        presentationFrames.push({
                            wall: performance.timeOrigin + now,
                            authorityTick: f.tick,
                            displayTick: display.tick,
                            latestMs,
                            displayMs,
                            headroomMs,
                            clamped: headroomMs <= 1e-7,
                            held,
                            backlog: headroomMs > 100,
                            poseChanged: poseSignature !== lastPoseSignature,
                        });
                    lastPoseSignature = poseSignature;
                    if (presentationFrames.length > 30000) presentationFrames.splice(0, 1000);
                    lastDisplayMs = displayMs;
                    for (const e of inputEffects) {
                        if (e.firstRender || display.tick < e.appliedTick) continue;
                        const a = display.actors[0],
                            rows = e.consumedIds.map((id, i) => {
                                const r = display.rocks[id];
                                return r && r.serial === e.consumedSerials[i] && r.spent && r.owner < 0;
                            });
                        if (
                            a?.air &&
                            rows.length &&
                            rows.every(Boolean) &&
                            Math.hypot(a.x - e.launch.x, a.y - e.launch.y) > 0.1
                        ) {
                            e.firstRender = {
                                wall: performance.timeOrigin + now,
                                submissionCompletedWall: performance.timeOrigin + performance.now(),
                                displayTick: display.tick,
                                displayMs,
                                core: { x: a.coreX, y: a.coreY, z: a.hz },
                                spentCount: rows.length,
                                trailSamples: screen?.coreTrailSamples ?? 0,
                            };
                        }
                    }
                }
            }
            if (reveal.show) {
                overlay(
                    '심장이 흩어졌다',
                    '돌이 없는 심장은 한 번의 충격을 버티지 못한다.',
                    '다시 깨어나기',
                    'STONEHEART',
                );
            }
            const m3 = performance.now();
            if (hudTick !== f.tick || hudPlaying !== playing) {
                hud(f, rebuild);
                hudTick = f.tick;
                hudPlaying = playing;
            }
            const m4 = performance.now();
            if (!ready) {
                ready = true;
                $('begin').disabled = false;
                $('begin').textContent = '깨어나기';
            }
            if (diagnostic) {
                const c = screen?.ironCueRendered;
                if (c) {
                    if (
                        !activeCue ||
                        activeCue.vein !== c.vein ||
                        activeCue.victim !== c.victim ||
                        activeCue.serial !== c.serial
                    ) {
                        activeCue = {
                            ...c,
                            firstTick: c.tick,
                            lastTick: c.tick,
                            firstMs: now,
                            lastMs: now,
                            frames: 0,
                        };
                        cueEpisodes.push(activeCue);
                        if (cueEpisodes.length > 200) cueEpisodes.shift();
                    }
                    activeCue.lastTick = c.tick;
                    activeCue.lastMs = now;
                    activeCue.frames++;
                } else activeCue = null;
                globalThis.stoneheartDiagnostics = {
                    authority: f,
                    events: summary,
                    qa: qaSummary,
                    mainPerf,
                    qaLongTasks,
                    mode: host.mode,
                    camera: screen,
                    frameGaps: gaps,
                    renderedFrames,
                    displayTimeMs: display?.timeMs ?? null,
                    presentationFrames,
                    inputIngress,
                    inputEffects,
                    input: input.axes,
                    version: gameVersion,
                    simulationVersion: SIMULATION_VERSION,
                    recoveryTarget: rebuild
                        ? {
                              id: rebuild.id,
                              serial: rebuild.serial,
                              generation: rebuild.generation,
                              x: rebuild.x,
                              y: rebuild.y,
                          }
                        : null,
                    ironCueEpisodes: cueEpisodes,
                };
                const m5 = performance.now();
                // Epoch wall time, RAF gap, authority tick, read/decode, recovery cue,
                // interpolated render JS, HUD JS, diagnostic JS, callback total.
                mainPerf.push([
                    performance.timeOrigin + m0,
                    dt,
                    f.tick,
                    m1 - m0,
                    m2 - m1,
                    m3 - m2,
                    m4 - m3,
                    m5 - m4,
                    m5 - m0,
                    +!!display,
                    mPresent - m2,
                    m3 - mPresent,
                ]);
                if (mainPerf.length > 30000) mainPerf.splice(0, 1000);
            }
        }
        raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => {
        cancelAnimationFrame(raf);
        input.dispose();
        host.close();
    };
}
