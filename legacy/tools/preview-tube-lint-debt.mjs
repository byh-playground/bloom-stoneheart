import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// One reviewed progress-blocking fix, not a general lint exception. A
// different base, file, source hash or report always takes the strict path.
const RECEIPT = 'tools/preview-tube-lint-receipt.json';
const BASE = '83616219151ad33549fd7243e7f10f0ae6940b42';
const FILE = 'src/world.js';
const VEIN_BASE = '9dff8a51c0aa68e34c3ad750fff08d731ad053fd';
const VEIN_RECEIPT = 'tools/preview-vein-lint-receipt.json';
const normalize = (s) => s.replaceAll('\r\n', '\n');
const sha = (s) => createHash('sha256').update(normalize(s)).digest('hex');
const gitSource = (commit) => execFileSync('git', ['show', `${commit}:${FILE}`], { encoding: 'utf8' });
const exactReport = (result) =>
    result.flatMap(({ messages }) =>
        messages.map(({ ruleId, severity, message, line, column }) => ({ ruleId, severity, message, line, column })),
    );
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function reportSource(source) {
    const common = { cwd: process.cwd() };
    const basic = new ESLint({ ...common, overrideConfigFile: resolve('eslint.config.js') });
    const bloom = new ESLint({ ...common, overrideConfigFile: resolve('eslint.bloom.config.mjs') });
    const filePath = resolve(FILE);
    return {
        basic: exactReport(await basic.lintText(source, { filePath })),
        bloom: exactReport(await bloom.lintText(source, { filePath })),
    };
}

function fingerprint(report, source) {
    const lines = normalize(source).split('\n');
    return report.map(({ ruleId, severity, message, line }) => {
        const numeric =
            ruleId === 'max-lines' || ruleId === 'max-lines-per-function'
                ? /too many lines \((\d+)\)/.exec(message)
                : ruleId === 'sonarjs/cognitive-complexity'
                  ? /Complexity from (\d+) to/.exec(message)
                  : null;
        if (!numeric || severity !== 2) throw Error(`Unexpected legacy diagnostic: ${ruleId}: ${message}`);
        // Report line identifies the actual function/method/arrow in both
        // source versions. Whole-file max-lines has no function location.
        const anchor = ruleId === 'max-lines' ? FILE : lines[line - 1].trim();
        return {
            ruleId,
            anchor,
            shape: message.replace(numeric[0], numeric[0].replace(numeric[1], '#')),
            value: +numeric[1],
        };
    });
}
export function assertNonworse(before, after, sourceBefore, sourceAfter) {
    if ([...before.basic, ...after.basic].some((x) => x.severity !== 1)) throw Error('Basic errors may not be waived');
    const basicAvailable = before.basic.map(({ ruleId, message }) => ({ ruleId, message }));
    for (const { ruleId, message } of after.basic) {
        const i = basicAvailable.findIndex((x) => x.ruleId === ruleId && x.message === message);
        if (i < 0) throw Error(`New basic warning: ${ruleId}: ${message}`);
        basicAvailable.splice(i, 1);
    }
    const available = fingerprint(before.bloom, sourceBefore);
    for (const row of fingerprint(after.bloom, sourceAfter)) {
        const i = available.findIndex(
            (x) => x.ruleId === row.ruleId && x.anchor === row.anchor && x.shape === row.shape && x.value >= row.value,
        );
        if (i < 0) throw Error(`New or worsened legacy violation: ${JSON.stringify(row)}`);
        available.splice(i, 1);
    }
}
async function makeWorldReceipt(base) {
    const before = gitSource(base),
        after = readFileSync(FILE, 'utf8');
    const beforeReport = await reportSource(before),
        afterReport = await reportSource(after);
    assertNonworse(beforeReport, afterReport, before, after);
    return { base, path: FILE, beforeSha256: sha(before), afterSha256: sha(after), beforeReport, afterReport };
}
export async function makeReviewedReceipt() {
    return makeWorldReceipt(BASE);
}
export async function makeReviewedVeinReceipt() {
    return makeWorldReceipt(VEIN_BASE);
}
export async function verifyReviewedVeinDebt(base, files) {
    if (base !== VEIN_BASE || !files.includes('src/vein-lifecycle.js') || !files.includes(FILE)) return files;
    const receipt = JSON.parse(readFileSync(VEIN_RECEIPT, 'utf8')),
        actual = await makeReviewedVeinReceipt();
    if (!same(receipt, actual)) throw Error('Reviewed exact vein lint receipt changed');
    if (actual.beforeReport.bloom.length !== 46 || actual.afterReport.bloom.length !== 41)
        throw Error('Reviewed vein structural reduction changed');
    console.log('PREVIEW_ONLY_EXISTING_LEGACY_VEIN_DEBT', FILE, 'base:', VEIN_BASE, '46 -> 41');
    for (const row of actual.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    console.log(
        'Strict changed-file lint remains FAIL; new vein module separately strict and all inherited actual diagnostics nonworsened.',
    );
    return files.filter((p) => p !== FILE);
}
export async function verifyReviewedTubeDebt(base, files) {
    if (base !== BASE || !files.includes(FILE)) return files;
    const receipt = JSON.parse(readFileSync(RECEIPT, 'utf8'));
    const got = await makeReviewedReceipt();
    if (!same(receipt, got)) throw Error('Reviewed exact tube lint receipt changed');
    console.log('PREVIEW_ONLY_EXISTING_LEGACY_LINT_DEBT', FILE, 'base:', BASE);
    console.log('Strict changed-file lint remains FAIL; exact inherited nonworsened diagnostics:');
    for (const row of got.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    return files.filter((p) => p !== FILE);
}
