import { VectorContext } from '../gamekit/rendering.js';
import { stoneGeometry, fitStone } from './stone-geometry.js';

const vertex = `#version 300 es
precision highp float;
in float indexInMesh,painterDepth;
in vec4 axisX,axisY,angles,fit,cut,tint;
uniform mat3 projection;
uniform vec3 plainStone;
uniform highp sampler2D geometry;
out vec2 uv;
flat out vec3 direction;
flat out vec4 material,rect;
out vec3 sideUV;
flat out float wrap;
vec4 readPoint(int i){return texelFetch(geometry,ivec2(i%1024,i/1024),0);}
void main(){
    if(indexInMesh>=axisY.w){gl_Position=vec4(2.,2.,2.,1.);return;}
    int base=2*int(axisX.w+indexInMesh);
    vec4 point=readPoint(base),surface=readPoint(base+1);
    float c=angles.x,s=angles.y,a=angles.z,b=angles.w;
    mat3 pose=mat3(c,0.,-s, s*b,a,c*b, s*a,-b,c*a);
    vec3 p=pose*point.xyz;
    vec3 local=vec3(p.xy*fit.xy+fit.zw,1.);
    vec3 clip=projection*vec3(dot(local,axisX.xyz),dot(local,axisY.xyz),1.);
    // Local z shapes the rotated solid. It is not measured in camera world units.
    gl_Position=vec4(clip.xy,painterDepth < -1. ? -p.z : painterDepth,1.);
    vec3 n=pose*surface.xyz;
    mat2 axes=mat2(normalize(vec2(axisX.x,axisY.x)),normalize(vec2(axisX.y,axisY.y)));
    direction=normalize(vec3(axes*(n.xy/fit.xy),n.z));
    uv=cut.xy+vec2(point.w,surface.w)*cut.zw;
    // Project the two flanks along their own axes to avoid stretching front texels.
    vec2 plane=abs(surface.x)>abs(surface.y)
        ?vec2(-sign(surface.x)*point.z,point.y)
        :vec2(point.x,-sign(surface.y)*point.z);
    bool head=tint.x<0.;
    float layer=head?-tint.x-1.:tint.x;
    vec3 origin=head?plainStone:vec3(cut.xy,layer);
    vec2 sidePoint=vec2(0.52,0.53)+plane*0.69;
    if(surface.z< -0.52)sidePoint=vec2(0.53,0.53)+point.xy*0.78;
    sideUV=vec3(origin.xy+cut.zw*sidePoint,origin.z);
    wrap=surface.z<0.?1.:(1.-smoothstep(0.36,0.66,surface.z))*smoothstep(0.04,0.52,1.-pose[2].z);
    material=vec4(layer,tint.yzw);
    rect=vec4(origin.xy,cut.zw);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray atlas;
flat in vec4 material,rect;
in vec2 uv;
flat in vec3 direction;
in vec3 sideUV;
flat in float wrap;
out vec4 color;
void main(){
    if(direction.z<=0.)discard;
    vec4 albedo=texture(atlas,vec3(uv,material.x));
    if(wrap>0.){
        vec4 stone=texture(atlas,sideUV);
        if(stone.a<0.98)stone=texture(atlas,vec3(mix(sideUV.xy,rect.xy+rect.zw*0.5,0.35),sideUV.z));
        albedo=mix(albedo,stone,wrap);
    }
    vec3 n=direction;
    float key=dot(n,normalize(vec3(-0.54,-0.77,0.6)));
    float diffuse=0.28*smoothstep(-0.18,-0.06,key)+0.32*smoothstep(0.35,0.47,key)+0.24*smoothstep(0.78,0.88,key);
    float edge=(1.-n.z)*(1.-n.z);
    vec3 light=vec3(0.54,0.63,0.81)+vec3(1.13,0.94,0.73)*diffuse;
    vec3 rim=mix(vec3(0.046,0.085,0.15),vec3(0.34,0.25,0.12),smoothstep(0.08,0.52,key));
    vec3 lit=albedo.rgb*light+rim*edge*albedo.a;
    vec3 wet=1.-vec3(0.31,0.16,0.1)*material.z;
    color=vec4(mix(lit*wet,vec3(albedo.a),material.w),albedo.a)*material.y;
}`;

