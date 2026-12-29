import { TILE, RES } from './atlas-sources.js';
import { FAULT_SITE, GALLERY_SITE, inFault, groundSupportAt, faultBoundsAtY } from '../fault-site.js';
import { drawWaterAtlas } from '../water-atlas.js';
import { paintFlood, waterShade } from '../water-look.js';
import { renderFault } from '../fault-render.js';
import { paintGroundShadows } from './ground-shadows.js';

function drawTerrainTiles(terrain, regions, ctx, S, w, h, zoom) {
    for (const tile of terrain) {
        let [x, y] = S(tile.x, tile.y),
            s = (TILE / RES) * zoom;
        if (x > w + 1 || y > h + 1 || x + s < 0 || y + s < 0) continue;
        ctx.drawRegion(regions[tile.name], x - 0.12, y - 0.12, s + 0.24, s + 0.24, { source: [1, 1, TILE, TILE] });
    }
}
function faultPresentation(f, sites, wetSite) {
    const showFault = f.phase === 1 && f.veins?.some((v) => v.support);
    const floorAt = (x, y, z = Infinity) =>
        showFault
            ? groundSupportAt(
                  sites.find((site) => inFault(site, x, y)),
                  f.veins,
                  x,
                  y,
                  z,
              ).z
            : 0;
    const wetAlpha = (x, y, z, r) => waterShade(wetSite, x, y, z, r, f.waterSurface);
    return { showFault, floorAt, wetAlpha };
}
function makeWaterLayer(site, wetSite, f, view, faultCut) {
    if (site !== wetSite || !Number.isFinite(f.waterSurface)) return null;
    const { S, zoom, draw, regions, animationPhase } = view;
    return (emit) => {
        if (
            site !== GALLERY_SITE ||
            !drawWaterAtlas({
                site,
                surface: f.waterSurface,
                S,
                zoom,
                draw,
                regions,
                cut: faultCut,
                tick: animationPhase,
            })
        )
            paintFlood(site, f.waterSurface, animationPhase, emit);
    };
}
function paintFaultSites(f, p, sites, wetSite, dt, faultCuts, floorAt, view) {
    const { S, poly, w, h, zoom, rgb, draw, regions, galleryRegions } = view;
    for (const site of sites) {
        const cut = inFault(site, p.x, p.y) && p.z < -2 ? 1 : 0;
        const prev = faultCuts.get(site) ?? 0,
            faultCut = prev + (cut - prev) * (1 - Math.exp(-Math.min(50, dt) / 145));
        faultCuts.set(site, faultCut);
        renderFault({
            site,
            veins: f.veins.filter((v) => !v.support || inFault(site, v.x, v.y)),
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
            draw: site === GALLERY_SITE ? (name, ...args) => draw('gallery-' + name, ...args) : draw,
            regions: site === GALLERY_SITE ? galleryRegions : regions,
            waterLayer: makeWaterLayer(site, wetSite, f, view, faultCut),
            depthDeck: site === FAULT_SITE ? view.faultDepth : null,
            depthContext: site === FAULT_SITE ? view.depthContext : null,
        });
    }
}
export function paintTerrain(f, dt, terrain, faultCuts, ctx, view) {
    const { p, sites, wetSite } = view;
    drawTerrainTiles(terrain, view.regions, ctx, view.S, view.w, view.h, view.zoom);
    const q = faultPresentation(f, sites, wetSite);
    if (q.showFault) paintFaultSites(f, p, sites, wetSite, dt, faultCuts, q.floorAt, { ...view, depthContext: ctx });
    return q;
}

// One presentation terrain pass: authoritative support shading/occlusion is
// finished before any entity queues, and shares exactly the displayed view.
export class FrameTerrainPass {
    static draw(session, f, dt, events, camera, clock, primitives, pieces, rgb) {
        const { canvas, ctx, fx, regions, terrain, faultCuts, galleryRegions, sacrificeVfx, miningVfx, faultDepth } =
                session,
            { w, h, zoom, S, sites, wetSite, p } = camera,
            { sceneMs, animationPhase } = clock,
            { poly, draw } = primitives;
        faultDepth.begin(fx.view, canvas.width, canvas.height, w, h);
        const terrainView = paintTerrain(f, dt, terrain, faultCuts, ctx, {
                p,
                sites,
                wetSite,
                S,
                poly,
                w,
                h,
                zoom,
                rgb,
                draw,
                regions,
                galleryRegions,
                animationPhase,
                faultDepth,
            }),
            { floorAt, showFault } = terrainView;
        sacrificeVfx.update(f, events, sceneMs, floorAt);
        miningVfx.update(f, events, sceneMs, floorAt);
        const vis = (x, y, m = 75) => x > -m && x < w + m && y > -m && y < h + m,
            contactShadowIds = paintGroundShadows(f, fx, ctx, {
                S,
                vis,
                zoom,
                showFault,
                sites,
                floorAt,
                pieces,
                faultDepth,
            });
        return { terrainView, vis, contactShadowIds };
    }
}
