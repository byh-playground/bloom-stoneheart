import * as T from 'three';
const dummy = new T.Object3D(),
    flash = new T.Color('#ffae44');
export class Feedback {
    ring = new T.Mesh(
        new T.RingGeometry(0.986, 1, 96),
        new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    );
    pointer = new T.Mesh(new T.ConeGeometry(0.08, 0.18, 4), new T.MeshBasicMaterial({ color: '#ee7824' }));
    chips = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: '#ff9b36' }), 40);
    constructor(scene) {
        this.ring.rotation.x = -Math.PI / 2;
        this.chips.frustumCulled = false;
        scene.add(this.ring, this.pointer, this.chips);
    }
    begin(b, radius, lerp) {
        const x = lerp(0),
            z = lerp(1),
            pulse = b[10] / 0.135,
            angle = b[11];
        this.chips.count = 0;
        this.ring.visible = !!b[12] || !!b[9];
        this.ring.scale.setScalar(radius);
        this.ring.position.set(x, 0.008, z);
        this.ring.material.color.set(b[9] ? '#f4863d' : '#87928d').lerp(flash, pulse);
        this.ring.material.opacity = 0.5 + pulse * 0.46;
        this.pointer.visible = !!b[12] && !b[9];
        this.pointer.position.set(x + radius * Math.sin(angle), 0.055, z + radius * Math.cos(angle));
        this.pointer.rotation.set(Math.PI / 2, angle, 0, 'YXZ');
    }
    burst(p, remaining) {
        const u = 1 - remaining / 0.19;
        for (let i = 0; i < 5 && this.chips.count < 40; i++) {
            const a = i * 2.513 + p.y,
                r = 0.14 + 0.32 * u;
            dummy.position.set(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, p.z + 0.19);
            dummy.rotation.set(0, 0, a);
            dummy.scale.set(0.095 * (1 - u), 0.026 * (1 - u), 0.018);
            dummy.updateMatrix();
            this.chips.setMatrixAt(this.chips.count++, dummy.matrix);
        }
        this.chips.instanceMatrix.needsUpdate = true;
    }
}
// A short grit transient followed by the dull knock of a seated stone.
export class Click {
    enabled = true;
    last = -1;
    unlock() {
        if (!this.enabled || !globalThis.AudioContext) return;
        if (!this.context) {
            const ctx = (this.context = new AudioContext());
            this.clip = ctx.createBuffer(1, Math.ceil(0.116 * ctx.sampleRate), ctx.sampleRate);
            const data = this.clip.getChannelData(0);
            let low = 0;
            for (let i = 0; i < data.length; i++) {
                const t = i / ctx.sampleRate,
                    n = Math.random() * 2 - 1;
                low += 0.22 * (n - low);
                const thud = Math.sin(2 * Math.PI * (134 * t + 2.1 * (1 - Math.exp(-58 * t))));
                data[i] =
                    (0.18 * n * Math.exp(-390 * t) + (0.32 * low + 0.14 * thud) * Math.exp(-41 * t)) *
                    Math.min(1, t * 3000);
            }
        }
        if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    }
    lock(count, attack = false) {
        const ctx = this.context;
        if (!this.enabled || ctx?.state !== 'running' || ctx.currentTime - this.last < 0.052) return;
        this.last = ctx.currentTime;
        const sound = ctx.createBufferSource();
        sound.buffer = this.clip;
        sound.playbackRate.value = attack ? 0.46 : 0.92 + ((count * 7) % 11) * 0.021;
        sound.connect(ctx.destination);
        sound.start();
    }
}
