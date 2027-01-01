import { SolidBatch } from './batch.js';
import * as T from 'three';
import { TALE, marks, META } from './island.js';
const obj = new T.Object3D(),
    tint = new T.Color(),
    pt = new T.Vector3();
export class Reef {
    family = [new T.Vector2(0, -8), new T.Vector2(...marks[0]), new T.Vector2(...marks[1])];
    trail = Array.from({ length: 6 }, () => new T.Vector3());
    constructor(scene) {
        this.mesh = new T.InstancedMesh(
            new T.DodecahedronGeometry(1),
            new T.MeshLambertMaterial({ flatShading: true }),
            128,
        );
        this.mesh.frustumCulled = false;
        this.rings = new T.InstancedMesh(
            new T.RingGeometry(0.945, 1, 64),
            new T.MeshBasicMaterial({ side: T.DoubleSide }),
            12,
        );
        this.rings.frustumCulled = false;
        for (const src of [this.mesh, this.rings]) {
            src.stream = new SolidBatch(src);
            src.stream.frustumCulled = false;
            for (const a of Object.values(src.stream.geometry.attributes)) a.setUsage(T.DynamicDrawUsage);
            scene.add(src.stream);
        }
    }
    put(x, y, z, w, h, l, c, a = 0, b = 0, m = this.mesh) {
        obj.position.set(x, y, z);
        obj.scale.set(w, h, l);
        obj.rotation.set(b, a, 0);
        obj.updateMatrix();
        m.setColorAt(m.count, tint.set(c));
        m.setMatrixAt(m.count++, obj.matrix);
    }
    ring(x, z, r, c, y = 0.052) {
        this.put(x, y, z, r, r, 1, c, 0, -Math.PI / 2, this.rings);
    }
    whale(x, z, s, t, c) {
        const y = 0.45 + s * (1.1 + 0.17 * Math.sin(t * 2));
        const stone = (u, v, w, a, b, d, color, theta = 0) =>
            this.put(x + s * u, y + s * v, z + s * w, s * a, s * b, s * d, color, theta);
        stone(0, 0, 0, 2.25, 1.17, 1.48, c);
        stone(0.6, -0.36, 0.22, 1.65, 0.8, 1.38, 0xe7ddbb);
        stone(0.84, 0.19, 0.07, 1.62, 1, 1.55, c);
        stone(-1.86, 0.18, 0, 1.39, 0.72, 0.92, c);
        for (const sign of [-1, 1]) {
            stone(-3, 0.38 + Math.sin(t * 2) * 0.36, sign * 0.67, 0.61, 0.29, 1.14, c, -sign * 0.68);
            stone(-0.55, -0.45, sign * 1.42, 1.13, 0.28, 0.57, c, sign * 0.57);
            stone(1.33, 0.1, sign * 1.44, 0.23, 0.22, 0.18, 0x172d35);
            stone(1.39, 0.14, sign * 1.56, 0.115, 0.115, 0.1, 0xffde87);
        }
        for (let j = -1; j <= 1; j++) stone(j * 0.7, 1.05, 0, 0.36, 0.42 - Math.abs(j) * 0.18, 0.38, 0xffb342);
    }
    update(d) {
        this.mesh.count = this.rings.count = 0;
        const bits = d[TALE],
            mask = d[TALE + 2],
            t = d[META + 7] / 120,
            x = d[0],
            z = d[1],
            end = d[TALE + 8];
        const dt = Math.min(0.1, Math.max(0, t - (this.time ?? t)));
        this.time = t;
        if (d[TALE + 15] > 0.12) {
            if (dt > 0) {
                const tip = this.trail.pop().fromArray(d, TALE + 16);
                this.trail.unshift(tip);
                this.seen = Math.min(6, (this.seen || 0) + 1);
            }
            for (let n = 0; n < this.seen; n++) {
                const p = this.trail[n],
                    r = (6 - n) * 0.037;
                this.put(p.x, p.y, p.z, r, r, r, n ? 0xffac32 : 0xfff697);
            }
        } else this.seen = 0;
        const destX = end ? marks[end + 4][0] : bits === 31 ? x - 2 : 0,
            destZ = end ? 7 : bits === 31 ? z - 4 : -8;
        const follow = (i, u, v) => {
            const f = this.family[i];
            if (!this.ready) f.set(u, v);
            else {
                const factor = Math.min(1, (dt * 7) / Math.max(0.5, Math.hypot(f.x - u, f.y - v)));
                f.x += (u - f.x) * factor;
                f.y += (v - f.y) * factor;
            }
            return f;
        };
        const { x: cx, y: cz } = follow(0, destX, destZ);
        if (Math.hypot(cx - x, cz - z) < 24) this.whale(cx, cz, 1, t, 0x23616b);
        for (let i = 0; i < 7; i++) {
            const [u, v] = marks[i],
                freed = bits & (1 << i),
                live = mask & (1 << i);
            if (i < 2) {
                const f = follow(i + 1, freed ? cx + (i ? 3 : -3) : u, freed ? cz + 2 : v - 2);
                if (Math.hypot(f.x - x, f.y - z) < 22) this.whale(f.x, f.y, 0.48, t + i, i ? 0x428bbe : 0xb15832);
            }
            if (freed || Math.hypot(x - u, z - v) > 22) continue;
            if (i >= 5) {
                if (bits === 31 && !end) {
                    this.ring(u, v, 4, i === 5 ? 0xffc858 : 0x39e1fa);
                    this.put(u, 1, v, 0.52, 1.5, 0.52, i === 5 ? 0xffc858 : 0x39e1fa);
                }
                continue;
            }
            if (i < 2 && !live) this.ring(u, v, 4, i ? 0x14efff : 0xffaf19);
            if (i >= 2)
                for (let k = 1; k < 9; k++)
                    this.put((u * k) / 9, 0.94, -8 + ((v + 8) * k) / 9, 0.19, 0.14, 0.19, 0x34333d);
            const red = live ? 0xff3829 : 0x463f59;
            this.ring(u, v, 0.93, red);
            this.put(u, 0.52, v, 0.84, 0.78, 0.82, 0x282538);
            this.put(u, 1.31, v, 0.52, 1.12, 0.52, red, t);
            this.put(u, 2.12 + 0.11 * Math.sin(t * 4), v, 0.23, 0.37, 0.23, live ? 0xffdd80 : 0x9fb2c3, t);
            for (let j = 0; j < 3 - d[TALE + 10 + i]; j++)
                this.put(u + (j - 1) * 0.31, 1.16, v + 0.51, 0.09, 0.13, 0.08, 0xffecae);
        }
        this.ready = true;
        const age = d[TALE + 5],
            a = d[TALE + 6],
            b = d[TALE + 7];
        if (age) {
            this.ring(a, b, 3.5, age > 0 ? 0xf82d23 : 0xffe494);
            this.ring(a, b, Math.max(0.05, age > 0 ? age / 48 : 3.5 + age / 13), 0xff8137, 0.075);
        }
        for (const m of [this.mesh, this.rings]) {
            m.stream.visible = m.count > 0;
            if (m.count) m.stream.update(m);
        }
    }
    pick(d, x, y, cam, w, h, touch) {
        for (let i = 0; i < 5; i++)
            if (d[TALE + 2] & (1 << i)) {
                const [u, v] = marks[i];
                pt.set(u, 1.1, v).project(cam);
                const k = h / (cam.top - cam.bottom),
                    pad = touch ? 14 : 5;
                if (
                    Math.hypot(
                        (x - ((1 + pt.x) * w) / 2) / (0.82 * k + pad),
                        (y - ((1 - pt.y) * h) / 2) / (1.2 * k + pad),
                    ) <= 1
                )
                    return { target: -10 - i, slot: -1, zone: 7, far: Math.hypot(d[0] - u, d[1] - v) > 3.3 };
            }
        return null;
    }
}
