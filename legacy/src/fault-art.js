// Presentation only: immutable, seeded material atlas. The authoritative floor
// and slab footprints are defined in fault-site.js, never by the pixels here.
const TAU = Math.PI * 2;
const hash = (x, y, seed) => {
  let n = Math.imul(x + 17, 0x45d9f3b) ^ Math.imul(y + 37, 0x27d4eb2d) ^ seed;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
function noise(x, y, s) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j);
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), u), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v);
}
function poly(g, p, col) {
  g.fillStyle = col;
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}
function stroke(g, p, col, width) {
  g.strokeStyle = col;
  g.lineWidth = width;
  g.lineCap = "round";
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}
function shale(raster, ramp, seed) {
  const w = 256,
    h = 160,
    c = raster(w, h),
    g = c.getContext("2d"),
    im = g.createImageData(w, h),
    d = im.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const n =
          noise(x / 47, y / 39, seed) * 0.53 +
          noise(x / 14, y / 17, seed + 19) * 0.3 +
          noise(x / 4, y / 6, seed + 8) * 0.17,
        grain = (hash(x, y, seed + 65) - 0.5) * 6,
        edge = Math.min(1, Math.min(x, w - 1 - x) / 24),
        stone = Math.sin(y * 0.09 + x * 0.023 + noise(x * 0.018, y * 0.024, seed + 17) * 4),
        light = (n - 0.5) * 81 + grain + Math.max(0, stone - 0.75) * 17 - (1 - edge) * 19,
        k = (y * w + x) * 4;
      d[k] = (ramp ? 103 : 73) + light;
      d[k + 1] = (ramp ? 112 : 91) + light * 0.85;
      d[k + 2] = (ramp ? 84 : 79) + light * 0.7;
      d[k + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  // Mineral strata and worn diagonal fissures with varying thickness/contrast.
  for (let i = 0; i < 18; i++) {
    const y = hash(i, 1, seed) * h,
      x = hash(i, 2, seed) * w,
      len = 25 + hash(i, 3, seed) * 85,
      dy = (hash(i, 4, seed) - 0.5) * 22,
      p = [
        [x, y],
        [x + len * 0.31, y + dy * 0.6],
        [x + len * 0.61, y + dy - 2],
        [x + len, y + dy],
      ];
    stroke(g, p, "rgba(31,43,39,.20)", 0.7 + hash(i, 5, seed) * 2);
    stroke(
      g,
      p.map(([a, b]) => [a, b + 1.2]),
      "rgba(174,179,139,.15)",
      0.7,
    );
  }
  // Grain-sized physical nonblocking shale marks, painted in small groups.
  for (let i = 0; i < 85; i++) {
    const x = hash(i, 8, seed) * w,
      y = hash(i, 9, seed) * h,
      s = 1 + hash(i, 10, seed) * 4,
      t = hash(i, 11, seed);
    g.fillStyle = "rgba(30,42,36,.18)";
    g.beginPath();
    g.ellipse(x + 1, y + 1, s * 1.25, s * 0.48, t, 0, TAU);
    g.fill();
    poly(
      g,
      [
        [x - s, y],
        [x - s * 0.3, y - s * 0.65],
        [x + s * 0.65, y - s * 0.3],
        [x + s, y + s * 0.35],
        [x, y + s * 0.6],
      ],
      t > 0.8 ? "rgba(151,158,145,.47)" : "rgba(116,129,109,.42)",
    );
  }
  // Central ramp wear: soft, broad gradient, not a fake road or pointer.
  if (ramp) {
    const f = g.createLinearGradient(0, 0, w, 0);
    f.addColorStop(0, "rgba(35,43,34,.20)");
    f.addColorStop(0.25, "rgba(168,160,112,.06)");
    f.addColorStop(0.52, "rgba(189,175,123,.12)");
    f.addColorStop(0.78, "rgba(168,160,112,.06)");
    f.addColorStop(1, "rgba(35,43,34,.22)");
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  }
  return c;
}
function slabCap(raster, damage, seed) {
  const w = 144,
    h = 96,
    c = raster(w, h),
    g = c.getContext("2d"),
    cx = w / 2,
    cy = h / 2,
    rx = w / 2 - 1,
    ry = h / 2 - 1;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  g.clip();
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#a6c4ce");
  grad.addColorStop(0.44, "#71919f");
  grad.addColorStop(0.75, "#4d7182");
  grad.addColorStop(1, "#3c5968");
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // Cross-section is broad, flat and load-bearing; angular exposed metal seams
  // match the existing ore sprites rather than a shiny cylindrical prop.
  for (let i = 0; i < 19; i++) {
    const a = (TAU * i) / 19,
      j = (TAU * (i + 1)) / 19,
      p = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)],
      q = [cx + rx * Math.cos(j), cy + ry * Math.sin(j)],
      u = hash(i, 1, seed),
      v = hash(i, 2, seed),
      m = [cx + (u - 0.5) * 45, cy + (v - 0.5) * 27];
    poly(g, [p, q, m], ["#6b8d9b", "#92adba", "#617f90", "#7797a4", "#4e7186"][i % 5]);
    if (i % 3 === 0) stroke(g, [p, m], "rgba(187,218,223,.63)", 1);
  }
  for (let i = 0; i < 54; i++) {
    const x = hash(i, 5, seed) * w,
      y = hash(i, 6, seed) * h,
      s = 1 + hash(i, 7, seed) * 4;
    poly(
      g,
      [
        [x - s, y],
        [x, y - s * 0.7],
        [x + s, y],
        [x + s * 0.2, y + s * 0.6],
      ],
      i % 3 ? "rgba(30,62,80,.20)" : "rgba(200,224,224,.36)",
    );
  }
  for (let i = 0; i < 2 + damage * 3; i++) {
    const a = TAU * hash(i, 9, seed),
      x = cx + rx * Math.cos(a),
      y = cy + ry * Math.sin(a),
      t = 0.25 + hash(i, 10, seed) * 0.4;
    const p = [
      [x, y],
      [lerp(x, cx, t) + 3, lerp(y, cy, t) - 3],
      [lerp(x, cx, t + 0.19) - 2, lerp(y, cy, t + 0.19) + 4],
      [lerp(x, cx, t + 0.28), lerp(y, cy, t + 0.28)],
    ];
    stroke(g, p, "rgba(24,44,54,.7)", 0.85 + damage * 0.4);
    stroke(
      g,
      p.map(([a, b]) => [a + 1, b + 0.8]),
      "rgba(218,234,235,.52)",
      0.65,
    );
  }
  g.strokeStyle = "#304d5e";
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(cx, cy, rx - 1, ry - 1, 0, 0, TAU);
  g.stroke();
  return c;
}
export function faultAtlas(raster) {
  const rows = [];
  const add = (name, source) => rows.push({ name, source, width: source.width, height: source.height });
  add("fault-basin", shale(raster, false, 749));
  add("fault-ramp", shale(raster, true, 1049));
  for (let d = 0; d < 3; d++) add("fault-cap-" + d, slabCap(raster, d, 806 + d));
  return rows;
}
