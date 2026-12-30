// Core atlas authored drawing. Call order and every Canvas state transition are intentional.
// Code-authored sprite atlas: one shared jewel silhouette, directional surface face,
// eight yaw sectors plus expression states. The core's actual world center is unchanged.
const corePalettes = [
    {
        light: '#ffe7a2',
        mid: '#f8b553',
        dark: '#b96639',
        rim: '#683e30',
        face: '#ffdc8e',
        eye: '#39352d',
        glint: '#fffbea',
    },
    {
        light: '#f8d1ff',
        mid: '#c37ddd',
        dark: '#84439d',
        rim: '#4f355e',
        face: '#e4b2ef',
        eye: '#392641',
        glint: '#fff0ff',
    },
    {
        light: '#bde8f5',
        mid: '#76b4c8',
        dark: '#3f7186',
        rim: '#304b56',
        face: '#c3e9ed',
        eye: '#253e45',
        glint: '#f1ffff',
    },
    {
        light: '#ffbd9d',
        mid: '#ef755c',
        dark: '#a74347',
        rim: '#602d37',
        face: '#ffd0a7',
        eye: '#512e2f',
        glint: '#fff1d4',
    },
];

function outlineForStage(stage) {
    return stage === 0
        ? [
              [32, 3],
              [43, 8],
              [54, 17],
              [61, 32],
              [54, 47],
              [44, 58],
              [31, 62],
              [18, 56],
              [7, 45],
              [3, 31],
              [10, 16],
              [20, 8],
          ]
        : stage === 1
          ? [
                [32, 1],
                [46, 10],
                [57, 20],
                [61, 34],
                [53, 48],
                [42, 59],
                [31, 62],
                [18, 55],
                [7, 44],
                [3, 32],
                [11, 18],
                [20, 9],
            ]
          : [
                [32, 1],
                [40, 9],
                [48, 6],
                [58, 20],
                [62, 33],
                [55, 48],
                [42, 60],
                [31, 62],
                [18, 56],
                [7, 46],
                [2, 33],
                [7, 20],
                [16, 6],
                [24, 9],
            ];
}

function paintCoreBase(g, p, path, outline) {
    path(outline);
    const base = g.createRadialGradient(22, 17, 2, 34, 32, 35);
    base.addColorStop(0, p.light);
    base.addColorStop(0.46, p.mid);
    base.addColorStop(1, p.dark);
    g.fillStyle = base;
    g.fill();
    g.lineWidth = 2.4;
    g.strokeStyle = p.rim;
    g.stroke();
}

function paintLitFacets(p, fill) {
    fill(
        [
            [32, 3],
            [20, 8],
            [10, 16],
            [19, 22],
            [31, 14],
            [43, 8],
        ],
        p.light,
    );
    fill(
        [
            [43, 8],
            [54, 17],
            [61, 32],
            [50, 25],
            [43, 17],
        ],
        p.mid,
    );
    fill(
        [
            [3, 31],
            [10, 16],
            [19, 22],
            [13, 36],
            [7, 45],
        ],
        p.mid,
    );
}

function paintDarkFacets(p, fill) {
    fill(
        [
            [7, 45],
            [13, 36],
            [23, 52],
            [31, 62],
            [18, 56],
        ],
        p.dark,
    );
    fill(
        [
            [31, 62],
            [23, 52],
            [42, 52],
            [54, 47],
            [44, 58],
        ],
        p.dark,
    );
    fill(
        [
            [50, 25],
            [61, 32],
            [54, 47],
            [42, 52],
            [47, 38],
        ],
        p.dark,
    );
}

function paintUpperHighlights(g, fill) {
    g.globalAlpha = 0.32;
    fill(
        [
            [20, 8],
            [32, 3],
            [43, 8],
            [31, 14],
        ],
        '#ffffff',
    );
    g.globalAlpha = 1;
    // Light striking the upper stone plane stays fixed in world view, not attached to the eyes.
    fill(
        [
            [14, 17],
            [21, 12],
            [27, 12],
            [19, 18],
        ],
        '#ffffff',
    );
    g.globalAlpha = 0.55;
    fill(
        [
            [11, 20],
            [14, 17],
            [19, 18],
            [14, 23],
        ],
        '#ffffff',
    );
    g.globalAlpha = 1;
}

function paintGrowthFacets(g, p, stage, path, fill, outline) {
    if (stage) {
        g.save();
        path(outline);
        g.clip();
        fill(
            [
                [32, 3],
                [43, 13],
                [32, 23],
                [21, 13],
            ],
            p.light,
        );
        g.globalAlpha = 0.7;
        fill(
            [
                [32, 3],
                [32, 23],
                [21, 13],
            ],
            '#fffbe2',
        );
        g.globalAlpha = 0.5;
        fill(
            [
                [43, 13],
                [49, 18],
                [42, 22],
                [32, 23],
            ],
            p.dark,
        );
        g.globalAlpha = 1;
        if (stage >= 2) {
            fill(
                [
                    [16, 10],
                    [24, 15],
                    [20, 23],
                    [11, 20],
                ],
                p.light,
            );
            fill(
                [
                    [48, 10],
                    [53, 20],
                    [44, 23],
                    [40, 15],
                ],
                p.light,
            );
            g.globalAlpha = 0.65;
            fill(
                [
                    [32, 5],
                    [38, 12],
                    [32, 19],
                    [26, 12],
                ],
                '#fffdf3',
            );
            g.globalAlpha = 1;
        }
        g.restore();
    }
}

