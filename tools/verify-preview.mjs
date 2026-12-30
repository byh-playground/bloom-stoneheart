import { run } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const manifest = JSON.parse(readFileSync(resolve(root, 'tests/manifest.json'), 'utf8'));
const historicalHashes = {
    'current/time-rate-physical.test.mjs': 'be90f97d271a7efff3c089c6de5fe00e8dcf04dc5f76314407375e4e98899ced',
    'current/quad-support-motion.test.mjs': '3362cc1d4011b9f67717d7e3947ce4a5cf1f002f631ed11c48c50599c90bacac',
    'current/spider-strafe.test.mjs': 'e3b444dc0e0c96673fcf056394b880746e1736e68e3137ff442b960ac454443f',
};
const historicalAttachmentHashes = {
    'current/attachment-lifecycle-tube.test.mjs': '9fc9739708c6af8663083ed37affaadef6c7594164702ebcb3c70f952238d02b',
    'current/attachment-lifecycle.test.mjs': '8dd5d91df6242af977b0b50e475a150fcbb4562cc9e581122182d20b2728be79',
};
const historicalAimCoverageHashes = {
    'current/behavior-spider-strafe.test.mjs': '4c6834259f6018cf798ae219d4ee1ccc4145152ed2f08c6e452c61fe7a7d1283',
};
const attachmentFixtureHash = 'b670e0a8e334136627b3cc4d2b6e816acbecfc54f6d9cd446fbe9205621da7aa';
const baselineHashes = {
    'current/active-field.test.mjs': '86b2675fe21329b00edbd6396bafc025bab85fe8d48581ae4c768c72a88be327',
    'current/body-strike.test.mjs': 'f02bae2ed24f777861332ee71917d35f11cce74a859a650dbbd2dc38099b6746',
    'current/bare-core-tube-clearance.test.mjs': 'fb16b6e209bd080743857118efeca94050fa23e85dc4e07a8cd5e3dc8b708211',
    'current/bare-core-clearance.test.mjs': '38e42109120de17936989053f2ba46a295848e6a53425e5ccd772940e907a094',
    'current/behavior-dry-motion.test.mjs': 'a32c2573e33fee2f93f428a322a640edcb88f40b16b58a163cc4b93f1fa4832b',
    'current/behavior-spider-strafe-current.test.mjs':
        '40bbed1ab0fd7c51b0fe5f3307bbe895209937ac60e4562cb90ecb911ac6ea9a',
};
const currentAimFile = 'current/behavior-spider-strafe-current.test.mjs';
const currentAimName =
    'actual spider has meaningful aimed movement in both commanded lateral directions before targets leave range';
