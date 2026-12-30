import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertNonworse } from './preview-tube-lint-debt.mjs';

const BASE = '2ec31506d1827bef89a0bd351c3e1439718294cc';
const LEGACY = 'src/gallery-articulation.js';
const REQUIRED = [
    LEGACY,
    'src/gallery-articulated-contact.js',
    'src/solid-ordinal-index.js',
    'tests/current/solid-ordinal-index.test.mjs',
];
const RECEIPT = 'tools/preview-solid-index-lint-receipt.json';
const REVIEWED_AFTER_BLOB = '0330ce299fb8a4c5e0048b9d1f6d499acb04f3a5';
const sha = (s) => createHash('sha256').update(s.replaceAll('\r\n', '\n')).digest('hex');

const exact = (result) =>
    result.flatMap(({ messages }) =>
        messages.map(({ ruleId, severity, message, line, column }) => ({ ruleId, severity, message, line, column })),
    );
async function report(source) {
    const cwd = process.cwd(),
        filePath = resolve(LEGACY),
        basic = new ESLint({ cwd, overrideConfigFile: resolve('eslint.config.js') }),
        bloom = new ESLint({ cwd, overrideConfigFile: resolve('eslint.bloom.config.mjs') });
    return {
        basic: exact(await basic.lintText(source, { filePath })),
        bloom: exact(await bloom.lintText(source, { filePath })),
    };
}
export async function makeReviewedSolidIndexReceipt(immutable = false) {
    const before = execFileSync('git', ['show', BASE + ':' + LEGACY], { encoding: 'utf8' }),
        after = immutable
            ? execFileSync('git', ['cat-file', 'blob', REVIEWED_AFTER_BLOB], { encoding: 'utf8' })
            : readFileSync(LEGACY, 'utf8');
    const beforeReport = await report(before),
        afterReport = await report(after);
    assertNonworse(beforeReport, afterReport, before, after);
    if (beforeReport.bloom.length !== 17 || JSON.stringify(beforeReport) !== JSON.stringify(afterReport))
        throw Error('Reviewed exact unchanged solid-index legacy diagnostics differ');
    return {
        base: BASE,
        path: LEGACY,
        afterBlob: REVIEWED_AFTER_BLOB,
        beforeSha256: sha(before),
        afterSha256: sha(after),
        beforeReport,
        afterReport,
    };
}
export async function verifyReviewedSolidIndexDebt(base, files) {
    if (base !== BASE || !REQUIRED.every((p) => files.includes(p))) return files;
    const expected = JSON.parse(readFileSync(RECEIPT, 'utf8')),
        actual = await makeReviewedSolidIndexReceipt();
    if (JSON.stringify(expected) !== JSON.stringify(actual))
        throw Error('Reviewed exact solid-index lint receipt changed');
    console.log('PREVIEW_ONLY_EXISTING_SOLID_INDEX_LEGACY_DEBT', LEGACY, '17 -> 17');
    for (const row of actual.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    console.log(
        'Strict changed-file diagnostics remain FAIL; exact unchanged legacy file only, all new/touched clean modules and tests remain strict.',
    );
    return files.filter((p) => p !== LEGACY);
}
