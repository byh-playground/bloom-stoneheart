// Screen-local XYZ: +Y down, +Z toward the viewer. A convex rim lets the
// painter retain the game's inter-rock order with back-face rejection alone.
function turn(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
function chain(points) {
    const out = [];
    for (const p of points) {
        while (out.length > 1 && turn(out.at(-2), out.at(-1), p) <= 0) out.pop();
        out.push(p);
    }
    out.pop();
    return out;
}
function rim({ data, width, height }) {
    const points = [];
    for (let x = 0; x < width; x++) {
        let lo = height,
            hi = -1;
        for (let y = 0; y < height; y++) {
            if (data[(x + y * width) * 4 + 3] < 64) continue;
            lo = Math.min(lo, y);
            hi = y;
        }
        if (hi < 0) continue;
        for (const u of [x / width, (x + 1) / width]) {
            points.push({ x: u, y: lo / height }, { x: u, y: (hi + 1) / height });
        }
    }
    points.sort((a, b) => a.x - b.x || a.y - b.y);
    const edge = chain(points).concat(chain(points.reverse()));
    if (edge.length < 3) throw Error('Degenerate mineral silhouette');
    return edge;
}
function face(out, a, b, c) {
    const x = b.x - a.x,
        y = b.y - a.y,
        z = b.z - a.z,
        u = c.x - a.x,
        v = c.y - a.y,
        w = c.z - a.z;
    const nx = y * w - z * v,
        ny = z * u - x * w,
        nz = x * v - y * u;
    const d = Math.hypot(nx, ny, nz);
    for (const p of [a, b, c]) out.push(p.x - 0.5, p.y - 0.5, p.z, p.u, nx / d, ny / d, nz / d, p.v);
}
function bridge(out, outer, inner) {
    for (let i = 0; i < outer.length; i++) {
        const j = (i + 1) % outer.length;
        face(out, outer[i], outer[j], inner[j]);
        face(out, outer[i], inner[j], inner[i]);
    }
}
export function stoneGeometry(image, isHead = false) {
    const edge = rim(image),
        n = edge.length;
    const cx = edge.reduce((s, p) => s + p.x, 0) / n,
        cy = edge.reduce((s, p) => s + p.y, 0) / n;
    const width = Math.max(...edge.map((p) => p.x)) - Math.min(...edge.map((p) => p.x));
    const height = Math.max(...edge.map((p) => p.y)) - Math.min(...edge.map((p) => p.y));
    const depth = Math.min(width, height) * 0.39;
    const vertices = [],
        bounds = [];
    for (const side of [1, -1]) {
        const ring = (scale, h) => {
            const row = edge.map((p) => {
                const x = cx + (p.x - cx) * scale,
                    y = cy + (p.y - cy) * scale,
                    z = h * side * depth;
                bounds.push(x - 0.5, y - 0.5, z);
                // Use a clean stone patch above the eyes for the back of a head.
                const reverse = side < 0 && isHead;
                return { x, y, z, u: reverse ? cx + (x - cx) * 0.55 : x, v: reverse ? cy - 0.18 + (y - cy) * 0.26 : y };
            });
            return side === 1 ? row : row.reverse();
        };
        const equator = ring(1, 0),
            bevel = ring(0.87, 0.55),
            cap = ring(0.51, 0.91);
        const peak = { x: cx, y: cy, z: side * depth, u: cx, v: cy - (side < 0 && isHead ? 0.18 : 0) };
        bounds.push(cx - 0.5, cy - 0.5, peak.z);
        bridge(vertices, equator, bevel);
        bridge(vertices, bevel, cap);
        for (let i = 0; i < n; i++) face(vertices, cap[i], cap[(i + 1) % n], peak);
    }
    return {
        vertices: new Float32Array(vertices),
        bounds: new Float32Array(bounds),
        width,
        height,
        centerX: edge[0].x + width * 0.5 - 0.5,
        centerY: Math.min(...edge.map((p) => p.y)) + height * 0.5 - 0.5,
    };
}

// Preserve the authored footprint around the existing physics anchor at every angle.
export function fitStone(mesh, pose, fit) {
    const { bounds, width, height } = mesh;
    let left = Infinity,
        right = -Infinity,
        top = Infinity,
        bottom = -Infinity;
    for (let i = 0; i < bounds.length; i += 3) {
        const x = bounds[i],
            y = bounds[i + 1],
            z = bounds[i + 2];
        const u = pose[0] * x + pose[3] * y + pose[6] * z,
            v = pose[1] * x + pose[4] * y + pose[7] * z;
        left = Math.min(left, u);
        right = Math.max(right, u);
        top = Math.min(top, v);
        bottom = Math.max(bottom, v);
    }
    fit[0] = width / (right - left);
    fit[1] = height / (bottom - top);
    fit[2] = mesh.centerX - (left + right) * fit[0] * 0.5;
    fit[3] = mesh.centerY - (top + bottom) * fit[1] * 0.5;
}