const currentAttachmentFile = 'current/attachment-batch-lifecycle.test.mjs';
const currentAttachmentHash = '8a24a888d2fb3642ee6d7c411af048423422a214d65bf117e92d45f035f52df4';
const ordinaryHandoffFile = 'current/ordinary-snake-flat-handoff.test.mjs';
const ordinaryHandoffHash = 'b4667064421770dc6419cc28da912f2f55977f76ed1799dbcbcd58a43f802214';
const ordinaryHandoffNames = new Set([
    'only true inherited finite-side overlap can exit monotonically; no deeper, still-penetrating, new or vertical corner path',
    'controlled true current-source n12 transition keeps every real ID/radius, resolves inherited floor/side and commits 12 actual support contacts',
    'new finite cylinder, actual foreign sweep, insufficient requested movement and custom geometry deny without mutating the prior pose',
    'outer physical rollback restores the pre-handoff rig and true sole marker; accepted rig snapshots retain the marker',
    'actual loss, empty-body rig invalidation and runtime restart cannot leave a stale true sole marker',
]);
const shortTangentFile = 'current/short-biped-vein-tangent.test.mjs';
const shortTangentHash = '95e7cbdea0d10702e37633ab78d763735971bbe2da56f498ca92ac3b3392be8c';
const shortTangentNames = new Set([
    'one real retained biped stone clears a tall vein by a lawful final tangent, then stops without losing ownership',
    'one-stone ordinary outward reversal and subsequent turn remain real swept movement',
    'short vein fallback cannot tunnel through a true competing vein or barrier corner',
    'final tangent proposal cannot cross a real foreign core even when the original vein trial was clear of it',
    'short final tangent authority requires the real owned retained vein witness, stationary original pose and native dry domain',
    'short vein tangent dry domain rejects actual fault and flooded-gallery envelope intersections even with stale dry flags',
]);
const faultDepthFile = 'current/fault-deck-depth.test.mjs';
const faultDepthHash = '3ca0c08abbb90d9978240823a3275bbd37e352c7ac9aea98a1ef228e585ef3ad';
const faultDepthNames = new Set([
    'all dry authored deck color samples have exactly one true depth; gallery receives no new map',
    'actual opaque receiver is distinct from translucent cast; reveal requires real front-depth sphere occlusion',
    'dry depth ordering uses real y+projection*z and same framebuffer sample under resize/shake',
    'live damaged authored support sends its original crack geometry to the same real masked top receiver',
    'GPU cutaway mask bounds are only the occluded sphere feather union, not a vertical corridor',
]);
const currentSnakeLossFile = 'current/snake-authored-loss-admission.test.mjs';
const currentSnakeLossHash = 'edbb4f0700c7505517424288d57a0bd82b9ad25d4507085030c19a6161a57b5e';
const currentGrowthFile = 'current/attachment-batch-geometry.test.mjs';
const currentGrowthHash = '99c3552cd606ec12768db355239055945c25c6e9263fde2dee6daa890414dbd8';
const tubeCritical = 'current/bare-core-tube-clearance.test.mjs';
const tubeCriticalNames = new Set([
    'native tunnel chord checks finite mouth, width kink and real world walls',
    'all four actual bare forms recover inherited tunnel-wall overlap without making live circle overlap worse',
    'actual airborne boundary fallback accepts only prior legal real vertical chord, no arbitrary correction',
]);
const critical = 'current/bare-core-clearance.test.mjs';
const criticalNames = new Set([
    'existing active-circle predicate and monotone tangent reject wrong direction, new penetration and larger travel',
    'controlled ordinary bare roots of all four forms escape actual prior overlap by requested movement with no new penetration',
    'controlled static launch authority rejects known invalid circle trajectory without any sacrifice; clear heading remains available',
]);
const known = [
    [
        'current/behavior-dry-motion.test.mjs',
        'OPEN physical floor debt: actual all-owned spheres and core are nonpenetrating on exact dry bank plane',
        307,
        12,
        'actual sphere-floor penetration remains a physical defect',
        [
            [0, 16],
            [0, 40],
            [2, 40],
            [3, 16],
            [3, 40],
        ],
        [],
        'deepStrictEqual',
    ],
    [
        'current/behavior-dry-motion.test.mjs',
        'OPEN physical support debt: actual attached foot contact geometry agrees with planned support without flag-only improvement',
        334,
        12,
        'logical planted cannot stand in for true sphere-floor contact; actual unsupported intervals retained',
        [
            [0, 16],
            [0, 40],
            [1, 16],
            [1, 40],
            [2, 16],
            [2, 40],
        ],
        [],
        'deepStrictEqual',
    ],
];
const fail = (message) => {
    throw Error(message);
};
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const rel = (file) => (file ? relative(resolve(root, 'tests'), file).replaceAll('\\', '/') : '');
const normalized = (message) => String(message).replace(/\s+/g, ' ').trim();
const entry = (file) => resolve(root, 'tests', file);

if (
    manifest.current.length !== 50 ||
    new Set(manifest.current).size !== 50 ||
    manifest.contracts.some((p) => !manifest.current.includes(p))
)
    fail('Current preview inventory changed');
for (const [file, hash] of Object.entries(historicalHashes)) {
    if (!manifest.legacyMotionWitnesses.includes(file) || manifest.current.includes(file) || sha(entry(file)) !== hash)
        fail('Immutable original motion witness changed or removed: ' + file);
}
if (manifest.legacyMotionWitnesses.length !== Object.keys(historicalHashes).length)
    fail('Original motion witness inventory changed');
for (const [file, hash] of Object.entries(historicalAttachmentHashes)) {
    if (
        !manifest.legacyAttachmentWitnesses.includes(file) ||
        manifest.current.includes(file) ||
        sha(entry(file)) !== hash
    )
        fail('Immutable original attachment witness changed or removed: ' + file);
}
if (
    manifest.legacyAttachmentWitnesses.length !== Object.keys(historicalAttachmentHashes).length ||
    sha(entry('current/attachment-input-fixture.json')) !== attachmentFixtureHash
)
    fail('Original attachment witness or input fixture changed');
if (
    !manifest.current.includes(currentAttachmentFile) ||
    manifest.contracts.includes(currentAttachmentFile) ||
    sha(entry(currentAttachmentFile)) !== currentAttachmentHash
)
    fail('Current attachment contract inventory changed');
