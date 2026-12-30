import { compileActivity } from './compile-activity.mjs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { singleHtmlScript } from './single-html.mjs';
import { embeddedGameAssets } from './assets.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const FLAGS = process.argv.slice(2);
if (FLAGS.some((flag) => flag !== '--formlab')) throw Error('Unknown standalone build argument');
const FORM_LAB = FLAGS.includes('--formlab');
const wasm = compileActivity();
const bundle = async (file) =>
    (
        await build({
            entryPoints: [join(ROOT, file)],
            bundle: true,
            plugins: [
                {
                    name: 'bloom-activity',
                    setup(b) {
                        b.onLoad({ filter: /activity-kernel\.js$/ }, () => ({ contents: wasm, loader: 'js' }));
                    },
                },
            ],
            format: 'esm',
            target: 'es2022',
            minify: true,
            write: false,
        })
    ).outputFiles[0].text;
const [assets, main, runtime, worker, html] = await Promise.all([
    embeddedGameAssets(ROOT),
    bundle('src/main.js'),
    bundle('src/runtime.js'),
    bundle('src/gamekit/simulation-host-worker.js'),
    readFile(join(ROOT, 'index.html'), 'utf8'),
]);
if (runtime.includes('applyRecorded') || runtime.includes('replayCursor'))
    throw Error('QA playback must not enter standalone release');
if (html.split('/* GAME */').length !== 2) throw Error('Missing or duplicate standalone template entry');
const script = (FORM_LAB ? 'globalThis.STONE_FORM_LAB=true;' : '') + singleHtmlScript(assets, runtime, worker, main);
const output = Buffer.from(html.replace('/* GAME */', () => script));
const path = join(ROOT, 'release', FORM_LAB ? 'stoneheart-formlab.html' : 'stoneheart.html');
await mkdir(join(ROOT, 'release'), { recursive: true });
await writeFile(path, output);
console.log('StoneHeart standalone', path, output.length, createHash('sha256').update(output).digest('hex'));
