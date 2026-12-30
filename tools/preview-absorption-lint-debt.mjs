import { verifyFirstPull } from './preview-first-pull.mjs';
import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertNonworse } from './preview-tube-lint-debt.mjs';

const BASE = 'b099f09d42388aea7bd6b06760a49eb5fb96a8c3';
const LEGACY = [
    'src/gallery-articulation.js',
    'src/loose-tick-contacts.js',
    'src/loose-tick-proposal.js',
    'src/rig.js',
    'src/snake-insertion.js',
    'src/world.js',
];
const RECEIPT = 'tools/preview-absorption-lint-receipt.json';
// Exactly four inherited functions gained an explicit detached geometry reader.
// Match their reviewed original declaration identity, not arbitrary names/lines.
// The report and both real source hashes remain unchanged.
const REVIEWED_ANCHORS = {
    'src/gallery-articulation.js': [
        [
            'function projectLegArmor(w, p, old, env, j, maxMove, socket, receiver, view = null) {',
            'function projectLegArmor(w, p, old, env, j, maxMove, socket, receiver) {',
        ],
        [
            'function solveLegs(w, p, old, env, maxMove, scale, diagnostic, receiver = null, socket = null, view = null) {',
            'function solveLegs(w, p, old, env, maxMove, scale, diagnostic, receiver = null, socket = null) {',
        ],
    ],
    'src/rig.js': [
        [
            'export function snakeIntake(w, a, rock, geometry = null, view = null) {',
            'export function snakeIntake(w, a, rock, geometry = null) {',
        ],
    ],
    'src/snake-insertion.js': [
        [
            'export function createInsertionGeometry(w, a, view = null) {',
            'export function createInsertionGeometry(w, a) {',
        ],
    ],
};
function comparableAnchors(path, before, after) {
    let result = after;
    for (const [current, original] of REVIEWED_ANCHORS[path] ?? []) {
        if (after.split(current).length !== 2 || before.split(original).length !== 2)
            throw Error('Reviewed declaration identity changed: ' + path);
        result = result.replace(current, original);
    }
    return result;
}

const sha = (source) => createHash('sha256').update(source.replaceAll('\r\n', '\n')).digest('hex');
const exact = (result) =>
    result.flatMap(({ messages }) =>
        messages.map(({ ruleId, severity, message, line, column }) => ({ ruleId, severity, message, line, column })),
    );
async function report(path, source) {
    const common = { cwd: process.cwd() },
        filePath = resolve(path),
        basic = new ESLint({ ...common, overrideConfigFile: resolve('eslint.config.js') }),
        bloom = new ESLint({ ...common, overrideConfigFile: resolve('eslint.bloom.config.mjs') });
    return {
        basic: exact(await basic.lintText(source, { filePath })),
        bloom: exact(await bloom.lintText(source, { filePath })),
    };
}
export async function makeReviewedAbsorptionReceipt(afterRevision = null) {
    const files = [];
    for (const path of LEGACY) {
        const before = execFileSync('git', ['show', BASE + ':' + path], { encoding: 'utf8' }),
            after = afterRevision
                ? execFileSync('git', ['show', afterRevision + ':' + path], { encoding: 'utf8' })
                : readFileSync(path, 'utf8');
        const beforeReport = await report(path, before),
            afterReport = await report(path, after);
        try {
            assertNonworse(beforeReport, afterReport, before, comparableAnchors(path, before, after));
        } catch (error) {
            throw Error(path + ': ' + error.message, { cause: error });
        }
        files.push({ path, beforeSha256: sha(before), afterSha256: sha(after), beforeReport, afterReport });
    }
    return { base: BASE, reviewedAnchorChanges: REVIEWED_ANCHORS, files };
}
export async function verifyReviewedAbsorptionDebt(base, files) {
    files = await verifyFirstPull(base, files);
    if (
        base !== BASE ||
        !LEGACY.every((p) => files.includes(p)) ||
        !files.includes('src/absorption-reservation-coordinator.js')
    )
        return files;
    const expected = JSON.parse(readFileSync(RECEIPT, 'utf8')),
        actual = await makeReviewedAbsorptionReceipt();
    if (JSON.stringify(expected) !== JSON.stringify(actual))
        throw Error('Reviewed exact absorption lint receipt changed');
    for (const file of actual.files) {
        console.log(
            'PREVIEW_ONLY_EXISTING_ABSORPTION_LEGACY_DEBT',
            file.path,
            file.beforeReport.bloom.length,
            '->',
            file.afterReport.bloom.length,
        );
        for (const row of file.afterReport.bloom) console.log(row.ruleId, row.line, row.column, row.message);
    }
    console.log(
        'Strict changed-file diagnostics remain FAIL. All new modules/tests take the strict path; exact legacy nonworsened only.',
    );
    return files.filter((p) => !LEGACY.includes(p));
}
