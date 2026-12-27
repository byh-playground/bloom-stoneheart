import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertNonworse } from './preview-tube-lint-debt.mjs';

// Exact legacy diagnostics for the ordinary snake flat handoff only. New
// geometry/snapshot owners and current physical regression remain strict.
const BASE = '78eca8f9f4667da88d838b258faa65742e9b0873';
const LEGACY = [
    { path: 'src/world.js', afterBlob: '84c87f95fbf401ea0e12153d2718e0302fb729c7', count: 38 },
    { path: 'src/rig-snake-motion.js', afterBlob: '7370ba435616b1a14ee313747f98ccd3318ffd3d', count: 8 },
];
const REQUIRED = [
    ...LEGACY.map((q) => q.path),
    'src/ordinary-snake-flat-handoff.js',
    'src/snake-primary-contact-geometry.js',
    'src/walking-pose-snapshot.js',
    'src/actor-root-motion.js',
    'src/snake-loss-contact-policy.js',
    'tests/current/ordinary-snake-flat-handoff.test.mjs',
];
const RECEIPT = 'tools/preview-ordinary-handoff-lint-receipt.json';
const sha = (s) => createHash('sha256').update(s.replaceAll('\r\n', '\n')).digest('hex');
const exact = (result) =>
    result.flatMap(({ messages }) =>
        messages.map(({ ruleId, severity, message, line, column }) => ({ ruleId, severity, message, line, column })),
    );
async function report(path, source) {
    const cwd = process.cwd(),
        filePath = resolve(path);
    const basic = new ESLint({ cwd, overrideConfigFile: resolve('eslint.config.js') });
    const bloom = new ESLint({ cwd, overrideConfigFile: resolve('eslint.bloom.config.mjs') });
    return {
        basic: exact(await basic.lintText(source, { filePath })),
        bloom: exact(await bloom.lintText(source, { filePath })),
    };
}
async function fileReceipt({ path, afterBlob, count }, immutable) {
    const before = execFileSync('git', ['show', BASE + ':' + path], { encoding: 'utf8' });
    const after = immutable
        ? execFileSync('git', ['cat-file', 'blob', afterBlob], { encoding: 'utf8' })
        : readFileSync(path, 'utf8');
    const beforeReport = await report(path, before),
        afterReport = await report(path, after);
    const reviewedHashes =
        path === 'src/world.js'
            ? [
                  'e5e4b8758df4fb3027d9f4b833da69a5f7230bf7ecac5c148c4f70360a583104',
                  'd4c68be3b811d4e9ded703d60f9e14f939f405ae4a3ec291d6b6be112572ee30',
              ]
            : [
                  '234f93a047c1a38b77b0fea5670273f0521431b52ddb593ad8d1eccd202d1d63',
                  'cbd001d259da08aeb91c7fb010eab1c24e71b2b7b5abc5de683e1c4e43d15203',
              ];
    if (sha(before) !== reviewedHashes[0] || sha(after) !== reviewedHashes[1])
        throw Error('Reviewed exact ordinary handoff lint receipt changed: ' + path);
    assertNonworse(beforeReport, afterReport, before, after);
    if (beforeReport.bloom.length !== count || afterReport.bloom.length !== count)
        throw Error('Reviewed ordinary handoff legacy diagnostics differ: ' + path);
    return { path, afterBlob, beforeSha256: sha(before), afterSha256: sha(after), beforeReport, afterReport };
}
export async function makeReviewedOrdinaryHandoffReceipt(immutable = false) {
    return { base: BASE, files: await Promise.all(LEGACY.map((q) => fileReceipt(q, immutable))) };
}
export async function verifyReviewedOrdinaryHandoffDebt(base, files) {
    if (base !== BASE || !REQUIRED.every((p) => files.includes(p))) return files;
    const expected = JSON.parse(readFileSync(RECEIPT, 'utf8')),
        actual = await makeReviewedOrdinaryHandoffReceipt();
    if (JSON.stringify(expected) !== JSON.stringify(actual))
        throw Error('Reviewed exact ordinary handoff lint receipt changed');
    for (const q of actual.files) {
        console.log(
            'PREVIEW_ONLY_EXISTING_ORDINARY_HANDOFF_LEGACY_DEBT',
            q.path,
            q.beforeReport.bloom.length + ' -> ' + q.afterReport.bloom.length,
        );
        for (const row of q.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    }
    console.log(
        'Strict changed lint remains FAIL; exact two inherited files only; new geometry/snapshot owners and tests are strict.',
    );
    return files.filter((p) => !LEGACY.some((q) => q.path === p));
}