if (
    !manifest.current.includes(currentGrowthFile) ||
    !manifest.contracts.includes(currentGrowthFile) ||
    sha(entry(currentGrowthFile)) !== currentGrowthHash
)
    fail('Current physical batch geometry contract inventory changed');
if (
    !manifest.current.includes(currentSnakeLossFile) ||
    !manifest.contracts.includes(currentSnakeLossFile) ||
    sha(entry(currentSnakeLossFile)) !== currentSnakeLossHash
)
    fail('Current authored snake loss physical regression source changed');
if (
    !manifest.current.includes(ordinaryHandoffFile) ||
    !manifest.contracts.includes(ordinaryHandoffFile) ||
    sha(entry(ordinaryHandoffFile)) !== ordinaryHandoffHash
)
    fail('Current ordinary snake handoff physical regression source changed');
if (
    !manifest.current.includes(shortTangentFile) ||
    !manifest.contracts.includes(shortTangentFile) ||
    sha(entry(shortTangentFile)) !== shortTangentHash
)
    fail('Current short biped vein tangent physical regression source changed');
for (const [file, hash] of Object.entries(historicalAimCoverageHashes)) {
    if (
        !manifest.legacyAimCoverageWitnesses.includes(file) ||
        manifest.current.includes(file) ||
        sha(entry(file)) !== hash
    )
        fail('Immutable original aim coverage witness changed or removed: ' + file);
}
if (manifest.legacyAimCoverageWitnesses.length !== Object.keys(historicalAimCoverageHashes).length)
    fail('Original aim coverage inventory changed');
for (const [file, hash] of Object.entries(baselineHashes)) {
    if (!manifest.current.includes(file) || !manifest.contracts.includes(file) || sha(entry(file)) !== hash)
        fail('Preview witness source changed or removed: ' + file);
}

if (
    !manifest.current.includes(faultDepthFile) ||
    !manifest.contracts.includes(faultDepthFile) ||
    sha(entry(faultDepthFile)) !== faultDepthHash
)
    fail('Current fault depth contract inventory changed');

const matching = new Set(),
    passedCritical = new Set(),
    passedTube = new Set(),
    passedAttachment = new Set(),
    passedGrowth = new Set(),
    passedAim = new Set(),
    passedSnakeLoss = new Set(),
    passedOrdinaryHandoff = new Set(),
    passedShortTangent = new Set(),
    passedFaultDepth = new Set(),
    files = new Set(),
    failures = [],
    unexpected = [];
let final;
const stream = run({ files: manifest.current.map(entry), concurrency: 1 });
for await (const event of stream) {
    const d = event.data;
    if (event.type === 'test:summary') {
        if (!d.file) final = d.counts;
    }
    if (event.type === 'test:pass' || event.type === 'test:fail') files.add(rel(d.entryFile ?? d.file));
    if (event.type === 'test:pass') {
        if (d.skip || d.todo) unexpected.push('Unexpected skip/todo: ' + d.name);
        if (rel(d.file) === critical) passedCritical.add(d.name);
        if (rel(d.file) === tubeCritical) passedTube.add(d.name);
        if (rel(d.file) === currentAttachmentFile) passedAttachment.add(d.name);
        if (rel(d.file) === currentGrowthFile) passedGrowth.add(d.name);
        if (rel(d.file) === currentAimFile) passedAim.add(d.name);
        if (rel(d.file) === currentSnakeLossFile) passedSnakeLoss.add(d.name);
        if (rel(d.file) === ordinaryHandoffFile) passedOrdinaryHandoff.add(d.name);
        if (rel(d.file) === shortTangentFile) passedShortTangent.add(d.name);
        if (rel(d.file) === faultDepthFile) passedFaultDepth.add(d.name);
    }
    if (event.type !== 'test:fail') continue;
    const file = rel(d.file),
        e = d.details?.error,
        cause = e?.cause,
        message = normalized(cause?.message ?? e?.message);
    const match = known.findIndex(
        ([path, name, line, col, msg, actual, expected, operator]) =>
            path === file &&
            name === d.name &&
            e?.failureType === 'testCodeFailure' &&
            cause?.code === 'ERR_ASSERTION' &&
            JSON.stringify(cause.expected) === JSON.stringify(expected) &&
            JSON.stringify(cause.actual) === JSON.stringify(actual) &&
            cause.operator === operator &&
            normalized(cause.message.split('\n')[0]) === msg &&
            String(cause.stack).includes(pathToFileURL(entry(path)).href + ':' + line + ':' + col),
    );
    const report = {
        file,
        test: normalized(d.name),
        assertion: message,
        classification: match >= 0 ? 'KNOWN_NONBLOCKING_FAIL' : 'BLOCKING_FAIL',
    };
    console.log(report.classification, file, normalized(d.name), message);
    failures.push(report);
    if (match < 0 || matching.has(match))
        unexpected.push('Unexpected or duplicate failed assertion: ' + file + ' ' + d.name);
    else matching.add(match);
}
const expectedFiles = new Set(manifest.current);
if (files.size !== expectedFiles.size || [...expectedFiles].some((x) => !files.has(x)))
    unexpected.push(
        'Current file result mismatch: missing ' +
            [...expectedFiles].filter((x) => !files.has(x)).join(', ') +
            '; unexpected ' +
            [...files].filter((x) => !expectedFiles.has(x)).join(', '),
    );
