import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const source = process.cwd(),
    out = resolve(source, 'release/browser');
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const actual = execFileSync('git', ['rev-parse', 'HEAD'], {
    encoding: 'utf8',
}).trim();
const commit = process.env.GITHUB_SHA ?? actual;
if (commit !== actual || !/^[0-9a-f]{40}$/.test(commit)) throw Error('Release source commit does not match checkout');
const epoch = Number(
    execFileSync('git', ['show', '-s', '--format=%ct', commit], {
        encoding: 'utf8',
    }).trim(),
);
const timestamp = new Date(epoch * 1000)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
const nightly = 'nightly-' + timestamp + '-' + commit.slice(0, 12);
const info = JSON.parse(readFileSync(resolve(source, 'bloom-game.json'), 'utf8'));
if (Object.hasOwn(info, 'nightly')) throw Error('Nightly belongs only in published manifest');
const status = JSON.parse(readFileSync(resolve(source, 'release/preview-verification.json'), 'utf8'));
if (status.previewGate !== 'PASS_WITH_3_EXPLICIT_NONBLOCKING_FAILURES') throw Error('Preview gate not accepted');
const pkg = JSON.parse(readFileSync(resolve(source, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(resolve(source, 'gamekit.lock.json'), 'utf8'));
const files = ['index.html', 'gamekit-release.json', 'asset-manifest.json', 'gamekit.lock.json', 'package.json'];
const metadata = {
    channel: 'nightly',
    commit,
    version: pkg.version,
    gamekitVersion: lock.version,
    nightly,
    verification: status,
    files: Object.fromEntries(files.map((f) => [f, sha(resolve(out, f))])),
};
writeFileSync(resolve(out, 'bloom-game.json'), JSON.stringify({ ...info, nightly }, null, 4) + '\n');
writeFileSync(resolve(out, 'build.json'), JSON.stringify(metadata, null, 4) + '\n');
writeFileSync(resolve(out, '.nojekyll'), '');
console.log('Verified initial preview metadata', commit, nightly);
