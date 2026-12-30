import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
    makeReviewedOrdinaryHandoffReceipt,
    verifyReviewedOrdinaryHandoffDebt,
} from './preview-ordinary-handoff-lint-debt.mjs';
const receipt = JSON.parse(readFileSync('tools/preview-ordinary-handoff-lint-receipt.json', 'utf8'));
const files = [
    ...receipt.files.map((q) => q.path),
    'src/ordinary-snake-flat-handoff.js',
    'src/snake-primary-contact-geometry.js',
    'src/walking-pose-snapshot.js',
    'src/actor-root-motion.js',
    'src/snake-loss-contact-policy.js',
    'tests/current/ordinary-snake-flat-handoff.test.mjs',
];
const hash = (s) => createHash('sha256').update(s.replaceAll('\r\n', '\n')).digest('hex');
test('immutable reviewed ordinary snake handoff receipt retains exact original and new diagnostics', async () =>
    assert.deepEqual(await makeReviewedOrdinaryHandoffReceipt(true), receipt));
test('live ordinary snake handoff receipt requires exact base, full scope and exact current source', async () => {
    if (receipt.files.every((q) => hash(readFileSync(q.path, 'utf8')) === q.afterSha256))
        assert.deepEqual(await verifyReviewedOrdinaryHandoffDebt(receipt.base, files), files.slice(2));
    else
        await assert.rejects(
            verifyReviewedOrdinaryHandoffDebt(receipt.base, files),
            /receipt changed|diagnostics differ|worsened/,
        );
    assert.deepEqual(await verifyReviewedOrdinaryHandoffDebt('0'.repeat(40), files), files);
    assert.deepEqual(await verifyReviewedOrdinaryHandoffDebt(receipt.base, files.slice(0, -1)), files.slice(0, -1));
});
