import { Guide } from './guide.js';
import { META, HUD, PARTS, species } from './island.js';
import { Atlas } from './atlas.js';
import { Click } from './feedback.js';
import { View } from './view.js';
const $ = (s) => document.querySelector(s);
const forms = [...document.querySelectorAll('nav button')];
class Client {
    practice = new URLSearchParams(location.search).get('playtest') === '1';
    get storage() {
        return this.practice ? sessionStorage : localStorage;
    }
    get saveKey() {
        return this.practice ? 'stoneheart-playtest' : 'stoneheart-island-v1';
    }
    sound = new Click();
    atlas = new Atlas();
    id = 0;
    keys = new Set();
    frames = 0;
    last = 0;
    start = 0;
    constructor() {
        if (this.practice) $('h1').lastChild.textContent = '연습';
        this.view = new View();
        this.worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })));
        this.worker.onmessage = (e) => this.receive(e.data);
        this.worker.onerror = () => ($('#status').textContent = '물리 워커를 시작할 수 없습니다.');
        this.controls();
        this.atlas.guide = new Guide(this);
        this.choose(0);
        requestAnimationFrame(this.draw);
    }
    send(type, data = {}) {
        this.worker.postMessage({ type, id: this.id, ...data });
    }
    choose(form) {
        if (this.latest) {
            if (this.view.desc.form === form) return;
            if (this.latest[HUD + 2 + form] < 100) {
                $('#event').textContent = '가까이서 관찰하면 형태를 배워요';
                this.send('locked');
                return;
            }
        }
        if (this.latest) this.clear();
        this.id++;
        this.count = 0;
        this.shown = -1;
        this.prev = this.latest = null;
        forms.forEach((b, i) => b.setAttribute('aria-pressed', String(i === form)));
        let save;
        if (this.id === 1)
            try {
                save = JSON.parse(this.storage.getItem(this.saveKey));
            } catch {
                save = null;
            }
        this.send('form', { form, save });
        this.move();
    }
    receive(m) {
        if (m.id !== this.id) return;
        if (m.save) {
            try {
                this.storage.setItem(this.saveKey, JSON.stringify(m.save));
            } catch {
                $('#population').title = '자동 저장 불가';
            }
            return;
        }
        if (m.description) {
            forms.forEach((b, i) => b.setAttribute('aria-pressed', String(i === m.description.form)));
            this.view.load(m.description);
            $('#status').hidden = true;
            return;
        }
        if (this.prev) this.worker.postMessage({ type: 'free', id: this.id, data: this.prev }, [this.prev.buffer]);
        this.prev = this.latest;
        this.latest = m.data;
        this.atlas.update(m.data, m.note);
        const d = m.data,
            charge = d[HUD + 6],
            motion = d[HUD + 9];
        if (d[HUD + 11] !== this.beat && d[HUD + 11]) this.sound.lock(0, true);
        this.beat = d[HUD + 11];
        const info =
            '공명 ' +
            d[HUD + 1] +
            '  ·  ' +
            (charge >= 0
                ? '모으기 ' + Math.round(charge * 100) + '%'
                : d[HUD + 14]
                  ? d[HUD + 14] === 2
                      ? '회피 준비'
                      : '점프 준비'
                  : d[HUD + 7] === 1
                    ? '공격 중'
                    : d[HUD + 7] === 2
                      ? '회복 중'
                      : d[HUD + 16] > d[HUD + 17]
                        ? '과중량'
                        : d[HUD + 15] < 3
                          ? '심장 노출'
                          : '심장 안정');
        if (info !== this.info) $('#power').textContent = this.info = info;
        forms.forEach((b, i) => {
            const progress = d[HUD + 2 + i],
                label = species[i] + (progress < 100 ? ' ' + progress + '%' : '');
            if (b.lastChild.textContent !== label) b.lastChild.textContent = label;
        });

        this.at = m.at;
        this.ms = m.cost;
        const n = m.data[HUD],
            count = m.data[3];
        const label =
            m.data[5] > 0.62
                ? '충격'
                : m.data[5] > 0
                  ? '균형 회복'
                  : count === n
                    ? '조립 완료'
                    : m.data[9]
                      ? '장착 중'
                      : '주변 돌 찾기';
        const mode =
            motion === 2
                ? '회피'
                : motion === 1
                  ? '점프'
                  : ['통통 이동', '일어서기', '걷기', '꿈틀 이동', '기어가기', '한 발 짚기'][m.data[16]];
        const detail = this.view.bones ? mode + ' · 관절 ' + m.data[13] + ' · 연결 ' + m.data[14] : mode;
        if (this.motion !== motion) {
            this.motion = motion;
            $('#jump').classList.toggle('active', motion === 1);
            $('#dodge').classList.toggle('active', motion === 2);
        }
        if (this.detail !== detail) $('#gait').textContent = this.detail = detail;
        if (count > this.count) this.sound.lock(count);

        if (this.label !== label || this.count !== count || this.n !== n) {
            $('#state').textContent = this.label = label;
            $('#count').textContent = count + ' / ' + n;
            $('progress').value = count / n;
            this.n = n;

            this.count = count;
        }
    }
    draw = (now) => {
        requestAnimationFrame(this.draw);
        if (!this.latest) return;
        if (!this.start) {
            this.start = now;
            this.last = now - 16;
        }
        const t = Math.max(0, Math.min(1, (performance.timeOrigin + now - this.at) * 0.06));
        this.view.render(this.prev || this.latest, this.latest, t, Math.min(60, now - this.last));
        const tick = this.latest[META + 7];
        if (tick !== this.shown) {
            this.shown = tick;
            this.send('shown', { tick });
        }
        if (this.cursor && this.finger == null && this.pointer == null) {
            this.hover(this.cursor.x, this.cursor.y);
        }
        this.last = now;
        this.frames++;
        if (now - this.start > 650) {
            const fps = Math.round((1000 * this.frames) / (now - this.start));
            $('#fps').textContent = fps;
            if (this.start) this.view.tune(fps);
            $('#ms').textContent = (this.ms || 0).toFixed(2);
            this.start = now;
            this.frames = 0;
        }
    };
    move() {
        const has = (a) => Number(this.keys.has(a));
        this.send('move', { x: has('KeyD') - has('KeyA'), z: has('KeyS') - has('KeyW') });
    }
    clear = () => {
        this.pointer = null;

        this.cursor = null;
        this.finger = null;
        this.view.aim = null;
        $('#target').hidden = true;
        this.send('cancel');

        $('#pad').hidden = true;
        this.keys.clear();
        this.move();
    };
    hover(x, y) {
        const aim = this.view.pick(this.latest, x, y),
            tip = $('#target');
        this.view.aim = aim;
        if (!aim) {
            if (!tip.hidden) tip.hidden = true;
            return;
        }
        const text =
            (aim.zone === 7 ? '닻' : PARTS[aim.zone]) +
            ' · ' +
            (aim.far
                ? '접근하세요'
                : aim.mood === 3
                  ? '공격 예고'
                  : aim.mood === 2
                    ? '동료'
                    : aim.mood === 1
                      ? '적대'
                      : '길게 눌러 강타');
        if (tip.textContent !== text) tip.textContent = text;
        if (tip.hidden) tip.hidden = false;
        tip.style.left = Math.min(innerWidth - 219, Math.max(6, x - 48)) + 'px';
        tip.style.top = Math.max(4, y - 51) + 'px';
    }
    controls() {
        for (const event of ['pointerdown', 'keydown']) addEventListener(event, () => this.sound.unlock());
        $('#audio').onclick = () => {
            const on = (this.sound.enabled = !this.sound.enabled);
            $('#audio').setAttribute('aria-pressed', String(on));
            if (on) this.sound.unlock();
        };

        forms.forEach((b, i) => (b.onclick = () => this.choose(i)));
        for (const action of ['jump', 'dodge']) {
            const button = $('#' + action);
            button.onpointerdown = (e) => {
                if (e.button === 0) {
                    e.preventDefault();
                    this.send(action);
                }
            };
            button.onclick = (e) => {
                if (e.detail === 0) this.send(action);
            };
        }
        addEventListener('resize', () => this.view.size());
        addEventListener('blur', this.clear);
        document.onvisibilitychange = () => {
            this.start = this.frames = 0;
            this.clear();
            this.send(document.hidden ? 'pause' : 'resume');
        };
        addEventListener(
            'keydown',
            (e) => {
                if (e.altKey || e.ctrlKey || e.metaKey) return;
                const jump =
                    e.code === 'Space' ||
                    e.key === ' ' ||
                    e.key === 'Spacebar' ||
                    e.key === 'Space' ||
                    e.keyCode === 32;
                const dodge =
                    e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift' || e.keyCode === 16;
                if (jump || dodge) {
                    e.preventDefault();
                    if (!e.repeat) this.send(jump ? 'jump' : 'dodge');
                    return;
                }
                if (e.repeat || !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) return;
                this.keys.add(e.code);
                if (this.pointer == null) this.move();
            },
            { capture: true },
        );
        addEventListener('keyup', (e) => {
            if (this.keys.delete(e.code) && this.pointer == null) this.move();
        });
        const c = $('canvas'),
            pad = $('#pad');
        c.onpointerdown = (e) => {
            if (e.button !== 0) return;
            c.focus({ preventScroll: true });
            const aim = this.view.pick(this.latest, e.clientX, e.clientY, e.pointerType === 'touch');
            if (aim && this.finger == null) {
                this.finger = e.pointerId;
                this.view.aim = aim;
                this.cursor = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY };
                $('#target').hidden = true;
                this.send('start');
                c.setPointerCapture(e.pointerId);
                return;
            }
            if (this.pointer != null) return;
            this.pointer = e.pointerId;
            this.x = e.clientX;
            this.y = e.clientY;
            c.setPointerCapture(e.pointerId);
            pad.hidden = false;
            pad.style.left = this.x - 38 + 'px';
            pad.style.top = this.y - 38 + 'px';
            pad.firstChild.style.transform = '';
        };
        c.onpointermove = (e) => {
            if (e.pointerId !== this.pointer) {
                if (this.finger != null || e.pointerType === 'touch') return;
                this.cursor = { x: e.clientX, y: e.clientY };
                this.hover(e.clientX, e.clientY);
                return;
            }
            const x = e.clientX - this.x,
                z = e.clientY - this.y,
                m = Math.max(35, Math.hypot(x, z));
            pad.firstChild.style.transform = 'translate(' + (x / m) * 26 + 'px,' + (z / m) * 26 + 'px)';
            this.send('move', { x: x / m, z: z / m });
        };
        c.onpointerup = (e) => {
            if (e.pointerId === this.finger) {
                this.finger = null;
                if (e.pointerType !== 'touch') this.cursor = { x: e.clientX, y: e.clientY };
                this.send('attack', this.view.aim || {});
                this.view.aim = null;
                $('#target').hidden = true;
            }
        };
        c.onpointerleave = () => {
            if (this.finger == null) {
                this.view.aim = null;
                $('#target').hidden = true;
                this.cursor = null;
            }
        };
        c.onpointercancel = () => this.clear();
        c.oncontextmenu = (e) => e.preventDefault();
        c.onlostpointercapture = (e) => {
            if (this.finger === e.pointerId) {
                this.finger = null;
                this.send('cancel');
                this.view.aim = null;
                $('#target').hidden = true;
            }
            if (this.pointer === e.pointerId) {
                this.pointer = null;
                $('#pad').hidden = true;
                this.move();
            }
        };
        c.onwheel = (e) => {
            this.view.zoom = Math.max(0.72, Math.min(1.4, this.view.zoom * Math.exp(-e.deltaY * 0.001)));
        };
    }
}
try {
    new Client();
} catch (err) {
    $('#status').textContent = 'WebGL 2를 사용할 수 없습니다. 하드웨어 가속을 확인하세요.';
    console.error(err);
}
