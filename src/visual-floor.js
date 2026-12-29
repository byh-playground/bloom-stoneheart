import { BlobShadowBatch } from './gamekit/blob-shadow.js';
import { CameraFeel } from './gamekit/camera-feel.js';
import { ParticleSystem } from './gamekit/particles.js';
import { PostProcess2D, resolveVisualFloorPreset } from './gamekit/rendering.js';

// Visual floor wiring: StoneHeart scene positions and hit tests are CSS pixels.
// GameKit rasterizes into an actual backing-pixel render target.
// It owns the tier preset, the linear post-process target, the particle and
// blob-shadow budgets, and the display-only camera feel, so the defaults
// (med preset, bloom, dust/sparks, contact shadow, shake) are on before any
// game code exists. Per-actor JuiceActor state stays game-owned: there is
// no central registry, each actor carries its own.
//
// Boundaries kept here:
// - Scene colors are linear; PostProcess2D resolve tone-maps and encodes
//   to sRGB. Particles and shadows draw inside the linear target, so bright
//   sparks cross the bloom threshold and shadows take the same grading.
// - Shake is display-only: the offset is composed onto the final transform
//   and the particle/shadow view, never into input coordinates, so tap
//   judgement does not move while the screen shakes.
// - paperTexture stays at the preset value 0. The paper overlay is an
//   opt-in finish a game enables deliberately, not a default look.
// The exact same affine map feeds vectors/meshes and particles/shadows.
export function composeCssScene(feel, feelOut, base, transform, view, width, height, pixelRatio) {
    feel.displayTransformInto(base, transform, {
        centerX: width / pixelRatio / 2,
        centerY: height / pixelRatio / 2,
        pixelRatio,
        feelOut,
    });
    // Compose the backing-pixel -> clip projection from GameKit's display
    // transform, so the two paths cannot independently drift.
    view[0] = (2 / width) * transform[0];
    view[1] = (-2 / height) * transform[1];
    view[2] = 0;
    view[3] = (2 / width) * transform[2];
    view[4] = (-2 / height) * transform[3];
    view[5] = 0;
    view[6] = (2 / width) * transform[4] - 1;
    view[7] = (-2 / height) * transform[5] + 1;
    view[8] = 1;
    return transform;
}

export class StoneVisualFloor {
    constructor(device, { tier = 'med', reducedMotion = false, faultDepth = null } = {}) {
        this.device = device;
        this.tier = tier;
        this.faultDepth = faultDepth;
        this.feel = new CameraFeel({ seed: 7, maxRotation: 0, maxOffsetX: 7, maxOffsetY: 5, enabled: !reducedMotion });
        this.feelOut = {};
        this.base = [1, 0, 0, 1, 0, 0];
        this.transform = new Array(6);
        this.view = new Float32Array(9);
        this.preset = null;
        this.post = null;
        this.particles = null;
        this.shadows = null;
        this.depthShadows = null;
        this.receiverShadows = null;
        this.width = 0;
        this.height = 0;
    }
    allocateShadows(preset) {
        let shadows = null,
            depthShadows = null,
            receiverShadows = null;
        try {
            shadows = new BlobShadowBatch(this.device, { preset });
            if (this.faultDepth) {
                depthShadows = new BlobShadowBatch(this.device, { preset, depthAware: true });
                receiverShadows = new BlobShadowBatch(this.device, {
                    preset,
                    depthAware: true,
                    receiverTexture: this.faultDepth.atlas.texture,
                    receiverOnly: true,
                });
            }
            return { shadows, depthShadows, receiverShadows };
        } catch (error) {
            receiverShadows?.dispose();
            depthShadows?.dispose();
            shadows?.dispose();
            throw error;
        }
    }
    replaceShadows(next) {
        this.receiverShadows?.dispose();
        this.depthShadows?.dispose();
        this.shadows?.dispose();
        Object.assign(this, next);
    }
    resize(cssWidth, cssHeight, devicePixelRatio) {
        const PRESET = resolveVisualFloorPreset(this.device, {
                tier: this.tier,
                width: cssWidth,
                height: cssHeight,
                devicePixelRatio,
            }),
            WIDTH = Math.round(cssWidth * PRESET.dpr),
            HEIGHT = Math.round(cssHeight * PRESET.dpr);
        if (WIDTH === this.width && HEIGHT === this.height && this.post) {
            this.preset = PRESET;
            this.base[0] = WIDTH / cssWidth;
            this.base[3] = HEIGHT / cssHeight;
            return { width: WIDTH, height: HEIGHT, preset: PRESET };
        }
        const NEXT_POST = new PostProcess2D(this.device, {
            width: WIDTH,
            height: HEIGHT,
            hdr: PRESET.hdr,
            bloomScale: PRESET.bloomScale,
            depth: !!this.faultDepth,
        });
        let nextParticles = null,
            nextShadows = null;
        try {
            if (!this.particles || this.particles.stats.capacity !== PRESET.particleLimit)
                nextParticles = new ParticleSystem(this.device, { preset: PRESET });
            if (!this.shadows || this.shadows.stats.capacity !== PRESET.shadowLimit)
                nextShadows = this.allocateShadows(PRESET);
        } catch (error) {
            nextParticles?.dispose();
            NEXT_POST.dispose();
            throw error;
        }
        this.post?.dispose();
        this.post = NEXT_POST;
        if (nextParticles) {
            this.particles?.dispose();
            this.particles = nextParticles;
        }
        if (nextShadows) this.replaceShadows(nextShadows);
        this.width = WIDTH;
        this.height = HEIGHT;
        this.preset = PRESET;
        this.base[0] = WIDTH / cssWidth;
        this.base[3] = HEIGHT / cssHeight;
        return { width: WIDTH, height: HEIGHT, preset: PRESET };
    }
    beginScene(dtMs, clearColor) {
        this.feel.update(dtMs, this.feelOut);
        this.particles.update(dtMs);
        this.device.bindRenderTarget(this.post.target);
        this.device.clear(this.faultDepth ? { color: clearColor, depth: 1 } : { color: clearColor });
        return composeCssScene(
            this.feel,
            this.feelOut,
            this.base,
            this.transform,
            this.view,
            this.width,
            this.height,
            this.preset.dpr,
        );
    }
    drawShadows(depthActive = false) {
        if (depthActive) {
            this.depthShadows.draw(this.view);
            this.receiverShadows.draw(this.view);
        } else this.shadows.draw(this.view);
    }
    drawParticles() {
        this.particles.draw(this.view);
    }
    endScene(overrides = {}) {
        this.device.unbindRenderTarget(this.post.target);
        this.post.resolve({ ...this.preset, ...overrides });
    }
}
// Existing public game adapter; the actual presentation resource owner is a class.
export function createVisualFloor(device, options) {
    return new StoneVisualFloor(device, options);
}
