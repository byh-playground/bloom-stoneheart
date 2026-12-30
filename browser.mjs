import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, existsSync } from 'node:fs';
import { script } from './build.mjs';
import { buildBrowserRelease, verifyBrowserRelease } from './vendor/gamekit/browser-build.mjs';
const read = (file) => readFileSync(file, 'utf8');
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const lock = JSON.parse(read('gamekit.lock.json'));
for (const [file, pin] of Object.entries(lock.files)) {
    if (digest('vendor/' + file) !== pin.sha256) throw Error('GameKit integrity failed ' + file);
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const commit = existsSync('.git') ? git('rev-parse', 'HEAD') : null;
if (process.env.GITHUB_SHA && process.env.GITHUB_SHA !== commit) throw Error('Commit mismatch');
const info = JSON.parse(read('bloom-game.json'));
if (commit) {
    const date = new Date(Number(git('show', '-s', '--format=%ct', 'HEAD')) * 1000);
    info.nightly = 'nightly-' + date.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z-' + commit.slice(0, 12);
}
const out = 'release/browser';
mkdirSync('release', { recursive: true });
const stage = mkdtempSync('release/stage-');
const write = (name, data) => writeFileSync(stage + '/' + name, data);
const json = (name, obj) => write(name, JSON.stringify(obj, null, 4) + '\n');
try {
    const html = read('index.html')
        .replace('<html lang="ko">', '<html lang="ko"><head>')
        .replace('</style>', '</style></head><body>')
        .replace('<script>/*APP*/</script>', '<script type="module" src="./core.js"></script></body>');
    write('index.html', html);
    write('core.js', script);
    write('THREE-LICENSE.txt', read('node_modules/three/LICENSE'));
    const manifest = await buildBrowserRelease({
        outDir: stage,
        build,
        loader: read('vendor/gamekit/browser-loader.js'),
    });
    if (!manifest.entries['core.js']) throw Error('Missing core entry');
    rmSync(stage + '/core.js');
    json('bloom-game.json', info);
    json('build.json', {
        channel: commit ? 'nightly' : 'local',
        commit,
        version: JSON.parse(read('package.json')).version,
        gamekitVersion: lock.version,
        nightly: info.nightly,
        entry: manifest.entries['core.js'],
        standaloneSha256: digest('dist/Stoneheart-Core.html'),
    });
    await verifyBrowserRelease({ outDir: stage });
    if (read(stage + '/index.html').includes('legacy/')) throw Error('Legacy dependency');
    rmSync(out, { recursive: true, force: true });
    renameSync(stage, out);
} finally {
    rmSync(stage, { recursive: true, force: true });
}
