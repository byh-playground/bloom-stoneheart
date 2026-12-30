import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const revision = 'f4ef2121834f833671b990a5be457614974f7aa5';
const require = createRequire(import.meta.url);
const kernel = fileURLToPath(new URL('../src/activity-kernel.js', import.meta.url));
export function compileActivity() {
    const root = resolve(process.env.BLOOM_COMPILER_DIR || '../bloom-compiler');
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    if (head !== revision) throw Error('Expected BLOOM Compiler ' + revision);
    const { build } = require(join(root, 'wasm/build.cjs'));
    const dir = mkdtempSync(join(tmpdir(), 'stone-'));
    try {
        const source = readFileSync(kernel, 'utf8');
        const { adapter, module } = build(source, dir);
        if (!module) throw Error('Missing activity WASM');
        const binary = readFileSync(join(dir, 'game.wasm'));
        console.log('BLOOM Compiler', head, binary.length, createHash('sha256').update(binary).digest('hex'));
        const generated = readFileSync(adapter, 'utf8');
        const js = source.replace('export function createDistances(', 'function referenceDistances(');
        return (
            js +
            '\n' +
            generated +
            '\n' +
            factory.toString() +
            '\nexport const createDistances = capacity => factory(capacity, "' +
            binary.toString('base64') +
            '",createActivity,referenceDistances);'
        );
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}
function factory(capacity, bytes, create, reference) {
    if (typeof WebAssembly === 'undefined') return reference(capacity);
    let module;
    try {
        module = new WebAssembly.Module(Uint8Array.from(atob(bytes), (ch) => ch.charCodeAt(0)));
    } catch (err) {
        if (!(err instanceof WebAssembly.CompileError)) throw err;
        return reference(capacity);
    }
    const api = create(module, capacity, 1),
        output = api.buffers[0];
    return {
        engine: 'bloom-wasm',
        run(x, y, cx, cy, n) {
            const out = output.subarray(0, n);
            api.distance2(out, x.subarray(0, n), y.subarray(0, n), cx, cy);
            return out;
        },
    };
}
