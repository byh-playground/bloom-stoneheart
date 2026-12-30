import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertNonworse } from './preview-tube-lint-debt.mjs';

// Exact legacy diagnostics for the short biped dry vein tangent only. New
// tangent owner and current physical regression remain strict.
const BASE = '18d2863778d33d073951c9fd5d02f40ccd1765c1';
const LEGACY = [{ path: 'src/world.js', afterBlob: 'f605fbf7b472d942eabea00421d64393591bb535', count: 38 }];
const REQUIRED = [
    ...LEGACY.map((q) => q.path),
    'src/walking-contact-tangent.js',
    'tests/current/short-biped-vein-tangent.test.mjs',
];
const RECEIPT = 'tools/preview-short-tangent-lint-receipt.json';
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
    const reviewedHashes = [
        'd4c68be3b811d4e9ded703d60f9e14f939f405ae4a3ec291d6b6be112572ee30',
        '71a80e7eb3dac692c16840a278ede4b3f2078b8a41f9967af7a1c091ef25569e',
    ];
    if (sha(before) !== reviewedHashes[0] || sha(after) !== reviewedHashes[1])
        throw Error('Reviewed exact short tangent lint receipt changed: ' + path);
    assertNonworse(beforeReport, afterReport, before, after);
    if (beforeReport.bloom.length !== count || afterReport.bloom.length !== count)
        throw Error('Reviewed short tangent legacy diagnostics differ: ' + path);
    return { path, afterBlob, beforeSha256: sha(before), afterSha256: sha(after), beforeReport, afterReport };
}
export async function makeReviewedShortTangentReceipt(immutable = false) {
    const [file] = await Promise.all(LEGACY.map((q) => fileReceipt(q, immutable)));
    return {
        base: BASE,
        path: file.path,
        beforeSha256: file.beforeSha256,
        afterSha256: file.afterSha256,
        beforeReport: file.beforeReport,
        afterReport: file.afterReport,
        afterBlob: file.afterBlob,
    };
}
export async function verifyReviewedShortTangentDebt(base, files) {
    if (base !== BASE || !REQUIRED.every((p) => files.includes(p))) return files;
    const expected = JSON.parse(readFileSync(RECEIPT, 'utf8')),
        actual = await makeReviewedShortTangentReceipt();
    if (JSON.stringify(expected) !== JSON.stringify(actual))
        throw Error('Reviewed exact short tangent lint receipt changed');
    for (const q of [actual]) {
        console.log(
            'PREVIEW_ONLY_EXISTING_SHORT_TANGENT_LEGACY_DEBT',
            q.path,
            q.beforeReport.bloom.length + ' -> ' + q.afterReport.bloom.length,
        );
        for (const row of q.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    }
    console.log(
        'Strict changed lint remains FAIL; exact inherited world file only; new tangent owner and tests are strict.',
    );
    return files.filter((p) => !LEGACY.some((q) => q.path === p));
}
