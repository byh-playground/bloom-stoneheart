import { TALE, MAP, META, region, names, species } from './island.js';
const colors = ['#894f22', '#105748', '#61309b', '#b42430'];
export class Atlas {
    canvas = document.querySelector('#radar');
    ctx = this.canvas.getContext('2d');
    terrain = document.createElement('canvas');
    constructor() {
        this.terrain.width = this.terrain.height = 300;
        const g = this.terrain.getContext('2d');
        g.fillStyle = '#8cc3c6';
        g.fillRect(0, 0, 300, 300);
        for (let j = 0; j < 300; j += 3)
            for (let i = 0; i < 300; i += 3) {
                const x = (i - 150) / 3,
                    z = (j - 150) / 3;
                if (Math.hypot(x, z) > 48) continue;
                g.fillStyle = ['#b6d29e', '#ebb183', '#bdd3e5'][region(x, z)];
                g.fillRect(i, j, 3, 3);
            }
        document.querySelector('#map').onclick = () => document.querySelector('aside').classList.toggle('large');
    }
    update(data, note) {
        if (data[META + 7] - this.last < 10 && !data[TALE + 8]) return;
        this.last = data[META + 7];
        const g = this.ctx,
            n = data[META + 1],
            x = data[0],
            z = data[1];
        g.drawImage(this.terrain, 0, 0);
        this.guide?.update(data, g);
        const total = [0, 0, 0, 0];
        let danger = false;
        for (let i = n; i >= 0; i--) {
            const j = MAP + i * 5,
                f = data[j + 2],
                u = data[j],
                v = data[j + 1];
            if (i) total[f]++;
            if (data[MAP + 2] !== 3 && i && f === 3 && data[j + 3] >= 32 && Math.hypot(x - u, z - v) < 7) danger = true;
            g.fillStyle = i ? colors[f] : '#ff6c0f';
            g.beginPath();
            g.arc(150 + u * 3, 150 + v * 3, i ? 5 : 10, 0, Math.PI * 2);
            g.fill();
            if (!i) {
                g.lineWidth = 4;
                g.strokeStyle = 'white';
                g.stroke();
            }
        }
        document.querySelector('#region').textContent =
            names[region(x, z)] + '  ·  ' + [1, 2, 4].filter((k) => data[META + 6] & k).length + '/3';
        document.querySelector('#population').textContent = '야생 ' + n + '마리';
        document.querySelector('#census').textContent =
            species.map((name, i) => name + ' ' + total[i]).join('　') +
            '\n탄생 ' +
            data[META + 2] +
            '　소멸 ' +
            data[META + 3];
        document.querySelector('#event').textContent = note || (danger ? '붉은 뱀이 가까워요 · 옆으로 피하세요' : '');
    }
}
