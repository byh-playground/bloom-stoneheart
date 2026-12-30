import { SolidBatch } from './batch.js';
import * as T from 'three';
import { region } from './island.js';
const tones = [
    ['#abc895', '#ced79c', '#83b598'],
    ['#e7b689', '#f0cc99', '#dc9773'],
    ['#a0bebd', '#bed4ce', '#9caebd'],
];
export class Terrain {
    seed = 243;
    rand = () => (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    constructor(scene) {
        const tint = new T.Color(),
            blocks = new Map();
        // Irregular triangular meadows, dry floodplains and pale shore.
        const grid = [];
        for (let i = 0; i <= 84; i++)
            for (let j = 0; j <= 84; j++)
                grid.push([(j - 42) * 1.35 + this.rand() * 0.85, (i - 42) * 1.35 + this.rand() * 0.85]);
        const tri = (a, b, c) => {
            const x = (a[0] + b[0] + c[0]) / 3,
                z = (a[1] + b[1] + c[1]) / 3;
            const d = Math.hypot(x, z);
            if (d > 52) return;
            const cell = Math.floor(x / 15) + Math.floor(z / 15) * 16;
            if (!blocks.has(cell)) blocks.set(cell, { vertices: [], colors: [] });
            const { vertices, colors } = blocks.get(cell);
            const palette = tones[region(x, z)];
            const v = Math.sin(x * 0.43 + z * 0.47) + Math.cos(0.77 * z - x * 0.21) + Math.sin(0.94 * x + 0.2 * z);
            tint.set(d > 50 ? '#c8e3d2' : d > 47 ? '#f3e0b5' : palette[v > 1.1 ? 1 : v < -0.8 ? 2 : 0]).multiplyScalar(
                0.94 + 0.1 * this.rand(),
            );
            for (const p of [a, b, c]) {
                vertices.push(p[0], -0.021, p[1]);
                colors.push(tint.r, tint.g, tint.b);
            }
        };
        for (let i = 0; i < 84; i++)
            for (let j = 0; j < 84; j++) {
                const k = i * 85 + j;
                tri(grid[k], grid[k + 85], grid[k + 1]);
                tri(grid[k + 1], grid[k + 85], grid[k + 86]);
            }
        for (const { vertices, colors } of blocks.values()) {
            const g = new T.BufferGeometry();
            g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
            g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
            scene.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true })));
        }
        const o = new T.Object3D();
        this.plants = new T.Group();
        scene.add(this.plants);
        // Small batches keep distant plants outside the camera frustum.
        for (let i = -5; i < 5; i++)
            for (let j = -5; j < 5; j++) {
                const plants = new T.InstancedMesh(Terrain.blade, Terrain.leaf, 280);
                let n = 0;
                for (let k = 0; k < 53; k++) {
                    const x = (i + this.rand()) * 10,
                        z = (j + this.rand()) * 10;
                    if (Math.hypot(x, z) > 47) continue;
                    const zone = region(x, z);
                    const flower = this.rand() < 0.22,
                        scale = 0.07 + this.rand() * 0.17;
                    for (let l = -1; l <= 1; l++) {
                        o.position.set(x + l * 0.065, 0.35 * scale, z + this.rand() * 0.09);
                        o.rotation.set(0.18, l, -l * 0.48);
                        o.scale.set(0.046, scale * (l ? 0.69 : 1), 0.043);
                        o.updateMatrix();
                        plants.setMatrixAt(n, o.matrix);
                        plants.setColorAt(
                            n++,
                            tint.set(
                                flower && !l
                                    ? ['#fff4ca', '#ff7128', '#f7d4ff'][zone]
                                    : ['#508159', '#aa6336', '#438486'][zone],
                            ),
                        );
                    }
                }
                if (n) {
                    plants.count = n;
                    this.plants.add(new SolidBatch(plants).update(plants));
                }
            }
        const crystal = new T.InstancedMesh(
            new T.OctahedronGeometry(1),
            new T.MeshLambertMaterial({ flatShading: true }),
            800,
        );
        let count = 0;
        for (let i = 0; i < 100; i++) {
            const a = i * 2.4,
                d = 10 + this.rand() * 36,
                x = d * Math.cos(a),
                z = d * Math.sin(a),
                zone = region(x, z);
            for (let l = -2; l <= 2; l++) {
                const size = 0.22 + this.rand() * 0.36;
                o.position.set(x + l * 0.24, 0.18, z + this.rand() * 0.48);
                o.rotation.set(0.13, l, -l * 0.23);
                o.scale.set(size * 0.44, size * (1.1 + this.rand()), size * 0.53);
                o.updateMatrix();
                crystal.setMatrixAt(count, o.matrix);
                crystal.setColorAt(count++, tint.set(['#3c916d', '#d36840', '#6180b1'][zone]));
            }
        }
        crystal.count = count;
        scene.add(new SolidBatch(crystal).update(crystal));
        this.wave = new T.Mesh(
            new T.RingGeometry(0.96, 1, 64),
            new T.MeshBasicMaterial({ transparent: true, color: 0xfffaf0, depthWrite: false }),
        );
        this.wave.rotation.x = -Math.PI / 2;
        scene.add(this.wave);
    }
    static blade = new T.ConeGeometry(1, 1, 4);
    static leaf = new T.MeshBasicMaterial();
    ripple(height, x, z) {
        this.wave.visible = height > 0.005;
        if (!this.wave.visible) return;
        this.wave.position.set(x, 0.015, z);
        this.wave.scale.setScalar(0.53 + 0.23 * Math.min(2, height));
        this.wave.material.opacity = 0.36;
    }
}
