// Presentation-only labels/pigments. The world owns mineral availability and impact rules.
export const pigment = [
    [0.66, 0.79, 0.61],
    [0.66, 0.82, 0.95],
    [0.85, 0.69, 1],
    [1, 0.46, 0.18],
    [0.89, 0.79, 0.52],
];
export const mineralName = ['돌', '철광석', '수정', '화산석', '사암'];
// Draw at the recorded contact, not at the target's later/current position.
// No fake knockback or fake pass-through; the body and projectile supply those.
export function contact(e, age, S, z, { ring, ell, stroke, poly, vis }) {
    const [x, y] = S(e.hitX, e.hitY, e.hitZ ?? 0);
    if (!vis(x, y) || age > 14) return;
    let ux = e.dx || 0,
        uy = (e.dy || 0) * 0.62,
        L = Math.hypot(ux, uy) || 1;
    ux /= L;
    uy /= L;
    const px = -uy,
        py = ux,
        c = pigment[e.mat],
        t = age / 15,
        fade = 1 - t;
    if (e.mode === 'shove') {
        const [gx, gy] = S(e.hitX, e.hitY);
        for (let i = 0; i < 4; i++) {
            const side = (i - 1.5) * 3.7,
                d = (4 + age * 0.92) * (i % 2 ? 0.7 : 1);
            ell(
                gx + (side * px + d * ux) * z,
                gy + (side * py + d * uy) * z,
                (1.9 + age * 0.4) * z,
                (1.1 + age * 0.15) * z,
                [...c, fade * 0.41],
            );
        }
        if (age < 5)
            stroke(x - px * 5 * z, y - py * 5 * z, x + px * 5 * z, y + py * 5 * z, 1.2 * z, [1, 0.89, 0.66, fade]);
    } else if (e.mode === 'pierce') {
        for (const s of [-1, 1]) {
            const k = (1 + t * 6) * z;
            stroke(
                x + s * px * k - ux * 3 * z,
                y + s * py * k - uy * 3 * z,
                x + s * px * k + ux * 2 * z,
                y + s * py * k + uy * 2 * z,
                0.6 * z,
                [...c, fade * 0.88],
            );
        }
    } else if (e.mode === 'burst') {
        if (!e.secondary) ring(x, y, (4 + age * 2.6) * z, c, fade * 0.84);
        for (let i = 0; i < (e.secondary ? 3 : 7); i++) {
            const a = i * 2.399 + e.rock,
                r = (3 + age * 1.45) * z,
                xx = x + Math.cos(a) * r,
                yy = y + Math.sin(a) * r * 0.62;
            poly(
                [
                    [xx - 2 * z, yy + z],
                    [xx, yy - 3 * z],
                    [xx + 2 * z, yy],
                ],
                [...c, fade * 0.8],
            );
        }
    } else if (e.mode === 'grit') {
        for (let i = 0; i < 7; i++) {
            const a = i * 2.399 + e.rock,
                r = (3 + age * 0.9) * z;
            ell(
                x + Math.cos(a) * r + ux * t * 7 * z,
                y + Math.sin(a) * r * 0.64 - t * 4 * z,
                (1.5 + t * 2) * z,
                (1 + t) * z,
                [...c, fade * 0.53],
            );
        }
    } else if (age < 4) {
        stroke(x - px * 3 * z, y - py * 3 * z, x + px * 3 * z, y + py * 3 * z, 0.8 * z, [...c, fade * 0.9]);
    }
}
// The first new material gets a silhouette even at 12px: twin, squat ore slabs
// crossed by a broken silver vein. The exact source goes to the floor, shot & HUD.
export function ironNugget(make) {
    const c = make(96, 96),
        g = c.getContext('2d'),
        face = (verts, col) => {
            g.fillStyle = col;
            g.beginPath();
            verts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
            g.closePath();
            g.fill();
        };
    // Shoulders describe one flat, heavy piece rather than a spherical recolor.
    face(
        [
            [5, 43],
            [15, 32],
            [31, 31],
            [35, 21],
            [70, 19],
            [87, 27],
            [93, 53],
            [82, 70],
            [27, 76],
            [8, 65],
        ],
        '#263745',
    );
    face(
        [
            [7, 43],
            [16, 34],
            [33, 34],
            [37, 23],
            [69, 21],
            [85, 28],
            [71, 39],
            [31, 46],
        ],
        '#a8c1cf',
    );
    face(
        [
            [7, 43],
            [31, 46],
            [35, 68],
            [26, 73],
            [10, 64],
        ],
        '#637f91',
    );
    face(
        [
            [31, 46],
            [71, 39],
            [85, 28],
            [91, 52],
            [81, 67],
            [35, 73],
        ],
        '#486273',
    );
    face(
        [
            [74, 42],
            [88, 32],
            [91, 52],
            [81, 67],
            [72, 67],
        ],
        '#354b5b',
    );
    face(
        [
            [18, 38],
            [26, 34],
            [47, 33],
            [53, 31],
            [63, 32],
            [51, 37],
            [32, 39],
            [29, 45],
            [23, 46],
        ],
        '#f2f4df',
    );
    face(
        [
            [37, 48],
            [45, 44],
            [61, 41],
            [73, 40],
            [65, 47],
            [49, 50],
            [45, 55],
            [37, 56],
        ],
        '#cddcd8',
    );
    return c;
}
export function ironPlateVein(canvas) {
    const g = canvas.getContext('2d');
    g.save();
    g.globalCompositeOperation = 'source-atop';
    const w = canvas.width,
        h = canvas.height;
    g.fillStyle = '#c3d9db';
    g.beginPath();
    for (const [i, [x, y]] of [
        [0.12, 0.6],
        [0.29, 0.5],
        [0.4, 0.51],
        [0.54, 0.37],
        [0.74, 0.32],
        [0.57, 0.45],
        [0.51, 0.53],
        [0.43, 0.58],
        [0.3, 0.58],
    ].entries())
        i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h);
    g.closePath();
    g.fill();
    g.restore();
}

