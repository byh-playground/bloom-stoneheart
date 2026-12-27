import { run } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const manifest = JSON.parse(readFileSync(resolve(root, 'tests/manifest.json'), 'utf8'));
const baselineHashes = {
    'current/time-rate-physical.test.mjs': 'be90f97d271a7efff3c089c6de5fe00e8dcf04dc5f76314407375e4e98899ced',
    'current/quad-support-motion.test.mjs': '3362cc1d4011b9f67717d7e3947ce4a5cf1f002f631ed11c48c50599c90bacac',
    'current/spider-strafe.test.mjs': 'e3b444dc0e0c96673fcf056394b880746e1736e68e3137ff442b960ac454443f',
    'current/bare-core-clearance.test.mjs': '38e42109120de17936989053f2ba46a295848e6a53425e5ccd772940e907a094',
};
const critical = 'current/bare-core-clearance.test.mjs';
const criticalNames = new Set([
    'existing active-circle predicate and monotone tangent reject wrong direction, new penetration and larger travel',
    'controlled ordinary bare roots of all four forms escape actual prior overlap by requested movement with no new penetration',
    'controlled static launch authority rejects known invalid circle trajectory without any sacrifice; clear heading remains available',
]);
const expression = (x) => 'The expression evaluated to a falsy value: ' + x;
const known = [
    [
        'current/time-rate-physical.test.mjs',
        'all forms actual same-ID normal travel over three seconds uses real finite sockets and supports',
        152,
        16,
        'form 2 travel 336.69172787760704',
        false,
    ],
    [
        'current/quad-support-motion.test.mjs',
        'real quad forelimb supports upper body load, same serial shot/impact, retreat and no foreign sphere penetration',
        136,
        12,
        expression('assert.ok(q.a.x < 1350 && q.a.y > 500)'),
        false,
    ],
    [
        'current/spider-strafe.test.mjs',
        'actual eight-foot spider keeps the same existing aim hysteresis while independent native input strafes, reverses and exits',
        236,
        12,
        expression('assert.ok(side.length > 20)'),
        false,
    ],
    [
        'current/spider-strafe.test.mjs',
        'alternate earlier actual input retains strict anchor contact and exposes nominal-to-real floor touchdown separately',
        298,
        12,
        expression('assert.ok(w && w.old.gap > 2 && w.d < 0.2)'),
        undefined,
    ],
];
const fail = (message) => {
    throw Error(message);
};
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const rel = (file) => (file ? relative(resolve(root, 'tests'), file).replaceAll('\\', '/') : '');
const normalized = (message) => String(message).replace(/\s+/g, ' ').trim();
const entry = (file) => resolve(root, 'tests', file);

if (
    manifest.current.length !== 36 ||
    new Set(manifest.current).size !== 36 ||
    manifest.contracts.some((p) => !manifest.current.includes(p))
)
    fail('Initial preview current/contract inventory changed');
for (const [file, hash] of Object.entries(baselineHashes)) {
    if (!manifest.current.includes(file) || !manifest.contracts.includes(file) || sha(entry(file)) !== hash)
        fail('Preview witness source changed or removed: ' + file);
}

const matching = new Set(),
    passedCritical = new Set(),
    files = new Set(),
    failures = [],
    unexpected = [];
let final;
const stream = run({ files: manifest.current.map(entry), concurrency: 1 });
for await (const event of stream) {
    const d = event.data;
    if (event.type === 'test:summary') {
        if (!d.file) final = d.counts;
    }
    if (event.type === 'test:pass' || event.type === 'test:fail') files.add(rel(d.entryFile ?? d.file));
    if (event.type === 'test:pass') {
        if (d.skip || d.todo) unexpected.push('Unexpected skip/todo: ' + d.name);
        if (rel(d.file) === critical) passedCritical.add(d.name);
    }
    if (event.type !== 'test:fail') continue;
    const file = rel(d.file),
        e = d.details?.error,
        cause = e?.cause,
        message = normalized(cause?.message ?? e?.message);
    const match = known.findIndex(
        ([path, name, line, col, msg, actual]) =>
            path === file &&
            name === d.name &&
            e?.failureType === 'testCodeFailure' &&
            cause?.code === 'ERR_ASSERTION' &&
            cause.expected === true &&
            Object.is(cause.actual, actual) &&
            cause.operator === '==' &&
            normalized(cause.message) === msg &&
            String(cause.stack).includes(pathToFileURL(entry(path)).href + ':' + line + ':' + col),
    );
    const report = {
        file,
        test: normalized(d.name),
        assertion: message,
        classification: match >= 0 ? 'KNOWN_NONBLOCKING_FAIL' : 'BLOCKING_FAIL',
    };
    console.log(report.classification, file, normalized(d.name), message);
    failures.push(report);
    if (match < 0 || matching.has(match))
        unexpected.push('Unexpected or duplicate failed assertion: ' + file + ' ' + d.name);
    else matching.add(match);
}
const expectedFiles = new Set(manifest.current);
if (files.size !== expectedFiles.size || [...expectedFiles].some((x) => !files.has(x)))
    unexpected.push(
        'Current file result mismatch: missing ' +
            [...expectedFiles].filter((x) => !files.has(x)).join(', ') +
            '; unexpected ' +
            [...files].filter((x) => !expectedFiles.has(x)).join(', '),
    );
if (matching.size !== known.length || failures.length !== known.length)
    unexpected.push('Original known failure set changed; review the explicit preview exception');
if ([...criticalNames].some((name) => !passedCritical.has(name)))
    unexpected.push('Missing passing actual bare-core regression');
if (
    !final ||
    final.tests !== 91 ||
    final.passed !== 87 ||
    final.failed !== 4 ||
    final.cancelled ||
    final.skipped ||
    final.todo
)
    unexpected.push('Initial full current suite counts changed');
const summary = {
    strictCurrent: 'FAIL',
    previewGate: unexpected.length ? 'FAIL' : 'PASS_WITH_4_EXPLICIT_NONBLOCKING_FAILURES',
    counts: final,
    failures,
    unexpected,
};
mkdirSync(resolve(root, 'release'), { recursive: true });
writeFileSync(resolve(root, 'release/preview-verification.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        '# Initial preview correctness gate\n\nStrict current suite: **FAIL**. Preview: **' +
            summary.previewGate +
            '**.\n\n' +
            failures
                .map((r) => '- ' + r.classification + ': ' + r.file + ' / ' + r.test + ' / ' + r.assertion)
                .join('\n') +
            '\n\n' +
            unexpected.map((x) => '- BLOCKING: ' + x).join('\n') +
            '\n',
    );
if (unexpected.length) process.exitCode = 1;
