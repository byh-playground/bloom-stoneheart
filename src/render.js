import {getRenderTopology} from "./render-topology.js";
import {jointHullOutside} from "./joint-hull-visibility.js";
import {articulatedPartNominal} from "./world-display-shared.js";
import {bipedContactShadow} from "./biped-contact-shadow.js";
import {miningMotion,miningRockAngle} from "./mining-motion.js";
import {createMiningVfx,paintMiningFace,paintMinedFragment} from "./mining-vfx.js";
import {PROJECTION_Y as CAMERA_PY,cameraDepth,cameraScreenY,overlapGroups,orderCrowdPaint} from "./camera-depth.js";
import {createSacrificeVfx,spentFx,coreLaunchFx,coreLandFx,rebuildMaterialFx,rebuildContactFx} from "./sacrifice-vfx.js";
import {createCombatVfx,rockMotionFx,claimLocalFx,windCue,threatMark,attachCue,materialContact,sourceReleaseCue,looseBodyCue} from "./combat-vfx.js";
import {tickTime,REFERENCE_TPS} from "./time.js";
import { createWaterMotion, paintWaterMotion, floatingSurfaceContacts, paintFloatingContacts } from "./water-motion.js";
import { waterAtlasRows, drawWaterAtlas } from "./water-atlas.js";
import { paintFlood, waterShade, floodOpening } from "./water-look.js";
import { barrierSprites, barrierKey, barrierOcclusion } from "./barrier-look.js";
import { isRecoveryEligible } from "./recovery-cue.js";
import { faultRenderAtlas, renderFault } from "./fault-render.js";
import { FAULT_SITE, GALLERY_SITE, frameTerrainSites, inFault, groundSupportAt, faultBoundsAtY } from "./fault-site.js";
import { braceVisual, contactDust, supportPressure } from "./brace-feedback.js";
import { veinOcclusion, fadeOcclusion } from "./vein-occlusion.js";
import {
  WebGLDevice,
  VectorContext,
  estimateTextureAtlasLayers,
  VECTOR_RENDERER_ATLAS_REGIONS,
} from "./gamekit/rendering.js";
import { CameraViewport } from "./gamekit/camera.js";
import { createVisualFloor } from "./visual-floor.js";
import {
  pigment,
  ironNugget,
  ironPlateVein,
  veinSprite,
  tallVeinSprite,
} from "./mineral-look.js";
import { MINERAL, MAT, W, H, scale, clamp, plateSize, relicSize } from "./world-display-shared.js";
import { combatCamera } from "./combat-camera.js";
import { faultCamera } from "./fault-camera.js";
import {headSurfaceHosts,paintOwnedHeadEye} from "./head-look.js";
import {canonicalFaceHost,naturalFaceChoice} from "./sculpted-face-look.js";
import {bulkBipedKey,projectedSphereAspect} from "./bulk-biped-look.js";
import {NATURAL_ASPECT as regionAspect,naturalRockRole,naturalRockKey,nativeRockCanvas,naturalFaceFacet,relicMaterialCanvas} from "./native-rock-look.js";
const PY = CAMERA_PY,
  TILE = 508,
  RES = 0.75,
  STARTX = -650,
  STARTY = -830,
  COLS = 8,
  ROWS = 5;
const rgb = (r, g, b, a = 1) => [r, g, b, a];
const projectedRoll = (a) => {
  const theta = a.rollAngle || 0,
    dx = a.rollFX ?? a.fx,
    dy = a.rollFY ?? a.fy;
  return Math.atan2(dx * Math.sin(theta), Math.cos(theta) - dy * Math.sin(theta) * PY);
};
// Code-authored sprite atlas: one shared jewel silhouette, directional surface face,
// eight yaw sectors plus expression states. The core's actual world center is unchanged.
const corePalettes = [
  {
    light: "#ffe7a2",
    mid: "#f8b553",
    dark: "#b96639",
    rim: "#683e30",
    face: "#ffdc8e",
    eye: "#39352d",
    glint: "#fffbea",
  },
  {
    light: "#f8d1ff",
    mid: "#c37ddd",
    dark: "#84439d",
    rim: "#4f355e",
    face: "#e4b2ef",
    eye: "#392641",
    glint: "#fff0ff",
  },
  {
    light: "#bde8f5",
    mid: "#76b4c8",
    dark: "#3f7186",
    rim: "#304b56",
    face: "#c3e9ed",
    eye: "#253e45",
    glint: "#f1ffff",
  },
  {
    light: "#ffbd9d",
    mid: "#ef755c",
    dark: "#a74347",
    rim: "#602d37",
    face: "#ffd0a7",
    eye: "#512e2f",
    glint: "#fff1d4",
  },
];
function paintCore(g, p, d, expression, stage = 0) {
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
  const outline =
    stage === 0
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
  g.globalAlpha = 0.32;
  fill(
    [
      [20, 8],
      [32, 3],
      [43, 8],
      [31, 14],
    ],
    "#ffffff",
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
    "#ffffff",
  );
  g.globalAlpha = 0.55;
  fill(
    [
      [11, 20],
      [14, 17],
      [19, 18],
      [14, 23],
    ],
    "#ffffff",
  );
  g.globalAlpha = 1;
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
      "#fffbe2",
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
        "#fffdf3",
      );
      g.globalAlpha = 1;
    }
    g.restore();
  }
  const front = fy > -0.38,
    centerX = c + fx * 14;
  if (front) {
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
    const eye = (x, y, thin) => {
      g.strokeStyle = p.eye;
      g.lineWidth = 2.5;
      g.lineCap = "round";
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
    };
    if (fy > 0.35) {
      const dist = 5.8 * (0.72 + 0.28 * fy);
      eye(centerX - dist, 32, 3.1);
      eye(centerX + dist, 32, 3.1);
    } else eye(centerX + fx * 1.4, 32, 3.05);
    const mouthX = centerX + fx * 1.2;
    g.strokeStyle = p.eye;
    g.lineWidth = 1.8;
    g.lineCap = "round";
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
  } else {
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
}

