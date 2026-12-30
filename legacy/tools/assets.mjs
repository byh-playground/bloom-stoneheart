import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const EXCLUDED = new Set([
    'jade-bg.png',
    'prop-support.png',
    'prop-cart.png',
    'prop-lantern.png',
    'cliff-paint-original.png',
    'ground-paint-original.png',
    'barrier-paint-original.png',
    'landmark-paint-original.png',
    'portal-paint-original.png',
    'portal-shoulder-0.png',
    'portal-shoulder-1.png',
    'quarry-ground-original.png',
    'quarry-ridges-original.png',
    'mine-rear-original.png',
    'mine-rear-interior-original.png',
    'mine-bed-original.png',
    'mine-lip-original.png',
    'mine-support-original.png',
    'mine-support.png',
]);
export async function listGameAssets(root) {
    const entries = [];
    for (const filename of (await readdir(join(root, 'assets'))).sort()) {
        if (filename.endsWith('.png') && !EXCLUDED.has(filename))
            entries.push({ key: filename.slice(0, -4), path: 'assets/' + filename, mime: 'image/png' });
    }
    for (const filename of (await readdir(join(root, 'assets/baked'))).sort()) {
        if (filename.endsWith('.webp'))
            entries.push({ key: filename.slice(0, -5), path: 'assets/baked/' + filename, mime: 'image/webp' });
    }
    if (
        entries.filter((e) => e.key.startsWith('land')).length !== 40 ||
        new Set(entries.map((e) => e.key)).size !== entries.length
    )
        throw Error('40 unique authoritative terrain tiles and unique asset keys required');
    return entries;
}
export async function embeddedGameAssets(root) {
    const assets = {};
    for (const e of await listGameAssets(root))
        assets[e.key] = 'data:' + e.mime + ';base64,' + (await readFile(join(root, e.path))).toString('base64');
    return assets;
}
export async function gameAssetManifest(root) {
    const entries = [];
    for (const e of await listGameAssets(root)) {
        const bytes = await readFile(join(root, e.path));
        entries.push({ ...e, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    }
    return { version: 1, entries };
}
