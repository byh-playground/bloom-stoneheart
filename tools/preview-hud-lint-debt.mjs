import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertNonworse } from './preview-tube-lint-debt.mjs';
const BASE = '85505d70b114ed92006c45e2551b973e4a8a5305';
const FILE = 'src/main.js';
const RECEIPT = 'tools/preview-hud-lint-receipt.json';
const sha = (source) => createHash('sha256').update(source.replaceAll('\r\n', '\n')).digest('hex');
const exact = (result) =>
    result.flatMap(({ messages }) =>
        messages.map(({ ruleId, severity, message, line, column }) => ({ ruleId, severity, message, line, column })),
    );
async function report(source) {
    const common = { cwd: process.cwd() },
        filePath = resolve(FILE);
    const basic = new ESLint({ ...common, overrideConfigFile: resolve('eslint.config.js') });
    const bloom = new ESLint({ ...common, overrideConfigFile: resolve('eslint.bloom.config.mjs') });
    return {
        basic: exact(await basic.lintText(source, { filePath })),
        bloom: exact(await bloom.lintText(source, { filePath })),
    };
}
export async function makeReviewedHudReceipt() {
    const before = execFileSync('git', ['show', `${BASE}:${FILE}`], { encoding: 'utf8' }),
        after = readFileSync(FILE, 'utf8');
    const beforeReport = await report(before),
        afterReport = await report(after);
    assertNonworse(beforeReport, afterReport, before, after);
    if (beforeReport.bloom.length !== 7 || afterReport.bloom.length !== 3 || afterReport.basic.length)
        throw Error('Reviewed HUD main debt reduction changed');
    return { base: BASE, path: FILE, beforeSha256: sha(before), afterSha256: sha(after), beforeReport, afterReport };
}
export async function verifyReviewedHudDebt(base, files) {
    if (base !== BASE || ![FILE, 'src/hud-dom.js', 'src/hud-view.js', 'index.html'].every((p) => files.includes(p)))
        return files;
    const expected = JSON.parse(readFileSync(RECEIPT, 'utf8')),
        actual = await makeReviewedHudReceipt();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) throw Error('Reviewed exact HUD lint receipt changed');
    console.log('PREVIEW_ONLY_EXISTING_LEGACY_HUD_DEBT', FILE, 'base:', BASE, '7 -> 3');
    for (const row of actual.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    console.log(
        'Strict changed-file lint remains FAIL; all new HUD modules strict and exact inherited main diagnostics nonworsened.',
    );
    return files.filter((p) => p !== FILE);
}
