import * as T from 'three';
const palette = ['#53616c', '#34444e', '#859399', '#727f85', '#607381', '#142532', '#fff9d9', '#ff8c30'];
const dummy = new T.Object3D(),
    q = new T.Quaternion(),
    v = new T.Vector3(),
    color = new T.Color();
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
    return new T.InstancedMesh(new T.PlaneGeometry(1, 1), mat, 180);
}
export class View {
    scene = new T.Scene();
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 90);
    renderer = new T.WebGLRenderer({
        canvas: document.querySelector('canvas'),
        antialias: true,
        alpha: false,
        powerPreference: 'low-power',
    });
    shadow = shadows();
    stones = new T.InstancedMesh(geometry(), new T.MeshLambertMaterial({ flatShading: true }), 180);
    joints = new T.InstancedMesh(
        new T.SphereGeometry(1, 8, 6),
        new T.MeshBasicMaterial({ color: 0xff6420, depthTest: false }),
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
        this.renderer.setClearColor(0xf1f2ef);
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
    // Lower only the raster cost when slow frames persist. Keep CSS and all meshes unchanged.
    tune(fps) {
        this.slow = fps < 39 ? this.slow + 1 : 0;
        this.fast = fps > 56 ? this.fast + 1 : 0;
        if (this.slow < 2 && this.fast < 9) return;
        const next = this.slow >= 2 ? Math.max(0.63, this.resolution * 0.8) : Math.min(1, this.resolution + 0.1);
        this.slow = this.fast = 0;
        if (next === this.resolution) return;
        this.resolution = next;
        this.size();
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
        this.stones.count = desc.stones.length;
        this.joints.count = desc.nodes;
        this.lines.count = desc.links.length;
        this.focus = new T.Vector3();
        this.span = 0;
        for (let i = 0; i < desc.stones.length; i++) this.stones.setColorAt(i, color.set(palette[desc.stones[i][3]]));
        this.stones.instanceColor.needsUpdate = true;
    }
    render(a, b, t, dt) {
        const { stones, form } = this.desc;
        const lerp = (i) => a[i] + (b[i] - a[i]) * t;
        const angle = lerp(2),
            age = b[4];
        let loX = 1e9,
            hiX = -1e9,
            loZ = 1e9,
            hiZ = -1e9,
            loY = 1e9,
            hiY = -1e9;
        const serpent = form === 3,
            compact = this.width < 700;
        const tilt = serpent ? 0.64 : form === 2 ? 0.52 : 0.32,
            ct = Math.cos(tilt),
            st = Math.sin(tilt);
        let shadowsCount = 0;
        for (let i = 0; i < stones.length; i++) {
            const j = 9 + i * 8,
                [x, y, z, k] = stones[i];
            dummy.position.set(lerp(j), lerp(j + 1), lerp(j + 2));
            const p = dummy.position;
            const projected = p.y * ct - p.z * st;
            loY = Math.min(loY, projected - y);
            hiY = Math.max(hiY, projected + y);
            loX = Math.min(p.x - x, loX);
            hiX = Math.max(p.x + x, hiX);
            loZ = Math.min(p.z, loZ);
            hiZ = Math.max(p.z, hiZ);
            dummy.quaternion.fromArray(a, j + 3).slerp(q.fromArray(b, j + 3), t);
            dummy.scale.set(x, y, z);
            dummy.updateMatrix();
            this.stones.setMatrixAt(i, dummy.matrix);
            if (p.y < 1.5) {
                const r = Math.max(x, y, z) * 3.5 + p.y * 0.19;
                dummy.position.set(p.x + 0.11 * p.y, 0, p.z - 0.09 * p.y);
                dummy.rotation.set(-Math.PI / 2, 0, 0);
                dummy.scale.set(r, r, 1);
                dummy.updateMatrix();
                this.shadow.setMatrixAt(shadowsCount, dummy.matrix);
                this.shadow.setColorAt(
                    shadowsCount++,
                    color.setScalar((0.112 * (1 - p.y / 1.5) ** 2) / (1 + p.y * 2.9)),
                );
            }
            if (k === 6 || k === 7) this.stones.setColorAt(i, color.set(b[j + 7] === 2 ? palette[k] : palette[1]));
        }
        this.shadow.count = shadowsCount;
        this.stones.instanceMatrix.needsUpdate = this.stones.instanceColor.needsUpdate = true;
        this.shadow.instanceMatrix.needsUpdate = this.shadow.instanceColor.needsUpdate = true;
        this.heart.position.set(lerp(6), lerp(7), lerp(8));
        this.heart.scale.setScalar((0.208 + Math.sin(age * 5) * 0.013) * (1 + Math.max(0, 1 - age) * 0.46));
        this.heart.rotation.set(-0.12, angle + 0.1, 0.05);
        if (form !== 0) this.heart.rotation.set(-0.45, 0.32, 0.09);
        this.skeleton(lerp);
        const fx = serpent ? (loX + hiX) * 0.5 : lerp(0),
            fz = serpent ? (loZ + hiZ) * 0.5 : lerp(1);
        const h = serpent ? ((loY + hiY) / 2 + fz * st) / ct - 0.18 : [1.55, 1.02, 0.61][form];
        const span = Math.max(
            serpent ? (hiY - loY) * 1.47 : 0,
            serpent ? ((hiX - loX) * 1.25) / this.aspect : 0,
            [6.15, 4.85, 6.3, 6.1][form] * (compact ? 1.26 : 1),
            [5.15, 5.65, 7.45, 7.46][form] / this.aspect,
            Math.max(0, 1 - age / 3.25) * 3.4 + 4.9,
            (Math.max(0, Math.min(1, 3.35 - age)) * 9) / this.aspect,
        );
        const blend = this.span ? 1 - Math.exp(-dt * 0.007) : 1;
        this.span += (span - this.span) * (span > this.span ? Math.max(blend, 0.24) : blend);
        this.focus.lerp(v.set(fx, h, fz), blend);
        const height = this.span / this.zoom,
            width = height * this.aspect;
        const shift = compact ? 0 : -Math.min(0.4, width * 0.054);
        v.copy(this.focus);
        v.x += shift;
        v.y -= compact ? 0.08 : 0;
        this.cam.position.set(v.x, v.y + Math.sin(tilt) * 16, v.z + Math.cos(tilt) * 16);
        this.cam.lookAt(v);
        Object.assign(this.cam, { top: height / 2, bottom: -height / 2, left: -width / 2, right: width / 2 });
        this.cam.updateProjectionMatrix();
        this.renderer.render(this.scene, this.cam);
    }
    skeleton(lerp) {
        this.joints.visible = this.lines.visible = this.bones;
        if (!this.bones) return;
        const start = 9 + this.stones.count * 8;
        const pos = (i, out) => {
            const j = start + 3 * i;
            return out.set(lerp(j), lerp(j + 1), lerp(j + 2));
        };
        dummy.quaternion.identity();
        for (let i = 0; i < this.joints.count; i++) {
            pos(i, dummy.position);
            dummy.scale.copy(unit).multiplyScalar(0.044);
            dummy.updateMatrix();
            this.joints.setMatrixAt(i, dummy.matrix);
        }
        this.desc.links.forEach(([i, j], k) => {
            pos(i, dummy.position);
            pos(j, v).sub(dummy.position);
            dummy.position.addScaledVector(v, 0.5);
            dummy.scale.set(0.013, v.length(), 0.013);
            dummy.quaternion.setFromUnitVectors(up, v.normalize());
            dummy.updateMatrix();
            this.lines.setMatrixAt(k, dummy.matrix);
        });
        this.lines.instanceMatrix.needsUpdate = this.joints.instanceMatrix.needsUpdate = true;
    }
}