function paintEye(g, p, expression, x, y, thin) {
    g.strokeStyle = p.eye;
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    g.beginPath();
    if (expression === 2) {
        g.moveTo(x - 2.7, y - 1.4);
        g.lineTo(x + 2.2, y + 1.1);
        g.stroke();
        return;
    }
    if (expression !== 0) {
        g.moveTo(x - 2.2, y);
        g.quadraticCurveTo(x, y - 2, x + 2.2, y);
        g.stroke();
        return;
    }
    g.ellipse(x, y, thin, 4.8, 0, 0, Math.PI * 2);
    g.fillStyle = p.eye;
    g.fill();
    g.beginPath();
    g.ellipse(x - 0.7, y - 1.5, 0.9, 1.15, 0, 0, Math.PI * 2);
    g.fillStyle = p.glint;
    g.fill();
}

function paintFrontFace(g, p, expression, fx, fy, centerX, path, outline) {
    const rx = fy > 0.35 ? 16 : Math.max(7, 15 * (fy + 0.72)),
        ry = 16;
    g.save();
    path(outline);
    g.clip();
    g.beginPath();
    g.ellipse(centerX, 36, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = p.face;
    g.globalAlpha = 0.86;
    g.fill();
    g.globalAlpha = 1;
    if (fy > 0.35) {
        const dist = 5.8 * (0.72 + 0.28 * fy);
        paintEye(g, p, expression, centerX - dist, 32, 3.1);
        paintEye(g, p, expression, centerX + dist, 32, 3.1);
    } else paintEye(g, p, expression, centerX + fx * 1.4, 32, 3.05);
    const mouthX = centerX + fx * 1.2;
    g.strokeStyle = p.eye;
    g.lineWidth = 1.8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(mouthX - 2.7, 40);
    g.quadraticCurveTo(mouthX, expression === 2 ? 39.5 : 42.8, mouthX + 2.7, 40);
    g.stroke();
    g.globalAlpha = 0.35;
    g.fillStyle = p.mid;
    for (const sx of fy > 0.35 ? [-10, 10] : [fx * 4]) {
        g.beginPath();
        g.ellipse(centerX + sx, 39, 2.2, 1.15, 0, 0, Math.PI * 2);
        g.fill();
    }
    g.restore();
}

function paintRearFace(g, p, fx, fill) {
    // Rear faces intentionally have no eyes: a central split facet and subtle inset fault.
    fill(
        [
            [32 + fx * 9, 15],
            [45 + fx * 6, 24],
            [39 + fx * 7, 45],
            [25 + fx * 10, 49],
            [16 + fx * 9, 31],
        ],
        p.mid,
    );
    g.globalAlpha = 0.42;
    fill(
        [
            [32 + fx * 9, 15],
            [45 + fx * 6, 24],
            [25 + fx * 10, 49],
            [16 + fx * 9, 31],
        ],
        p.light,
    );
    g.globalAlpha = 1;
    g.strokeStyle = p.dark;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(32 + fx * 9, 20);
    g.lineTo(27 + fx * 9, 34);
    g.lineTo(35 + fx * 9, 44);
    g.stroke();
}

export function paintCore(g, p, d, expression, stage = 0) {
    const angle = (d * Math.PI) / 4,
        fx = Math.cos(angle),
        fy = Math.sin(angle),
        c = 32;
    const path = (pts) => {
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
    };
    const fill = (pts, col) => {
        path(pts);
        g.fillStyle = col;
        g.fill();
    };
    const outline = outlineForStage(stage);
    paintCoreBase(g, p, path, outline);
    paintLitFacets(p, fill);
    paintDarkFacets(p, fill);
    paintUpperHighlights(g, fill);
    paintGrowthFacets(g, p, stage, path, fill, outline);
    const front = fy > -0.38,
        centerX = c + fx * 14;
    if (front) paintFrontFace(g, p, expression, fx, fy, centerX, path, outline);
    else paintRearFace(g, p, fx, fill);
}

export function appendCoreSprites(pics, raster) {
    for (let k = 0; k < corePalettes.length; k++)
        for (let stage = 0; stage < 3; stage++)
            for (let dir = 0; dir < 8; dir++)
                for (let blink = 0; blink < 3; blink++) {
                    const source = raster(64, 64);
                    paintCore(source.getContext('2d'), corePalettes[k], dir, blink, stage);
                    pics.push({
                        name: 'heart-' + k + '-' + stage + '-' + dir + '-' + blink,
                        source,
                        width: 64,
                        height: 64,
                    });
                }
}