export function stonePose(out, yaw, pitch) {
    const c = Math.cos(yaw),
        s = Math.sin(yaw),
        a = Math.cos(pitch),
        b = Math.sin(pitch);
    out[0] = c;
    out[1] = 0;
    out[2] = -s;
    out[3] = s * b;
    out[4] = a;
    out[5] = c * b;
    out[6] = s * a;
    out[7] = -b;
    out[8] = c * a;
}
function orient(pose, r, actor, sceneMs) {
    const spin = actor?.rollAngle || 0;
    if (actor) {
        const stride = Math.sin(Math.PI * actor.gaitPhase) * (r.slot % 2 === actor.gaitFoot ? -1 : 1);
        const limb = r.limb >= 0 || r.region === 0 || r.region === 1;
        const yaw = (actor.bodyX ?? actor.fx) * 0.23 + (limb ? 0.19 : 0.04) * stride;
        const pitch = (limb ? 0.21 : 0.05) * stride - Math.atan(actor.vz / 160) * 0.26;
        stonePose(pose, yaw, pitch + spin);
    } else {
        const speed = Math.hypot(r.vx, r.vy, r.vz);
        const air = Math.min(1, speed / 150);
        const phase = sceneMs * 0.009 + r.id * 1.7;
        stonePose(pose, air * Math.sin(phase) * 1.8, air * Math.cos(phase) * 1.4);
    }
}
// Keep consecutive solids together, flushing only at intervening painted layers.
const STRIDE = 25;
const TERRAIN_TEST = Object.freeze({ test: true, write: false, func: 'lequal' });
export class StoneMeshes {
    constructor(dev) {
        this.dev = dev;
        this.shapes = new Map();
        this.length = 0;
        this.longest = 0;
        this.instances = new Float32Array(STRIDE * 256);
        this.pose = new Float32Array(9);
        this.fit = new Float32Array(4);
    }
    add(region, name, image) {
        if (!/^(?:spent-)?(?:native-rock|native-face|bulk-rock)-/.test(name) && name !== 'story-relic-jade') return;
        const mesh = stoneGeometry(image);
        mesh.head = name.startsWith('native-face-');
        if (name === 'native-rock-0-block') this.plain = region;
        mesh.first = this.length;
        mesh.count = mesh.vertices.length / 8;
        this.shapes.set(region, mesh);
        this.length += mesh.count;
        this.longest = Math.max(this.longest, mesh.count);
    }
    upload() {
        const dev = this.dev;
        const height = Math.ceil((this.length * 2) / 1024);
        const data = new Float32Array(height * 4096);
        for (const mesh of this.shapes.values()) {
            data.set(mesh.vertices, mesh.first * 8);
            mesh.vertices = null;
        }
        const geometry = dev.createDataTexture(1024, height, { data });
        const pipeline = dev.createPipeline({
            vertex,
            fragment,
            stride: 4,
            instanceStride: STRIDE * 4,
            attributes: [
                { name: 'indexInMesh', size: 1, offset: 0 },
                { name: 'painterDepth', size: 1, offset: 96, source: 'instance' },
                ...['axisX', 'axisY', 'angles', 'fit', 'cut', 'tint'].map((name, i) => ({
                    name,
                    size: 4,
                    offset: i * 16,
                    source: 'instance',
                })),
            ],
            uniforms: { atlas: '1i', geometry: '1i', projection: 'matrix3fv', plainStone: '3f' },
        });
        const buffer = dev.createVertexBuffer({ capacityBytes: this.longest * 4 });
        const instanceBuffer = dev.createVertexBuffer({ capacityBytes: this.instances.byteLength });
        this.indices = Float32Array.from({ length: this.longest }, (_, i) => i);
        dev.uploadVertices(buffer, this.indices);
        this.generation = dev.stats.restores;
        this.call = {
            pipeline,
            buffer,
            instanceBuffer,
            count: 0,
            instances: 0,
            textures: [dev.textureAtlas.texture, geometry],
            uniforms: {
                atlas: 0,
                geometry: 1,
                plainStone: [
                    this.plain.x / this.plain.atlas.width,
                    this.plain.y / this.plain.atlas.height,
                    this.plain.layer,
                ],
            },
        };
    }
    flush() {
        const call = this.call;
        if (!call.instances) return;
        this.dev.uploadVertices(call.instanceBuffer, this.instances.subarray(0, call.instances * STRIDE));
        this.dev.draw(call);
        call.instances = 0;
        call.count = 0;
    }
    draw(ctx, region, x, y, w, h, wet, alpha, r, actor, sceneMs) {
        const mesh = this.shapes.get(region);
        if (!mesh) return false;
        const call = this.call;
        if (this.generation !== this.dev.stats.restores) {
            this.dev.uploadVertices(call.buffer, this.indices);
            this.generation = this.dev.stats.restores;
        }
        const policy = ctx.depthTest ? TERRAIN_TEST : false;
        if (
            ctx.vector.count ||
            (call.instances && call.depth !== policy) ||
            call.instances * STRIDE === this.instances.length
        ) {
            this.flush();
            ctx.flush('stoneMesh');
        }
        call.depth = policy;
        const { pose, fit, instances: out } = this,
            m = ctx.vector.matrix;
        if (r) orient(pose, r, actor, sceneMs);
        else stonePose(pose, 0, 0);
        fitStone(mesh, pose, fit);
        const i = call.instances * STRIDE;
        out[i] = m[0] * w;
        out[i + 1] = m[2] * h;
        out[i + 2] = m[0] * x + m[2] * y + m[4];
        out[i + 3] = mesh.first;
        out[i + 4] = m[1] * w;
        out[i + 5] = m[3] * h;
        out[i + 6] = m[1] * x + m[3] * y + m[5];
        out[i + 7] = mesh.count;
        out[i + 8] = pose[0];
        out[i + 9] = -pose[2];
        out[i + 10] = pose[4];
        out[i + 11] = -pose[7];
        out.set(fit, i + 12);
        const a = region.atlas;
        out[i + 16] = region.x / a.width;
        out[i + 17] = region.y / a.height;
        out[i + 18] = region.width / a.width;
        out[i + 19] = region.height / a.height;
        const amount = Math.max(0, Math.min(1, (1 - wet) / 0.37));
        out[i + 20] = mesh.head ? -region.layer - 1 : region.layer;
        out[i + 21] = alpha * (1 - 0.13 * amount);
        out[i + 22] = amount;
        out[i + 23] = ctx.whiteFlash ? 1 : 0;
        out[i + 24] = policy ? ctx.depth : -2;
        call.count = Math.max(call.count, mesh.count);
        call.instances++;
        call.uniforms.projection = ctx.vector.projection;
        return true;
    }
}

// The game emits vector paths via fill(), all sprites via drawQuads() (including
// drawRegion), and direct terrain/particle work only after flush(). Submit the
// prior solid group before accepting the next kind of paint, not on every rock.
export class StoneRenderContext extends VectorContext {
    constructor(device) {
        super(device);
        this.stones = new StoneMeshes(device);
    }
    fill(rule) {
        this.stones.flush();
        return super.fill(rule);
    }
    drawQuads(options) {
        this.stones.flush();
        return super.drawQuads(options);
    }
    flush(reason) {
        this.stones.flush();
        return super.flush(reason);
    }
}
