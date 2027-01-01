import { Reef } from './reef.js';
import { Targets } from './targets.js';
import { SolidBatch } from './batch.js';
import { HUD, CAP, ORE_COLOR, ROCK_IDS } from './island.js';
import { Terrain } from './terrain.js';
import { META, INST, WIDTH, MAX } from './island.js';
const speciesTints = ['#946d46', '#468069', '#625299', '#983840'];
import { Feedback } from './feedback.js';
import { HEADER, STRIDE } from './field.js';
import * as T from 'three';
const palette = ['#53616c', '#34444e', '#859399', '#727f85', '#607381', '#142532', '#fff9d9', '#ff8c30'];
const dummy = new T.Object3D(),
    q = new T.Quaternion(),
    v = new T.Vector3(),
    color = new T.Color();
const colorTarget = new T.Color(),
    qColor = new T.Color();
const dust = new T.Color('#abb6b6');
const up = new T.Vector3(0, 1, 0),
    unit = new T.Vector3(1, 1, 1);
function geometry() {
    const g = new T.DodecahedronGeometry(1, 0);
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
        const x = a.getX(i),
            y = a.getY(i),
            z = a.getZ(i);
        const f = 1 + 0.077 * Math.sin(x * 13 + y * 4 - z * 12);
        a.setXYZ(i, x * f * 1.08, y * f * 1.07, z * f * 1.08);
    }
    g.computeVertexNormals();
    return g;
}
function shadows() {
    const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader:
            'varying vec2 point;varying float alpha;void main(){point=position.xy*2.; alpha=instanceColor.r;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}',
        fragmentShader:
            'varying vec2 point;varying float alpha;void main(){float a=max(0.,1.-dot(point,point));gl_FragColor=vec4(.12,.15,.16,alpha*a*a);}',
    });
    return new T.InstancedMesh(new T.PlaneGeometry(1, 1), mat, MAX + CAP);
}
// A stone may change owners or array positions between two worker snapshots.
export class StoneHistory {
    constructor(size) {
        this.offsets = new Int32Array(size);
    }
    index(frame) {
        if (this.frame === frame && this.tick === frame[META + 7]) return;
        this.frame = frame;
        this.tick = frame[META + 7];
        this.offsets.fill(0);
        for (let i = 0; i < frame[META]; i++) this.offsets[frame[ROCK_IDS + i]] = HEADER + i * STRIDE;
        for (let k = INST; k < frame[META + 8]; k += WIDTH) if (frame[k + 11] >= 0) this.offsets[frame[k + 11]] = k;
    }
    previous(id, a, b, k) {
        const j = this.offsets[id];
        if (!j || Math.abs(a[j] - b[k]) + Math.abs(a[j + 1] - b[k + 1]) + Math.abs(a[j + 2] - b[k + 2]) > 2) return 0;
        return j;
    }
}
export class View {
    scene = new T.Scene();
    reef = new Reef(this.scene);
    fx = new Feedback(this.scene);
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 90);
    renderer = new T.WebGLRenderer({
        canvas: document.querySelector('canvas'),
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
    });
    shadow = shadows();
    stones = new T.InstancedMesh(geometry(), new T.MeshLambertMaterial({ flatShading: true }), MAX + CAP);
    joints = new T.InstancedMesh(
        new T.SphereGeometry(1, 8, 6),
        new T.MeshBasicMaterial({ color: 0xffffff, depthTest: false }),
        64,
    );
    lines = new T.InstancedMesh(
        new T.CylinderGeometry(1, 1, 1, 6),
        new T.MeshBasicMaterial({ color: 0xffa536, depthTest: false }),
        80,
    );
    heart = new T.Mesh(
        new T.OctahedronGeometry(1),
        new T.MeshStandardMaterial({
            color: '#ff740f',
            emissive: '#cf3200',
            emissiveIntensity: 0.68,
            flatShading: true,
        }),
    );
    spark = new T.Mesh(new T.OctahedronGeometry(0.475), new T.MeshBasicMaterial({ color: '#fff5bd' }));
    outline = new T.LineSegments(
        new T.EdgesGeometry(new T.OctahedronGeometry(1.14)),
        new T.LineBasicMaterial({ color: 0xffac33 }),
    );
    bones = false;
    zoom = 1;
    resolution = 1;
    slow = 0;
    fast = 0;
    constructor() {
        this.renderer.setClearColor(0x68b4ba);
        this.heart.add(this.outline, this.spark);
        this.spark.position.set(0, 0.03, 0.73);
        const sky = new T.HemisphereLight(0xfffcf1, 0xc9d3df, 1.93),
            light = new T.DirectionalLight(0xfff5df, 2.55),
            rim = new T.DirectionalLight(0xe3f4ff, 1.45);
        light.position.set(-4, 7, 3);
        rim.position.set(3, 3, -5);
        for (const m of [this.shadow, this.stones, this.joints, this.lines]) {
            m.frustumCulled = false;
            m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        }
        this.lines.renderOrder = 4;
        this.joints.renderOrder = 5;
        this.scene.add(this.shadow, this.stones, this.heart, light, sky, rim, this.joints, this.lines);
        this.size();
    }
    // Some rasterizers expand each instance as a separate submission. Collapse
    // the stream once on sustained slow frames, keeping the same faces and lighting.
    compactBatches() {
        if (this.rocksBatch) return;
        this.rocksBatch = new SolidBatch(this.stones, MAX + CAP, this.stones.material.clone());
        const mat = this.shadow.material.clone();
        mat.vertexShader =
            'attribute vec2 corner;varying vec2 point;varying float alpha;void main(){point=corner;alpha=color.r;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
        this.shadowBatch = new SolidBatch(this.shadow, MAX + CAP, mat);
        const corners = new Float32Array((MAX + CAP) * 8);
        const points = this.shadowBatch.points;
        for (let i = 0; i < corners.length; i += 2) {
            const j = ((i / 2) % 4) * 3;
            corners[i] = 2 * points[j];
            corners[i + 1] = 2 * points[j + 1];
        }
        this.shadowBatch.geometry.setAttribute('corner', new T.BufferAttribute(corners, 2));
        for (const batch of [this.rocksBatch, this.shadowBatch]) {
            batch.frustumCulled = false;
            for (const name of ['position', 'color']) batch.geometry.attributes[name].setUsage(T.DynamicDrawUsage);
        }
        this.scene.remove(this.stones, this.shadow);
        this.scene.add(this.rocksBatch, this.shadowBatch);
    }
    // Lower only the raster cost when slow frames persist. Keep CSS and all meshes unchanged.
    tune(fps) {
        this.slow = fps < 39 ? this.slow + 1 : 0;
        this.fast = fps > 56 ? this.fast + 1 : 0;
        if (this.slow < 2 && this.fast < 9) return;
        if (fps < 25 && this.slow >= 2 && !this.rocksBatch) {
            this.compactBatches();
            this.slow = 0;
            return;
        }
        const next =
            fps < 15 || this.slow >= 2
                ? Math.max(0.29, this.resolution * (fps < 15 ? 0.6 : 0.86))
                : Math.min(1, this.resolution + 0.1);
        this.slow = this.fast = 0;
        if (next === this.resolution) return;
        this.resolution = next;
        this.resizeNext = true;
    }
    size() {
        this.width = innerWidth;
        this.height = innerHeight;
        this.aspect = innerWidth / innerHeight;
        this.renderer.setPixelRatio(
            Math.min(1.65, devicePixelRatio, 1770 / innerWidth, 1250 / innerHeight) * this.resolution,
        );
        this.renderer.setSize(innerWidth, innerHeight, false);
    }
    load(desc) {
        this.desc = desc;
        this.aim = null;
        this.targets = new Targets();
        if (desc.wild && !this.terrain) this.terrain = new Terrain(this.scene);
        this.history = desc.wild ? new StoneHistory(desc.stones.length) : null;
        this.stones.count = desc.wild ? 0 : desc.stones.length;
        this.joints.count = 0;
        this.lines.count = 0;
        this.focus = new T.Vector3();
        this.span = 0;
    }
    pick(b, x, y, touch = false) {
        return b
            ? (this.reef?.pick(b, x, y, this.cam, this.width, this.height, touch) ?? this.targets.pick(x, y, touch))
            : null;
    }
    render(a, b, t, dt) {
        if (this.resizeNext) {
            this.size();
            this.resizeNext = false;
        }
        const { stones, form, slots } = this.desc;
        const range = this.desc.range + (this.desc.wild ? b[HUD + 10] * 0.48 : 0);
        const lerp = (i) => a[i] + (b[i] - a[i]) * t;
        const angle = lerp(2),
            age = b[4];
        let loX = lerp(0) - range,
            hiX = lerp(0) + range,
            loZ = lerp(1) - range,
            hiZ = lerp(1) + range;
        const serpent = form === 3,
            compact = this.width < 700;
        const tilt = this.desc.wild ? 0.68 : serpent ? 0.64 : form === 2 ? 0.54 : 0.48,
            ct = Math.cos(tilt),
            st = Math.sin(tilt);
        let loY = 0.05 * ct - hiZ * st,
            hiY = 1.85 * ct - loZ * st;
        const wildHeight = Math.max(10.6, Math.min(17, 8.4 / this.aspect)) / this.zoom;
        this.history?.index(a);
        this.targets.begin(b);
        this.fx.begin(b, range, lerp);
        let shadowsCount = 0,
            visible = 0;
        for (let i = 0; i < (this.desc.wild ? b[META] : stones.length); i++) {
            const j = HEADER + i * STRIDE,
                slot = slots[b[j + 8]],
                id = this.desc.wild ? b[ROCK_IDS + i] : i,
                ground = stones[id],
                prev = this.history ? this.history.previous(id, a, b, j) : j,
                fit = prev && prev < INST ? T.MathUtils.lerp(a[prev + 9], b[j + 9], t) : b[j + 9];
            const x = ground[0] + ((slot?.[0] ?? ground[0]) - ground[0]) * fit,
                y = ground[1] + ((slot?.[1] ?? ground[1]) - ground[1]) * fit,
                z = ground[2] + ((slot?.[2] ?? ground[2]) - ground[2]) * fit;
            dummy.position.fromArray(b, j);
            if (prev) dummy.position.lerp(v.fromArray(a, prev), 1 - t);
            const p = dummy.position,
                hit = b[j + 10],
                projected = p.y * ct - p.z * st;
            const distance = slot ? 0 : Math.hypot(p.x - lerp(0), p.z - lerp(1));
            if (distance >= 4.2) continue;
            const visibility = slot ? 1 : 1 - T.MathUtils.smoothstep(distance, 1.87, 4.2);
            const size = slot ? 1 : visibility ** 0.55;

            if (slot) {
                loY = Math.min(loY, projected - y);
                hiY = Math.max(hiY, projected + y);
                loX = Math.min(p.x - x, loX);
                hiX = Math.max(p.x + x, hiX);
                loZ = Math.min(p.z, loZ);
                hiZ = Math.max(p.z, hiZ);
            }
            const ore = ground[4] || 0;
            color.set(ore ? ORE_COLOR[ore] : palette[ground[3]]);
            if (!ore && this.desc.wild) color.lerp(dust, 0.15);
            if (slot) {
                colorTarget.set(palette[slot[3]]);
                if (ore && slot[3] < 6) colorTarget.lerp(qColor.set(ORE_COLOR[ore]), 0.65);
                color.lerp(colorTarget, fit);
            }
            if (hit > 0) this.fx.burst(p, hit);
            if (!slot) color.lerp(dust, 0.14 + 0.51 * (1 - visibility));
            this.stones.setColorAt(visible, color);
            dummy.quaternion.fromArray(b, j + 3);
            if (prev) dummy.quaternion.slerp(q.fromArray(a, prev + 3), 1 - t);
            dummy.scale.set(x * size, y * size, z * size);
            dummy.updateMatrix();
            this.stones.setMatrixAt(visible++, dummy.matrix);
            if (p.y < 1.5) {
                const r = Math.max(x, y, z) * size * 3.5 + p.y * 0.19;
                dummy.position.set(p.x + 0.11 * p.y, 0, p.z - 0.09 * p.y);
                dummy.rotation.set(-Math.PI / 2, 0, 0);
                dummy.scale.set(r, r, 1);
                dummy.updateMatrix();
                this.shadow.setMatrixAt(shadowsCount, dummy.matrix);
                this.shadow.setColorAt(
                    shadowsCount++,
                    color.setScalar((visibility * 0.112 * (1 - p.y / 1.5) ** 2) / (1 + p.y * 2.9)),
                );
            }
        }
        if (this.desc.wild) {
            this.terrain.ripple(lerp(HUD + 18), lerp(0), lerp(1));
            if (this.terrain.plants) this.terrain.plants.visible = this.resolution >= 0.5;
            for (let k = INST; k < b[META + 8]; k += WIDTH) {
                const id = b[k + 11],
                    prev = id < 0 ? (k < a[META + 8] && a[k + 11] === id ? k : 0) : this.history.previous(id, a, b, k);
                dummy.position.fromArray(b, k);
                if (prev) dummy.position.lerp(v.fromArray(a, prev), 1 - t);
                const p = dummy.position;
                const dist = Math.hypot(p.x - lerp(0), p.z - lerp(1));
                if (
                    dist > 14.9 ||
                    Math.abs(p.x - lerp(0)) > wildHeight * this.aspect * 0.5 + 1 ||
                    Math.abs((p.y - 1.15) * ct - (p.z - lerp(1)) * st) > wildHeight * 0.5 + 1
                )
                    continue;
                const fade = 1 - T.MathUtils.smoothstep(dist, 12, 15);
                const code = b[k + 10],
                    index = code % 10;
                color.set(code === 8 || code === 9 ? ORE_COLOR[code - 7] : palette[index]);
                if (code >= 10 && index < 6) color.lerp(colorTarget.set(speciesTints[Math.floor(code / 10) - 1]), 0.49);
                if (code < 6) color.lerp(dust, 0.15);
                if (b[k + 12]) {
                    const mood = b[k + 15];
                    if (mood === 4) color.set(0xffefbb);
                    else if (mood === 3)
                        color.lerp(colorTarget.set(0xff431d), 0.42 + 0.17 * Math.sin(b[META + 7] * 0.18));
                    else if (mood === 2) color.lerp(colorTarget.set(0x36e1ac), 0.29);
                    else if (mood === 1) color.lerp(colorTarget.set(0xd73b30), 0.23);
                    if (this.aim?.target === b[k + 12] && this.aim.zone === b[k + 14])
                        color.lerp(colorTarget.set(0xffcc45), 0.55);
                }
                this.stones.setColorAt(visible, color);
                if (prev) dummy.quaternion.fromArray(a, prev + 3).slerp(q.fromArray(b, k + 3), t);
                else dummy.quaternion.fromArray(b, k + 3);
                dummy.scale.fromArray(b, k + 7).multiplyScalar(fade);
                dummy.updateMatrix();
                this.targets.add(b, k, visible);
                this.stones.setMatrixAt(visible++, dummy.matrix);
                if (p.y < 1.65) {
                    const r = Math.max(b[k + 7], b[k + 8], b[k + 9]) * fade * 3.7;
                    dummy.position.set(p.x + 0.1 * p.y, 0.002, p.z - 0.08 * p.y);
                    dummy.rotation.set(-Math.PI / 2, 0, 0);
                    dummy.scale.set(r, r, 1);
                    dummy.updateMatrix();
                    this.shadow.setMatrixAt(shadowsCount, dummy.matrix);
                    this.shadow.setColorAt(shadowsCount++, color.setScalar(0.105 * (1 - p.y / 1.65) ** 2));
                }
            }
        }
        this.stones.count = visible;
        this.shadow.count = shadowsCount;
        if (this.rocksBatch) {
            this.rocksBatch.update(this.stones);
            this.shadowBatch.update(this.shadow);
        } else {
            this.stones.instanceMatrix.needsUpdate = this.stones.instanceColor.needsUpdate = true;
            this.shadow.instanceMatrix.needsUpdate = this.shadow.instanceColor.needsUpdate = true;
        }
        this.heart.position.set(lerp(6), lerp(7), lerp(8));
        this.heart.scale.setScalar(
            (0.208 + Math.sin(age * 5) * 0.013) * (1 + Math.max(0, 1 - age) * 0.46 + 0.18 * (b[10] / 0.135) ** 2),
        );
        this.heart.rotation.set(-0.12, angle + 0.1, 0.05);
        if (form !== 0) this.heart.rotation.set(-0.45, 0.32, 0.09);
        this.skeleton(lerp, a, b);
        const fx = serpent ? (loX + hiX) * 0.5 : lerp(0),
            fz = serpent ? (loZ + hiZ) * 0.5 : lerp(1);
        const h = serpent ? ((loY + hiY) / 2 + fz * st) / ct - 0.18 : [1.34, 0.85, 0.61][form];
        const span = Math.max(
            serpent ? (hiY - loY) * 1.47 : 0,
            serpent ? ((hiX - loX) * 1.25) / this.aspect : 0,
            [7.05, 6.0, 6.45, 6.1][form] * (compact ? 1.26 : 1),
            [5.15, 5.65, 7.45, 7.46][form] / this.aspect,
        );
        const blend = this.span ? 1 - Math.exp(-dt * 0.007) : 1;
        this.span += (span - this.span) * (span > this.span ? Math.max(blend, 0.24) : blend);
        this.focus.lerp(v.set(fx, h, fz), blend);
        const height = (this.desc.wild ? Math.max(10.6, Math.min(17, 8.4 / this.aspect)) : this.span) / this.zoom,
            width = height * this.aspect;
        const shift = this.desc.wild ? 0 : compact ? 0 : -Math.min(0.4, width * 0.054);
        v.copy(this.focus);
        v.x += shift;
        v.y -= compact ? 0.08 : 0;
        this.cam.position.set(v.x, v.y + Math.sin(tilt) * 35, v.z + Math.cos(tilt) * 35);
        this.cam.lookAt(v);
        Object.assign(this.cam, { top: height / 2, bottom: -height / 2, left: -width / 2, right: width / 2 });
        this.cam.updateProjectionMatrix();
        if (this.desc.wild) this.reef?.update(b);
        this.renderer.render(this.scene, this.cam);
        this.targets.project(this.stones, this.cam, this.width, this.height);
    }
    skeleton(lerp, a, b) {
        this.joints.count = b[13];
        this.lines.count = b[14];
        this.joints.visible = this.lines.visible = this.bones;
        if (!this.bones) return;
        const start = HEADER + (this.desc.wild ? CAP : this.desc.stones.length) * STRIDE;
        const pos = (i, out) => {
            const j = start + 3 * i;
            if (i >= a[13] || a[13] > b[13]) return out.fromArray(b, j);
            return out.set(lerp(j), lerp(j + 1), lerp(j + 2));
        };
        dummy.quaternion.identity();
        for (let i = 0; i < this.joints.count; i++) {
            pos(i, dummy.position);
            dummy.scale.copy(unit).multiplyScalar(0.044);
            dummy.updateMatrix();
            this.joints.setMatrixAt(i, dummy.matrix);
            this.joints.setColorAt(i, color.set(0xff6420));
        }
        // Point size shows the share of body weight carried by each contact.
        for (let k = 0; k < b[23]; k++) {
            const i = b[24 + k * 2],
                load = b[25 + k * 2];
            if (load <= 0.001) continue;
            pos(i, dummy.position);
            dummy.scale.setScalar(0.05 + 0.105 * Math.sqrt(load));
            dummy.updateMatrix();
            this.joints.setMatrixAt(i, dummy.matrix);
            this.joints.setColorAt(i, color.set(0x00e6ac));
        }
        const markers = b[23] ? 2 : 1;
        for (let k = 0; k < markers; k++) {
            const i = b[13] + k,
                j = 17 + 3 * k;
            dummy.position.set(lerp(j), k ? 0.035 : lerp(j + 1), lerp(j + 2));
            if (k && !a[23]) dummy.position.fromArray(b, j).setY(0.035);
            dummy.scale.set(0.108, k ? 0.035 : 0.108, 0.108);
            dummy.updateMatrix();
            this.joints.setMatrixAt(i, dummy.matrix);
            this.joints.setColorAt(i, color.set(k ? 0x007559 : 0x00ccff));
        }
        this.joints.count += markers;
        this.joints.instanceColor.needsUpdate = true;
        if (b[23]) {
            const i = b[14];
            dummy.position.set(lerp(17), lerp(18) * 0.5, lerp(19));
            dummy.scale.set(0.009, lerp(18), 0.009);
            dummy.updateMatrix();
            this.lines.setMatrixAt(i, dummy.matrix);
            this.lines.count++;
        }
        const at = start + this.desc.maxNodes * 3;
        for (let k = 0; k < b[14]; k++) {
            const i = b[at + 2 * k],
                j = b[at + 2 * k + 1];
            pos(i, dummy.position);
            pos(j, v).sub(dummy.position);
            dummy.position.addScaledVector(v, 0.5);
            dummy.scale.set(0.013, v.length(), 0.013);
            dummy.quaternion.setFromUnitVectors(up, v.normalize());
            dummy.updateMatrix();
            this.lines.setMatrixAt(k, dummy.matrix);
        }
        this.lines.instanceMatrix.needsUpdate = this.joints.instanceMatrix.needsUpdate = true;
    }
}
