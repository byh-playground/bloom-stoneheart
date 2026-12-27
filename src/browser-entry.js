import { startGame } from './main.js';

async function bootstrap() {
    const root = new URL('../', import.meta.url);
    const [release, assets] = await Promise.all([
        fetch(new URL('gamekit-release.json', root)).then((r) => {
            if (!r.ok) throw Error('Browser release manifest unavailable');
            return r.json();
        }),
        fetch(new URL('asset-manifest.json', root)).then((r) => {
            if (!r.ok) throw Error('Asset manifest unavailable');
            return r.json();
        }),
    ]);
    if (release.version !== 1 || assets.version !== 1) throw Error('Unsupported StoneHeart browser release');
    const runtime = release.entries['src/runtime.js'],
        worker = release.entries['src/gamekit/simulation-host-worker.js'];
    if (!runtime || !worker || !release.files[runtime] || !release.files[worker])
        throw Error('Missing verified GameKit worker entries');
    globalThis.STONE_WATER_GALLERY = true;
    globalThis.STONE_WATER_REEF = true;
    globalThis.STONE_ASSETS = Object.fromEntries(assets.entries.map((e) => [e.key, new URL(e.path, root).href]));
    globalThis.STONE_RUNTIME = new URL(runtime, root).href;
    globalThis.STONE_WORKER = new URL(worker, root).href;
    await startGame();
}
try {
    await bootstrap();
} catch (error) {
    document.querySelector('#caption').textContent = error.message;
    globalThis.BloomGameLoader?.reportFailure(error);
    throw error;
}