export async function renderer(canvas) {
  const imgs = {};
  await Promise.all(
    Object.entries(globalThis.STONE_ASSETS).map(async ([k, url]) => {
      let im = new Image();
      im.src = url;
      await im.decode();
      imgs[k] = im;
    }),
  );
  const raster = (w, h) => {
      let c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    },
    lut = Array.from({ length: 256 }, (_, i) => {
      let v = i / 255;
      return Math.round((v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 219);
    });
  const pics = faultRenderAtlas(
    raster,
    FAULT_SITE,
    (y) => faultBoundsAtY(FAULT_SITE, y),
    (x, y, z) => groundSupportAt(FAULT_SITE, [], x, y, z).z,
    {top:imgs['fault-deck-art-top'],side:imgs['fault-deck-art-side']},
  );
  if(globalThis.STONE_WATER_GALLERY===true)for(const pic of faultRenderAtlas(raster,GALLERY_SITE,y=>faultBoundsAtY(GALLERY_SITE,y),(x,y,z)=>groundSupportAt(GALLERY_SITE,[],x,y,z).z,{top:imgs['fault-deck-art-gallery-top'],side:imgs['fault-deck-art-gallery-side'],reefTop:imgs['fault-deck-art-gallery-reef-top'],reefSide:imgs['fault-deck-art-gallery-reef-side']}))pics.push({...pic,name:"gallery-"+pic.name});
  if(globalThis.STONE_WATER_GALLERY===true) pics.push(...waterAtlasRows(raster,GALLERY_SITE,GALLERY_SITE.waterSurface));
  for (const [name, im] of Object.entries(imgs)) {
    // Authored geology is a source for the existing tall atlas regions only.
    // Do not pack another unused duplicate image into the runtime atlas.
    if(name.startsWith("fault-deck-art-")||name.startsWith("vein-art-")||name.startsWith("rockskin-")||name.startsWith("native-rock-")||name.startsWith("native-face-")||name.startsWith("bulk-rock-")||name.startsWith("body-"))continue;
    if (name.startsWith("land")) {
      pics.push({ name, linear: im, width: im.width, height: im.height });
      continue;
    }
    let r = raster(im.width, im.height),
      g = r.getContext("2d", { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    const dat = g.getImageData(0, 0, r.width, r.height);
    let l = r.width,
      t = r.height,
      rr = 0,
      bb = 0;
    for (let y = 0; y < r.height; y++)
      for (let x = 0; x < r.width; x++)
        if (dat.data[(y * r.width + x) * 4 + 3] > 12) {
          l = Math.min(l, x);
          t = Math.min(t, y);
          rr = Math.max(rr, x);
          bb = Math.max(bb, y);
        }
    let c = raster(rr - l + 1, bb - t + 1);
    c.getContext("2d").drawImage(im, l, t, c.width, c.height, 0, 0, c.width, c.height);
    if (name === "material-ore") {
      c = ironNugget(raster);
      globalThis.STONE_ORE_ICON = c.toDataURL();
    } else if (name.startsWith("body-ore-")) ironPlateVein(c);
    pics.push({ name, source: c, width: c.width, height: c.height });
  }
  const terrain = [];
  for (let ry = 0; ry < ROWS; ry++)
    for (let cx = 0; cx < COLS; cx++) {
      const x = STARTX + (cx * TILE) / RES,
        y = (STARTY + (ry * TILE) / RES) / PY,
        name = "land" + cx + "_" + ry;
      terrain.push({ x, y, name });
    }

  // Direct native silhouettes: one shared atlas region per authored cut,
  // aliases are texture coordinates only, not repeated texture allocations.
  const seatFacets=new Map(),naturalAliases=new Map();
  for(const [name,img] of Object.entries(imgs))if(name.startsWith("native-rock-")||name.startsWith("native-face-")||name.startsWith("bulk-rock-")){
    const source=nativeRockCanvas(raster,img);
    const facet=naturalFaceFacet(source);
    if(facet)seatFacets.set(name,facet);
    pics.push({name,source,width:source.width,height:source.height});
  }
  const relicMaterial=relicMaterialCanvas(raster,imgs[naturalRockKey(2,"chunk")]);
  pics.push({name:"story-relic-jade",source:relicMaterial,width:relicMaterial.width,height:relicMaterial.height});
  for(let k=0;k<MAT.length;k++){
    for(let r=0;r<regionAspect.length;r++)naturalAliases.set("anatomy-"+MAT[k]+"-"+r,naturalRockKey(k,naturalRockRole(k,r)));
    naturalAliases.set("material-"+MAT[k],naturalRockKey(k,k===0?"block":"chunk"));
    for(const [part,r] of Object.entries({boot:0,shoulder:3,arm:5,chest:2}))naturalAliases.set("body-"+MAT[k]+"-"+part,naturalRockKey(k,naturalRockRole(k,r)));
  }
  // Existing vein stages still use their original material source for exact
  // visual erosion and terrain compatibility. Old material images are not
  // packed into GPU atlas after vein generation. HUD uses native loose cut.
  globalThis.STONE_ORE_ICON=nativeRockCanvas(raster,imgs[naturalRockKey(1,"chunk")]).toDataURL();
  for (const v of pics.filter(
    (v) => (v.name.startsWith("native-rock-")||v.name.startsWith("bulk-rock-")) && v.source,
  )) {
    const source = raster(v.width, v.height),
      g = source.getContext("2d", { willReadFrequently: true });
    g.drawImage(v.source, 0, 0);
    const data = g.getImageData(0, 0, v.width, v.height);
    for (let i = 0; i < data.data.length; i += 4) {
      const l = 0.25 * data.data[i] + 0.55 * data.data[i + 1] + 0.2 * data.data[i + 2];
      data.data[i] = 0.25 * data.data[i] + 0.56 * l;
      data.data[i + 1] = 0.23 * data.data[i + 1] + 0.56 * l;
      data.data[i + 2] = 0.25 * data.data[i + 2] + 0.51 * l;
    }
    g.putImageData(data, 0, 0);
    pics.push({
      name: "spent-" + v.name,
      source,
      width: v.width,
      height: v.height,
    });
  }
  const oreParts = Object.fromEntries(
    pics.filter((v) => v.name.startsWith("material-") && v.source).map((v) => [v.name, v.source]),
  );
  for(const [name,im] of Object.entries(imgs))if(name.startsWith("vein-art-"))oreParts[name]=im;
  // Existing integer variants retain their exact size. Three interstitial
  // actual material erosion views complete six low-vein HP bands in the
  // same shared atlas, without a new renderer pass or collision shape.
  for(let k=0;k<MAT.length;k++)for(const damage of [.5,1.5,2.5]){
    const source=veinSprite(raster,k,damage,oreParts);pics.push({name:"vein-"+k+"-"+damage,source,width:source.width,height:source.height});
  }
  for (let k = 0; k < MAT.length; k++)
    for (let damage = 0; damage < 3; damage++) {
      const source = veinSprite(raster, k, damage, oreParts);
      pics.push({
        name: "vein-" + k + "-" + damage,
        source,
        width: source.width,
        height: source.height,
      });
      if (k !== 0)
        for (let variant = 0; variant < 2; variant++) {
          const tier = k === 1 ? 1 : 2,
            tall = tallVeinSprite(raster, k, damage, tier, oreParts, variant);
          pics.push({
            name: "vein-tall-" + k + "-" + damage + "-" + variant,
            source: tall,
            width: tall.width,
            height: tall.height,
          });
        }
    }
  for (let k = 0; k < corePalettes.length; k++)
    for (let stage = 0; stage < 3; stage++)
      for (let dir = 0; dir < 8; dir++)
        for (let blink = 0; blink < 3; blink++) {
          const source = raster(64, 64);
          paintCore(source.getContext("2d"), corePalettes[k], dir, blink, stage);
          pics.push({
            name: "heart-" + k + "-" + stage + "-" + dir + "-" + blink,
            source,
            width: 64,
            height: 64,
          });
        }
  // Neutral actual core envelope only under a real contacting HEAD host.
  // No second face, no new armor: same persistent core position and radius.
  for(let form=0;form<4;form++)for(let dir=0;dir<8;dir++)naturalAliases.set("stone-shell-"+form+"-"+dir,naturalRockKey(0,["block","muzzle","carapace","snakehead"][form]));
  // Legacy material source was consumed by the unchanged vein generator.
  for(let i=pics.length-1;i>=0;i--)if(pics[i].name.startsWith("material-"))pics.splice(i,1);
  pics.sort((a, b) => b.height - a.height || b.width - a.width);
  const layers = estimateTextureAtlasLayers([...VECTOR_RENDERER_ATLAS_REGIONS, ...pics], {
    width: 2048,
    height: 2048,
  });
  const dev = new WebGLDevice(canvas, {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      textureAtlas: { width: 2048, height: 2048, layers, filter: "linear" },
    }),
    ctx = new VectorContext(dev),
    regions = {};
  for (const v of pics) {
    if (v.linear) {
      const reg = dev.textureAtlas.allocate(v.width, v.height);
      dev.textureAtlas.upload(reg, v.linear);
      regions[v.name] = reg;
      continue;
    }
    let c = v.source,
      g = c.getContext("2d", { willReadFrequently: true }),
      p = g.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < p.data.length; i += 4) {
      p.data[i] = lut[p.data[i]];
      p.data[i + 1] = lut[p.data[i + 1]];
      p.data[i + 2] = lut[p.data[i + 2]];
    }
    g.putImageData(p, 0, 0);
    const reg = dev.textureAtlas.allocate(c.width, c.height);
    dev.textureAtlas.upload(reg, c);
    regions[v.name] = reg;
    c.width = c.height = 1;
  }
  for(const [alias,target] of naturalAliases){
    if(!regions[target])throw Error("Missing native mineral atlas: "+target);
    regions[alias]=regions[target];
    if(regions["spent-"+target])regions["spent-"+alias]=regions["spent-"+target];
    if(seatFacets.has(target))seatFacets.set(alias,seatFacets.get(target));
  }
  const fx = createVisualFloor(dev, {
      tier: "med",
      reducedMotion: matchMedia("(prefers-reduced-motion:reduce)").matches,
    }),
    cam = new CameraViewport();
  let zoom = 1,
    last = -1,
    lastEvent = -1,
    cw = 0,
    ch = 0,
    camfirst = true;
  const coreTrails = new Map();
  const combatVfx=createCombatVfx(),sacrificeVfx=createSacrificeVfx(),miningVfx=createMiningVfx();
  const veinFades = new Map();
  const barrierFades = new Map();
  const braceBlend = new Map();
  let combatFocus = -1;
  const faultCuts=new Map(), waterMotion=createWaterMotion();
  const galleryRegions=Object.fromEntries(Object.entries(regions).filter(([name])=>name.startsWith("gallery-")).map(([name,value])=>[name.slice(8),value]));
  function render(f, dt, events, recoveryTarget = null, deathPresentationMs = 0) {
    // Display time is the common GameKit playhead in milliseconds. Authored
    // visual curves are evaluated in their original 30-frame reference phase,
    // never in authority ticks or a second simulation clock.
    const topology=getRenderTopology(f),{stones,pieces,veins}=topology;
    const sceneMs=f.timeMs??tickTime(f.tick),authoredMs=phase=>phase*1000/REFERENCE_TPS;
    const animationPhase=sceneMs*REFERENCE_TPS/1000,ageMs=e=>Number.isSafeInteger(e.tick)&&e.tick>=0?sceneMs-tickTime(e.tick):Infinity,phaseAge=e=>ageMs(e)*REFERENCE_TPS/1000;

    let w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w !== cw || h !== ch) {
      cw = w;
      ch = h;
      const a = fx.resize(w, h, Math.min(devicePixelRatio || 1, 1.25));
      canvas.width = a.width;
      canvas.height = a.height;
    }
    const sites=frameTerrainSites(f), wetSite=f.waterSiteId===1?GALLERY_SITE:FAULT_SITE;
    const p = f.actors[0],
      mobile = w < h;
    let targetZoom =
      ((mobile ? Math.min(w / 390, 1.1) : Math.min(w / 820, h / 460, 1.6)) *
        (1.4 - 0.34 * clamp((p.x - 780) / 600, 0, 1))) /
      (1 + Math.max(0, Math.sqrt(p.n) - 4) * 0.025);
    let cx = p.x + Math.min(mobile ? 80 : 145, Math.max(0, 1180 - p.x) * 0.32),
      cy = p.y * PY - 25 - (p.groundZ || 0) * 0.55;
    // Long locomotion forms frame their actual physical footprint instead of
    // assuming a circular humanoid. Ground-state only; the flight shot remains unchanged.
    if (f.phase === 1 && p.form && p.n && !p.air) {
      const pts = pieces[p.id],
        xs = [p.coreX ?? p.x, ...pts.map((r) => r.x)],
        ys = [(p.coreY ?? p.y) * PY - p.hz, ...pts.map((r) => r.y * PY - r.z)];
      const l = Math.min(...xs),
        r = Math.max(...xs),
        t = Math.min(...ys),
        b = Math.max(...ys),
        midX = (l + r) * 0.5,
        midY = (t + b) * 0.5;
      const margin = mobile ? 90 : 130,
        usableH = h * (mobile ? 0.54 : 0.69),
        fit = Math.min((w - margin) / Math.max(100, r - l + 50), usableH / Math.max(95, b - t + 50));
      if (p.form === 3) {
        cx = midX + (p.bodyX ?? p.fx) * Math.min(28, Math.max(8, (r - l) * 0.13));
        cy = midY - 12;
        targetZoom = Math.min(targetZoom, Math.max(0.56, fit));
      } else if (p.form === 1 || p.form === 2) {
        cx = p.x + (midX - p.x) * 0.35 + (p.bodyX ?? p.fx) * (mobile ? 42 : 80);
        cy = p.y * PY - 25 - (p.groundZ || 0) * 0.55;
        targetZoom = Math.min(targetZoom, Math.max(0.75, fit));
      }
    }
    // Portrait fight: deliberately fit the two real participants and relevant cover
    // within the unoccluded band. No snap and no simulation position changes.
    if (camfirst || f.tick < last) combatFocus = -1;
    const composition = combatCamera(f, p, { w, h, zoom: targetZoom, py: PY, cx, cy }, combatFocus,pieces[p.id]);
    combatFocus = composition?.threatId ?? -1;
    if (composition?.fit) {
      cx = composition.cx;
      cy = composition.cy;
      targetZoom = composition.zoom;
    } else if (f.phase === 1 && p.x > 1065) {
      const routeView = sites.map(site=>faultCamera(site,p,{w,h,cx,cy,zoom:targetZoom})).filter(Boolean).sort((a,b)=>b.weight-a.weight)[0];
      if (routeView) {
        cx = routeView.cx;
        cy = routeView.cy;
        targetZoom = routeView.zoom;
      }
    }
    // First 5-7 simulation ticks frame the real collapse, then ease with the core.
    // Keep the normal scale rather than zooming out to fit the entire flight on a portrait screen.
    if (f.phase === 1) {
      const launch = events.findLast(
        (e) =>
          e.type === "leap" && e.who === 0 && e.consumedIds?.length && ageMs(e)>=authoredMs(0) && ageMs(e)<=authoredMs(30),
      );
      if (launch) {
        const age = phaseAge(launch),
          t = clamp((age - 5) / 13, 0, 1),
          blend = 1 - t * t * (3 - 2 * t),
          oldScale = 1 + Math.max(0, Math.sqrt(launch.consumedIds.length) - 4) * 0.025;
        targetZoom /= 1 + (oldScale - 1) * blend;
        const departX = launch.x + (p.x - launch.x) * 0.44,
          departY = (launch.y + (p.y - launch.y) * 0.44) * PY - 18;
        cx = cx * (1 - blend * 0.84) + departX * blend * 0.84;
        const flightY = p.y * PY - Math.min(60, p.hz * 0.52);
        cy = flightY * (1 - blend * 0.67) + departY * blend * 0.67;
      }
    }
    if (!f.phase) {
      const a = clamp((sceneMs-authoredMs(56))/authoredMs(67), 0, 1),
        s = a * a * (3 - 2 * a);
      targetZoom *= 0.76 + (mobile ? 0.7 : 0.93) * s;
      const follow = clamp((sceneMs-authoredMs(87))/authoredMs(33), 0, 1),
        r = f.actors[1],
        wedge = f.rocks[0],
        left = Math.min(p.x - 40, r.x - 47, wedge.x - 19),
        right = Math.max(p.x + 40, r.x + 47, wedge.x + 19),
        mid = (left + right) / 2;
      targetZoom = Math.min(targetZoom, (w * 0.81) / (right - left));
      cx = 280 + (mid - 280) * follow;
      cy = 1200 * PY - 52 * (1 - s) - 17 - wedge.z * 0.09 * s;
      // Track the actual rival launch. Lead-in opens the view as the original giant
      // separates; old builds without the entrance on the far ridge keep their shot.
      const leap = events.findLast(
        (e) => e.type === "leap" && e.who === r.id && e.consumedIds?.length && tickTime(e.tick)<=sceneMs,
      );
      const smooth = (q) => {
        q = clamp(q, 0, 1);
        return q * q * (3 - 2 * q);
      };
      if (r.x > p.x + 350 && !leap && sceneMs<authoredMs(128)) {
        const k = smooth((sceneMs-authoredMs(31))/authoredMs(24));
        cx += (r.x - 30 - cx) * k;
        cy += (r.y * PY - 36 - cy) * k;
        targetZoom = (1 - k) * targetZoom + k * (mobile ? 1.13 : 1.34);
      } else if (leap) {
        const age = phaseAge(leap),
          hold = 1 - smooth((age - 5) / 13),
          blend = 1 - smooth((age - 55) / 25);
        const anchor = r.x + (leap.x - r.x) * hold * 0.55,
          followY = r.y * PY - 22 - Math.min(55, r.hz * 0.58);
        cx += (anchor - cx) * blend;
        cy += (followY - cy) * blend;
        targetZoom += ((mobile ? 1.13 : 1.34) - targetZoom) * blend;
      }
    }
    if (camfirst || f.tick < last) {
      coreTrails.clear();
      combatVfx.reset();
      sacrificeVfx.reset();
      veinFades.clear();
      barrierFades.clear();
      braceBlend.clear();
      cam.setCamera({ x: cx, y: cy });
      zoom = targetZoom;
      fx.feel.reset();
      camfirst = false;
    } else if(f.phase!==2) {
      // A terminal display is already a stopped world. Keep the exact
      // preceding impact composition; never track a surviving rival after
      // the local core disappears. The next round resets camera normally.
      const composeFight = !!composition?.fit;
      cam.follow(cx, cy, Math.min(dt, 50), mobile && f.phase === 1 && !p.air ? (composeFight ? 145 : 220) : 125);
      const zoomLag = composeFight && targetZoom < zoom ? 175 : 360;
      zoom += (targetZoom - zoom) * (1 - Math.exp(-Math.min(dt, 50) / zoomLag));
    }
    last = f.tick;
    combatVfx.update(f,events,sceneMs);
    const panx = w * 0.5 - cam.camera.x * zoom,
      pany = h * (mobile ? 0.47 : 0.53) - cam.camera.y * zoom,
      S = (x, y, z = 0) => [panx + x * zoom, pany + cameraScreenY(y,z) * zoom];
    if (
      !ctx.beginFrame({
        width: canvas.width,
        height: canvas.height,
        clearColor: [0.02, 0.03, 0.03, 1],
      })
    )
      return;
    const trans = fx.beginScene(Math.min(66, dt), [0.025, 0.042, 0.04, 1]);
    ctx.setTransform(...trans);
    const draw = (name, x, y, w, h = w, alpha = 1) => {
      let r = regions[name];
      if (!r) return;
      ctx.globalAlpha = alpha;
      ctx.drawRegion(r, x - w / 2, y - h / 2, w, h);
      ctx.globalAlpha = 1;
    };
    // Submerged rock keeps its silhouette: use the existing GameKit atlas
    // quad color multiply rather than drawing another translucent outline.
    const wetUv = new Float32Array(4), wetRect = new Float32Array(4), wetTint = new Float32Array(4);
    const drawWet = (name,x,y,wi,he,wet,alpha=1) => {
      if(wet>=.999)return draw(name,x,y,wi,he,alpha);
      const r=regions[name];if(!r)return;
      const amount=clamp((1-wet)/.37,0,1),a=r.atlas;
      wetUv[0]=r.x/a.width;wetUv[1]=r.y/a.height;wetUv[2]=r.width/a.width;wetUv[3]=r.height/a.height;
      wetRect[0]=x-wi/2;wetRect[1]=y-he/2;wetRect[2]=wi;wetRect[3]=he;
      wetTint[0]=1-.31*amount;wetTint[1]=1-.16*amount;wetTint[2]=1-.10*amount;wetTint[3]=1;
      ctx.drawQuads({layer:r.layer,filter:r.filter,uvRects:wetUv,localRects:wetRect,color:wetTint,alpha:alpha*(1-.13*amount),whiteFlash:ctx.whiteFlash});
    };
    // A real HP loss shifts disjoint strips of the same remaining source
    // texture along its recorded contact normal. No duplicated source chunk
    // or fabricated ore; the actual emitted serials use the loose renderer.
    const drawFracturedVein=(name,x,y,wi,he,alpha,q)=>{
      const age=q?sceneMs-q.at:Infinity;if(!q||age<0||age>=160)return draw(name,x,y,wi,he,alpha);
      const r=regions[name];if(!r)return;const L=Math.hypot(q.x-q.cx,q.y-q.cy)||1,ux=(q.x-q.cx)/L,uy=(q.y-q.cy)/L,
        strength=Math.min(1,q.pieces/Math.max(1,q.maxHp)*4),shift=Math.sin(Math.PI*age/160)*Math.min(4.5,(q.mat===1?2.7:4.2)*strength)*zoom;
      // Bottom stratum stays seated. All source pixels are consumed exactly
      // once by these three disjoint strips; only their brief relief shifts.
      const cuts=[0,.38,.73,1];for(let i=2;i>=0;i--){const a=Math.round(r.height*cuts[i]),b=Math.round(r.height*cuts[i+1]),offset=i===2?0:i===1?.52:1;
        ctx.globalAlpha=alpha;ctx.drawRegion(r,x-wi/2+ux*shift*offset,y-he/2+he*a/r.height+uy*PY*shift*offset,wi,he*(b-a)/r.height,{source:[0,a,r.width,b-a]});}
      ctx.globalAlpha=1;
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
        ctx.drawRegion(region, x - wi / 2, y - he / 2 + (he * a) / region.height, wi, (he * (b - a)) / region.height, {
          source: [0, a, region.width, b - a],
        });
      }
      ctx.globalAlpha = 1;
    };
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
    for (const tile of terrain) {
      let [x, y] = S(tile.x, tile.y),
        s = (TILE / RES) * zoom;
      if (x > w + 1 || y > h + 1 || x + s < 0 || y + s < 0) continue;
      ctx.drawRegion(regions[tile.name], x - 0.12, y - 0.12, s + 0.24, s + 0.24, { source: [1, 1, TILE, TILE] });
    }
    const showFault = f.phase === 1 && f.veins?.some((v) => v.support);
    const floorAt=(x,y,z=Infinity)=>showFault?groundSupportAt(sites.find(site=>inFault(site,x,y)),f.veins,x,y,z).z:0;
    const wetAlpha=(x,y,z,r)=>waterShade(wetSite,x,y,z,r,f.waterSurface);
    if(showFault)for(const site of sites){
      const cut=inFault(site,p.x,p.y)&&p.z<-2?1:0;
      const prev=faultCuts.get(site)??0, faultCut=prev+(cut-prev)*(1-Math.exp(-Math.min(50,dt)/145));faultCuts.set(site,faultCut);
      renderFault({
        site,
        veins:f.veins.filter(v=>!v.support||inFault(site,v.x,v.y)), 
        player: p,
        S,
        poly,
        w,
        h,
        zoom,
        rgb,
        cut: faultCut,
        boundsAt: (y) => faultBoundsAtY(site, y),
        floorAt,
        draw:site===GALLERY_SITE?(name,...args)=>draw("gallery-"+name,...args):draw,
        regions:site===GALLERY_SITE?galleryRegions:regions,
        waterLayer: site===wetSite&&Number.isFinite(f.waterSurface) ? emit=>{if(site!==GALLERY_SITE||!drawWaterAtlas({site,surface:f.waterSurface,S,zoom,draw,regions,cut:faultCut,tick:animationPhase}))paintFlood(site,f.waterSurface,animationPhase,emit);} : null,
      });
    }
    sacrificeVfx.update(f,events,sceneMs,floorAt);
    miningVfx.update(f,events,sceneMs,floorAt);
    const vis = (x, y, m = 75) => x > -m && x < w + m && y > -m && y < h + m;


    // One marker only: a real, grounded, next-tier rock near the player's actual path.
    const nextMat = MINERAL.findIndex((m) => m.stage === p.coreStage + 1);
    let lock = null,
      closest = 115 ** 2;
    if (f.phase === 1 && p.life && nextMat >= 0)
      for (const r of stones) {
        if (r.k !== nextMat || r.special || r.spent || r.shot || r.z > 12) continue;
        const d = (r.x - p.x) ** 2 + (r.y - p.y) ** 2;
        if (d < closest) {
          closest = d;
          lock = r;
        }
      }
    const revealOwner = f.phase === 0 ? 1 : 0,
      revealActor = f.actors[revealOwner];
    const unlocks = events.filter(
        (e) => e.type === "unlock" && e.who === revealOwner && tickTime(e.tick)<=sceneMs && ageMs(e)<authoredMs(95),
      ),
      unlockMap = new Map(unlocks.map((e) => [e.what, e])),
      unlocked = unlocks.at(-1);
    fx.shadows.begin();
    for (const a of f.actors) {
      if (!a.life) continue;
      const [x, y] = S(a.x, a.y, a.groundZ || 0);
      if (a.form !== 3 && vis(x, y, 130))
        fx.shadows.addActor({
          x,
          y,
          height: Math.max(0, a.z - (a.groundZ || 0)) * zoom,
          radius: (9 + Math.sqrt(a.mass) * 3.4) * zoom,
        });
    }
    // Elevated mineral columns use the shared GameKit height-aware soft shadow,
    // not a new per-object renderer. This is presentation only.
    if (f.phase === 1)
      for (const v of f.veins) {
        if (!v.state || v.height <= v.size * 1.8) continue;
        const [x, y] = S(v.x, v.y);
        if (vis(x, y, 180))
          fx.shadows.addActor({
            x,
            y,
            height: v.height * zoom,
            radius: v.size * zoom,
          });
      }
    // Same shared ground-shadow batch, after all original actor/ore entries.
    // If the pre-existing batch cannot accept an instance, retain the old
    // foot shadow rather than removing any existing ground geometry.
    const contactShadowIds=new Set();
    if(f.phase===1)for(const a of f.actors){
      if(a.form!==0||!a.life||a.air||a.roll||a.rollAngle||!a.grounded)continue;
      for(const r of pieces[a.id]??[]){
        if(r.slot>1||r.special||!(r.pieceSize>0))continue;
        const radius=r.pieceSize*.48,nearFault=showFault&&sites.some(site=>inFault(site,r.x,r.y,radius+4)||inFault(site,a.x,a.y,radius+4)),
          ground=floorAt(r.x,r.y,r.z-radius+.03),q=bipedContactShadow(a,r,ground,zoom,nearFault);
        if(!q)continue;
        const [x,y]=S(r.x,r.y,ground);if(!vis(x,y,24))continue;
        if(fx.shadows.addActor({x,y,height:q.height,radius:q.radius,squash:q.squash,alpha:q.alpha,softness:q.softness,heightScale:q.heightScale,maxGrowth:q.maxGrowth,softnessGain:q.softnessGain},[.035,.05,.035]))contactShadowIds.add(r.id);
      }
    }
    ctx.flush("terrain");
    fx.drawShadows();
    const halo = (x, y, s, c) => {
      for (let i = 8; i >= 1; i--) {
        const k = 0.48 + i * 0.13;
        ell(x, y, s * k, s * k * 0.91, [...c, 0.008 + (9 - i) * 0.003]);
      }
    };
    const relic = (px,py,diam,r,a=null) => {
      // Actual published center and committed diameter. The same opaque
      // material cut survives loose→owned→detached, with body-axis rotation
      // only for the actual carrier. No separate halo or screen-facing sign.
      ctx.save();ctx.translate(px,py);
      if(a){ctx.rotate(Math.atan2((a.bodyY??a.fy)*PY,a.bodyX??a.fx));if(a.rollAngle)ctx.rotate(projectedRoll(a));}
      drawWet("story-relic-jade",0,0,diam,diam,wetAlpha(r.x,r.y,r.z,diam/zoom*.5));
      ctx.restore();
    };
    const entity = topology.entityOrder.slice().sort((u,v)=>u.a.y-v.a.y);
    const fadingVeins = [];
    let ironCueRendered = null;
    const liveVeinKeys = new Set(veins.map((v) => v.id + ":" + v.generation));
    for (const key of veinFades.keys()) if (!liveVeinKeys.has(key)) veinFades.delete(key);
    for (const v of veins) {
      const coverage = veinOcclusion(v, p, pieces[0], PY),
        key = v.id + ":" + v.generation,
        opacity = fadeOcclusion(veinFades.get(key) ?? 1, coverage, dt);
      if (opacity < 0.995) {
        veinFades.set(key, opacity);
        fadingVeins.push({ id: v.id, opacity });
      } else veinFades.delete(key);
    }
    const fadeById = new Map(fadingVeins.map((v) => [v.id, v.opacity]));
    const fadingBarriers = [],
      barrierLayouts = new Map();
    const liveBarrierKeys = new Set();
    for (const a of f.barriers) {
      if (a.broken) continue;
      const layout = barrierSprites(a),
        key = barrierKey(a);
      barrierLayouts.set(key, layout);
      liveBarrierKeys.add(key);
      const opacity = fadeOcclusion(barrierFades.get(key) ?? 1, barrierOcclusion(a, p, pieces[0], PY, layout), dt);
      if (opacity < 0.995) {
        barrierFades.set(key, opacity);
        fadingBarriers.push({ key, opacity });
      } else barrierFades.delete(key);
    }
    for (const key of barrierFades.keys()) if (!liveBarrierKeys.has(key)) barrierFades.delete(key);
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
    const formPart = (a, r) => {
      const j = r.slot % 14;
      if (a.form === 3) return r.segment <= 1 ? "shoulder" : "chest";
      if (a.form === 1 || a.form === 2) return r.limb >= 0 ? "boot" : r.slot % 3 === 0 ? "shoulder" : "chest";
      return j < 2 ? "boot" : j === 4 || j === 5 ? "shoulder" : j === 6 || j === 7 || j >= 12 ? "arm" : "chest";
    };
    const pieceSpan = (a, r) =>
      (Number.isFinite(r.pieceSize) && r.pieceSize > 0 ? r.pieceSize : plateSize(r.slot, a.n, a.form || 0)) * zoom;
    // Derive the presentation scale from authoritative published physical
    // stone size, not the instantaneous target count after a chip.
    const visualArtScale=a=>{
      if(a.form!==1&&a.form!==2)return scale(a.n);
      for(const r of pieces[a.id]??[]){
        if(r.owner!==a.id||!(r.pieceSize>0))continue;
        const nominal=articulatedPartNominal(r.region,r.limb,r.special);
        return r.pieceSize/nominal;
      }
      return scale(a.n);
    };
    const contactCues = new Map();
    for (const a of f.actors) {
      const cue = braceVisual(a,f.tick,braceBlend.get(a.id)??0,dt,sceneMs);
      braceBlend.set(a.id, cue.amount);
      contactCues.set(a.id, cue);
    }
    // Actual per-frame head hosts are selected from real owned physical rows.
    // The visible eye recess travels with its actual rock and obeys depth.
    const headHosts=new Map(f.actors.map(a=>[a.id,headSurfaceHosts(a,pieces[a.id]??[])]));
    const sculptedMain=new Map(f.actors.map(a=>[a.id,canonicalFaceHost(a,pieces[a.id]??[],headHosts.get(a.id))]));
    const heart = (a, x, y, z, mining=null) => {
      const k = a.id === 0 ? 0 : a.id === 1 ? 1 : a.rank >= 65 ? 3 : 2,
        c =
          a.id === 0
            ? [1, 0.67, 0.12]
            : a.id === 1
              ? [0.86, 0.19, 0.82]
              : a.rank >= 65
                ? [0.91, 0.22, 0.14]
                : [0.28, 0.52, 0.68];
      const fx = a.faceX ?? a.fx,
        fy = a.faceY ?? a.fy;
      const roll = a.rollAngle || 0,
        axis = a.rollFX ?? a.fx,
        ay = a.rollFY ?? a.fy;
      // The face normal rolls with the same physical axis; on the upside-down/back half, hide the face.
      const direction = Math.atan2(fy, fx),
        parallel = fx * axis + fy * ay,
        croll = Math.cos(roll),
        sn = Math.sin(roll),
        nx = fx + (croll - 1) * parallel * axis,
        ny = fy + (croll - 1) * parallel * ay,
        nz = -parallel * sn;
      const d = (Math.round(Math.atan2(ny + nz * 0.65, nx) / (Math.PI / 4)) + 8) % 8,
        expr =
          a.hit > 0
            ? 1
            : mining?.focus||(contactCues.get(a.id)?.amount ?? 0) > 0.3
              ? 2
              : +((Math.floor(animationPhase) + a.id * 23) % 117 < 4);
      const stage = Math.min(2, Math.max(0, a.coreStage || 0));
      z *= a.coreScale ?? 1;
      const assembled=(headHosts.get(a.id)?.hosts.length??0)>0;
      if(!assembled)halo(x, y, z * (0.74 + stage * 0.085), c);
      const directionIndex=roll?d:(Math.round(direction/(Math.PI/4))+8)%8;
      ctx.save();
      ctx.translate(x, y);
      if (roll) ctx.rotate(projectedRoll(a));
      else if(mining?.heartAngle)ctx.rotate(mining.heartAngle);
      drawWet(
        assembled?"stone-shell-"+(a.form||0)+"-"+directionIndex:"heart-"+k+"-"+stage+"-"+directionIndex+"-"+expr,
        0,
        0,
        z * (a.form === 3 ? 1.02 : 1),
        z * (a.form === 2 ? 0.9 : a.form === 3 ? 0.85 : 1),
        wetAlpha(a.coreX??a.x,a.coreY??a.y,a.hz,z/zoom*.5),
      );
      ctx.restore();
    };
    const sign = (x, y, z) =>
      poly(
        [
          [x, y - z],
          [x + z * 0.58, y],
          [x, y + z],
          [x - z * 0.58, y],
        ],
        rgb(0.16, 0.83, 0.94, 0.95),
      );
    // Group only visible actors whose real published projected silhouettes
    // can overlap. Unrelated terrain/actors retain their original paint path.
    const crowdBounds=[];
    for(let i=0;i<entity.length;i++){
      const e=entity[i],a=e.a;if(e.kind!==2||!f.phase)continue;
      const root=S(a.x,a.y);if(!vis(root[0],root[1],190))continue;
      let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
      function point(x,y,z,span){const q=S(x,y,z);l=Math.min(l,q[0]-span);r=Math.max(r,q[0]+span);t=Math.min(t,q[1]-span);b=Math.max(b,q[1]+span);}
      point(a.coreX??a.x,a.coreY??a.y,a.hz,13*(a.coreScale??1)*zoom);
      for(const q of pieces[a.id]){
        const span=pieceSpan(a,q)*.72;point(q.x,q.y,q.z,span);
        if(q.jointValid!==false&&q.limb>=0&&Number.isFinite(q.hipX)&&Number.isFinite(q.kneeX)){
          point(q.hipX,q.hipY,q.hipZ,span*.6);point(q.kneeX,q.kneeY,q.kneeZ,span*.6);
        }
      }
      crowdBounds.push({i,l,r,t,b});
    }
    const groups=overlapGroups(crowdBounds);
    let crowdIndex=0,crowdQueue=[];
    function flushCrowd(){for(const q of orderCrowdPaint(crowdQueue))q.paint();crowdQueue=[];}
    const depthPoint=cameraDepth;
    for (let entityIndex=0;entityIndex<entity.length;entityIndex++) {
      while(groups[crowdIndex]&&entityIndex>groups[crowdIndex][1]){flushCrowd();crowdIndex++;}
      const group=groups[crowdIndex],crowded=!!(group&&entityIndex>=group[0]),{kind,a}=entity[entityIndex];
      let ordinal=0;const emit=(depth,paint,layer="surface")=>{if(crowded||kind===2)crowdQueue.push({depth,paint,layer,kind,id:a.id,ordinal:ordinal++});else paint();};
      if (!f.phase && ((kind === 2 && sceneMs<authoredMs(41)) || (kind === 1 && sceneMs<authoredMs(50)))) continue;
      const [x, y] = S(a.x, a.y);
      if (!vis(x, y, kind === 0 ? 230 : 190)) continue;
      if(kind!==2){
        emit(kind===1?depthPoint(a.y,a.z):a.y,()=>{
      if (kind === 3) {
        if (!f.phase) return;
        const r = a.size * zoom,
          opacity = fadeById.get(a.id) ?? 1,
          physicalHeight = a.height || a.size * 1.35,
          tall = physicalHeight > a.size * 1.8,
          col = pigment[a.k],
          fraction = clamp(a.hp / Math.max(1, a.maxHp), 0, 1),
          damage = tall?(fraction > 0.66 ? 0 : fraction > 0.33 ? 1 : 2):Math.min(5,Math.floor((a.maxHp-a.hp)*6/Math.max(1,a.maxHp)))/2,
          strike = events.findLast(
            (e) => e.type === "mine" && e.what === a.id && sceneMs>=tickTime(e.tick) && ageMs(e)<authoredMs(7),
          ),
          age = strike ? phaseAge(strike) : 100,
          eligible = MINERAL[a.k].stage <= p.coreStage,
          working = f.actors.some((c) => c.mineTarget === a.id && c.mineWind > 0),
          mineFace=miningVfx.strike(a,sceneMs),actualMineFace=mineFace?.cause==="mine"?mineFace:null;
        // Grounded bedrock with visible strata. No decorative copy survives depletion.
        ell(x, y, r * 1.02, r * 0.45, [0.022, 0.042, 0.035, 0.48]);
        const bump = strike&&!actualMineFace ? Math.sin(age * 1.2) * Math.max(0, 1 - age / 7) * 1.8 * zoom : 0;
        if (tall) {
          // Top = actual world height; bottom = projected ground footprint.
          const height = physicalHeight * zoom,
            foot = r * 0.66;
          drawTallRelief(
            "vein-tall-" + a.k + "-" + damage + "-" + (a.id % 2),
            x + bump,
            y + (foot - height) * 0.5,
            r * 2.18,
            height + foot,
            opacity,
          );
        } else drawFracturedVein("vein-" + a.k + "-" + damage, x + bump, y - r * 0.55, r * 2.45, r * 2.08, opacity,actualMineFace);
        // A hit removes real HP on the mineral's surface, not only on the HUD.
        // Fine crack branches stay within its existing sprite silhouette.
        if (fraction < 0.999) {
          const count = Math.min(3, Math.max(1, Math.ceil((1 - fraction) * 3)));
          for (let n = 0; n < count; n++) {
            const sx = x + r * (-0.42 + n * 0.34),
              sy = y - r * (0.58 + n * 0.12) - (tall ? physicalHeight * zoom * 0.28 : 0);
            const pts = [
              [sx, sy - r * 0.3],
              [sx + r * 0.13, sy - r * 0.02],
              [sx - r * 0.03, sy + r * 0.13],
              [sx + r * 0.2, sy + r * 0.32],
            ];
            for (let j = 1; j < pts.length; j++) {
              stroke(...pts[j - 1], ...pts[j], Math.max(0.8, 1.8 * zoom), [0.07, 0.06, 0.05, 0.82 * opacity]);
              stroke(
                pts[j - 1][0] + 0.8 * zoom,
                pts[j - 1][1] + 0.6 * zoom,
                pts[j][0] + 0.8 * zoom,
                pts[j][1] + 0.6 * zoom,
                Math.max(0.45, 0.7 * zoom),
                [...col, 0.55 * opacity],
              );
            }
          }
        }
        if(actualMineFace)paintMiningFace(actualMineFace,sceneMs,S,zoom,{poly,stroke,ell,vis});
        if (p.ironWall === a.id && p.ironVictim >= 0 && opacity > 0.45) {
          // One diegetic glint, only at the currently aligned physical
          // ore surface. No tutorial copy, full outline or guaranteed-hit badge.
          const [gx, gy] = S(p.ironWallX, p.ironWallY, p.ironWallZ),
            q = Math.max(0.8, zoom),
            pulse = 0.55 + 0.25 * Math.sin(sceneMs*.0126),
            c = pigment[1];
          halo(gx, gy, 7 * q, c);
          stroke(gx - 4 * q, gy + 2 * q, gx, gy, 0.8 * q, [...c, pulse]);
          stroke(gx, gy, gx + 3 * q, gy - 4 * q, 0.8 * q, [...c, pulse]);
          ell(gx, gy, 1.4 * q, 1.1 * q, [0.9, 0.96, 1, 0.85 * pulse]);
          // Diagnostics report the cue draw inside the usable viewport,
          // not merely a simulation flag or inferred player awareness.
          if (gx >= 8 && gx <= w - 8 && gy >= 125 && gy <= h - 155)
            ironCueRendered = {
              tick:f.tick,timeMs:sceneMs,
              vein: a.id,
              victim: p.ironVictim,
              serial: p.ironShotSerial,
              mat: 1,
              x: gx,
              y: gy,
            };
        }
        if (opacity < 0.85) ring(x, y, r, [0.66, 0.84, 0.79], (1 - opacity) * 0.9);
        if (working || strike) {
          ring(x, y, r * 1.08, col, working ? 0.62 : 0.44 * Math.max(0, 1 - age / 7));
          const bw = r * 0.9,
            lx = x - bw * 0.5,
            ly = y + r * 0.49;
          stroke(lx, ly, lx + bw, ly, 2 * zoom, [0.045, 0.075, 0.058, 0.85]);
          if (fraction > 0) stroke(lx, ly, lx + bw * fraction, ly, 1.05 * zoom, [...col, 0.94]);
        }
        if (!eligible && p.life && (a.x - p.x) ** 2 + (a.y - p.y) ** 2 < (a.size + 110) ** 2) {
          const q = Math.max(1, zoom),
            cy = tall ? y - physicalHeight * zoom - 9 * q : y - r * 1.48;
          ell(x, cy, 7 * q, 7 * q, [0.045, 0.06, 0.052, 0.88]);
          const c = [0.98, 0.9, 0.72, 0.95];
          stroke(x - 2 * q, cy, x - 2 * q, cy - 3 * q, 0.65 * q, c);
          stroke(x - 2 * q, cy - 3 * q, x + 2 * q, cy - 3 * q, 0.65 * q, c);
          stroke(x + 2 * q, cy - 3 * q, x + 2 * q, cy, 0.65 * q, c);
          poly(
            [
              [x - 3.3 * q, cy - q],
              [x + 3.3 * q, cy - q],
              [x + 3.3 * q, cy + 3 * q],
              [x - 3.3 * q, cy + 3 * q],
            ],
            c,
          );
        }
        return;
      }
      if (kind === 0) {
        const k = a.r * zoom,
          key = barrierKey(a),
          opacity = barrierFades.get(key) ?? 1;
        if(a.kind)ell(x + 3 * zoom, y + 4 * zoom, k, k * 0.6, rgb(0.03, 0.044, 0.043, 0.61));
        else draw("barrier-contact-shadow",x+3*zoom,y+4*zoom,k*2.08,k*1.24);
        // Fade the opaque upper sprite mass only when the actual composite
        // occludes a living player part; preserve opaque base/shadow.
        for (const sp of barrierLayouts.get(key) ?? barrierSprites(a))
          drawTallRelief(sp.name, x + sp.x * k, y + sp.y * k, sp.w * k, sp.h * k, opacity);
        if (a.kind)
          poly(
            [
              [x - 0.31 * k, y - 0.38 * k],
              [x - 0.04 * k, y - 0.26 * k],
              [x - 0.09 * k, y - 0.12 * k],
              [x + 0.18 * k, y - 0.01 * k],
              [x - 0.01 * k, y - 0.16 * k],
              [x + 0.02 * k, y - 0.28 * k],
            ],
            rgb(0.84, 0.52, 0.19, 0.64 * opacity),
          );
        if (opacity < 0.85) ring(x, y, k, [0.66, 0.84, 0.79], (1 - opacity) * 0.9);
        return;
      }
      if (kind === 1) {
        const z = a.z * zoom;
        let sz =
          (a.spent && a.spentSize > 0
            ? a.spentSize
            : a.shot
              ? 10
              : a.shedSize > 0
                ? a.shedSize
                : a.special
                  ? 18
                  : 11 + 2 * (a.id % 3)) * zoom;
        const gy = S(a.x, a.y, floorAt(a.x, a.y, a.z))[1];
        ell(x, gy, sz * 0.49, sz * 0.18, rgb(0.025, 0.038, 0.033, 0.31));
        if (a.spent) {
          const j = (a.spentSlot ?? -1) % 14,
            part =
              j < 0
                ? null
                : a.spentForm === 3
                  ? a.spentSlot < 2
                    ? "shoulder"
                    : "chest"
                  : a.spentForm === 1 || a.spentForm === 2
                    ? a.spentLimb >= 0
                      ? "boot"
                      : a.spentSlot % 3 === 0
                        ? "shoulder"
                        : "chest"
                    : j < 2
                      ? "boot"
                      : j === 4 || j === 5
                        ? "shoulder"
                        : j === 6 || j === 7 || j >= 12
                          ? "arm"
                          : "chest";
          const bulk=bulkBipedKey(a.spentForm,a,a.spentRegion);
          const material =
              bulk??(a.spentRegion >= 0
                ? "anatomy-" + MAT[a.k] + "-" + a.spentRegion
                : part
                  ? "body-" + MAT[a.k] + "-" + part
                  : "material-" + MAT[a.k]),
            q = sacrificeVfx.spent(a),age=q?sceneMs-q.at:Infinity;
          ctx.save();
          ctx.translate(x, y - z);
          if(bulk)ctx.scale(1,projectedSphereAspect(PY));
          if (j % 2 === 0) ctx.scale(-1, 1);
          const dims = a.spentRegion >= 0 ? regionAspect[a.spentRegion] || [1, 0.93] : [1, 0.93];
          drawWet("spent-" + material, 0, 0, sz * dims[0], sz * dims[1],wetAlpha(a.x,a.y,a.z,sz/zoom*.5));
          if (age < 95) drawWet(material, 0, 0, sz * dims[0], sz * dims[1],wetAlpha(a.x,a.y,a.z,sz/zoom*.5),Math.max(0, 1 - age / 95));
          ctx.restore();
          spentFx(q,a,sceneMs,S,zoom,{poly,stroke,ell,vis});
          return;
        }
        if (a.special) {
          relic(x, y - z, 25 * zoom,a);
          return;
        }
        if(a.shot)sz*=a.k===1?1.52:a.k===2?1.12:1;
        const minedBirth=miningVfx.fragment(a);
        if(minedBirth)paintMinedFragment(minedBirth,a,sceneMs,S,zoom,{poly,stroke,ell,vis});
        rockMotionFx(combatVfx,a,sceneMs,S,zoom,{poly,stroke,ell,vis});
        const raised =
          unlockMap.get(a.k) && !a.shot && (a.x - revealActor.x) ** 2 + (a.y - revealActor.y) ** 2 < 110 ** 2;
        if (raised) {
          ring(x, y, sz * 0.68, pigment[a.k], 0.52 * (1 - (phaseAge(unlockMap.get(a.k))) / 95));
        }
        let fractureTexture=null,fractureExtent=null,fractureAlpha=0;
        if (a.shedSize > 0 && a.shedRegion >= 0 && !a.shot) {
          const dims = regionAspect[a.shedRegion] || [1, 0.93],texture="anatomy-" + MAT[a.k] + "-" + a.shedRegion,wet=wetAlpha(a.x,a.y,a.z,sz/zoom*.5);
          drawWet(texture, x, y - z, sz * dims[0], sz * dims[1],wet);
          fractureTexture=texture;fractureExtent=[sz*dims[0],sz*dims[1]];fractureAlpha=wet;
        } else {
          const old=combatVfx.getDetach(a),age=old?sceneMs-old.at:Infinity,
            alpha=old?.region>=0&&age>=0&&age<135?1-age/135:0,
            wet=wetAlpha(a.x,a.y,a.z,sz/zoom*.5);
          if(alpha>0){const dims=regionAspect[old.region]||[1,.93],bulk=bulkBipedKey(f.actors[old.owner]?.form,a,old.region),texture=bulk??("anatomy-"+MAT[a.k]+"-"+old.region),width=sz*dims[0],height=sz*dims[1]*(bulk?projectedSphereAspect(PY):1);drawWet(texture,x,y-z,width,height,wet,alpha);if(alpha>=.5){fractureTexture=texture;fractureExtent=[width,height];fractureAlpha=wet*alpha;}}
          if(alpha<1){const texture="material-"+MAT[a.k],width=sz*(a.k===1?1.36:1),height=sz*(a.k===1?1.06:.9);drawWet(texture,x,y-z,width,height,wet,1-alpha);if(alpha<.5){fractureTexture=texture;fractureExtent=[width,height];fractureAlpha=wet*(1-alpha);}}
        }
        claimLocalFx(combatVfx,a,sceneMs,S,sz,zoom,{poly,vis});
        if(minedBirth)paintMinedFragment(minedBirth,a,sceneMs,S,zoom,{poly,stroke,ell,vis},true);
        if(fractureTexture)looseBodyCue(combatVfx,a,sceneMs,S,fractureExtent,seatFacets.get(fractureTexture),fractureAlpha,{poly,vis});
        return;
      }
        });
        continue;
      }
      const physicalVisualScale=visualArtScale(a);
      const c =
          a.id === 0
            ? [1, 0.56, 0.13]
            : a.id === 1
              ? [0.7, 0.14, 0.83]
              : a.rank >= 65
                ? [0.89, 0.21, 0.14]
                : [0.32, 0.45, 0.53],
        s = physicalVisualScale * zoom,
        arr = pieces[a.id],partTopology=topology.parts[a.id];
      emit(a.y,()=>{
      coreLandFx(sacrificeVfx.land(a),sceneMs,S,zoom,{poly,stroke,ell,vis});
      if (!a.air && !a.rollAngle && a.n >= 1) {
        for (const r of pieces[a.id]) {
          if (r.special || (a.form === 3 ? r.segment < 0 : a.form === 1 || a.form === 2 ? r.limb < 0 : r.slot > 1))
            continue;
          if(contactShadowIds.has(r.id))continue;
          const [sx, sy] = S(r.x, r.y),
            grip = supportPressure(a, r, contactCues.get(a.id)),
            size = pieceSpan(a, r),
            alt = Math.max(0, r.z - 6.5 * physicalVisualScale),
            strength = a.form === 1 || a.form === 2 ? (r.planted ? 0.48 : 0.18) : 0.3;
          ell(sx, sy, size * 0.45, size * 0.2, [0.035, 0.05, 0.035, (strength + grip * 0.22) / (1 + alt * 0.12)]);
        }
      }
      if (a.id === 0 && f.phase === 1) {
        const rr = (a.form === 3 ? 18 : Math.max(12, 9 + Math.sqrt(a.mass) * 3.4)) * zoom;
        ring(x, S(a.x, a.y, a.groundZ || 0)[1], rr, [0.93, 0.82, 0.41], 0.62);
      }
      if (a.id === 0 && a.aim >= 0 && a.life && f.phase === 1) {
        const b = f.actors[a.aim];
        if (b?.life) {
          const [bx, by] = S(b.x, b.y);
          const r = Math.max(18, Math.sqrt(b.mass) * 4) * zoom;
          ring(bx, by, r, [1, 0.78, 0.22], a.wind ? 0.95 : 0.5);
        }
      }
      
      if (a.form && a.evade > 0) {
        const dx = a.evadeX ?? a.fx,
          dy = a.evadeY ?? a.fy,
          vel = Math.hypot(a.vx, a.vy),
          speed = clamp(vel / 120, 0, 1);
        if (speed > 0.08)
          for (let j = 1; j <= 3; j++) {
            const d = j * 5 * zoom * speed,
              side = (j % 2 ? 1 : -1) * 4 * zoom;
            ell(x - dx * d - dy * side, y - (dy * d - dx * side) * PY, (4 + j) * zoom, (1.6 + j * 0.4) * zoom, [
              0.55,
              0.45,
              0.3,
              0.18 * (1 - j * 0.18) * speed,
            ]);
          }
      }
      if (a.roll) {
        const r = 13 + Math.sqrt(a.mass) * 3.4;
        for (let i = 1; i <= 4; i++) {
          const d = i * 7 * zoom;
          ell(
            x - (a.rollFX ?? a.fx) * d,
            y - (a.rollFY ?? a.fy) * d * PY,
            Math.max(2, r * zoom * (1 - i * 0.14)),
            Math.max(1, r * zoom * 0.18 * (1 - i * 0.13)),
            rgb(0.65, 0.54, 0.31, 0.12 * (1 - i * 0.13)),
          );
        }
      }
      if (a.air && a.n === 0) {
        let trail = coreTrails.get(a.id);
        if (!trail) {
          trail = [];
          coreTrails.set(a.id, trail);
        }
        const point = {
          x: a.coreX ?? a.x,
          y: a.coreY ?? a.y,
          z: a.hz,
          tick:f.tick,timeMs:sceneMs,
        };
        if (!trail.length || trail.at(-1).tick !== point.tick) trail.push(point);
        else trail[trail.length - 1] = point;
        while (trail.length > 1 && sceneMs-trail[0].timeMs>authoredMs(7)) trail.shift();
        const col = a.id === 0 ? [1, 0.76, 0.3] : [0.83, 0.44, 0.95],
          size = (a.coreScale ?? 1) * zoom;
        const taper = (p, q, wa, wb, c) => {
          const [ax, ay] = S(p.x, p.y, p.z),
            [bx, by] = S(q.x, q.y, q.z),
            dx = bx - ax,
            dy = by - ay,
            len = Math.hypot(dx, dy) || 1,
            nx = -dy / len,
            ny = dx / len;
          poly(
            [
              [ax + nx * wa, ay + ny * wa],
              [bx + nx * wb, by + ny * wb],
              [bx - nx * wb, by - ny * wb],
              [ax - nx * wa, ay - ny * wa],
            ],
            c,
          );
        };
        for (let j = 1; j < trail.length; j++) {
          const u = (j - 1) / (trail.length - 1),
            v = j / (trail.length - 1);
          taper(trail[j - 1], trail[j], u * 4.5 * size, v * 4.5 * size, [.09,.07,.045,.18+.47*v]);
          taper(trail[j - 1], trail[j], u * 3.2 * size, v * 3.2 * size, [...col, .13 + .68 * v]);
          taper(trail[j - 1], trail[j], u * 1.25 * size, v * 1.25 * size, [1, .96, .77, .16 + .76 * v]);
        }
      } else coreTrails.delete(a.id);
      },"ground");
      const [hx, hy] = S(a.coreX ?? a.x, a.coreY ?? a.y, a.hz);
      if (arr.length) {
        const hpt=[hx,hy,depthPoint(a.coreY??a.y,a.hz)],
          P=(x,y,z)=>{const p=S(x,y,z);return [p[0],p[1],depthPoint(y,z)];},
          midpointDepth=(u,v)=>(u[2]+v[2])*.5;
        const bySlot = {get:partTopology.slot};
        const anchor = (aId, bId) => {
          const parts = [bySlot.get(aId), bySlot.get(bId)].filter(Boolean);
          if (!parts.length) return hpt;
          const pts = parts.map((r) => P(r.x, r.y, r.z));
          return [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length,pts.reduce((n,p)=>n+p[2],0)/pts.length];
        };
        const byRegion = partTopology.region,
          center = (rs) =>
            rs.length
              ? rs.reduce(
                  (acc, r) => {
                    const p = P(r.x, r.y, r.z);
                    acc[0] += p[0] / rs.length;
                    acc[1] += p[1] / rs.length;
                    acc[2] += p[2] / rs.length;
                    return acc;
                  },
                  [0, 0, 0],
                )
              : null;
        const hipCenter = center(byRegion(1)),topCenter=center(byRegion(2));
        const hip = hipCenter || anchor(2, 3),
          top = topCenter || anchor(8, 9);
        const beam = (u, v, half, col) => emit(midpointDepth(u,v),()=>{
          let dx = v[0] - u[0],
            dy = v[1] - u[1],
            m = Math.hypot(dx, dy) || 1,
            nx = (-dy / m) * half,
            ny = (dx / m) * half;
          poly(
            [
              [u[0] + nx, u[1] + ny],
              [v[0] + nx * 0.65, v[1] + ny * 0.65],
              [v[0] - nx * 0.65, v[1] - ny * 0.65],
              [u[0] - nx, u[1] - ny],
            ],
            col,
          );
        },"joint");
        // Rock-joint facets carry the attached stone's mineral hue. They are continuous
        // between actual rig joint points, not extra floating stones or debug lines.
        const jointHull = (u, v, wide, narrow, k) => emit(midpointDepth(u,v),()=>{
          const dx = v[0] - u[0],
            dy = v[1] - u[1],
            d = Math.hypot(dx, dy);
          if (d < 0.5) return;
          if(jointHullOutside(u,v,wide,narrow,trans,canvas.width,canvas.height))return;
          const nx = -dy / d,
            ny = dx / d,
            pt = (t, w) => [u[0] + dx * t + nx * w, u[1] + dy * t + ny * w],
            tones = [
              [
                [0.062, 0.048, 0.039],
                [0.132, 0.105, 0.082],
                [0.235, 0.194, 0.153],
              ],
              [
                [0.023, 0.036, 0.05],
                [0.047, 0.085, 0.122],
                [0.108, 0.166, 0.215],
              ],
              [
                [0.036, 0.023, 0.063],
                [0.095, 0.058, 0.146],
                [0.174, 0.117, 0.245],
              ],
              [
                [0.042, 0.022, 0.016],
                [0.11, 0.052, 0.03],
                [0.215, 0.087, 0.034],
              ],
              [
                [0.06, 0.045, 0.022],
                [0.145, 0.104, 0.05],
                [0.22, 0.171, 0.089],
              ],
            ][k] || [
              [0.02, 0.04, 0.03],
              [0.05, 0.1, 0.08],
              [0.11, 0.2, 0.15],
            ];
          const [dark, mid, light] = tones;
          poly(
            [
              pt(0, -wide * 0.68),
              pt(0.22, -wide),
              pt(0.75, -narrow * 1.1),
              pt(1, -narrow * 0.65),
              pt(1, narrow * 0.66),
              pt(0.78, narrow),
              pt(0.2, wide * 0.82),
              pt(0, wide * 0.65),
            ],
            [...dark, 1],
          );
          poly(
            [
              pt(0.04, -wide * 0.5),
              pt(0.22, -wide * 0.8),
              pt(0.75, -narrow * 0.85),
              pt(0.96, -narrow * 0.48),
              pt(0.88, narrow * 0.2),
              pt(0.34, wide * 0.3),
              pt(0.1, wide * 0.2),
            ],
            [...mid, 1],
          );
          poly(
            [
              pt(0.07, -wide * 0.48),
              pt(0.22, -wide * 0.78),
              pt(0.62, -narrow * 0.64),
              pt(0.77, -narrow * 0.46),
              pt(0.4, -wide * 0.04),
              pt(0.15, wide * 0.1),
            ],
            [...light, 1],
          );
        },"joint");
        if (!a.form && a.n >= 4) {
          beam(hip, top, 7 * s, rgb(0.09, 0.105, 0.085));
          beam(top, hpt, 3.6 * s, rgb(0.24, 0.22, 0.14));
        }
        if (a.form === 1 || a.form === 2) {
          // Connect the exact physics-driven foot stone and authoritative hip/knee.
          // No painted duplicate limbs: lost stones remove their limb entirely.
          for (const r of arr) {
            if (
              r.special ||
              r.limb < 0 ||
              r.jointValid === false ||
              !Number.isFinite(r.kneeX) ||
              !Number.isFinite(r.hipX)
            )
              continue;
            const u = P(r.hipX, r.hipY, r.hipZ),
              v = P(r.kneeX, r.kneeY, r.kneeZ),
              q = P(r.x, r.y, r.z),
              // Existing actual physical link radius (2*committed scale),
              // actual paid mineral armour has its own real collider/centre.
              thick = 2*s;
            jointHull(u, v, thick, thick, r.k);
            jointHull(v, q, thick, thick, r.k);
            // Rounded angular mineral joint joining the same two bone surfaces.
            // It is not a separate rock or collision part. The actual knee is its center.
            if (Math.hypot(v[0] - u[0], v[1] - u[1]) + Math.hypot(q[0] - v[0], q[1] - v[1]) > thick) {
              emit(v[2],()=>{
              const c = pigment[r.k],
                j = thick * 0.75,
                cx = v[0],
                cy = v[1];
              poly(
                [
                  [cx - j, cy - j * 0.25],
                  [cx - j * 0.55, cy - j * 0.85],
                  [cx + j * 0.5, cy - j * 0.9],
                  [cx + j, cy - j * 0.2],
                  [cx + j * 0.48, cy + j * 0.75],
                  [cx - j * 0.55, cy + j * 0.7],
                ],
                [c[0] * 0.1, c[1] * 0.1, c[2] * 0.1, 1],
              );
              poly(
                [
                  [cx - j * 0.78, cy - j * 0.22],
                  [cx - j * 0.4, cy - j * 0.65],
                  [cx + j * 0.5, cy - j * 0.65],
                  [cx + j * 0.68, cy - j * 0.2],
                  [cx, cy + j * 0.08],
                ],
                [c[0] * 0.25, c[1] * 0.25, c[2] * 0.25, 1],
              );
              },"joint");
            }
          }
          for (const r of arr) {
            if (r.special || r.limb >= 0) continue;
            const parent = bySlot.get(r.parent);
            if ((r.region === 6 || r.region === 7) && parent?.limb >= 0) continue;
            const q = P(r.x, r.y, r.z),
              anchorPt = parent
                ? P(parent.x, parent.y, parent.z)
                : (r.region === 1 || r.region === 10 ? hipCenter : topCenter) || hpt;
            jointHull(anchorPt, q, Math.max(2.3, pieceSpan(a, r) * 0.23), Math.max(1.9, pieceSpan(a, r) * 0.17), r.k);
          }
        } else if (a.form === 3) {
          for(const r of arr)if(r.segment===-2&&r.parent>=0&&!r.special){const parent=bySlot.get(r.parent);if(parent&&parent!==r){const q=P(r.x,r.y,r.z),from=P(parent.x,parent.y,parent.z),size=pieceSpan(a,r);jointHull(from,q,size*.28,size*.25,r.k);}}
          const chain = partTopology.chain;
          let prev = hpt,
            segment = -1;
          for (const r of chain) {
            const q = P(r.x, r.y, r.z),
              actualParent = bySlot.get(r.parent),
              from =
                actualParent && actualParent !== r
                  ? P(actualParent.x, actualParent.y, actualParent.z)
                  : r.segment === 0
                    ? hpt
                    : prev,
              size = pieceSpan(a, r);
            jointHull(from, q, size * 0.28, size * 0.25, r.k);
            if (r.segment !== segment) {
              segment = r.segment;
              prev = q;
            }
          }
        } else {
          const joints = new Map();
          for (const r of arr) {
            if (
              r.special ||
              r.limb < 0 ||
              r.jointValid === false ||
              !Number.isFinite(r.hipX) ||
              !Number.isFinite(r.kneeX) ||
              Math.hypot(r.hipX - r.x, r.hipY - r.y, r.hipZ - r.z) < 1
            )
              continue;
            const u = P(r.hipX, r.hipY, r.hipZ),
              v = P(r.kneeX, r.kneeY, r.kneeZ),
              q = P(r.x, r.y, r.z);
            joints.set(r.limb, v);
            jointHull(u, v, 2.95 * s, 2.45 * s, r.k);
            jointHull(v, q, 2.55 * s, 2.0 * s, r.k);
          }
          const anatomical = partTopology.anatomical,
            parents = [10, 11, -1, -1, 8, 9, 4, 5, -2, -2, 2, 3, 6, 7];
          for (const r of arr) {
            if (anatomical) {
              if (r.special || r.region === 0) continue;
              const to = P(r.x, r.y, r.z),
                p = bySlot.get(r.parent),
                fallback = r.region === 6 || r.region === 7 ? hip : r.region === 9 || r.region === 8 ? hpt : top,
                from = p ? P(p.x, p.y, p.z) : fallback;
              if (p === r) continue;
              jointHull(from, to, Math.max(1.8, pieceSpan(a, r) * 0.21), Math.max(1.4, pieceSpan(a, r) * 0.15), r.k);
              continue;
            }
            if (r.slot >= 14) continue;
            if (joints.has(r.slot) && r.slot < 2) continue;
            if ((r.slot === 10 || r.slot === 11) && joints.has(r.slot - 10)) {
              const v = joints.get(r.slot - 10);
              beam(v, P(r.x, r.y, r.z), 1.8 * s, [0.1, 0.13, 0.11, 1]);
              continue;
            }
            const idx = parents[r.slot],
              parent = bySlot.get(idx),
              from = parent ? P(parent.x, parent.y, parent.z) : idx === -2 ? top : hip,
              to = P(r.x, r.y, r.z);
            beam(from, to, (r.slot < 4 ? 2.8 : 2.1) * s, rgb(0.095, 0.114, 0.102));
            beam(from, to, 0.69 * s, rgb(0.26, 0.29, 0.22));
          }
        }
      }
      // Actual automatic extraction is remote mineral effort, not a
      // non-existent physical arm reaching to the vein. Rotation only:
      // every real spherical mineral center, support and link stays true.
      const minePose=miningMotion(a,f,events,sceneMs);
      const lastSegment=a.form===3?partTopology.lastSegment:-1;
      const depths = arr.map((r) => ({ r, depth: depthPoint(r.y,r.z) }));
      depths.push({ r: null, depth: depthPoint(a.coreY??a.y,a.hz) });
      depths.sort((u, v) => u.depth - v.depth);
      for (const { r } of depths) {
        emit(r?depthPoint(r.y,r.z):depthPoint(a.coreY??a.y,a.hz),()=>{
        if (!r) {
          heart(a, hx, hy, (a.n ? 20 : 21) * zoom,minePose);
          coreLaunchFx(sacrificeVfx.leap(a),a,sceneMs,S,zoom,{poly,stroke,vis});
          return;
        }
        const [px, py] = S(r.x, r.y, r.z);
        const j = r.slot % 14,
          part = formPart(a, r),
          sz = pieceSpan(a, r),face=naturalFaceChoice(a,r,sculptedMain.get(a.id)),
          bulk=bulkBipedKey(a.form,r);
        if (r.special) {
          relic(px,py,(r.pieceSize>0?r.pieceSize:relicSize(a.n))*zoom,r,a);
          return;
        }
        const miningParent=a.form===3&&r.segment<0?partTopology.parent(r.parent):null,
          oreTorque=miningRockAngle(a,r,minePose,miningParent);
        ctx.save();
        ctx.translate(px, py);
        if(bulk)ctx.scale(1,projectedSphereAspect(PY));
        if (a.form === 3 && r.segment >= 0) {
          const parent = partTopology.parent(r.parent),
            [bx, by] = parent ? S(parent.x, parent.y, parent.z) : [hx, hy];
          ctx.rotate(Math.atan2(by - py, bx - px) * 0.4);
        }
        if (r.region >= 0 && [4, 5, 6, 7, 8].includes(r.region) && !a.rollAngle) {
          const parent = partTopology.parent(r.parent);
          if (parent) {
            const [bx, by] = S(parent.x, parent.y, parent.z);
            ctx.rotate(Math.atan2(px - bx, by - py) * 0.77);
          }
        }
        if (oreTorque) ctx.rotate(oreTorque);
        const cue = contactCues.get(a.id);
        if (
          cue?.active &&
          !a.wind &&
          !a.mineWind &&
          !r.planted &&
          [2, 3, 8, 9, 10, 11, 12].includes(r.region) &&
          !a.rollAngle
        ) {
          const tension = -cue.nx * cue.amount * 0.12;
          ctx.rotate(tension);
        }
        if (a.rollAngle) ctx.rotate(projectedRoll(a));
        const lower = r.region >= 0 ? [0, 1, 6, 7].includes(r.region) : [0, 1, 2, 3, 10, 11].includes(j),
          faceY = lower ? (a.bodyY ?? a.fy) : (a.faceY ?? a.fy);
        if(face){if(face.flip)ctx.scale(-1,1);}
        else if (a.form === 1 || a.form === 2) {
          if (r.limb >= 0 && r.limb % 2 === 0) ctx.scale(-1, 1);
        } else if (!a.form && (j % 2 === 0) !== faceY < 0) ctx.scale(-1, 1);
        ctx.whiteFlash = combatVfx.flash(a,r,sceneMs);
        const dims = r.region >= 0 ? regionAspect[r.region] || [1, 0.93] : [1, 0.93],
          texture = face?.key??bulk??(r.region >= 0 ? naturalRockKey(r.k,naturalRockRole(r.k,r.region,a.form,r.segment,lastSegment)) : "body-" + MAT[r.k] + "-" + part);
        drawWet(texture, 0, 0, sz * dims[0], sz * dims[1],wetAlpha(r.x,r.y,r.z,sz/zoom*.5));
        ctx.whiteFlash = false;
        // A single sculpted ordinary HEAD carries the whole face: never
        // duplicate eyes on a second actual plate. If the elected real
        // head is another mineral, retain that material's true cut + slit.
        const main=sculptedMain.get(a.id);
        if(!face&&main?.k!==0&&r.id===main?.id)
          paintOwnedHeadEye(headHosts.get(a.id)?.visible.get(r.id),a,sz*dims[0],sz*dims[1],wetAlpha(r.x,r.y,r.z,sz/zoom*.5),poly);
        const rebuiltSeat=sacrificeVfx.seatForRock(r);
        if(rebuiltSeat)rebuildMaterialFx(rebuiltSeat,r,sceneMs,sz,dims,seatFacets.get(texture),{poly,stroke,ell});
        else {const paidSeat=combatVfx.seatForRock(r);if(paidSeat)attachCue(paidSeat.event,r,sceneMs,()=>[0,0],zoom,{poly,vis:()=>true},combatVfx,seatFacets.get(texture),[sz*dims[0],sz*dims[1]]);}
        ctx.restore();
        });
      }
      if(a.wind>0){const rock=f.rocks[a.throwId];emit(rock?depthPoint(rock.y,rock.z):depthPoint(a.coreY??a.y,a.hz),()=>windCue(a,rock,f.actors[a.target],S,zoom,{stroke,poly,vis}));}
      emit(depthPoint(a.coreY??a.y,a.hz),()=>{
      if (f.phase === 1 && a.id === 0 && a.repairBlocked) {
        const d = 13 * zoom;
        stroke(hx - d * 0.4, hy + d * 0.77, hx + d * 0.4, hy + d * 0.77, 1.4 * zoom, [0.92, 0.47, 0.22, 0.86]);
        const rf = Math.max(0, Math.min(1, a.repair || 0));
        if (rf > 0)
          stroke(
            hx - d * 0.4,
            hy + d * 0.77,
            hx - d * 0.4 + d * 0.8 * rf,
            hy + d * 0.77,
            1.4 * zoom,
            [0.34, 0.91, 0.83, 0.93],
          );
      }
      if (a.id === 1 && f.rocks[0].owner === 1) {
        const [xx, yy] = S(a.x, a.y, a.hz + 23 * scale(a.n));
        sign(xx, yy, 4.5 * zoom);
      }
      });
      if(!crowded)flushCrowd();
    }
    flushCrowd();
    const wakes=waterMotion.update(wetSite,f.waterSurface,f,pieces);
    if(wakes.length)paintWaterMotion(wakes,sceneMs,S,zoom,stroke,ell);
    if(Number.isFinite(f.waterSurface))paintFloatingContacts(floatingSurfaceContacts(wetSite,f.waterSurface,stones,p),sceneMs,S,zoom,stroke);
    // Paint the seal after the actor layer: the player can stand on this exact rock.
    if (lock) {
      const [rx, ry] = S(lock.x, lock.y, lock.z),
        q = Math.max(1, zoom),
        dx = rx < S(p.x, p.y)[0] ? -1 : 1,
        x = rx + dx * 16 * q,
        y = ry - 12 * q,
        c = [0.95, 0.9, 0.73, 1];
      ring(rx, ry, 8 * q, pigment[lock.k], 0.75);
      stroke(rx + dx * 3 * q, ry - 3 * q, x - dx * 4 * q, y + 2 * q, 0.7 * q, [0.9, 0.83, 0.62, 0.78]);
      ell(x, y, 7.1 * q, 7.1 * q, [0.045, 0.06, 0.052, 0.92]);
      stroke(x - 2 * q, y, x - 2 * q, y - 3.2 * q, 0.7 * q, c);
      stroke(x - 2 * q, y - 3.2 * q, x + 2 * q, y - 3.2 * q, 0.7 * q, c);
      stroke(x + 2 * q, y - 3.2 * q, x + 2 * q, y, 0.7 * q, c);
      poly(
        [
          [x - 3.3 * q, y - q],
          [x + 3.3 * q, y - q],
          [x + 3.3 * q, y + 3.3 * q],
          [x - 3.3 * q, y + 3.3 * q],
        ],
        c,
      );
    }
    // In the prequel there is no HUD. Show the very same mineral that the rival
    // actually unlocked beside its living core, then let the real first pickup
    // confirm it. Badge does not change world state or create a mineral.
    if (f.phase === 0 && unlocked) {
      const a = f.actors[unlocked.who],
        age = phaseAge(unlocked),
        attached = events.find(
          (e) =>
            e.type === "attach" &&
            e.who === a.id &&
            e.mat === unlocked.what &&
            e.tick >= unlocked.tick &&
            tickTime(e.tick)<=sceneMs &&
            !f.rocks[e.what]?.special,
        );
      const since = attached ? phaseAge(attached) : 0,
        opacity = clamp(Math.min(age / 4, attached ? (20 - since) / 8 : 1), 0, 1);
      if (opacity > 0 && a.life) {
        const [hx, hy] = S(a.coreX ?? a.x, a.coreY ?? a.y, a.hz),
          q = Math.max(0.8, Math.min(1.2, zoom)),
          x = clamp(hx + 26 * q, 20, w - 20),
          y = hy - 28 * q - 4 * Math.sin(Math.min(age, 15) * 0.21),
          col = pigment[unlocked.what];
        ell(x, y, 15 * q, 15 * q, [0.035, 0.06, 0.05, 0.79 * opacity]);
        ring(x, y, 15 * q, col, 0.8 * opacity);
        draw("material-" + MAT[unlocked.what], x, y, 22 * q, 22 * q, opacity);
        const lx = x + 11 * q,
          ly = y + 9 * q;
        if (!attached) {
          const c = [1, 0.89, 0.61, 0.96 * opacity];
          stroke(lx - 3 * q, ly, lx - 3 * q, ly - 4 * q, 0.65 * q, c);
          stroke(lx - 3 * q, ly - 4 * q, lx + 2 * q, ly - 4 * q, 0.65 * q, c);
          stroke(lx + 2 * q, ly - 4 * q, lx + 3 * q, ly - 7 * q, 0.65 * q, c);
          poly(
            [
              [lx - 4 * q, ly - q],
              [lx + 3 * q, ly - q],
              [lx + 3 * q, ly + 4 * q],
              [lx - 4 * q, ly + 4 * q],
            ],
            c,
          );
        } else {
          const c = [0.65, 0.98, 0.75, 0.96 * opacity];
          stroke(lx - 3 * q, ly, lx - q, ly + 2 * q, 0.85 * q, c);
          stroke(lx - q, ly + 2 * q, lx + 4 * q, ly - 4 * q, 0.85 * q, c);
        }
      }
    }
    // Mobile aspect ratio never changes simulation range. Show an edge cue only for the actual authoritative target outside the visible area.
    if (f.phase === 1 && p.life && p.aim >= 0) {
      const enemy = f.actors[p.aim];
      if (enemy?.life) {
        const [ex, ey] = S(enemy.coreX ?? enemy.x, enemy.coreY ?? enemy.y, enemy.hz);
        const pad = 30,
          top = 64,
          bottom = h - (mobile ? 142 : 36);
        if (ex < pad || ex > w - pad || ey < top || ey > bottom) {
          const [px, py] = S(p.coreX ?? p.x, p.coreY ?? p.y, p.hz),
            dx = ex - px,
            dy = ey - py;
          const t = Math.min(
            dx > 0 ? (w - pad - px) / dx : dx < 0 ? (pad - px) / dx : Infinity,
            dy > 0 ? (bottom - py) / dy : dy < 0 ? (top - py) / dy : Infinity,
          );
          const cx = clamp(px + dx * t, pad, w - pad),
            cy = clamp(py + dy * t, top, bottom),
            m = Math.hypot(dx, dy) || 1,
            ux = dx / m,
            uy = dy / m;
          ell(cx, cy, 12, 12, rgb(0.035, 0.055, 0.048, 0.78));
          poly(
            [
              [cx + ux * 8, cy + uy * 8],
              [cx - ux * 4 - uy * 5, cy - uy * 4 + ux * 5],
              [cx - ux * 4 + uy * 5, cy - uy * 4 - ux * 5],
            ],
            rgb(1, 0.76, 0.23, 0.95),
          );
        }
      }
    }
    const rebuild =
      recoveryTarget &&
      f.rocks.find(
        (r) =>
          r.id === recoveryTarget.id &&
          r.serial === recoveryTarget.serial &&
          r.generation === recoveryTarget.generation &&
          isRecoveryEligible(p, r),
      );
    let recoveryCueRendered = null;
    if (rebuild) {
      const [rx, ry] = S(rebuild.x, rebuild.y, rebuild.z),
        [px, py] = S(p.coreX ?? p.x, p.coreY ?? p.y, p.hz ?? p.z ?? 0),
        col = [0.96, 0.79, 0.35, 0.85],
        pad = 26,
        top = mobile ? 125 : 100,
        bottom = h - (mobile ? 155 : 34);
      recoveryCueRendered = {
        id: rebuild.id,
        serial: rebuild.serial,
        generation: rebuild.generation,
        x: rebuild.x,
        y: rebuild.y,
        z: rebuild.z,
        screenX: rx,
        screenY: ry,
      };
      if (rx > pad && rx < w - pad && ry > top && ry < bottom) {
        const r = Math.max(mobile ? 13 : 10, 13 * zoom);
        poly(
          [
            [rx, ry - r - 5],
            [rx + 4 * zoom, ry - r - 10],
            [rx, ry - r - 15],
            [rx - 4 * zoom, ry - r - 10],
          ],
          col,
        );
        ring(rx, ry, r, col.slice(0, 3), 0.85);
        ring(rx, ry, r + 4, col.slice(0, 3), 0.28);
      } else if (bottom > top + 20) {
        const dx = rx - px,
          dy = ry - py,
          len = Math.hypot(dx, dy) || 1,
          ux = dx / len,
          uy = dy / len;
        const t = Math.min(
          dx > 0 ? (w - pad - px) / dx : dx < 0 ? (pad - px) / dx : Infinity,
          dy > 0 ? (bottom - py) / dy : dy < 0 ? (top - py) / dy : Infinity,
        );
        const x = clamp(px + dx * t, pad, w - pad),
          y = clamp(py + dy * t, top, bottom);
        ell(x, y, 11, 11, [0.04, 0.06, 0.04, 0.78]);
        poly(
          [
            [x + ux * 12, y + uy * 12],
            [x - ux * 5 - uy * 6, y - uy * 5 + ux * 6],
            [x - ux * 5 + uy * 6, y - uy * 5 - ux * 6],
          ],
          col,
        );
        ell(x, y, 3, 3, [...col.slice(0, 3), 0.94]);
      }
    }
    // Threat affordance: a small directional warning from each real attacker winding on the player.
    // It announces an intent, not a guaranteed hit or a synthetic damage zone.
    if (f.phase === 1 && p.life) {
      const [px, py] = S(p.x, p.y, 0);
      for(const a of f.actors){
        if(!a.life||a.id===p.id||a.target!==p.id||a.wind<=0)continue;
        const held=f.rocks[a.throwId];
        if(!held||held.owner!==a.id||held.spent)continue;
        // The on-screen winding source is drawn once, at its ordinary owned
        // stone depth. Only an actual committed endpoint gets an open marker.
        const [sx,sy]=S(held.x,held.y,held.z);
        if(a.attackCommitted){
          const [tx,ty]=S(a.attackCommitX,a.attackCommitY,a.attackCommitZ);
          if(vis(tx,ty))threatMark(tx,ty,zoom,true,{stroke,poly});
        }
        // Preserve compact off-screen affordance, now aimed at actual source
        // projection instead of a ground/root approximation. No on-screen
        // root arrow competing with the real threatened body part.
        if(mobile&&(sx<22||sx>w-22||sy<125||sy>h-155)){
          const dx=sx-px,dy=sy-py,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,
            q=Math.min(dx>0?(w-22-px)/dx:dx<0?(22-px)/dx:Infinity,
                       dy>0?(h-155-py)/dy:dy<0?(125-py)/dy:Infinity),
            ex=clamp(px+dx*q,22,w-22),ey=clamp(py+dy*q,125,h-155);
          ell(ex,ey,10,10,[.06,.035,.025,.7]);
          poly([[ex+ux*9,ey+uy*9],[ex-ux*4-uy*5,ey-uy*4+ux*5],[ex-ux*4+uy*5,ey-uy*4-ux*5]],[1,.69,.24,.95]);
        }
      }
    }
    // Forecast comes from the same simulation as a real leap, including the post-sacrifice core.
    // A visible landing gets a small ground marker; outside view, one directional gemstone cue.
    if (
      f.phase === 1 &&
      p.life &&
      p.canLeap &&
      !p.air &&
      p.leapLandingTicks > 0 &&
      Number.isFinite(p.leapLandingX) &&
      Number.isFinite(p.leapLandingY) &&
      Number.isFinite(p.leapLandingZ) &&
      Number.isFinite(p.leapLandingOre)
    ) {
      const [tx, ty] = S(p.leapLandingX, p.leapLandingY, p.leapLandingZ),
        rich = p.leapLandingOre > 0,
        usable = p.leapLandingBuild > 0,
        // Current nearby enemies, not a prediction that they will remain there.
        contested = f.actors.some(
          (a) =>
            a.id !== p.id &&
            a.life &&
            a.n > 2 &&
            Math.hypot(a.x - p.leapLandingX, a.y - p.leapLandingY) < 112 + Math.min(90, Math.sqrt(a.mass) * 4),
        ),
        col = contested ? [1, 0.34, 0.19] : rich ? (usable ? [1, 0.78, 0.34] : [0.82, 0.68, 0.44]) : [0.66, 0.69, 0.64],
        pad = 26,
        top = mobile ? 125 : 100,
        bottom = h - (mobile ? 155 : 34);
      const landingBadge=(x,y,edge=false)=>{
        const dark=[.08,.105,.07,.86], ink=contested?[1,.56,.40,.97]:[1,.97,.84,.96];
        ell(x,y,14,12,dark);
        // At the screen edge, retain the same four-way broken-ring grammar
        // as a visible contested landing, within the existing badge silhouette.
        if(edge&&contested){
          for(let i=0;i<4;i++){
            const q=i*Math.PI/2,pts=[];
            for(let j=0;j<=4;j++){const a=q-.38+.19*j;pts.push([x+13.8*Math.cos(a),y+11.8*Math.sin(a)]);}
            for(let j=4;j>=0;j--){const a=q-.38+.19*j;pts.push([x+11.8*Math.cos(a),y+9.8*Math.sin(a)]);}
            poly(pts,[1,.83,.70,.98]);
          }
        }
        // Same northeast-pointing feathered arrow as the existing leap button.
        const ax=x-4, ay=y-1;
        poly([[ax-5,ay+5],[ax-5,ay+1],[ax-1,ay-1],[ax+2,ay-4],[ax,ay-6],
          [ax+7,ay-7],[ax+6,ay],[ax+4,ay-2],[ax+1,ay+1],[ax-1,ay+5]],ink);
        // Actual usable forecast, not a quantity claim or safety prediction.
        const bx=x+6,by=y+4;
        if(usable){
          const chip=(cx,cy,r)=>poly([[cx-r,cy-1],[cx-1,cy-r],[cx+r,cy-r*.3],[cx+r*.6,cy+r],[cx-r*.5,cy+r]], [...col,.97]);
          if(p.leapLandingBuild===1)chip(bx,by,2.8);else{chip(bx-3,by,2.8);chip(bx+3,by,2.8);if(p.leapLandingBuild>=3)chip(bx,by-4,2.8);}
        }else{
          poly([[bx,by-4],[bx+4,by],[bx,by+4],[bx-4,by]],[.80,.82,.75,.9]);
          poly([[bx,by-2.2],[bx+2.2,by],[bx,by+2.2],[bx-2.2,by]],dark);
        }
      };
      if (bottom > top + 20) {
        if (tx >= pad && tx <= w - pad && ty >= top && ty <= bottom) {
          const rr = 13 * zoom;
          ring(tx, ty, rr, col, contested || rich ? 0.86 : 0.43);
          if (contested) {
            // A broken double ring distinguishes contested landings without relying on color.
            for (let i = 0; i < 4; i++) {
              const q = (i * Math.PI) / 2,
                x = tx + Math.cos(q) * (rr + 5 * zoom),
                y = ty + Math.sin(q) * (rr * PY + 4 * zoom);
              ell(x, y, 2.2 * zoom, 1.5 * zoom, [...col, 0.86]);
            }
          }
          landingBadge(tx,ty-16>=top+12?ty-16:ty+16);
        } else {
          const [px, py] = S(p.x, p.y, p.z),
            dx = tx - px,
            dy = ty - py,
            len = Math.hypot(dx, dy) || 1,
            ux = dx / len,
            uy = dy / len,
            t = Math.min(
              dx > 0 ? (w - pad - px) / dx : dx < 0 ? (pad - px) / dx : Infinity,
              dy > 0 ? (bottom - py) / dy : dy < 0 ? (top - py) / dy : Infinity,
            ),
            x = clamp(px + dx * t, pad, w - pad),
            y = clamp(py + dy * t, top, bottom);
          landingBadge(x,y,true);
          poly(
            [
              [x + ux * 20, y + uy * 20],
              [x + ux * 14 - uy * 4, y + uy * 14 + ux * 4],
              [x + ux * 14 + uy * 4, y + uy * 14 - ux * 4],
            ],
            [...col, .93],
          );
        }
      }
    }
    // Bespoke prologue tableau, integrated into the exact same projected scene.
    if (f.phase === 0 && sceneMs<2000) {
      const crack = clamp((sceneMs-authoredMs(22))/authoredMs(19), 0, 1),
        scatter = clamp((sceneMs-authoredMs(39))/authoredMs(21), 0, 1),
        fade = 1 - scatter;
      const [gx, gy] = S(283, 1200, 5),
        g = Math.min(w * 0.42, h * 0.3, 190);
      // Stable torso, broad shoulders, upright head. Fragments break outward from the visible fissure.
      ell(gx, gy + 4, g * 0.79, g * 0.19, rgb(0.015, 0.025, 0.025, 0.51 * fade));
      const bones = [
        [-0.29, -0.18, 0.47, "boot"],
        [0.29, -0.18, 0.47, "boot"],
        [-0.23, -0.61, 0.57, "chest"],
        [0.23, -0.61, 0.57, "chest"],
        [-0.49, -1, 0.59, "shoulder"],
        [0.49, -1, 0.59, "shoulder"],
        [-0.74, -0.58, 0.48, "arm"],
        [0.74, -0.58, 0.48, "arm"],
        [-0.64, -0.28, 0.46, "arm"],
        [0.64, -0.28, 0.46, "arm"],
        [0, -1.08, 0.66, "chest"],
        [0, -1.52, 0.62, "chest"],
      ];
      const spread = crack * 0.08 + scatter * 0.72;
      for (let i = 0; i < bones.length; i++) {
        const [dx, dy, sz, pat] = bones[i];
        const dir = dx < 0 ? -1 : 1;
        draw(
          "body-" + (i % 4 === 0 ? "ore" : "stone") + "-" + pat,
          gx + (dx + dir * spread * (0.45 + Math.abs(dx))) * g,
          gy + (dy + scatter * (0.55 + 0.5 * Math.abs(dx))) * g,
          sz * g,
          sz * g,
          fade,
        );
      }
      if (sceneMs<authoredMs(41)) {
        // Two sleeping eye grooves on the stone face, separate from the two luminous cores in its chest.
        const faceY = gy - g * 1.53;
        ell(gx, faceY, g * 0.19, g * 0.16, rgb(0.085, 0.127, 0.104, 0.86));
        stroke(
          gx - g * 0.15,
          faceY - g * 0.018,
          gx - g * 0.055,
          faceY + g * 0.003,
          1.9,
          rgb(0.023, 0.045, 0.034, 0.96),
        );
        stroke(
          gx + g * 0.055,
          faceY + g * 0.003,
          gx + g * 0.15,
          faceY - g * 0.018,
          1.9,
          rgb(0.023, 0.045, 0.034, 0.96),
        );
        stroke(
          gx - g * 0.015,
          faceY + g * 0.055,
          gx + g * 0.018,
          faceY + g * 0.052,
          1.1,
          rgb(0.044, 0.071, 0.039, 0.83),
        );
        const y = gy - g * 0.7;
        const gap = g * (0.14 + 0.14 * crack);
        stroke(gx - 0.02 * g, gy - 1.67 * g, gx - 0.09 * g, gy - 1.05 * g, 1.2, [1, 0.68, 0.19, 0.3 + 0.6 * crack]);
        stroke(gx - 0.09 * g, gy - 1.05 * g, gx + 0.095 * g, y, 1.1, [1, 0.72, 0.21, 0.3 + 0.6 * crack]);
        stroke(gx + 0.095 * g, y, gx - 0.04 * g, gy - 0.38 * g, 1.2, [1, 0.72, 0.21, 0.3 + 0.6 * crack]);
        const t = clamp((sceneMs-authoredMs(28))/authoredMs(12), 0, 1),
          left = S(p.x, p.y, 42 + p.hz),
          right = S(f.actors[1].x, f.actors[1].y, 57 + f.actors[1].hz);
        heart(
          { ...p, faceX: 0.5, faceY: 0.866 },
          (gx - gap) * (1 - t) + left[0] * t,
          y * (1 - t) + left[1] * t,
          g * 0.2 * (1 - t) + 21 * zoom * t,
        );
        heart(
          { ...f.actors[1], faceX: -0.5, faceY: 0.866 },
          (gx + gap) * (1 - t) + right[0] * t,
          y * (1 - t) + right[1] * t,
          g * 0.2 * (1 - t) + 21 * zoom * t,
        );
      }
    }
    // Keep the unique relic readable only when its real physical owner changes.
    if (f.phase === 0 && sceneMs>=authoredMs(50)&&sceneMs<authoredMs(245)) {
      const r = f.rocks[0];
      if (r) {
        const [rx, ry] = S(r.x, r.y, r.z);
        ring(rx, ry, 19 * zoom, [0.23, 0.96, 0.98], 0.54 + 0.25 * Math.sin(sceneMs*.0066));
      }
    }
    sourceReleaseCue(combatVfx,sceneMs,S,zoom,{poly,stroke,vis});
    for(const e of events){
      if(e.type!=="attach"||ageMs(e)<0||ageMs(e)>340)continue;
      const r=f.rocks[e.what],a=f.actors[e.who],q=sacrificeVfx.seat(e,r);
      if(q&&a){const parent=r.parent>=0?topology.parts[a.id].parent(r.parent):null;rebuildContactFx(q,r,a,parent,sceneMs,S,zoom,{stroke,ell,vis},pieceSpan(a,r));}

    }
    for (const e of events) {
      const age = phaseAge(e)+(f.phase===2&&e.type==="death"&&e.who===0?deathPresentationMs*REFERENCE_TPS/1000:0);
      if (age < 0 || age > 16) continue;
      if(e.tick>lastEvent&&e.who===0&&["chip","shatter"].includes(e.type))fx.feel.addTrauma(0.18);
      if (e.type === "mine" || e.type === "veinBreak") {
        // Ordinary exact mine uses the source-bound face and actual emitted
        // fragments; do not layer the old generic spark/ring on top.
        const exactMine=e.type==="mine"?miningVfx.event(e):events.findLast(q=>q.type==="mine"&&q.what===e.what&&q.generation===e.generation&&q.tick===e.tick&&q.hp===0&&q.cause==="mine");
        const exactFace=e.type==="mine"?exactMine:exactMine&&miningVfx.event(exactMine);
        if(exactFace?.cause==="mine"){
          if(e.type==="mine"&&exactFace.hp===0)paintMiningFace(exactFace,sceneMs,S,zoom,{poly,stroke,ell,vis},true);
          continue;
        }
        const col = pigment[e.mat] || pigment[0],
          v = f.veins?.find((v) => v.id === e.what),
          [x, y] = S(e.hitX ?? e.x, e.hitY ?? e.y, e.hitZ ?? (v ? v.size * 0.5 : 0));
        if (!vis(x, y)) continue;
        const fade = 1 - age / 17,
          bodyImpact = e.cause === "bodyImpact",
          debrisImpact = e.cause === "debrisImpact",
          collision = bodyImpact || debrisImpact || e.cause === "charge" || e.cause === "projectile";
        if (collision && e.type === "mine") {
          // Local dust/sparks are visual feedback from the same physical contact;
          // the actual mineral pieces remain separately simulated and countable.
          const k = clamp(age / 9, 0, 1),
            strength = bodyImpact ? 1.12 : debrisImpact ? 0.82 : e.cause === "charge" ? 1 : 0.68;
          const [groundX, groundY] = S(e.hitX ?? e.x, e.hitY ?? e.y, 0);
          if (age < 9) {
            ring(groundX, groundY, (7 + age * 3.5) * zoom, [0.93, 0.83, 0.6], strength * (1 - k) * 0.82);
            halo(x, y, (12 + age * 1.6) * zoom, [1, 0.7, 0.32]);
          }
          if ((bodyImpact || debrisImpact) && age < 9 && v) {
            // A second, surface-bound impact after the iron shot. The
            // contact normal points away from the real mineral; a fan
            // of tiny highlights follows that surface rather than
            // impersonating extra inventory rocks or a fake actor strike.
            const nx = (e.hitX ?? e.x) - v.x,
              ny = ((e.hitY ?? e.y) - v.y) * PY,
              normal = Math.atan2(ny, nx),
              tone = pigment[1];
            for (let j = 0; j < 6; j++) {
              const theta = normal + (j - 2.5) * 0.34,
                dist = (3 + age * 2.4) * zoom,
                tail = (3 + (1 - k) * 7) * zoom,
                px = x + Math.cos(theta) * dist,
                py = y + Math.sin(theta) * dist;
              stroke(px - Math.cos(theta) * tail, py - Math.sin(theta) * tail, px, py, Math.max(0.8, 1.5 * zoom), [
                ...tone,
                (1 - k) * 0.92,
              ]);
            }
          }
          for (let j = 0; j < 9; j++) {
            const phi = j * 2.399 + e.tick * 0.47,
              len = (5 + age * 2.8) * zoom,
              ox = Math.cos(phi) * len,
              oy = Math.sin(phi) * len * 0.66,
              trail = (3 + (1 - k) * 9) * zoom;
            stroke(
              x + ox - Math.cos(phi) * trail,
              y + oy - Math.sin(phi) * trail * 0.66,
              x + ox,
              y + oy,
              Math.max(0.7, 1.85 * zoom),
              [1, 0.81, 0.48, strength * fade * 0.84],
            );
            ell(x + ox, y + oy, 1.5 * zoom, 1.1 * zoom, [1, 0.9, 0.66, strength * fade * 0.74]);
          }
          for (let j = 0; j < 4; j++) {
            const phi = j * 1.57 + e.tick * 0.28,
              r = (6 + age * 1.9) * zoom;
            ell(
              groundX + Math.cos(phi) * r,
              groundY + Math.sin(phi) * r * 0.5,
              (4 + age * 0.45) * zoom,
              (2 + age * 0.21) * zoom,
              [0.48, 0.4, 0.27, fade * 0.28 * strength],
            );
          }
        }
        for (let j = 0; j < (e.type === "veinBreak" ? 13 : 6); j++) {
          const theta = j * 2.399 + e.tick * 0.73,
            s = (3 + age * 0.95) * zoom,
            px = x + Math.cos(theta) * s,
            py = y + Math.sin(theta) * s * 0.62 - age * (1 - age / 17) * zoom;
          ell(px, py, 1.6 * zoom, 1.05 * zoom, [...col, fade * 0.6]);
        }
        if (age < 5) {
          const r = (3 + age * 2.5) * zoom;
          ring(x, y, r, col, 0.85 * (1 - age / 5));
        }
        continue;
      }
      if (e.type === "impact") {
        materialContact(e,sceneMs,S,zoom,{ring,ell,stroke,poly,vis},floorAt);
        continue;
      }
      if (e.type === "spaceDenied") {
        if (e.who !== 0 || age > 10) continue;
        const r = f.rocks[e.what];
        if (!r || r.owner >= 0 || r.spent || (e.serial != null && r.serial !== e.serial)) continue;
        const [rx, ry] = S(r.x, r.y, r.z);
        // An eligible shard stays physically on the ground. A brief
        // cool outward ripple is distinct from orange repair depletion.
        ring(rx, ry, (5 + age * 0.9) * zoom, [0.67, 0.89, 0.86], 0.5 * (1 - age / 11));
        continue;
      }
      if (e.type === "repairDenied") {
        if (e.who !== 0 || age > 10) continue;
        const r = f.rocks[e.what];
        if (!r || r.owner >= 0) continue;
        const [rx, ry] = S(r.x, r.y, r.z);
        ring(rx, ry, 10 * zoom, [0.97, 0.58, 0.33], 0.6 * (1 - age / 11));
        continue;
      }

      if (e.type === "land") {
        const a = f.actors[e.who],
          z = a?.coreScale ?? 1,
          [lx, ly] = S(e.x, e.y, 0);
        if (age < 9 && a?.life && !sacrificeVfx.land(a)) {
          const r = (5 + age * 2.3) * z * zoom;
          ring(lx, ly, r, [0.78, 0.69, 0.39], 0.62 * (1 - age / 9));
        }
      }
      if(e.type==="shot")continue;
      if(e.type==="chip"||e.type==="shatter"){
        if(events.some(q=>q.type==="impact"&&q.tick===e.tick&&q.what===e.who&&(!Number.isFinite(e.rock)||q.rock===e.rock)))continue;
        const [x,y]=S(e.hitX??e.x,e.hitY??e.y,e.hitZ??0);if(vis(x,y)&&ageMs(e)<120){
          const q=1-ageMs(e)/120;
          for(let j=0;j<3;j++){const phi=j*2.399+e.tick*.17,d=(4+ageMs(e)*.04)*zoom;stroke(x+Math.cos(phi)*d*.4,y+Math.sin(phi)*d*.4,x+Math.cos(phi)*d,y+Math.sin(phi)*d,.85*zoom,[.92,.84,.68,.65*q]);}
        }continue;
      }
      if (!["break", "death", "land", "fall"].includes(e.type)) continue;
      if(e.type==="land"&&sacrificeVfx.land(f.actors[e.who]))continue;
      const [ex, ey] = S(e.hitX ?? e.x, e.hitY ?? e.y, e.hitZ ?? 5);
      if (!vis(ex, ey)) continue;
      for (
        let i = 0;
        i <
        (e.type === "shatter" || e.type === "chip"
          ? Math.min(15, 5 + Math.max(0, e.what || 0))
          : e.type === "fall"
            ? 14
            : 5);
        i++
      ) {
        const ang = i * 2.39996 + e.tick * 0.41,
          rad = (4 + age * 1.55) * zoom;
        ell(
          ex + Math.cos(ang) * rad,
          ey + Math.sin(ang) * rad * 0.56 - age * (1 - age / 17) * zoom,
          2.2 * zoom,
          1.35 * zoom,
          rgb(0.9, 0.56, 0.22, (1 - age / 17) * 0.75),
        );
      }
      if (["chip", "shatter"].includes(e.type) && age < 5) {
        const r = (4 + age * 5 + Math.min(6, (e.what || 0) * 0.4)) * zoom;
        ring(ex, ey, r, [1, 0.82, 0.35], 0.83 * (1 - age / 5));
      }

    }
    for (const a of f.actors) {
      const cue = contactCues.get(a.id);
      if (!cue?.active) continue;
      for (const q of contactDust(a, cue)) {
        const [x, y] = S(q.x, q.y, q.z);
        if (vis(x, y)) ell(x, y, q.size * zoom, q.size * 0.68 * zoom, [0.58, 0.53, 0.42, q.alpha]);
      }
    }
    lastEvent = Math.max(lastEvent, ...events.map((e) => e.tick), 0);
    ctx.flush("actors");
    ctx.resetTransform();
    fx.drawParticles();
    fx.endScene();
    ctx.endFrame();
    return {
      x: cam.camera.x,
      y: cam.camera.y / PY,
      zoom,
      lockedRock: lock?.id ?? -1,
      threatId: composition?.threatId ?? -1,
      coverId: composition?.coverId ?? -1,
      combatFit: !!composition?.fit && composition.threatId >= 0,
      passageIds: composition?.passageIds ?? [],
      fadingVeins,
      fadingBarriers,
      ironCueRendered,
      recoveryCueRendered,
      coreTrailSamples:coreTrails.get(0)?.length??0,
    };
  }
  return render;
}




