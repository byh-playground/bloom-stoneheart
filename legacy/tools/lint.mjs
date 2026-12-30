import { ESLint } from 'eslint';
import { explainLint } from './vendor/bloom-lint/preset.mjs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ARGS = process.argv.slice(2),
    ALL = ARGS.includes('--all');
if (!ALL && !ARGS.length) throw Error('Specify actual changed source files or --all (repo not initialized).');
const BASIC = new ESLint({ cwd: ROOT, overrideConfigFile: resolve(ROOT, 'eslint.config.js') });
const BLOOM = new ESLint({ cwd: ROOT, overrideConfigFile: resolve(ROOT, 'eslint.bloom.config.mjs') });
const FILES = ALL
    ? ['src/**/*.js', 'tools/*.mjs', 'tests/current/*.mjs', 'index.html', '*.config.js', '*.config.mjs']
    : ARGS;
const BASIC_RESULT = await BASIC.lintFiles(FILES, { warnIgnored: false });
console.log(await (await BASIC.loadFormatter('stylish')).format(BASIC_RESULT));
const BLOOM_FILES = ALL
    ? ['src/**/*.js']
    : ARGS.filter((f) => f.replaceAll('\\', '/').startsWith('src/') && f.endsWith('.js'));
const BLOOM_RESULT = BLOOM_FILES.length ? await BLOOM.lintFiles(BLOOM_FILES, { warnIgnored: false }) : [];
for (const line of explainLint(BLOOM_RESULT, ROOT)) console.log(line);
const errors = [...BASIC_RESULT, ...BLOOM_RESULT].reduce((n, q) => n + q.errorCount, 0),
    warnings = [...BASIC_RESULT, ...BLOOM_RESULT].reduce((n, q) => n + q.warningCount, 0);
console.log({ errors, warnings, basicFiles: BASIC_RESULT.length, bloomFiles: BLOOM_RESULT.length });
process.exitCode = Number(errors > 0);
