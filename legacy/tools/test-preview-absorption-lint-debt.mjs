import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeReviewedAbsorptionReceipt, verifyReviewedAbsorptionDebt } from './preview-absorption-lint-debt.mjs';

const receipt = JSON.parse(readFileSync('tools/preview-absorption-lint-receipt.json', 'utf8'));
const files = [
    ...receipt.files.map((q) => q.path),
    'src/absorption-reservation-coordinator.js',
    'src/attachment-authority.js',
];

const MERGED = '532c02d4298d6f9eac71589994b92eef18471f23';
const hash = (source) => createHash('sha256').update(source.replaceAll('\r\n', '\n')).digest('hex');
test('immutable merged absorption receipt remains exact', async () => {
    assert.deepEqual(await makeReviewedAbsorptionReceipt(MERGED), receipt);
});
test('old-base application still requires the exact live current sources', async () => {
    const reviewedSource = receipt.files.every((file) => hash(readFileSync(file.path, 'utf8')) === file.afterSha256);
    if (reviewedSource) {
        assert.deepEqual(await verifyReviewedAbsorptionDebt(receipt.base, files), [
            'src/absorption-reservation-coordinator.js',
            'src/attachment-authority.js',
        ]);
    } else await assert.rejects(verifyReviewedAbsorptionDebt(receipt.base, files), /receipt changed|worsened/);
});

test('different base or incomplete reviewed file inventory keeps strict checks', async () => {
    assert.deepEqual(await verifyReviewedAbsorptionDebt('0'.repeat(40), files), files);
    assert.deepEqual(await verifyReviewedAbsorptionDebt(receipt.base, files.slice(1)), files.slice(1));
});
