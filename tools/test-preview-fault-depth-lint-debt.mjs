import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeReviewedFaultDepthReceipt, verifyReviewedFaultDepthDebt } from './preview-fault-depth-lint-debt.mjs';
const receipt = JSON.parse(readFileSync('tools/preview-fault-depth-lint-receipt.json', 'utf8'));
const files = [
    receipt.path,
    'src/render/fault-deck-depth.js',
    'src/render/fault-deck-raster.js',
    'src/render/fault-cutaway-mask.js',
    'tests/current/fault-deck-depth.test.mjs',
];
test('immutable actual fault depth debt receipt retains exact original, formatted and new diagnostics', async () =>
    assert.deepEqual(await makeReviewedFaultDepthReceipt(true), receipt));
test('live fault depth receipt requires exact base and complete scope, exact source and report', async () => {
    if (createHash('sha256').update(readFileSync(receipt.path)).digest('hex') === receipt.afterSha256)
        assert.deepEqual(await verifyReviewedFaultDepthDebt(receipt.base, files), files.slice(1));
    else await assert.rejects(verifyReviewedFaultDepthDebt(receipt.base, files), /receipt source changed/);
    const meshBase = '8a5b2ad9f3c37bab1ea3e4b2c8c215d8c4e30f8c';
    if (createHash('sha256').update(readFileSync(receipt.path)).digest('hex') === receipt.afterSha256)
        assert.deepEqual(await verifyReviewedFaultDepthDebt(meshBase, files), files.slice(1));
    assert.deepEqual(await verifyReviewedFaultDepthDebt('0'.repeat(40), files), files);
    assert.deepEqual(await verifyReviewedFaultDepthDebt(receipt.base, files.slice(0, -1)), files.slice(0, -1));
});
