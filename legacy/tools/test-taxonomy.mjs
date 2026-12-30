import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(resolve(root, 'tests/manifest.json'), 'utf8'));
const { taxonomy } = manifest;
assert.equal(taxonomy.version, 1);
assert.deepEqual(
    manifest.contracts,
    manifest.current.filter((file) => file !== 'current/attachment-batch-lifecycle.test.mjs'),
);
const classified = taxonomy.currentCategories.flatMap((category) => category.files);
assert.equal(new Set(classified).size, classified.length, 'Duplicate current classification');
assert.deepEqual(
    [...classified].sort(),
    [...manifest.current].sort(),
    'Current classification must cover exactly the runner files',
);
assert.equal(
    taxonomy.knownBaseline.tests,
    taxonomy.knownBaseline.pass + taxonomy.knownBaseline.fail + taxonomy.knownBaseline.skipped,
);
assert.equal(taxonomy.knownBaseline.failures.length, taxonomy.knownBaseline.fail);
function verifyFailureWitnesses(failures, group) {
    const distinct = new Set();
    for (const failure of failures) {
        assert.ok(group.includes(failure.file));
        const source = readFileSync(resolve(root, 'tests', failure.file), 'utf8');
        assert.ok(source.includes(failure.test), 'Recorded witness missing: ' + failure.test);
        assert.ok(source.includes(failure.assertion), 'Recorded assertion missing: ' + failure.assertion);
        const key = failure.file + '\n' + failure.test;
        assert.ok(!distinct.has(key));
        distinct.add(key);
    }
}
verifyFailureWitnesses(taxonomy.knownBaseline.failures, manifest.current);
assert.equal(taxonomy.historicalMotionBaseline.failures.length, taxonomy.historicalMotionBaseline.fail);
verifyFailureWitnesses(taxonomy.historicalMotionBaseline.failures, manifest.legacyMotionWitnesses);
assert.ok(manifest.legacyMotionWitnesses.every((file) => !manifest.current.includes(file)));
assert.equal(taxonomy.historicalAimCoverageBaseline.failures.length, taxonomy.historicalAimCoverageBaseline.fail);
verifyFailureWitnesses(taxonomy.historicalAimCoverageBaseline.failures, manifest.legacyAimCoverageWitnesses);
assert.ok(manifest.legacyAimCoverageWitnesses.every((file) => !manifest.current.includes(file)));
console.log('StoneHeart test taxonomy (metadata, not test results)');
console.log(taxonomy.policy);
console.log(taxonomy.contractGroupApplicability);
for (const category of taxonomy.currentCategories) {
    console.log('\n' + category.id + ' | ' + category.owner + ' | ' + category.applicability);
    for (const file of category.files) console.log('  ' + file);
}
for (const [group, applicability] of Object.entries(taxonomy.historicalApplicability))
    console.log('\n' + group + ' (' + manifest[group].length + ' files): ' + applicability);
const baseline = taxonomy.knownBaseline;
console.log(
    '\nRecorded baseline ' +
        baseline.revision +
        ': ' +
        baseline.pass +
        '/' +
        baseline.tests +
        ' pass, ' +
        baseline.fail +
        ' fail; run npm test for actual result.',
);
for (const failure of baseline.failures) printWitness(failure);
console.log(
    '\nOriginal exact motion witness group (immutable, executed separately; historical counts refer to old full baseline):',
);
for (const failure of taxonomy.historicalMotionBaseline.failures) printWitness(failure);
for (const failure of taxonomy.historicalAimCoverageBaseline.failures) printWitness(failure);
function printWitness(failure) {
    console.log(
        '\n' +
            failure.category +
            ' | ' +
            failure.file +
            '\n  ' +
            failure.test +
            '\n  ' +
            failure.assertion +
            '\n  ' +
            failure.observed +
            '\n  ' +
            failure.meaning +
            '\n  Next: ' +
            failure.next,
    );
}