const VEIN_PALETTE = [
    ['#273e39', '#466c60', '#759487', '#b4cbb3'],
    ['#283541', '#466170', '#7193a4', '#dce7d9'],
    ['#392d50', '#65547b', '#987ac2', '#efdbff'],
    ['#322a29', '#4b3630', '#8d4d36', '#ff9150'],
    ['#473c29', '#887041', '#b9a369', '#e5ce92'],
];

// Mineral veins are bedrock, not loose collectible fragments. Generate five
// silhouettes once in the atlas using the exact fragment/body art palette.
// Stages are visual erosion variants; the simulation alone owns hp and drops.
export function veinSprite(make, k, stage, assets) {
    // Original aligned outcrop cuts: all six HP bands share one common scale
    // and seated basal footprint. No geometry or depletion policy is authored here.
    const authored=(k===0||k===1||k===2)&&assets['vein-art-'+k+'-stage'+Math.round(stage*2)];
    if(authored){const c=make(192,160);c.getContext('2d').drawImage(authored,0,0);return c;}
    const c = make(192, 160),
        g = c.getContext('2d'),
        P = VEIN_PALETTE[k],
        poly = (pts, col) => {
            g.fillStyle = col;
            g.beginPath();
            pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
            g.closePath();
            g.fill();
        },
        pieces = [
            [
                [35, 92, 50, 45],
                [73, 56, 80, 80],
                [132, 91, 65, 59],
                [97, 112, 76, 45],
            ],
            [
                [38, 104, 74, 43],
                [78, 79, 86, 51],
                [111, 53, 76, 49],
                [139, 106, 65, 37],
            ],
            [
                [48, 92, 49, 74],
                [86, 45, 56, 108],
                [132, 83, 51, 93],
                [105, 112, 45, 70],
            ],
            [
                [46, 92, 72, 77],
                [99, 59, 72, 107],
                [147, 101, 61, 66],
                [93, 119, 75, 43],
            ],
            [
                [42, 108, 70, 42],
                [89, 80, 90, 60],
                [142, 109, 69, 42],
                [94, 118, 94, 34],
            ],
        ][k];
    // Mineral veins sit in fixed strata with a visible earth-contact footprint.
    poly(
        [
            [7, 117],
            [19, 91],
            [40, 90],
            [72, 72],
            [119, 74],
            [154, 87],
            [179, 101],
            [186, 117],
            [172, 134],
            [133, 146],
            [66, 148],
            [25, 138],
        ],
        P[0],
    );
    poly(
        [
            [10, 116],
            [31, 103],
            [57, 105],
            [93, 91],
            [129, 102],
            [152, 97],
            [176, 111],
            [181, 117],
            [157, 128],
            [115, 135],
            [64, 136],
            [28, 131],
        ],
        P[1],
    );
    const src = assets['material-' + ['stone', 'ore', 'crystal', 'volcano', 'sand'][k]];
    for (let i = 0; i < pieces.length; i++) {
        // Six monotonic erosion states: expose an actual source face before
        // a whole layer is gone. Keep the entire grounded bedrock footprint
        // and never draw the removed volume as a new loose item.
        if ((stage >= 2 && i === 1) || (stage >= 1 && i === 2)) continue;
        const [x, y, w, h] = pieces[i],left=x-w/2,top=y-h*.65;
        let cut=0;
        if(stage===.5&&i===2)cut=.38;
        if(stage===1.5&&i===1)cut=.48;
        if(stage>=2.5&&(i===0||i===3))cut=.48;
        if(!cut){g.drawImage(src,left,top,w,h);continue;}
        const cy=top+h*cut;
        // Keep the original lower texture at its original pixel scale. A
        // jagged cut face is part of the remaining rock, not a floating chip.
        g.save();g.beginPath();g.moveTo(left,cy+h*.09);g.lineTo(left+w*.25,cy-h*.045);g.lineTo(left+w*.56,cy+h*.025);g.lineTo(left+w,cy+h*.09);g.lineTo(left+w,top+h);g.lineTo(left,top+h);g.closePath();g.clip();g.drawImage(src,left,top,w,h);g.restore();
        poly([[left+w*.12,cy+h*.1],[left+w*.27,cy-h*.03],[left+w*.56,cy+h*.03],[left+w*.84,cy+h*.11],[left+w*.57,cy+h*.2],[left+w*.29,cy+h*.16]],P[2]);
        poly([[left+w*.27,cy-h*.03],[left+w*.56,cy+h*.03],[left+w*.75,cy+h*.09],[left+w*.53,cy+h*.10]],P[3]);
    }
    // Exposed bedding and a progressively larger split visualize authoritative hp.
    const fault = (a, b, w, col) => {
        g.strokeStyle = col;
        g.lineWidth = w;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(...a[0]);
        for (const p of a.slice(1)) g.lineTo(...p);
        g.stroke();
    };
    fault(
        [
            [29, 127],
            [60, 126],
            [87, 131],
            [113, 125],
            [154, 127],
        ],
        0,
        3,
        P[2],
    );
    if (stage >= 1)
        fault(
            [
                [63, 84],
                [79, 91],
                [69, 103],
                [94, 111],
                [88, 125],
            ],
            0,
            4,
            P[0],
        );
    if (stage >= 2) {
        fault(
            [
                [121, 91],
                [113, 99],
                [134, 110],
                [120, 129],
            ],
            0,
            5,
            P[0],
        );
        fault(
            [
                [45, 123],
                [59, 113],
                [66, 117],
            ],
            0,
            3,
            P[3],
        );
    }
    return c;
}

