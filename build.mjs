import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const bundle = async (name, define = {}) =>
    (
        await build({
            entryPoints: ['src/' + name + '.js'],
            bundle: true,
            write: false,
            minify: true,
            format: 'iife',
            target: 'es2022',
            define,
        })
    ).outputFiles[0].text;
export const script = await bundle('client', { WORKER_SOURCE: JSON.stringify(await bundle('worker')) });
mkdirSync('dist', { recursive: true });
writeFileSync(
    'dist/Stoneheart-Core.html',
    readFileSync('index.html', 'utf8').replace('/*APP*/', () => script.replace(/<\/script/gi, '<\\/script')) +
        '\n<!--' +
        readFileSync('node_modules/three/LICENSE', 'utf8') +
        '-->',
);
