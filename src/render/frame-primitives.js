import { PROJECTION_Y as PY } from '../camera-depth.js';
import { clamp } from '../world-display-shared.js';
export function beginRenderSurface(canvas, ctx, fx, dt, combatVfx) {
    if (
        !ctx.beginFrame({
            width: canvas.width,
            height: canvas.height,
            clearColor: [0.02, 0.03, 0.03, 1],
        })
    )
        return false;
    // Consume the existing local, deduplicated impact pulse only on the display clock.
    const trauma = combatVfx.takeTrauma();
    if (trauma > 0) fx.feel.addTrauma(trauma);
    const trans = fx.beginScene(Math.min(66, dt), [0.025, 0.042, 0.04, 1]);
    ctx.setTransform(...trans);
    return trans;
}
function spritePrimitives(ctx, regions, meshes, sceneMs) {
    const draw = (name, x, y, w, h = w, alpha = 1) => {
        let r = regions[name];
        if (!r) return;
        if (meshes?.draw(ctx, r, x, y, w, h, 1, alpha, null, null, sceneMs)) return;
        ctx.globalAlpha = alpha;
        ctx.drawRegion(r, x - w / 2, y - h / 2, w, h);
        ctx.globalAlpha = 1;
    };
    // Submerged rock keeps its silhouette: use the existing GameKit atlas
    // quad color multiply rather than drawing another translucent outline.
    const wetUv = new Float32Array(4),
        wetRect = new Float32Array(4),
        wetTint = new Float32Array(4);
    const drawWet = (name, x, y, wi, he, wet, alpha = 1, rock = null, actor = null) => {
        if (meshes?.draw(ctx, regions[name], x, y, wi, he, wet, alpha, rock, actor, sceneMs)) return;
        if (wet >= 0.999) return draw(name, x, y, wi, he, alpha);
        const r = regions[name];
        if (!r) return;
        const amount = clamp((1 - wet) / 0.37, 0, 1),
            a = r.atlas;
        wetUv[0] = r.x / a.width;
        wetUv[1] = r.y / a.height;
        wetUv[2] = r.width / a.width;
        wetUv[3] = r.height / a.height;
        wetRect[0] = x - wi / 2;
        wetRect[1] = y - he / 2;
        wetRect[2] = wi;
        wetRect[3] = he;
        wetTint[0] = 1 - 0.31 * amount;
        wetTint[1] = 1 - 0.16 * amount;
        wetTint[2] = 1 - 0.1 * amount;
        wetTint[3] = 1;
        ctx.drawQuads({
            layer: r.layer,
            filter: r.filter,
            uvRects: wetUv,
            localRects: wetRect,
            color: wetTint,
            alpha: alpha * (1 - 0.13 * amount),
            whiteFlash: ctx.whiteFlash,
        });
    };
    return { draw, drawWet };
}
function reliefPrimitives(ctx, regions, sceneMs, zoom, draw) {
    // A real HP loss shifts disjoint strips of the same remaining source
    // texture along its recorded contact normal. No duplicated source chunk
    // or fabricated ore; the actual emitted serials use the loose renderer.
    const drawFracturedVein = (name, x, y, wi, he, alpha, q) => {
        const age = q ? sceneMs - q.at : Infinity;
        if (!q || age < 0 || age >= 160) return draw(name, x, y, wi, he, alpha);
        const r = regions[name];
        if (!r) return;
        const L = Math.hypot(q.x - q.cx, q.y - q.cy) || 1,
            ux = (q.x - q.cx) / L,
            uy = (q.y - q.cy) / L,
            strength = Math.min(1, (q.pieces / Math.max(1, q.maxHp)) * 4),
            shift = Math.sin((Math.PI * age) / 160) * Math.min(4.5, (q.mat === 1 ? 2.7 : 4.2) * strength) * zoom;
        // Bottom stratum stays seated. All source pixels are consumed exactly
        // once by these three disjoint strips; only their brief relief shifts.
        const cuts = [0, 0.38, 0.73, 1];
        for (let i = 2; i >= 0; i--) {
            const a = Math.round(r.height * cuts[i]),
                b = Math.round(r.height * cuts[i + 1]),
                offset = i === 2 ? 0 : i === 1 ? 0.52 : 1;
            ctx.globalAlpha = alpha;
            ctx.drawRegion(
                r,
                x - wi / 2 + ux * shift * offset,
                y - he / 2 + (he * a) / r.height + uy * PY * shift * offset,
                wi,
                (he * (b - a)) / r.height,
                { source: [0, a, r.width, b - a] },
            );
        }
        ctx.globalAlpha = 1;
    };
    // Foreground relief keeps its actual ground contact opaque. Only the
    // upper mass cuts away; three narrow blend bands avoid a discrete jump.
    const drawTallRelief = (name, x, y, wi, he, opacity) => {
        if (opacity >= 0.995) return draw(name, x, y, wi, he);
        const region = regions[name];
        if (!region) return;
        const slices = [0, 0.76, 0.82, 0.88, 0.94, 1];
        const blend = [0, 0.16, 0.42, 0.76, 1];
        for (let i = 0; i < blend.length; i++) {
            const a = Math.round(region.height * slices[i]),
                b = Math.round(region.height * slices[i + 1]);
            ctx.globalAlpha = opacity + (1 - opacity) * blend[i];
            ctx.drawRegion(
                region,
                x - wi / 2,
                y - he / 2 + (he * a) / region.height,
                wi,
                (he * (b - a)) / region.height,
                {
                    source: [0, a, region.width, b - a],
                },
            );
        }
        ctx.globalAlpha = 1;
    };
    return { drawFracturedVein, drawTallRelief };
}
function vectorPrimitives(ctx) {
    const ell = (x, y, a, b, c) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(x, y, Math.max(0.1, a), Math.max(0.1, b));
        ctx.fill();
    };
    const poly = (pts, c) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fill();
    };
    const ring = (x, y, r, col, alpha = 0.8) => {
        for (let i = 0; i < 4; i++) {
            const a = i * Math.PI * 0.5 + 0.15,
                b = a + 0.79;
            const points = [];
            for (let j = 0; j <= 8; j++) {
                let t = a + ((b - a) * j) / 8;
                points.push([x + Math.cos(t) * r, y + Math.sin(t) * r * 0.48]);
            }
            for (let j = 8; j >= 0; j--) {
                let t = a + ((b - a) * j) / 8;
                points.push([x + Math.cos(t) * (r - 1.7), y + Math.sin(t) * (r - 1.7) * 0.48]);
            }
            poly(points, [...col, alpha]);
        }
    };
    const stroke = (ax, ay, bx, by, width, c) => {
        const dx = bx - ax,
            dy = by - ay,
            k = width / (Math.hypot(dx, dy) || 1);
        poly(
            [
                [ax - dy * k, ay + dx * k],
                [bx - dy * k, by + dx * k],
                [bx + dy * k, by - dx * k],
                [ax + dy * k, ay - dx * k],
            ],
            c,
        );
    };
    const halo = (x, y, s, c) => {
        for (let i = 8; i >= 1; i--) {
            const k = 0.48 + i * 0.13;
            ell(x, y, s * k, s * k * 0.91, [...c, 0.008 + (9 - i) * 0.003]);
        }
    };
    return { ell, poly, ring, stroke, halo };
}
export function createFramePrimitives(ctx, regions, sceneMs, zoom, meshes) {
    const sprite = spritePrimitives(ctx, regions, meshes, sceneMs);
    return { ...sprite, ...reliefPrimitives(ctx, regions, sceneMs, zoom, sprite.draw), ...vectorPrimitives(ctx) };
}
