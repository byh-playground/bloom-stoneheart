import { marks, TALE, META } from './island.js';
const get = (s) => document.querySelector(s);
export class Guide {
    constructor(client) {
        this.end = get('#ending');
        get('#explore').onclick = () => {
            client.clear();
            client.send('continue');
        };
        this.end.oncancel = (e) => {
            e.preventDefault();
            get('#explore').click();
        };
        get('#again').onclick = () => {
            if (!confirm('이 섬의 진행 기록을 지우고 새 심장으로 시작할까요?')) return;
            client.worker.terminate();
            client.storage.removeItem(client.saveKey);
            location.reload();
        };
    }
    update(d, g) {
        const bits = d[TALE],
            mask = d[TALE + 2],
            end = d[TALE + 8],
            warn = d[TALE + 5] > 0;
        if (end) {
            get('#story').hidden = true;
            if (d[TALE + 9]) {
                if (this.end.open) this.end.close();
                return;
            }
            if (!this.end.open) {
                get('#ending h2').textContent = end === 1 ? '하나의 둥지' : '길을 여는 무리';
                get('#ending p').textContent =
                    end === 1
                        ? '세 울음이 서쪽 만에 내려앉았다. 포식자도 이곳에선 사냥을 멈춘다. 작은 심장들이 몸을 만들 수 있는 첫 안식처가 생겼다.'
                        : '어미가 동쪽 물길을 열자 두 새끼가 뒤따랐다. 이제 먹이를 찾지 않는 들판의 생물들도 네 발자국을 따라 섬을 건넌다.';
                get('#ending div').textContent = '함께한 섬 · 탄생 ' + d[META + 2] + '　소멸 ' + d[META + 3];
                this.end.showModal();
            }
            return;
        }
        let best = Infinity,
            i = -1,
            dir = '';
        for (let j = 0; j < 7; j++) {
            if ((bits === 31 ? j < 5 : (bits & 3) === 3 ? j < 2 || j > 4 : j >= 2) || bits & (1 << j)) continue;
            const [x, z] = marks[j],
                u = x - d[0],
                v = z - d[1],
                dist = Math.hypot(u, v);
            g.fillStyle = '#163431';
            g.fillRect(3 * x + 140, 3 * z + 140, 20, 20);
            g.fillStyle = j === 1 || j === 6 ? '#61edff' : '#ffcb53';
            g.fillRect(3 * x + 144, 3 * z + 144, 12, 12);
            if (dist < best) {
                best = dist;
                i = j;
                dir = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][
                    (8 + Math.round((Math.atan2(v, u) * 4) / Math.PI)) % 8
                ];
            }
        }
        const goal = dir + ' ' + best.toFixed(1) + 'm';
        let title =
            bits === 31
                ? 'Ⅲ　귀향　·　' + goal
                : (bits & 3) === 3
                  ? 'Ⅱ　어미의 사슬　·　' + goal
                  : 'Ⅰ　새끼를 찾아서　·　' + (i ? '수정 분지 ' : '붉은 협곡 ') + goal;
        let note =
            bits === 31
                ? '남서쪽 금빛 둥지는 피난처 · 남동쪽 푸른 길은 무리 이동'
                : i >= 2
                  ? '닻을 강타하거나 파동을 유도해 피하세요'
                  : bits === 0
                    ? '바위고래가 묶였어요 · 주변 돌을 모아 양쪽 새끼를 구하세요'
                    : '남은 새끼의 울음을 따라가세요';
        if (best < 6 && i < 5) {
            if (mask & (1 << i))
                note =
                    best > 3.25
                        ? '붉은 닻에 3m 안으로 접근하세요'
                        : '붉은 닻을 길게 누르고 놓기 · 균열 ' + d[TALE + 10 + i] + '/3';
            else
                note =
                    i === 0
                        ? '금빛 원 안에서 멈추기 · 무게 ' +
                          Math.floor(d[TALE + 4]) +
                          '/34 · ' +
                          Math.round(100 * d[TALE + 3]) +
                          '%'
                        : '푸른 원 안에서 점프해 봉인을 깨세요';
        }
        if (warn) note = '파동! 붉은 원에서 벗어나거나 점프 · ' + (d[TALE + 5] / 120).toFixed(1) + '초';
        get('#story').classList.toggle('warn', warn);
        get('#story b').textContent = title;
        get('#story span').textContent = note;
    }
}
