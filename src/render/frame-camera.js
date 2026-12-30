// Presentation-only camera state, resize and exact projection. No authority changes.
import { PROJECTION_Y as PY, cameraScreenY } from '../camera-depth.js';
import { clamp } from '../world-display-shared.js';
import { combatCamera } from '../combat-camera.js';
import { faultCamera } from '../fault-camera.js';
import { tickTime } from '../time.js';
import { frameTerrainSites, GALLERY_SITE, FAULT_SITE } from '../fault-site.js';

function resizeViewport(canvas, fx, state) {
    let w = canvas.clientWidth,
        h = canvas.clientHeight;
    if (w !== state.cw || h !== state.ch) {
        state.cw = w;
        state.ch = h;
        const a = fx.resize(w, h, Math.min(devicePixelRatio || 1, 1, 1280 / w, 800 / h));
        canvas.width = a.width;
        canvas.height = a.height;
    }
    return { w, h };
}
function baseComposition(f, p, pieces, w, h, mobile) {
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
    return { cx, cy, targetZoom };
}
function fightOrRoute(f, p, pieces, sites, w, h, state, target) {
    let { cx, cy, targetZoom } = target;
    // Portrait fight: deliberately fit the two real participants and relevant cover
    // within the unoccluded band. No snap and no simulation position changes.
    if (state.camfirst || f.tick < state.last) state.combatFocus = -1;
    const composition = combatCamera(f, p, { w, h, zoom: targetZoom, py: PY, cx, cy }, state.combatFocus, pieces[p.id]);
    state.combatFocus = composition?.threatId ?? -1;
    if (composition?.fit) {
        cx = composition.cx;
        cy = composition.cy;
        targetZoom = composition.zoom;
    } else if (f.phase === 1 && p.x > 1065) {
        const routeView = sites
            .map((site) => faultCamera(site, p, { w, h, cx, cy, zoom: targetZoom }))
            .filter(Boolean)
            .sort((a, b) => b.weight - a.weight)[0];
        if (routeView) {
            cx = routeView.cx;
            cy = routeView.cy;
            targetZoom = routeView.zoom;
        }
    }
    return { cx, cy, targetZoom, composition };
}
function playerLaunchView(f, p, events, clock, target) {
    let { cx, cy, targetZoom } = target;
    const { ageMs, authoredMs, phaseAge } = clock;
    // First 5-7 simulation ticks frame the real collapse, then ease with the core.
    // Keep the normal scale rather than zooming out to fit the entire flight on a portrait screen.
    if (f.phase === 1) {
        const launch = events.findLast(
            (e) =>
                e.type === 'leap' &&
                e.who === 0 &&
                e.consumedIds?.length &&
                ageMs(e) >= authoredMs(0) &&
                ageMs(e) <= authoredMs(30),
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
    return { cx, cy, targetZoom };
}
function prequelRivalView(p, r, events, clock, mobile, target) {
    let { cx, cy, targetZoom } = target;
    const { sceneMs, authoredMs, phaseAge } = clock;
    // Track the actual rival launch. Lead-in opens the view as the original giant
    // separates; old builds without the entrance on the far ridge keep their shot.
    const leap = events.findLast(
        (e) => e.type === 'leap' && e.who === r.id && e.consumedIds?.length && tickTime(e.tick) <= sceneMs,
    );
    const smooth = (q) => {
        q = clamp(q, 0, 1);
        return q * q * (3 - 2 * q);
    };
    if (r.x > p.x + 350 && !leap && sceneMs < authoredMs(128)) {
        const k = smooth((sceneMs - authoredMs(31)) / authoredMs(24));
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
    return { cx, cy, targetZoom };
}
function prequelView(f, p, clock, events, w, mobile, target) {
    let { cx, cy, targetZoom } = target;
    const { sceneMs, authoredMs } = clock;
    if (!f.phase) {
        const a = clamp((sceneMs - authoredMs(56)) / authoredMs(67), 0, 1),
            s = a * a * (3 - 2 * a);
        targetZoom *= 0.76 + (mobile ? 0.7 : 0.93) * s;
        const follow = clamp((sceneMs - authoredMs(87)) / authoredMs(33), 0, 1),
            r = f.actors[1],
            wedge = f.rocks[0],
            left = Math.min(p.x - 40, r.x - 47, wedge.x - 19),
            right = Math.max(p.x + 40, r.x + 47, wedge.x + 19),
            mid = (left + right) / 2;
        targetZoom = Math.min(targetZoom, (w * 0.81) / (right - left));
        cx = 280 + (mid - 280) * follow;
        cy = 1200 * PY - 52 * (1 - s) - 17 - wedge.z * 0.09 * s;
        return prequelRivalView(p, r, events, clock, mobile, { cx, cy, targetZoom });
    }
    return { cx, cy, targetZoom };
}
function advanceCamera(cam, fx, state, f, p, mobile, dt, target, composition, resetPresentation) {
    const { cx, cy, targetZoom } = target;
    if (state.camfirst || f.tick < state.last) {
        resetPresentation();
        cam.setCamera({ x: cx, y: cy });
        state.zoom = targetZoom;
        fx.feel.reset();
        state.camfirst = false;
    } else if (f.phase !== 2) {
        // A terminal display is already a stopped world. Keep the exact
        // preceding impact composition; never track a surviving rival after
        // the local core disappears. The next round resets camera normally.
        const composeFight = !!composition?.fit;
        cam.follow(cx, cy, Math.min(dt, 50), mobile && f.phase === 1 && !p.air ? (composeFight ? 145 : 220) : 125);
        const zoomLag = composeFight && targetZoom < state.zoom ? 175 : 360;
        state.zoom += (targetZoom - state.zoom) * (1 - Math.exp(-Math.min(dt, 50) / zoomLag));
    }
    state.last = f.tick;
}
function frameProjection(cam, w, h, mobile, zoom) {
    const panx = w * 0.5 - cam.camera.x * zoom,
        pany = h * (mobile ? 0.47 : 0.53) - cam.camera.y * zoom,
        S = (x, y, z = 0) => [panx + x * zoom, pany + cameraScreenY(y, z) * zoom];
    return S;
}
export function createFrameCamera(canvas, fx, cam, resetPresentation, updateCombat) {
    const state = { zoom: 1, last: -1, cw: 0, ch: 0, camfirst: true, combatFocus: -1 };
    return function advance(f, dt, events, clock, pieces) {
        const { w, h } = resizeViewport(canvas, fx, state);
        const sites = frameTerrainSites(f),
            wetSite = f.waterSiteId === 1 ? GALLERY_SITE : FAULT_SITE;
        const p = f.actors[0],
            mobile = w < h;
        const fight = fightOrRoute(f, p, pieces, sites, w, h, state, baseComposition(f, p, pieces, w, h, mobile));
        const { composition } = fight;
        const launch = playerLaunchView(f, p, events, clock, fight);
        const target = prequelView(f, p, clock, events, w, mobile, launch);
        advanceCamera(cam, fx, state, f, p, mobile, dt, target, composition, resetPresentation);
        updateCombat(f, events, clock.sceneMs);
        const zoom = state.zoom,
            S = frameProjection(cam, w, h, mobile, zoom);
        return { w, h, mobile, zoom, S, composition, sites, wetSite, p };
    };
}
