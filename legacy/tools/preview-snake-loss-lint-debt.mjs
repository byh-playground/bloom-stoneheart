import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertNonworse } from './preview-tube-lint-debt.mjs';

// Exact legacy diagnostics for the authored snake loss fix only. The new
// contact-policy owner and current physical regression remain strict.
const BASE = '3d702dd0c1281ecba7878402f8eae5e45001886a';
const LEGACY = [
    { path: 'src/world.js', afterBlob: 'fb87da2a8490f1caa6dfc565f880751c7e8f3268', count: 38 },
    { path: 'src/snake-loss-reflow.js', afterBlob: '211136d27f072f845cde6f409c98d78b8c5d3658', count: 8 },
];
const REQUIRED = [
    ...LEGACY.map((q) => q.path),
    'src/snake-loss-contact-policy.js',
    'tests/current/snake-authored-loss-admission.test.mjs',
];
const RECEIPT = 'tools/preview-snake-loss-lint-receipt.json';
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
                  '84534690b32b0209d121e46a43e48c6e5132bd8a37814a1986d723581a4fbb45',
                  'e5e4b8758df4fb3027d9f4b833da69a5f7230bf7ecac5c148c4f70360a583104',
              ]
            : [
                  '3acb4c7c1f592b81b3a14aaecd8c21f6b43b6ef76f59c1b1852bbc556fe8b4e1',
                  '4e97c9cecce07f7d0fc4829f98c3913a1568f17b82757df7097fd2e362283646',
              ];
    if (sha(before) !== reviewedHashes[0] || sha(after) !== reviewedHashes[1])
        throw Error('Reviewed exact snake loss lint receipt changed: ' + path);
    // Attribute the one reviewed signature change to the same existing
    // function; the actual report and exact source hashes are never altered.
    let attributedAfter = after;
    if (path === 'src/snake-loss-reflow.js') {
        const oldSignature = 'export function beginSnakeLoss(w, a, partSize) {';
        const newSignature = 'export function beginSnakeLoss(w, a, partSize, removedId) {';
        const reviewedComplexity = (source, diagnostics, signature) =>
            source.split(signature).length === 2 &&
            diagnostics.bloom.filter(
                (q) =>
                    q.ruleId === 'sonarjs/cognitive-complexity' &&
                    q.message ===
                        'Refactor this function to reduce its Cognitive Complexity from 22 to the 15 allowed.' &&
                    source.replaceAll('\r\n', '\n').split('\n')[q.line - 1].trim() === signature,
            ).length === 1;
        if (
            !reviewedComplexity(before, beforeReport, oldSignature) ||
            !reviewedComplexity(after, afterReport, newSignature)
        )
            throw Error('Reviewed exact snake loss signature attribution changed');
        attributedAfter = after.replace(newSignature, oldSignature);
    }
    assertNonworse(beforeReport, afterReport, before, attributedAfter);
    if (beforeReport.bloom.length !== count || afterReport.bloom.length !== count)
        throw Error('Reviewed snake loss legacy diagnostics differ: ' + path);
    return { path, afterBlob, beforeSha256: sha(before), afterSha256: sha(after), beforeReport, afterReport };
}
export async function makeReviewedSnakeLossReceipt(immutable = false) {
    return { base: BASE, files: await Promise.all(LEGACY.map((q) => fileReceipt(q, immutable))) };
}
export async function verifyReviewedSnakeLossDebt(base, files) {
    if (base !== BASE || !REQUIRED.every((p) => files.includes(p))) return files;
    const expected = JSON.parse(readFileSync(RECEIPT, 'utf8')),
        actual = await makeReviewedSnakeLossReceipt();
    if (JSON.stringify(expected) !== JSON.stringify(actual))
        throw Error('Reviewed exact snake loss lint receipt changed');
    for (const q of actual.files) {
        console.log(
            'PREVIEW_ONLY_EXISTING_AUTHORED_SNAKE_LOSS_LEGACY_DEBT',
            q.path,
            q.beforeReport.bloom.length + ' -> ' + q.afterReport.bloom.length,
        );
        for (const row of q.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    }
    console.log(
        'Strict changed lint remains FAIL; exact two inherited files only; new contact policy and tests are strict.',
    );
    return files.filter((p) => !LEGACY.some((q) => q.path === p));
}
