import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeReviewedSolidIndexReceipt, verifyReviewedSolidIndexDebt } from './preview-solid-index-lint-debt.mjs';
const receipt = JSON.parse(readFileSync('tools/preview-solid-index-lint-receipt.json', 'utf8'));
const files = [
    receipt.path,
    'src/gallery-articulated-contact.js',
    'src/solid-ordinal-index.js',
    'tests/current/solid-ordinal-index.test.mjs',
];
const hash = (source) => createHash('sha256').update(source.replaceAll('\r\n', '\n')).digest('hex');
test('immutable reviewed solid index source receipt retains exact historical diagnostics', async () =>
    assert.deepEqual(await makeReviewedSolidIndexReceipt(true), receipt));
test('live solid index preview receipt is exact base and current bytes only', async () => {
    if (hash(readFileSync(receipt.path, 'utf8')) === receipt.afterSha256)
        assert.deepEqual(await verifyReviewedSolidIndexDebt(receipt.base, files), files.slice(1));
    else
        await assert.rejects(
            verifyReviewedSolidIndexDebt(receipt.base, files),
            /receipt changed|diagnostics differ|worsened/,
        );
    assert.deepEqual(await verifyReviewedSolidIndexDebt('0'.repeat(40), files), files);
    assert.deepEqual(await verifyReviewedSolidIndexDebt(receipt.base, files.slice(0, -1)), files.slice(0, -1));
});