// Tall mineral-bearing bedrock. The art is baked once into the same atlas as
// the loose ore; its broad vertical faces match the authoritative cylindrical
// cover envelope. Damage opens cracks without secretly shortening the collider.
/** One original hand-painted bedrock surface, physically fitted to the
 * same tall atlas bounds. Higher damage stages only expose existing fractures;
 * the authoritative solid retains its height/footprint until depletion. */
export function paintedTallOre(make,k,stage,tall,src,variant=0){
 const c=make(192,tall===1?320:448),g=c.getContext('2d'),H=c.height;
 g.drawImage(src,0,0,c.width,H);
 if(stage>0){
  const crack=(pts,color,width)=>{g.beginPath();for(let i=0;i<pts.length;i++){const [x,y]=pts[i];if(i)g.lineTo(x,y*H);else g.moveTo(x,y*H);}g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.stroke();};
  // Strictly clipped to the same real silhouette; no missing collider piece
  // or separate visual chip. Dark fissure edges with material-colored bevel.
  g.globalCompositeOperation='source-atop';
  const upper=variant?[[94,.18],[87,.29],[116,.40],[104,.53],[116,.68],[94,.83]]:[[66,.23],[87,.34],[72,.47],[100,.58],[91,.74],[107,.88]],lower=variant?[[148,.32],[130,.43],[145,.56],[119,.72],[137,.87]]:[[138,.27],[123,.38],[150,.50],[134,.64],[148,.77],[137,.89]],light=k===1?'rgba(171,197,202,.72)':k===2?'rgba(176,137,207,.72)':k===3?'rgba(183,102,57,.72)':'rgba(225,185,116,.72)',shade=k===1?'rgba(19,31,39,.86)':k===2?'rgba(32,24,45,.86)':k===3?'rgba(34,24,21,.86)':'rgba(52,34,21,.86)';
  const split=pts=>{crack(pts,shade,4.6);crack(pts.map(([x,y])=>[x+2,y+.002]),light,1.35);};
  split(upper);if(stage>=2){split(lower);split([[93,.58],[65,.66],[52,.78],[40,.86]]);}
  g.globalCompositeOperation='source-over';
 }
 return c;
}
export function tallVeinSprite(make, k, stage, tall, assets, variant = 0) {
    const authored=assets['vein-art-'+k+'-'+variant];
    if(authored)return paintedTallOre(make,k,stage,tall,authored,variant);
    const c = make(192, tall === 1 ? 320 : 448),
        g = c.getContext('2d'),
        H = c.height,
        P = VEIN_PALETTE[k];
    const path = (pts) => {
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
    };
    const fill = (pts, color) => {
        path(pts);
        g.fillStyle = color;
        g.fill();
    };
    const line = (pts, color, width) => {
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.strokeStyle = color;
        g.lineWidth = width;
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.stroke();
    };
    const by = H - 21,
        j = variant ? 9 : -6;
    // Distinct natural breaks in the same solid envelope: iron is layered,
    // crystal cleaves into angular crowns, volcanic stone fractures diagonally,
    // sandstone erodes in horizontal shelves. Both variants reach actual height.
    const crowns = {
        1: variant
            ? [
                  [20, 0.15],
                  [40, 0.06],
                  [86, 0.09],
                  [104, 0.02],
                  [141, 0.006],
                  [174, 0.1],
              ]
            : [
                  [19, 0.1],
                  [37, 0.017],
                  [73, 0.006],
                  [108, 0.06],
                  [143, 0.045],
                  [174, 0.14],
              ],
        2: variant
            ? [
                  [18, 0.17],
                  [48, 0.05],
                  [67, 0.005],
                  [98, 0.12],
                  [127, 0.024],
                  [149, 0.1],
                  [174, 0.17],
              ]
            : [
                  [19, 0.15],
                  [46, 0.07],
                  [77, 0.13],
                  [108, 0.005],
                  [135, 0.055],
                  [174, 0.125],
              ],
        3: variant
            ? [
                  [20, 0.15],
                  [52, 0.02],
                  [79, 0.005],
                  [110, 0.1],
                  [151, 0.035],
                  [174, 0.15],
              ]
            : [
                  [19, 0.14],
                  [48, 0.055],
                  [78, 0.02],
                  [117, 0.005],
                  [148, 0.06],
                  [174, 0.16],
              ],
        4: variant
            ? [
                  [19, 0.16],
                  [19, 0.11],
                  [48, 0.11],
                  [48, 0.04],
                  [116, 0.005],
                  [153, 0.04],
                  [174, 0.12],
              ]
            : [
                  [19, 0.12],
                  [43, 0.04],
                  [93, 0.005],
                  [145, 0.03],
                  [145, 0.09],
                  [174, 0.09],
              ],
    };
    const top = (crowns[k] ?? crowns[1]).map(([x, y]) => [x, y * H]);
    const left = variant
        ? [
              [8, by - 20],
              [6, H * 0.84],
              [16, H * 0.71],
              [5, H * 0.56],
              [19, H * 0.4],
              [12, H * 0.28],
          ]
        : [
              [8, by - 20],
              [15, H * 0.84],
              [4, H * 0.72],
              [17, H * 0.59],
              [7, H * 0.45],
              [22, H * 0.31],
          ];
    const right = variant
        ? [
              [180, H * 0.24],
              [187, H * 0.36],
              [172, H * 0.5],
              [187, H * 0.64],
              [177, H * 0.78],
              [184, H * 0.86],
              [182, by - 17],
          ]
        : [
              [181, H * 0.245],
              [173, H * 0.37],
              [187, H * 0.5],
              [175, H * 0.62],
              [188, H * 0.76],
              [175, H * 0.86],
              [182, by - 17],
          ];
    const silhouette = [...left, ...top, ...right, [164, by + 7], [124, by + 17], [63, by + 17], [23, by + 6]];
    fill(silhouette, P[0]);
    g.save();
    path(silhouette);
    g.clip();
    // Large asymmetrical planes match the existing golem's angular stone cuts.
    fill(
        [
            [17, H * 0.22],
            [57 + j, H * 0.031],
            [80 + j, H * 0.15],
            [70, H * 0.43],
            [82, H * 0.67],
            [62, by + 8],
            [15, by - 14],
        ],
        P[1],
    );
    fill(
        [
            [57 + j, H * 0.031],
            [94 + j, 2],
            [123, H * 0.056],
            [143, H * 0.19],
            [133, H * 0.37],
            [145, H * 0.65],
            [124, by + 12],
            [62, by + 8],
            [82, H * 0.67],
            [70, H * 0.43],
            [80 + j, H * 0.15],
        ],
        P[2],
    );
    fill(
        [
            [123, H * 0.056],
            [150 + j, H * 0.038],
            [180, H * 0.14],
            [185, H * 0.73],
            [170, by + 4],
            [124, by + 12],
            [145, H * 0.65],
            [133, H * 0.37],
            [143, H * 0.19],
        ],
        P[1],
    );
    fill([...top, [151, H * 0.184], [105, H * 0.16], [63, H * 0.19], [34, H * 0.21]], P[3]);
    fill(
        [
            [18, H * 0.45],
            [45, H * 0.33],
            [70, H * 0.43],
            [55, H * 0.56],
            [25, H * 0.61],
        ],
        P[0],
    );
    fill(
        [
            [82, H * 0.67],
            [110, H * 0.55],
            [145, H * 0.65],
            [112, H * 0.78],
            [62, by + 8],
        ],
        P[1],
    );
    fill(
        [
            [133, H * 0.37],
            [166, H * 0.31],
            [181, H * 0.45],
            [161, H * 0.51],
        ],
        P[0],
    );
    fill(
        [
            [78 + j, H * 0.19],
            [113, H * 0.15],
            [132, H * 0.26],
            [100, H * 0.29],
        ],
        P[3],
    );
    // Mineral texture is clipped to the coherent large body, not tiled like bricks.
    const src = assets['material-' + ['stone', 'ore', 'crystal', 'volcano', 'sand'][k]];
    if (src) {
        g.globalAlpha = 0.25;
        const patches = [
            [22, H * 0.27, 112, 118],
            [77, H * 0.47, 132, 130],
            [28, H * 0.72, 125, 118],
        ];
        for (const [x, y, w, h] of patches) g.drawImage(src, x - j * 0.3, y - h * 0.47, w, h);
        g.globalAlpha = 1;
    }
    // Each mineral exposes its real characteristic strata, varied rather than
    // evenly spaced bands. Broad planes and height stay solid at every HP.
    if (k === 1) {
        const seamHeight = variant ? 0.43 : 0.5;
        fill(
            [
                [13, H * (seamHeight - 0.11)],
                [60, H * (seamHeight - 0.16)],
                [113, H * (seamHeight - 0.1)],
                [180, H * (seamHeight - 0.17)],
                [186, H * (seamHeight + 0.02)],
                [131, H * (seamHeight + 0.09)],
                [65, H * (seamHeight + 0.04)],
                [8, H * (seamHeight + 0.11)],
            ],
            P[1],
        );
        line(
            [
                [12, H * (seamHeight + 0.055)],
                [67, H * (seamHeight - 0.015)],
                [128, H * (seamHeight + 0.025)],
                [180, H * (seamHeight - 0.025)],
            ],
            P[3],
            3.2,
        );
        const seam = [
            [18, H * 0.25],
            [58, H * 0.2],
            [81, H * 0.28],
            [122, H * 0.23],
            [169, H * 0.31],
        ];
        line(seam, P[0], 8);
        line(seam, P[3], 3.2);
        line(
            [
                [48, H * 0.59],
                [74, H * 0.65],
                [114, H * 0.58],
                [156, H * 0.64],
            ],
            P[0],
            5,
        );
        line(
            [
                [49, H * 0.59],
                [74, H * 0.65],
                [114, H * 0.58],
                [156, H * 0.64],
            ],
            P[3],
            1.6,
        );
    } else if (k === 4) {
        line(
            [
                [12, H * 0.29],
                [47, H * 0.24],
                [72, H * 0.27],
                [114, H * 0.21],
                [182, H * 0.26],
            ],
            P[0],
            4,
        );
        line(
            [
                [6, H * 0.55],
                [42, H * 0.49],
                [83, H * 0.55],
                [127, H * 0.47],
                [189, H * 0.52],
            ],
            P[1],
            6,
        );
        line(
            [
                [18, H * 0.81],
                [59, H * 0.75],
                [91, H * 0.79],
                [129, H * 0.71],
                [176, H * 0.75],
            ],
            P[0],
            4,
        );
    } else {
        const seam = [
            [55, H * 0.14],
            [67, H * 0.31],
            [53, H * 0.47],
            [104, H * 0.59],
            [91, H * 0.81],
        ];
        line(seam, P[0], 8);
        line(seam, P[3], k === 3 ? 3.5 : 2.5);
        line(
            [
                [152, H * 0.22],
                [138, H * 0.44],
                [164, H * 0.64],
                [133, H * 0.83],
            ],
            P[0],
            5,
        );
        line(
            [
                [152, H * 0.22],
                [138, H * 0.44],
                [164, H * 0.64],
            ],
            P[3],
            1.5,
        );
    }
    if (stage >= 1) {
        line(
            [
                [31, H * 0.24],
                [64, H * 0.34],
                [53, H * 0.44],
                [91, H * 0.54],
                [74, H * 0.72],
                [91, by],
            ],
            P[0],
            5.5,
        );
        line(
            [
                [36, H * 0.24],
                [67, H * 0.34],
                [58, H * 0.44],
                [95, H * 0.54],
            ],
            P[3],
            1.6,
        );
    }
    if (stage >= 2) {
        line(
            [
                [165, H * 0.18],
                [135, H * 0.31],
                [151, H * 0.45],
                [121, H * 0.58],
                [149, H * 0.74],
                [121, by + 5],
            ],
            P[0],
            6.5,
        );
        line(
            [
                [135, H * 0.31],
                [151, H * 0.45],
                [121, H * 0.58],
            ],
            P[3],
            1.5,
        );
    }
    g.restore();
    line(silhouette.concat([silhouette[0]]), P[0], 2.7);
    return c;
}

