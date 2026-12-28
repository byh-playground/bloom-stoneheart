import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeReviewedShortTangentReceipt, verifyReviewedShortTangentDebt } from './preview-short-tangent-lint-debt.mjs';
const receipt = JSON.parse(readFileSync('tools/preview-short-tangent-lint-receipt.json', 'utf8'));
const files = [receipt.path, 'src/walking-contact-tangent.js', 'tests/current/short-biped-vein-tangent.test.mjs'];
const hash = (s) => createHash('sha256').update(s.replaceAll('\r\n', '\n')).digest('hex');
test('immutable reviewed short biped tangent receipt retains exact original and new diagnostics', async () =>
    assert.deepEqual(await makeReviewedShortTangentReceipt(true), receipt));
test('live short biped tangent receipt requires exact base, full scope and exact current source', async () => {
    if (hash(readFileSync(receipt.path, 'utf8')) === receipt.afterSha256)
        assert.deepEqual(await verifyReviewedShortTangentDebt(receipt.base, files), files.slice(1));
    else
        await assert.rejects(
            verifyReviewedShortTangentDebt(receipt.base, files),
            /receipt changed|diagnostics differ|worsened/,
        );
    assert.deepEqual(await verifyReviewedShortTangentDebt('0'.repeat(40), files), files);
    assert.deepEqual(await verifyReviewedShortTangentDebt(receipt.base, files.slice(0, -1)), files.slice(0, -1));
});
