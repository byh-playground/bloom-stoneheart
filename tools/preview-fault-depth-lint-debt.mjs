import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as prettier from 'prettier';
import { assertNonworse } from './preview-tube-lint-debt.mjs';

const BASE = 'fbf706bd19bf14b014e7cc75155cfdfd2e5769f4';
const MESH_BASE = '8a5b2ad9f3c37bab1ea3e4b2c8c215d8c4e30f8c';
const BEFORE_BLOB = '871489ef398db85eb0ee6c39577fafc7deb7a326';
const FILE = 'src/fault-render.js';
const BLOB = '11cdb5e16c59b24e0235e41e12a3210e85e31d29';
const RECEIPT = 'tools/preview-fault-depth-lint-receipt.json';
const REQUIRED = [
    FILE,
    'src/render/fault-deck-depth.js',
    'src/render/fault-deck-raster.js',
    'src/render/fault-cutaway-mask.js',
    'tests/current/fault-deck-depth.test.mjs',
];
const sha = (s) => createHash('sha256').update(s).digest('hex');
const exact = (result) =>
    result.flatMap(({ messages }) =>
        messages.map(({ ruleId, severity, message, line, column }) => ({ ruleId, severity, message, line, column })),
    );
async function report(source) {
    const cwd = process.cwd(),
        filePath = resolve(FILE);
    const basic = new ESLint({ cwd, overrideConfigFile: resolve('eslint.config.js') });
    const bloom = new ESLint({ cwd, overrideConfigFile: resolve('eslint.bloom.config.mjs') });
    return {
        basic: exact(await basic.lintText(source, { filePath })),
        bloom: exact(await bloom.lintText(source, { filePath })),
    };
}
export async function makeReviewedFaultDepthReceipt(immutable = false) {
    const before = execFileSync('git', ['show', BASE + ':' + FILE], { encoding: 'utf8' });
    const after = immutable
        ? execFileSync('git', ['cat-file', 'blob', BLOB], { encoding: 'utf8' })
        : readFileSync(FILE, 'utf8');
    if (
        sha(before) !== '713ff157acc03da8c0c3594b5faa359b88fc328bb863a7ed75a4fbeeba2d3d61' ||
        sha(after) !== '1b5cc737c738a4c65b93beb3c690633f85cf6d056b73db3b84b813d6f63b3fcc'
    )
        throw Error('Exact fault depth lint receipt source changed');
    const formatted = await prettier.format(before, {
        ...(await prettier.resolveConfig(resolve(FILE))),
        filepath: resolve(FILE),
    });
    const beforeReport = await report(before),
        formattedReport = await report(formatted),
        afterReport = await report(after);
    // Normalize only these exact reviewed declaration anchors; same cognitive-26
    // function, existing destructured input moved into its first statements.
    const priorAnchor = 'export function renderFault({',
        nextAnchor = 'export function renderFault(options) {';
    if (!formatted.includes(priorAnchor) || !after.includes(nextAnchor))
        throw Error('Exact renderFault signature changed');
    assertNonworse(formattedReport, afterReport, formatted.replace(priorAnchor, nextAnchor), after);
    if (beforeReport.bloom.length !== 12 || formattedReport.bloom.length !== 13 || afterReport.bloom.length !== 10)
        throw Error('Exact fault depth lint report inventory changed');
    return {
        base: BASE,
        path: FILE,
        beforeSha256: sha(before),
        formattedSha256: sha(formatted),
        afterSha256: sha(after),
        beforeReport,
        formattedReport,
        afterReport,
        afterBlob: BLOB,
    };
}
export async function verifyReviewedFaultDepthDebt(base, files) {
    if (![BASE, MESH_BASE].includes(base) || !REQUIRED.every((p) => files.includes(p))) return files;
    if (execFileSync('git', ['rev-parse', base + ':' + FILE], { encoding: 'utf8' }).trim() !== BEFORE_BLOB)
        throw Error('Exact pre-integration source blob changed');
    const expected = JSON.parse(readFileSync(RECEIPT, 'utf8')),
        actual = await makeReviewedFaultDepthReceipt();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) throw Error('Exact fault depth lint receipt changed');
    console.log(
        'PREVIEW_ONLY_EXISTING_FAULT_DEPTH_LEGACY_DEBT',
        FILE,
        '12 original / 13 canonical-format -> 10; cognitive nonworsened; strict changed lint remains FAIL',
    );
    for (const row of actual.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    return files.filter((p) => p !== FILE);
}