// Anatomy-facing mineral cuts. Every image represents one physically owned
// stone; no persistent body overlay, painted armor, extra limbs or fake hitbox.
// The facets match the ore palette and use angular, directional silhouettes
// rather than shrinking the same spherical stone for every anatomical region.
export const regionAspect = Object.freeze([
    [1, 0.82],
    [1, 0.8],
    [1, 0.92],
    [1, 0.82],
    [0.8, 1],
    [0.87, 1],
    [0.83, 1],
    [0.73, 1],
    [0.84, 1],
    [1, 0.75],
    [1, 0.86],
    [1, 0.85],
    [1, 0.88],
]);
export function anatomyCut(make, k, region, variant = 0, texture = null) {
    const c = make(96, 96),
        g = c.getContext('2d'),
        colors = [
            ['#253b35', '#3b6458', '#618b75', '#92ba9b', '#c6d9b3'],
            ['#233747', '#416478', '#6b8fa0', '#a7c4cf', '#e1e9d4'],
            ['#39294d', '#59427d', '#8262b0', '#bd95de', '#edd7f7'],
            ['#372526', '#60403a', '#89523c', '#c36c3d', '#f9b35d'],
            ['#4a3a28', '#7c6341', '#a98b52', '#cbb479', '#f0dca0'],
        ][k],
        shapes = [
            [
                [8, 55],
                [13, 24],
                [35, 16],
                [74, 19],
                [89, 38],
                [92, 72],
                [76, 83],
                [24, 83],
                [7, 71],
            ], // foot, broad sole
            [
                [8, 31],
                [27, 18],
                [71, 16],
                [89, 32],
                [86, 63],
                [67, 79],
                [30, 81],
                [11, 64],
            ], // pelvis
            [
                [9, 27],
                [29, 10],
                [67, 10],
                [90, 25],
                [85, 57],
                [66, 85],
                [35, 85],
                [12, 62],
            ], // chest, armor wedge
            [
                [7, 36],
                [20, 17],
                [65, 10],
                [88, 24],
                [94, 50],
                [78, 75],
                [36, 81],
                [10, 62],
            ], // shoulder
            [
                [25, 7],
                [68, 9],
                [87, 26],
                [82, 67],
                [65, 90],
                [31, 87],
                [12, 65],
                [13, 30],
            ], // upper arm
            [
                [20, 10],
                [64, 5],
                [86, 23],
                [88, 61],
                [69, 87],
                [28, 90],
                [10, 67],
                [16, 28],
            ], // gauntlet
            [
                [22, 7],
                [70, 10],
                [87, 35],
                [78, 68],
                [59, 89],
                [27, 87],
                [13, 60],
                [12, 29],
            ], // thigh
            [
                [29, 7],
                [67, 8],
                [82, 32],
                [74, 75],
                [61, 90],
                [28, 89],
                [16, 64],
                [18, 30],
            ], // shin
            [
                [19, 17],
                [69, 9],
                [87, 30],
                [80, 67],
                [64, 88],
                [25, 83],
                [12, 58],
                [11, 33],
            ], // neck
            [
                [8, 35],
                [25, 16],
                [72, 11],
                [90, 29],
                [86, 55],
                [70, 75],
                [28, 79],
                [11, 63],
            ], // head casing
            [
                [10, 25],
                [32, 11],
                [72, 12],
                [91, 33],
                [91, 62],
                [71, 85],
                [31, 85],
                [9, 65],
            ], // abdomen
            [
                [8, 33],
                [24, 13],
                [74, 12],
                [92, 30],
                [88, 60],
                [69, 82],
                [27, 83],
                [8, 61],
            ], // flank
            [
                [8, 30],
                [28, 14],
                [68, 9],
                [89, 29],
                [86, 65],
                [68, 86],
                [28, 87],
                [8, 64],
            ],
        ],
        outline = shapes[region] || shapes[2],
        coords = outline.map(([x, y], i) => [
            x + (i % 3 === 0 ? variant * 2 - 1 : 0),
            y + (i % 2 === 0 ? variant * 1.5 : 0),
        ]),
        draw = (p, col) => {
            g.fillStyle = col;
            g.beginPath();
            p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
            g.closePath();
            g.fill();
        };
    draw(coords, colors[0]);
    g.save();
    g.clip();
    const inner = coords.map(([x, y]) => [48 + (x - 48) * 0.88, 48 + (y - 48) * 0.88]);
    draw(inner, colors[1]);
    const q = coords,
        center = [49 + variant * 3, 44],
        left = [q[0][0] + 4, q[0][1]],
        top = [q[2][0] - 3, q[2][1] + 3],
        right = [q[3][0] - 4, q[3][1] + 4],
        off = [q[5][0] - 3, q[5][1] - 3];
    draw([left, q[1], top, right, center], colors[3]);
    draw([right, q[4], off, center], colors[1]);
    draw([center, off, q[6], q[7], left], colors[2]);
    draw(
        [
            [q[1][0] + 6, q[1][1] + 2],
            [q[2][0] - 11, q[2][1] + 3],
            [center[0] + 2, center[1] - 15],
            [q[1][0] + 14, q[1][1] + 9],
        ],
        colors[4],
    );
    // Actual source rock texture, clipped to the SAME source polygon. Its
    // RGB is opaque mineral-only UV padding, never the transparent gutter.
    // Keep the old outer bevel and exact crop; no paid stone changes shape.
    if(texture){
        g.save();g.beginPath();inner.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.clip();
        g.globalAlpha=.96;g.drawImage(texture,5,5,86,86);g.restore();
    }
    // Mineral identity is readable even on the narrow limb cuts.
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = k === 1 || k === 3 ? 3.6 : 1.7;
    g.strokeStyle = k === 1 ? colors[4] : k === 3 ? '#f2a559' : colors[1];
    g.beginPath();
    g.moveTo(27, 55);
    g.lineTo(43, 48);
    g.lineTo(48, 59);
    g.lineTo(68, 49);
    g.stroke();
    if (k === 2) {
        draw(
            [
                [44, 18],
                [57, 35],
                [47, 55],
                [35, 35],
            ],
            colors[4],
        );
    }
    if (k === 4) {
        g.fillStyle = colors[4];
        for (const [x, y] of [
            [31, 34],
            [65, 29],
            [62, 67],
        ]) {
            g.beginPath();
            g.ellipse(x, y, 3, 2, 0, 0, Math.PI * 2);
            g.fill();
        }
    }
    g.restore();
    const pixels = g.getImageData(0, 0, 96, 96).data;
    let l = 96,
        t = 96,
        r = -1,
        b = -1;
    for (let y = 0; y < 96; y++)
        for (let x = 0; x < 96; x++)
            if (pixels[(y * 96 + x) * 4 + 3] > 16) {
                l = Math.min(l, x);
                t = Math.min(t, y);
                r = Math.max(r, x);
                b = Math.max(b, y);
            }
    if (r < l) return c;
    const cropped = make(r - l + 1, b - t + 1);
    cropped.getContext('2d').drawImage(c, l, t, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
    // True authored material detail, normalized by the EXACT cropped sprite.
    // Metadata only; no change to the original atlas pixels or anatomy pose.
    const local = points => points.map(([x,y])=>[(x-l)/cropped.width-.5,(y-t)/cropped.height-.5]);
    cropped.seatFacet = {
      vein: local([[27,55],[43,48],[48,59],[68,49]]),
      bevel: local([[q[1][0]+6,q[1][1]+2],[q[2][0]-11,q[2][1]+3],[center[0]+2,center[1]-15],[q[1][0]+14,q[1][1]+9]]),
      crystal: local([[44,18],[57,35],[47,55],[35,35]]),
    };
    return cropped;
}
