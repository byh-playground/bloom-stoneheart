import { compileActivity } from './compile-activity.mjs';
import { build } from 'esbuild';
import { buildBrowserRelease, verifyBrowserRelease } from './vendor/gamekit/browser-build.mjs';
import { gameAssetManifest } from './assets.mjs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, resolve, relative } from 'node:path';
import { mkdir, cp, readFile, writeFile, stat } from 'node:fs/promises';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUTPUT = resolve(ROOT, process.argv[2] ?? 'release/browser');
const REL = relative(ROOT, OUTPUT);
if (!REL.startsWith('release\\') && !REL.startsWith('release/'))
    throw Error('Browser staging output must be under release/');
if (await stat(OUTPUT).catch(() => null)) throw Error('Browser staging must be a fresh output directory: ' + OUTPUT);
const PIN = JSON.parse(await readFile(join(ROOT, 'tools/vendor/gamekit/pin.json'), 'utf8'));
for (const name of ['browser-build.mjs', 'browser-loader.js']) {
    const bytes = await readFile(join(ROOT, 'tools/vendor/gamekit', name));
    if (createHash('sha256').update(bytes).digest('hex') !== PIN[name].sha256)
        throw Error('GameKit build tool hash mismatch ' + name);
}
await mkdir(OUTPUT, { recursive: true });
await cp(join(ROOT, 'src'), join(OUTPUT, 'src'), { recursive: true });
await writeFile(join(OUTPUT, 'src/activity-kernel.js'), compileActivity());
for (const file of ['package.json', 'gamekit.lock.json']) await cp(join(ROOT, file), join(OUTPUT, file));
const assets = await gameAssetManifest(ROOT);
for (const e of assets.entries) {
    const out = join(OUTPUT, e.path);
    await mkdir(resolve(out, '..'), { recursive: true });
    await cp(join(ROOT, e.path), out);
}
await writeFile(join(OUTPUT, 'asset-manifest.json'), JSON.stringify(assets, null, 4) + '\n');
const html = await readFile(join(ROOT, 'index.html'), 'utf8'),
    marker = /<script type="module">\s*\/\* GAME \*\/\s*<\/script>/g;
if ([...html.matchAll(marker)].length !== 1) throw Error('Missing unique browser template entry');
await writeFile(
    join(OUTPUT, 'index.html'),
    html
        .replace(marker, '<script type="module" src="./src/browser-entry.js"></script>')
        .replace('</head>', '<link rel="icon" href="./assets/body-stone-chest.png"></head>'),
);
const loader = await readFile(join(ROOT, 'tools/vendor/gamekit/browser-loader.js'), 'utf8');
const manifest = await buildBrowserRelease({
    outDir: OUTPUT,
    build,
    loader,
    entries: ['src/runtime.js', 'src/gamekit/simulation-host-worker.js'],
});
await verifyBrowserRelease({ outDir: OUTPUT });
for (const e of assets.entries)
    if (
        createHash('sha256')
            .update(await readFile(join(OUTPUT, e.path)))
            .digest('hex') !== e.sha256
    )
        throw Error('Asset staging hash mismatch ' + e.path);
console.log('StoneHeart official GameKit browser stage', OUTPUT, Object.keys(manifest.entries), assets.entries.length);
