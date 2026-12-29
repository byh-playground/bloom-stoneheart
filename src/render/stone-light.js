// Original cuts already contain directional facet lighting. Use that signal for
// the toon ramp, keeping the fine grain in the unfiltered RGB underneath.
function ramp(x, start, end) {
    const t = Math.max(0, Math.min(1, (x - start) / (end - start)));
    return t * t * (3 - 2 * t);
}

function luminance(data, i) {
    return 0.25 * data[i] + 0.625 * data[i + 1] + 0.125 * data[i + 2];
}

// Reserve highlight headroom so fine veins on pale minerals remain visible.
function lit(base, offset, strength) {
    const gain = offset * strength;
    if (gain <= 0) return base + gain;
    const room = 256 - base;
    return base + (gain * room) / (room + gain);
}

function shade(data, i, tone, nx, ny, face) {
    // A bevel normal points out of the alpha mask. Keep its entire
    // highlight inside the original silhouette, facing the painted key light.
    const nz = 1 / Math.sqrt(1 + nx * nx + ny * ny);
    const sun = (-0.48 * nx - 0.72 * ny + 0.5) * nz;
    const rim = (1 - nz) * ramp(sun, 0.15, 0.85);
    const fill = (1 - nz) * ramp(-sun, 0, 0.36);
    const shadow = 1 - ramp(tone, 0.73, 0.92);
    const light = ramp(tone, 1.04, 1.22);
    const glint = ramp(tone, 1.44, 1.66);
    const key = 0.06 + 0.17 * light + 0.08 * glint;
    const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
    // Protect the saturated emissive eyes, with a smooth transition into the brow.
    const strength = face ? 1 - ramp(Math.max(r, g, b) - Math.min(r, g, b), 62, 108) : 1;
    data[i] = lit(r, r * (key - 0.32 * shadow) + rim * 96 + fill * 24, strength);
    data[i + 1] = lit(g, g * (key * 0.94 - 0.21 * shadow) + rim * 83 + fill * 40, strength);
    data[i + 2] = lit(b, b * (key * 0.7 - 0.03 * shadow) + shadow * 14 + rim * 54 + fill * 68, strength);
}

export function bakeStoneLight(name, { data, width, height }) {
    if (!/^(?:spent-)?(?:native-rock|native-face|bulk-rock)-/.test(name)) return;
    const face = name.startsWith('native-face-');
    const luma = new Float32Array(width * height);
    let sum = 0,
        weight = 0;
    for (let p = 0; p < luma.length; p++) {
        const i = p * 4;
        luma[p] = luminance(data, i);
        sum += luma[p] * data[i + 3];
        weight += data[i + 3];
    }
    if (!weight) return;
    const mean = Math.max(24, sum / weight);
    const alpha = (p) => data[4 * p + 3] / 255;
    const sample = (p, base) => base + alpha(p) * (luma[p] - base);
    for (let p = 0; p < luma.length; p++) {
        const i = p * 4;
        if (!data[i + 3]) continue;
        const x = p % width,
            y = Math.floor(p / width);
        const left = p - Math.min(x, 3),
            right = p + Math.min(width - 1 - x, 3);
        const top = p - width * Math.min(y, 3),
            bottom = p + width * Math.min(height - 1 - y, 3);
        const base = luma[p];
        const tone =
            (4 * base + sample(left, base) + sample(right, base) + sample(top, base) + sample(bottom, base)) /
            (8 * mean);
        shade(data, i, tone, 2 * (alpha(left) - alpha(right)), 2 * (alpha(top) - alpha(bottom)), face);
    }
}
