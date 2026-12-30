import { ESLint } from 'eslint';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as prettier from 'prettier';
import { assertNonworse } from './preview-tube-lint-debt.mjs';

const baseSha = '5be0e00bfc58b0ea550502355dd4659655c18203';
const paths = [
    'src/actor-intent.js',
    'src/combat-intent.js',
    'src/combat-vfx.js',
    'src/frame.js',
    'src/gallery-articulation.js',
    'src/loose-tick-contacts.js',
    'src/loose-tick-proposal.js',
    'src/mining-vfx.js',
    'src/sacrifice-vfx.js',
    'src/snake-insertion.js',
    'src/world.js',
];
const sha = (s) => createHash('sha256').update(s).digest('hex');
const receiptPath = 'tools/preview-first-pull.json';
const linter = (file) => new ESLint({ overrideConfigFile: resolve(file) });

export async function firstPullReport(revision = baseSha, reviewed = paths) {
    const basic = linter('eslint.config.js'),
        bloom = linter('eslint.bloom.config.mjs');
    const result = [];
    for (const path of reviewed) {
        const filePath = resolve(path);
        const read = async (engine, source) =>
            (await engine.lintText(source, { filePath }))[0].messages.map(
                ({ ruleId, severity, line, column, message }) => ({ ruleId, severity, line, column, message }),
            );
        const report = async (source) => ({ basic: await read(basic, source), bloom: await read(bloom, source) });
        const before = execFileSync('git', ['show', revision + ':' + path], { encoding: 'utf8' });
        const formatted = await prettier.format(before, {
            ...(await prettier.resolveConfig(filePath)),
            filepath: filePath,
        });
        const after = readFileSync(path, 'utf8');
        const prior = await report(formatted),
            next = await report(after);
        console.log(path, prior.bloom.length, '->', next.bloom.length);
        // Only unused destructured arguments were removed from these declarations.
        const anchors = formatted
            .replace(
                'function paintMinedFragment(q, r, time, S, z, { poly, stroke, ell, vis }',
                'function paintMinedFragment(q, r, time, S, z, { stroke, ell, vis }',
            )
            .replace(
                'function coreLandFx(g, time, S, zoom, { poly, stroke, ell, vis }',
                'function coreLandFx(g, time, S, zoom, { stroke, ell, vis }',
            )
            .replace(
                'function coreLaunchFx(q, a, time, S, zoom, { poly, stroke, vis }',
                'function coreLaunchFx(q, a, time, S, zoom, { stroke, vis }',
            )
            .replace(
                'function rebuildMaterialFx(q, r, time, sz, dims, facet, { poly, stroke, ell }',
                'function rebuildMaterialFx(q, r, time, sz, dims, facet, { poly, stroke }',
            );
        assertNonworse(prior, next, anchors, after);
        result.push({
            path,
            base: sha(before),
            candidate: sha(after),
            prior: sha(JSON.stringify(prior)),
            next: sha(JSON.stringify(next)),
            counts: [prior.bloom.length, next.bloom.length],
        });
    }
    return result;
}

const strikeBase = '2ce40d59be8c4e5d7b0e06cf3b84002df808a9db';
const strikeFiles = ['src/actor-intent.js', 'src/loose-tick-contacts.js', 'src/main.js', 'src/world.js'];
export const strikeReport = () => firstPullReport(strikeBase, strikeFiles);
const perfBase = '322e15f6299b59fdd4308972bf50d08265dae086';
const perfFiles = [
    'src/frame.js',
    'src/loose-tick-proposal.js',
    'src/main.js',
    'src/stone-presentation.js',
    'src/world.js',
];
export const perfReport = () => firstPullReport(perfBase, perfFiles);
export async function verifyFirstPull(base, files) {
    if (
        base === perfBase &&
        perfFiles.every((p) => files.includes(p)) &&
        files.includes('tests/current/active-field.test.mjs')
    ) {
        const expected = JSON.parse(readFileSync('tools/preview-active-field.json', 'utf8'));
        if (JSON.stringify(expected) !== JSON.stringify(await perfReport()))
            throw Error('Active field sources or lint diagnostics changed');
        return files.filter((p) => !perfFiles.includes(p));
    }
    if (
        base === strikeBase &&
        strikeFiles.every((p) => files.includes(p)) &&
        files.includes('tests/current/body-strike.test.mjs')
    ) {
        const expected = JSON.parse(readFileSync('tools/preview-body-strike.json', 'utf8'));
        if (JSON.stringify(expected) !== JSON.stringify(await strikeReport()))
            throw Error('Body strike file or lint diagnostic changed');
        console.log('Checked inherited diagnostics against the exact four base files. Strict lint remains separate.');
        return files.filter((p) => !strikeFiles.includes(p));
    }
    if (
        base !== baseSha ||
        !paths.every((p) => files.includes(p)) ||
        !files.includes('tests/current/attachment-batch-geometry.test.mjs')
    )
        return files;
    const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
    if (JSON.stringify(receipt) !== JSON.stringify(await firstPullReport()))
        throw Error('First pull diagnostic or file changed');
    console.log('Preview only. Inherited BLOOM diagnostics remain visible in strict-changed.');
    return files.filter((p) => !paths.includes(p));
}
