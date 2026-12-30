import { readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ENTRY = ['src/world.js', 'src/frame.js', 'src/tick-input.js'];
// Explicit current project presentation/authoring ownership. Shared immutable
// geometry and frame contracts stay in the recursively derived authority set.
// Offline art may read world geometry; the reverse dependency is forbidden.
const PRESENTATION = new Set([
    'src/barrier-look.js',
    'src/biped-contact-shadow.js',
    'src/brace-feedback.js',
    'src/browser-entry.js',
    'src/bulk-biped-look.js',
    'src/camera-depth.js',
    'src/combat-camera.js',
    'src/combat-vfx.js',
    'src/death-reveal.js',
    'src/fault-art.js',
    'src/fault-camera.js',
    'src/fault-render.js',
    'src/head-look.js',
    'src/joint-hull-visibility.js',
    'src/main.js',
    'src/hud-dom.js',
    'src/hud-view.js',
    'src/strike-hud.js',
    'src/mineral-look.js',
    'src/mining-motion.js',
    'src/mining-vfx.js',
    'src/native-rock-look.js',
    'src/pose-interpolation.js',
    'src/recovery-cue.js',
    'src/region-readout.js',
    'src/render-topology.js',
    'src/render.js',
    'src/render/actor-face-readout.js',
    'src/render/actor-ground-effects.js',
    'src/render/actor-joints.js',
    'src/render/actor-owned-painter.js',
    'src/render/actor-painter.js',
    'src/render/actor-visual-context.js',
    'src/render/atlas-bootstrap.js',
    'src/render/stone-geometry.js',
    'src/render/stone-mesh.js',
    'src/render/atlas-sources.js',
    'src/render/core-atlas-art.js',
    'src/render/entity-depth-queue.js',
    'src/render/fault-cutaway-mask.js',
    'src/render/fault-deck-depth.js',
    'src/render/fault-deck-raster.js',
    'src/render/frame-camera.js',
    'src/render/frame-clock.js',
    'src/render/frame-primitives.js',
    'src/render/frame-terrain.js',
    'src/render/ground-shadows.js',
    'src/render/joint-facets.js',
    'src/render/leap-landing-cue.js',
    'src/render/loose-rock-painter.js',
    'src/render/mineral-event-painter.js',
    'src/render/nonactor-painter.js',
    'src/render/prologue-painter.js',
    'src/render/scene-event-painter.js',
    'src/render/scene-material-painters.js',
    'src/render/mineral-lock-cue.js',
    'src/render/mineral-sprite-layout.js',
    'src/render/scene-visibility.js',
    'src/render/scene-world-cues.js',
    'src/render/terrain-entity-painter.js',
    'src/sacrifice-vfx.js',
    'src/sculpted-face-look.js',
    'src/stone-input.js',
    'src/stone-presentation.js',
    'src/story-goal.js',
    'src/vein-occlusion.js',
    'src/visual-floor.js',
    'src/water-atlas.js',
    'src/water-look.js',
    'src/water-motion.js',
]);
const OFFLINE = new Set(['src/landscape.js', 'src/mine-material.js', 'src/quarry-material.js']);
const RUNTIME = 'src/runtime.js';
const SCHEDULER = new Set([RUNTIME, 'src/runtime-frame.js', 'src/runtime-qa.js', 'src/runtime-session.js']);
const slash = (p) => p.split(sep).join('/');

function moduleImports(code, name) {
    const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
    const links = [];
    function visit(node) {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'ImportExpression') throw Error('Dynamic import crosses deterministic lint graph: ' + name);
        if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) && node.source)
            links.push(node.source.value);
        for (const value of Object.values(node))
            if (Array.isArray(value)) value.forEach(visit);
            else if (value && typeof value === 'object') visit(value);
    }
    visit(ast);
    return links;
}

function collectModuleClosure(root, entries, runtimeEntry = false) {
    const visited = new Set();
    function visit(name, isEntry = false) {
        if (SCHEDULER.has(name) && (!runtimeEntry || (name === RUNTIME && !isEntry)))
            throw Error('Deterministic simulation imports scheduler runtime: ' + name);
        if (visited.has(name)) return;
        if (PRESENTATION.has(name) || OFFLINE.has(name) || /^src\/(?:presentation|render|browser|ui)\//.test(name))
            throw Error('Authoritative simulation imports presentation: ' + name);
        if (!name.startsWith('src/') || name.includes('../')) throw Error('Simulation module outside src: ' + name);
        if (name.startsWith('src/gamekit/')) return; // verified pinned vendor boundary
        visited.add(name);
        const path = resolve(root, name);
        for (const target of moduleImports(readFileSync(path, 'utf8'), name)) {
            if (typeof target !== 'string' || !target.startsWith('.'))
                throw Error('External simulation import: ' + name + ' -> ' + target);
            const linked = slash(relative(root, resolve(dirname(path), target)));
            if (isAbsolute(linked) || linked.startsWith('..')) throw Error('Simulation import escapes source: ' + name);
            visit(linked);
        }
    }
    entries.forEach((name) => visit(name, true));
    return [...visited].sort();
}

// Deterministic lint excludes runtime clocks by design. The independent worker
// graph includes the scheduler entry, but no presentation or offline modules.
export function simulationModuleClosure(root = ROOT, entries = ENTRY) {
    return collectModuleClosure(root, entries);
}
export function workerRuntimeModuleClosure(root = ROOT) {
    return collectModuleClosure(root, [RUNTIME], true);
}
function projectJavaScript(root, directory = 'src') {
    const files = [];
    for (const item of readdirSync(resolve(root, directory), { withFileTypes: true })) {
        const name = directory + '/' + item.name;
        if (name === 'src/gamekit') continue; // explicit immutable vendor verification
        if (item.isDirectory()) files.push(...projectJavaScript(root, name));
        else if (item.isFile() && name.endsWith('.js')) files.push(name);
    }
    return files.sort();
}
export function sourceRoleInventory(root = ROOT) {
    const authority = simulationModuleClosure(root),
        worker = workerRuntimeModuleClosure(root);
    const roles = new Map();
    function claim(files, role) {
        for (const name of files) {
            if (roles.has(name)) throw Error('Overlapping source roles: ' + name);
            roles.set(name, role);
        }
    }
    claim(authority, 'deterministic');
    claim(SCHEDULER, 'scheduler');
    claim(PRESENTATION, 'presentation');
    claim(OFFLINE, 'offline-authoring');
    const actual = projectJavaScript(root);
    for (const name of actual) if (!roles.has(name)) throw Error('Unclassified source module: ' + name);
    for (const name of roles.keys()) if (!actual.includes(name)) throw Error('Missing declared source module: ' + name);
    if (
        worker.length !== authority.length + SCHEDULER.size ||
        authority.some((name) => !worker.includes(name)) ||
        [...SCHEDULER].some((name) => !worker.includes(name))
    )
        throw Error('Worker import closure differs from deterministic authority plus scheduler adapter');
    return { authority, worker, modules: actual.map((name) => ({ name, role: roles.get(name) })) };
}
