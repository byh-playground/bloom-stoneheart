import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { verifyReviewedTubeDebt, verifyReviewedVeinDebt } from './preview-tube-lint-debt.mjs';
import { verifyReviewedGameKit082Debt } from './preview-gamekit-082-lint-debt.mjs';
import { verifyReviewedHudDebt } from './preview-hud-lint-debt.mjs';
import { verifyReviewedAbsorptionDebt } from './preview-absorption-lint-debt.mjs';
import { verifyReviewedSolidIndexDebt } from './preview-solid-index-lint-debt.mjs';
import { verifyReviewedSnakeLossDebt } from './preview-snake-loss-lint-debt.mjs';
import { verifyReviewedOrdinaryHandoffDebt } from './preview-ordinary-handoff-lint-debt.mjs';
import { verifyReviewedFaultDepthDebt } from './preview-fault-depth-lint-debt.mjs';
import { verifyReviewedShortTangentDebt } from './preview-short-tangent-lint-debt.mjs';

const base = process.env.BASE_SHA;
if (!/^[0-9a-f]{40}$/.test(base ?? '')) throw Error('BASE_SHA must be an actual commit SHA');
const changed = execFileSync('git', ['diff', '--name-only', '-z', '--diff-filter=ACMR', base + '...HEAD'], {
    encoding: 'utf8',
})
    .split('\0')
    .filter((p) => p && existsSync(p));
const excluded = (p) =>
    /^(?:assets\/|release\/|src\/gamekit\/|tools\/vendor\/|docs\/historical\/|tests\/v|tests\/qa-)/.test(p) ||
    /\.(?:generated|compiled)\./.test(p);
const managed = changed.filter((p) => !excluded(p));
const pretty = managed.filter((p) => /\.(js|mjs|cjs|html?|css|json|md|markdown|ya?ml)$/i.test(p));
const lint = managed.filter(
    (p) =>
        (/\.(js|mjs)$/i.test(p) && /^(?:src\/|tools\/|tests\/current\/|[^/]+\.config\.)/.test(p)) || p === 'index.html',
);
if (pretty.length)
    execFileSync(
        process.execPath,
        [resolve('node_modules/prettier/bin/prettier.cjs'), '--check', '--ignore-unknown', ...pretty],
        { stdio: 'inherit' },
    );
let strictLint = process.argv.includes('--preview-existing-tube-debt')
    ? await verifyReviewedTubeDebt(base, lint)
    : lint;
if (process.argv.includes('--preview-reviewed-gamekit-082'))
    strictLint = await verifyReviewedGameKit082Debt(base, strictLint);
if (process.argv.includes('--preview-reviewed-vein-debt')) strictLint = await verifyReviewedVeinDebt(base, strictLint);
if (process.argv.includes('--preview-reviewed-hud-debt')) strictLint = await verifyReviewedHudDebt(base, strictLint);
if (process.argv.includes('--preview-reviewed-absorption-debt'))
    strictLint = await verifyReviewedAbsorptionDebt(base, strictLint);
if (process.argv.includes('--preview-reviewed-solid-index-debt'))
    strictLint = await verifyReviewedSolidIndexDebt(base, strictLint);
if (process.argv.includes('--preview-reviewed-snake-loss-debt'))
    strictLint = await verifyReviewedSnakeLossDebt(base, strictLint);
if (process.argv.includes('--preview-reviewed-ordinary-handoff-debt'))
    strictLint = await verifyReviewedOrdinaryHandoffDebt(base, strictLint);
if (process.argv.includes('--preview-reviewed-short-tangent-debt'))
    strictLint = await verifyReviewedShortTangentDebt(base, strictLint);
if (process.argv.includes('--preview-reviewed-fault-depth-debt'))
    strictLint = await verifyReviewedFaultDepthDebt(base, strictLint);
if (strictLint.length)
    execFileSync(process.execPath, ['tools/lint.mjs', ...strictLint], {
        stdio: 'inherit',
    });
console.log('Changed managed files:', managed.length);