if (matching.size !== known.length || failures.length !== known.length)
    unexpected.push('Current known failure set changed; review the explicit preview exception');
if ([...criticalNames].some((name) => !passedCritical.has(name)))
    unexpected.push('Missing passing actual bare-core regression');
if ([...tubeCriticalNames].some((name) => !passedTube.has(name)))
    unexpected.push('Missing passing actual finite tube boundary regression');
if (passedAttachment.size !== 7) unexpected.push('Missing passing current real attachment lifecycle contracts');
if (passedGrowth.size !== 9) unexpected.push('Missing passing actual distinct batch geometry/lease contracts');
if (passedSnakeLoss.size !== 4)
    unexpected.push('Missing passing actual authored snake loss admission and recovery contracts');
if (
    passedOrdinaryHandoff.size !== ordinaryHandoffNames.size ||
    [...ordinaryHandoffNames].some((name) => !passedOrdinaryHandoff.has(name))
)
    unexpected.push('Missing passing actual ordinary snake handoff, overlap, rollback and lifecycle contracts');
if (
    passedShortTangent.size !== shortTangentNames.size ||
    [...shortTangentNames].some((name) => !passedShortTangent.has(name))
)
    unexpected.push('Missing passing actual short biped vein tangent and collision contracts');
if (passedFaultDepth.size !== faultDepthNames.size || [...faultDepthNames].some((name) => !passedFaultDepth.has(name)))
    unexpected.push('Missing passing true fault surface depth contracts');
if (passedAim.size !== 5 || !passedAim.has(currentAimName))
    unexpected.push('Missing passing actual both-direction aim coverage');
if (
    !final ||
    final.tests !== 165 ||
    final.passed !== 163 ||
    final.failed !== 2 ||
    final.cancelled ||
    final.skipped ||
    final.todo
)
    unexpected.push('Full current suite counts changed');
const summary = {
    strictCurrent: 'FAIL',
    previewGate: unexpected.length ? 'FAIL' : 'PASS_WITH_2_EXPLICIT_NONBLOCKING_FAILURES',
    counts: final,
    ordinaryHandoffContracts: [...passedOrdinaryHandoff],
    shortTangentContracts: [...passedShortTangent],
    faultDepthContracts: [...passedFaultDepth],
    legacyMotionWitnesses: {
        originalFileHashesVerified: true,
        separateStrictRun: 'npm run test:legacy-motion-witnesses',
        files: manifest.legacyMotionWitnesses,
    },
    legacyAttachmentWitnesses: {
        originalFileHashesVerified: true,
        separateStrictRun: 'npm run test:legacy-attachment-witnesses',
        files: manifest.legacyAttachmentWitnesses,
    },
    legacyAimCoverageWitnesses: {
        originalFileHashesVerified: true,
        separateStrictRun: 'npm run test:legacy-aim-coverage-witnesses',
        files: manifest.legacyAimCoverageWitnesses,
    },
    failures,
    unexpected,
};
mkdirSync(resolve(root, 'release'), { recursive: true });
writeFileSync(resolve(root, 'release/preview-verification.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        '# Initial preview correctness gate\n\nStrict current suite: **FAIL**. Preview: **' +
            summary.previewGate +
            '**.\n\n' +
            failures
                .map((r) => '- ' + r.classification + ': ' + r.file + ' / ' + r.test + ' / ' + r.assertion)
                .join('\n') +
            '\n\n' +
            unexpected.map((x) => '- BLOCKING: ' + x).join('\n') +
            '\n',
    );
if (unexpected.length) process.exitCode = 1;
