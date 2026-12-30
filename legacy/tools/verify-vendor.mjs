import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function json(path) {
    return JSON.parse(await readFile(join(ROOT, path), 'utf8'));
}
export async function verifyVendor() {
    const lock = await json('gamekit.lock.json'),
        names = Object.keys(lock.modules).sort(),
        actual = (await readdir(join(ROOT, 'src/gamekit')))
            .filter((f) => f.endsWith('.js'))
            .map((f) => f.slice(0, -3))
            .sort();
    const tagException = lock.tagConventionException;
    const tagMatches =
        lock.tag === lock.version ||
        (lock.tag === 'v' + lock.version &&
            !!tagException?.reason &&
            !!tagException.scope &&
            /^[0-9a-f]{40}$/.test(lock.distributionCommit) &&
            lock.distributionCommit === tagException.releaseCommit &&
            /^[0-9a-f]{40}$/.test(tagException.manifestGitBlob));
    if (!/^\d+\.\d+\.\d+$/.test(lock.version) || !tagMatches || JSON.stringify(names) !== JSON.stringify(actual))
        throw Error('GameKit module inventory mismatch');
    let exact = 0,
        exceptions = 0;
    for (const name of names) {
        const bytes = await readFile(join(ROOT, 'src/gamekit', name + '.js')),
            h = sha(bytes),
            url = 'https://cdn.jsdelivr.net/gh/byh-playground/bloom-gamekit@' + lock.tag + '/' + name + '.js';
        if (lock.modules[name] !== url || h !== lock.vendoredSha256[name])
            throw Error('GameKit vendored hash/immutable URL mismatch ' + name);
        if (h === lock.sha256[name]) {
            if (lock.localExceptions[name]) throw Error('Stale local exception ' + name);
            exact++;
        } else {
            if (!lock.localExceptions[name]?.reason || !lock.localExceptions[name]?.proof)
                throw Error('Undocumented GameKit patch ' + name);
            exceptions++;
        }
    }
    const pins = await json('tools/vendor/gamekit/pin.json');
    for (const [name, q] of Object.entries(pins))
        if (sha(await readFile(join(ROOT, 'tools/vendor/gamekit', name))) !== q.sha256)
            throw Error('GameKit tool hash mismatch ' + name);
    const lint = await json('tools/vendor/bloom-lint/pin.json');
    for (const [name, h] of Object.entries(lint.files))
        if (sha(await readFile(join(ROOT, 'tools/vendor/bloom-lint', name))) !== h)
            throw Error('BLOOM lint tool hash mismatch ' + name);
    return { exact, exceptions, officialBuildTools: 2, lintProcessor: 1, bloomTools: Object.keys(lint.files).length };
}
const result = await verifyVendor();
console.log('Vendor provenance', result);
