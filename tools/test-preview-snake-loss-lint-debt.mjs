import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeReviewedSnakeLossReceipt, verifyReviewedSnakeLossDebt } from './preview-snake-loss-lint-debt.mjs';
const receipt = JSON.parse(readFileSync('tools/preview-snake-loss-lint-receipt.json', 'utf8'));
const files = [
    ...receipt.files.map((q) => q.path),
    'src/snake-loss-contact-policy.js',
    'tests/current/snake-authored-loss-admission.test.mjs',
];
const hash = (s) => createHash('sha256').update(s.replaceAll('\r\n', '\n')).digest('hex');
test('immutable reviewed authored snake loss receipt retains exact original and new diagnostics', async () =>
    assert.deepEqual(await makeReviewedSnakeLossReceipt(true), receipt));
test('live authored snake loss receipt requires exact base, full scope and exact current source', async () => {
    if (receipt.files.every((q) => hash(readFileSync(q.path, 'utf8')) === q.afterSha256))
        assert.deepEqual(await verifyReviewedSnakeLossDebt(receipt.base, files), files.slice(2));
    else
        await assert.rejects(
            verifyReviewedSnakeLossDebt(receipt.base, files),
            /receipt changed|diagnostics differ|worsened/,
        );
    assert.deepEqual(await verifyReviewedSnakeLossDebt('0'.repeat(40), files), files);
    assert.deepEqual(await verifyReviewedSnakeLossDebt(receipt.base, files.slice(0, -1)), files.slice(0, -1));
});
