import { getRenderTopology } from './render-topology.js';
import { createMiningVfx } from './mining-vfx.js';
import { createSacrificeVfx } from './sacrifice-vfx.js';
import { createCombatVfx } from './combat-vfx.js';
import { createWaterMotion, paintWaterMotion, floatingSurfaceContacts, paintFloatingContacts } from './water-motion.js';
import { CameraViewport } from './gamekit/camera.js';
import { createVisualFloor } from './visual-floor.js';
import { PROJECTION_Y as PY } from './camera-depth.js';
import { createRenderAtlas } from './render/atlas-bootstrap.js';
import { loadAtlasImages } from './render/atlas-sources.js';
import { createFrameCamera } from './render/frame-camera.js';
import { beginRenderSurface, createFramePrimitives } from './render/frame-primitives.js';
import { createFrameClock } from './render/frame-clock.js';
import { paintTerrain } from './render/frame-terrain.js';
import { paintGroundShadows } from './render/ground-shadows.js';
import { paintOrderedEntities } from './render/entity-depth-queue.js';
import { paintNonActor } from './render/nonactor-painter.js';
import { queueActorPaint } from './render/actor-painter.js';
import { selectMineralCues, updateVeinFades, updateBarrierFades } from './render/scene-visibility.js';
import { createActorVisualContext } from './render/actor-visual-context.js';
import { createMaterialPainters } from './render/scene-material-painters.js';
import { paintUnlockCue, paintAimCue, paintRecoveryCue, paintThreatCues } from './render/scene-world-cues.js';
import { paintLeapLandingCue } from './render/leap-landing-cue.js';
import { paintPrologue } from './render/prologue-painter.js';
import { paintSceneEvents } from './render/scene-event-painter.js';
const rgb = (r, g, b, a = 1) => [r, g, b, a];
function createSession(canvas, atlas) {
    const { dev, regions } = atlas;
    const fx = createVisualFloor(dev, {
            tier: 'med',
            reducedMotion: matchMedia('(prefers-reduced-motion:reduce)').matches,
        }),
        cam = new CameraViewport();
    const coreTrails = new Map();
    const combatVfx = createCombatVfx(),
        sacrificeVfx = createSacrificeVfx(),
        miningVfx = createMiningVfx();
    const veinFades = new Map();
    const barrierFades = new Map();
    const braceBlend = new Map();
    const faultCuts = new Map(),
        waterMotion = createWaterMotion();
    const galleryRegions = Object.fromEntries(
        Object.entries(regions)
            .filter(([name]) => name.startsWith('gallery-'))
            .map(([name, value]) => [name.slice(8), value]),
    );
    const frameCamera = createFrameCamera(
        canvas,
        fx,
        cam,
        () => {
            coreTrails.clear();
            combatVfx.reset();
            sacrificeVfx.reset();
            veinFades.clear();
            barrierFades.clear();
            braceBlend.clear();
        },
        (f, events, sceneMs) => combatVfx.update(f, events, sceneMs),
    );

    return {
        ...atlas,
        fx,
        cam,
        coreTrails,
        combatVfx,
        sacrificeVfx,
        miningVfx,
        veinFades,
        barrierFades,
        braceBlend,
        faultCuts,
        waterMotion,
        galleryRegions,
        frameCamera,
        lastEvent: -1,
        canvas,
    };
}
function beginScene(session, f, dt, events, recoveryTarget, deathPresentationMs) {
    const { canvas, ctx, fx, frameCamera, regions, terrain, faultCuts, galleryRegions, sacrificeVfx, miningVfx } =
        session;
    const topology = getRenderTopology(f),
        { stones, pieces, veins } = topology;
    const clock = createFrameClock(f),
        { sceneMs, animationPhase } = clock;
    const camera = frameCamera(f, dt, events, clock, pieces),
        { w, h, zoom, S, sites, wetSite, p } = camera;
    const trans = beginRenderSurface(canvas, ctx, fx, dt);
    if (!trans) return;
    const primitives = createFramePrimitives(ctx, regions, sceneMs, zoom),
        { poly, draw } = primitives;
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
    });
    const { floorAt, showFault } = terrainView;
    sacrificeVfx.update(f, events, sceneMs, floorAt);
    miningVfx.update(f, events, sceneMs, floorAt);
    const vis = (x, y, m = 75) => x > -m && x < w + m && y > -m && y < h + m;
    const contactShadowIds = paintGroundShadows(f, fx, ctx, { S, vis, zoom, showFault, sites, floorAt, pieces });
    const entity = topology.entityOrder.slice().sort((u, v) => u.a.y - v.a.y);
    const fades = updateVeinFades(veins, p, pieces, session.veinFades, dt);
    const barriers = updateBarrierFades(f, p, pieces, session.barrierFades, dt);
    const cue = selectMineralCues({
        ...camera,
        ...clock,
        f,
        stones,
        veins,
        barriers: f.barriers,
        barrierLayouts: barriers.barrierLayouts,
        events,
    });
    const actorVisual = createActorVisualContext(f, pieces, zoom, dt, sceneMs, session.braceBlend);
    const view = {
        ...session,
        ...clock,
        ...camera,
        ...primitives,
        ...terrainView,
        ...cue,
        ...fades,
        ...barriers,
        ...actorVisual,
        topology,
        stones,
        pieces,
        veins,
        f,
        events,
        recoveryTarget,
        deathPresentationMs,
        vis,
        trans,
        rgb,
        contactShadowIds,
        entity,
        ironCueRendered: null,
    };
    return Object.assign(view, createMaterialPainters(view));
}
function paintScene(view) {
    const {
        entity,
        f,
        pieces,
        S,
        vis,
        zoom,
        pieceSpan,
        sceneMs,
        authoredMs,
        waterMotion,
        wetSite,
        stones,
        p,
        stroke,
        ell,
    } = view;
    view.markIronCue = (q) => {
        view.ironCueRendered = q;
    };
    paintOrderedEntities(
        entity,
        f,
        { pieces, S, vis, zoom, pieceSpan, sceneMs, authoredMs },
        (kind, a, x, y) => paintNonActor(kind, a, x, y, view),
        (a, x, y, emit) => queueActorPaint(a, x, y, emit, view),
    );
    const wakes = waterMotion.update(wetSite, f.waterSurface, f, pieces);
    if (wakes.length) paintWaterMotion(wakes, sceneMs, S, zoom, stroke, ell);
    if (Number.isFinite(f.waterSurface))
        paintFloatingContacts(floatingSurfaceContacts(wetSite, f.waterSurface, stones, p), sceneMs, S, zoom, stroke);
    paintUnlockCue(view);
    paintAimCue(view);
    const recoveryCueRendered = paintRecoveryCue(view);
    paintThreatCues(view);
    paintLeapLandingCue(view);
    paintPrologue(view);
    paintSceneEvents(view, view.lastEvent);
    return recoveryCueRendered;
}
function endScene(session, view, recoveryCueRendered) {
    const { ctx, fx, cam, coreTrails } = session;
    const { events, zoom, lock, composition, fadingVeins, fadingBarriers, ironCueRendered } = view;
    session.lastEvent = Math.max(session.lastEvent, ...events.map((e) => e.tick), 0);
    ctx.flush('actors');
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
        coreTrailSamples: coreTrails.get(0)?.length ?? 0,
    };
}
export async function renderer(canvas) {
    const imgs = {};
    await loadAtlasImages(imgs);
    const session = createSession(canvas, createRenderAtlas(canvas, imgs));
    return function render(f, dt, events, recoveryTarget = null, deathPresentationMs = 0) {
        const view = beginScene(session, f, dt, events, recoveryTarget, deathPresentationMs);
        if (!view) return;
        const recoveryCueRendered = paintScene(view);
        return endScene(session, view, recoveryCueRendered);
    };
}
