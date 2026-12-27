import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeReviewedAbsorptionReceipt, verifyReviewedAbsorptionDebt } from './preview-absorption-lint-debt.mjs';

const receipt = JSON.parse(readFileSync('tools/preview-absorption-lint-receipt.json', 'utf8'));
const files = [
    ...receipt.files.map((q) => q.path),
    'src/absorption-reservation-coordinator.js',
    'src/attachment-authority.js',
];

test('exact reviewed absorption receipt nonworsened; all new owned modules remain on strict path', async () => {
    assert.deepEqual(await makeReviewedAbsorptionReceipt(), receipt);
    assert.deepEqual(await verifyReviewedAbsorptionDebt(receipt.base, files), [
        'src/absorption-reservation-coordinator.js',
        'src/attachment-authority.js',
    ]);
});

test('different base or incomplete reviewed file inventory keeps strict checks', async () => {
    assert.deepEqual(await verifyReviewedAbsorptionDebt('0'.repeat(40), files), files);
    assert.deepEqual(await verifyReviewedAbsorptionDebt(receipt.base, files.slice(1)), files.slice(1));
});
