import { ESLint } from 'eslint';
import { format, resolveConfig } from 'prettier';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE = '33c99443cf36cbd1b712cc67fad8b61b2d70218e';
const RECEIPT = 'tools/preview-gamekit-082-lint-receipt.json';
const normalize = (x) => x.replaceAll('\r\n', '\n');
const digest = (x) => createHash('sha256').update(normalize(x)).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function resultRows(result) {
    return result.flatMap(({ messages }) =>
        messages.map(({ ruleId, severity, message, line, column }) => ({ ruleId, severity, message, line, column })),
    );
}
function makeLint() {
    const cwd = process.cwd();
    return {
        basic: new ESLint({ cwd, overrideConfigFile: resolve('eslint.config.js') }),
        bloom: new ESLint({ cwd, overrideConfigFile: resolve('eslint.bloom.config.mjs') }),
    };
}
async function reports(lint, path, text) {
    const options = { filePath: resolve(path) };
    return {
        basic: resultRows(await lint.basic.lintText(text, options)),
        bloom: resultRows(await lint.bloom.lintText(text, options)),
    };
}
function fingerprint(row, source, path) {
    const { ruleId, severity, message, line } = row;
    const value =
        ruleId === 'max-lines' || ruleId === 'max-lines-per-function'
            ? /too many lines \((\d+)\)/.exec(message)
            : ruleId === 'sonarjs/cognitive-complexity'
              ? /Complexity from (\d+) to/.exec(message)
              : null;
    if (!value || severity !== 2) throw Error(`Unexpected migration lint diagnostic: ${path}: ${ruleId}: ${message}`);
    // The one authorised migration replaces host Math calls with pinned M.
    // A function's same declaration remains identifiable after formatting.
    const anchor =
        ruleId === 'max-lines' ? path : normalize(source).split('\n')[line - 1].trim().replace(/\bM\./g, 'Math.');
    return { ruleId, anchor, shape: message.replace(value[0], value[0].replace(value[1], '#')), value: +value[1] };
}
function assertBasic(before, after, path) {
    if ([...before, ...after].some((x) => x.severity !== 1))
        throw Error('Basic lint error cannot be accepted: ' + path);
    const available = before.map(({ ruleId, message }) => ({ ruleId, message }));
    for (const { ruleId, message } of after) {
        const i = available.findIndex((x) => x.ruleId === ruleId && x.message === message);
        if (i < 0) throw Error(`New basic warning: ${path}: ${message}`);
        available.splice(i, 1);
    }
}
export function migrationMetricDiff(before, after, sourceBefore, sourceAfter, path) {
    assertBasic(before.basic, after.basic, path);
    const candidates = before.bloom.map((r) => fingerprint(r, sourceBefore, path)),
        growth = [];
    for (const row of after.bloom.map((r) => fingerprint(r, sourceAfter, path))) {
        const eligible = candidates
            .map((x, i) => ({ x, i }))
            .filter(({ x }) => x.ruleId === row.ruleId && x.anchor === row.anchor && x.shape === row.shape);
        // Pick the nearest corresponding exact old metric; duplicate anonymous
        // declarations cannot silently reuse the same original diagnostic.
        eligible.sort((a, b) => Math.abs(a.x.value - row.value) - Math.abs(b.x.value - row.value) || a.i - b.i);
        const matched = eligible[0];
        if (!matched) throw Error(`New normalized structure diagnostic: ${path}: ${JSON.stringify(row)}`);
        const old = matched.x;
        candidates.splice(matched.i, 1);
        if (row.value > old.value) {
            if (row.ruleId === 'sonarjs/cognitive-complexity')
                throw Error(`Increased cognitive complexity: ${path}: ${JSON.stringify(row)}`);
            growth.push({ ruleId: row.ruleId, anchor: row.anchor, before: old.value, after: row.value });
        }
    }
    return growth;
}
async function oneReceipt(lint, path) {
    if (!/^src\/[\w/-]+\.js$/.test(path) || path.startsWith('src/gamekit/'))
        throw Error('Invalid scoped migration source: ' + path);
    const original = execFileSync('git', ['show', `${BASE}:${path}`], { encoding: 'utf8' }),
        current = readFileSync(path, 'utf8');
    const opts = await resolveConfig(resolve(path));
    const originalFormatted = await format(original, { ...opts, filepath: resolve(path) }),
        currentFormatted = await format(current, { ...opts, filepath: resolve(path) });
    if (normalize(currentFormatted) !== normalize(current))
        throw Error('Migration candidate must be formatted: ' + path);
    const raw = await reports(lint, path, original),
        canonical = await reports(lint, path, originalFormatted),
        actual = await reports(lint, path, current);
    const metricGrowth = migrationMetricDiff(canonical, actual, originalFormatted, current, path);
    if (!actual.bloom.length) throw Error('Strict-clean file does not need migration receipt: ' + path);
    return {
        path,
        originalSha256: digest(original),
        canonicalSha256: digest(originalFormatted),
        candidateSha256: digest(current),
        raw,
        canonical,
        actual,
        metricGrowth,
    };
}
export async function makeMigrationReceipt(paths) {
    if (!Array.isArray(paths) || !paths.length || new Set(paths).size !== paths.length)
        throw Error('Exact reviewed source paths required');
    const lint = makeLint(),
        files = [];
    for (const path of [...paths].sort()) files.push(await oneReceipt(lint, path));
    return { base: BASE, files };
}
export async function verifyReviewedGameKit082Debt(base, files) {
    if (base !== BASE || !files.includes('src/simulation-contract.js')) return files;
    const receipt = JSON.parse(readFileSync(RECEIPT, 'utf8')),
        paths = receipt.files.map((x) => x.path);
    if (paths.some((p) => !files.includes(p))) throw Error('Reviewed migration source inventory changed');
    const actual = await makeMigrationReceipt(paths);
    if (!same(receipt, actual)) throw Error('Exact reviewed 0.82 lint receipts changed');
    for (const f of actual.files) {
        console.log(
            'PREVIEW_ONLY_REVIEWED_082_LEGACY_DEBT',
            f.path,
            'raw',
            f.raw.bloom.length,
            'canonical',
            f.canonical.bloom.length,
            'actual',
            f.actual.bloom.length,
        );
        for (const row of f.actual.bloom) console.log(row.ruleId, row.line, row.column, row.message);
        for (const row of f.metricGrowth) console.log('Reviewed exact line metric change', JSON.stringify(row));
    }
    console.log(
        'Strict changed-file and full lint remain FAIL; receipts are scoped to this exact base and candidate source only.',
    );
    return files.filter((p) => !paths.includes(p));
}
