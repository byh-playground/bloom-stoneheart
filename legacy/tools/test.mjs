import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const MANIFEST = JSON.parse(readFileSync(resolve(ROOT, 'tests/manifest.json'), 'utf8'));
const GROUP = process.argv[2] ?? 'current';
const FILES = MANIFEST[GROUP];
if (
    ![
        'current',
        'contracts',
        'historical',
        'legacyMotionWitnesses',
        'legacyAttachmentWitnesses',
        'legacyAimCoverageWitnesses',
    ].includes(GROUP) ||
    !Array.isArray(FILES)
)
    throw Error('Unknown test group ' + GROUP);
const PATHS = FILES.map((file) => resolve(ROOT, 'tests', file));
for (const file of PATHS) if (!existsSync(file)) throw Error('Missing test ' + file);
console.log('StoneHeart', GROUP, PATHS.length, 'files');
const RUN = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...PATHS], { cwd: ROOT, stdio: 'inherit' });
if (RUN.error) throw RUN.error;
process.exitCode = RUN.status ?? 1;
