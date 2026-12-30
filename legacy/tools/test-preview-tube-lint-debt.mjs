import test from 'node:test';
import assert from 'node:assert/strict';
import { assertNonworse } from './preview-tube-lint-debt.mjs';

const src = 'function f() {\n  return 1;\n}\n';
const complexity = (n, line = 1) => ({
    ruleId: 'sonarjs/cognitive-complexity',
    severity: 2,
    line,
    column: 1,
    message: `Refactor this function to reduce its Cognitive Complexity from ${n} to the 15 allowed.`,
});
const warning = { ruleId: 'no-unused-vars', severity: 1, line: 1, column: 1, message: 'old' };
const report = (bloom, basic = []) => ({ bloom, basic });

test('reviewed debt cannot worsen existing function severity or add new diagnostics', () => {
    const before = report([complexity(20)], [warning]);
    assert.doesNotThrow(() => assertNonworse(before, report([complexity(19)]), src, src));
    assert.doesNotThrow(() => assertNonworse(before, report([complexity(20)], [warning]), src, src));
    assert.throws(() => assertNonworse(before, report([complexity(21)]), src, src), /worsened/);
    assert.throws(() => assertNonworse(before, report([complexity(20), complexity(16)]), src, src), /worsened/);
    assert.throws(() => assertNonworse(before, report([complexity(20, 2)]), src, src), /worsened/);
    assert.throws(() => assertNonworse(before, report([], [{ ...warning, message: 'new' }]), src, src), /New basic/);
    assert.throws(() => assertNonworse(before, report([], [{ ...warning, severity: 2 }]), src, src), /Basic errors/);
    assert.throws(
        () => assertNonworse(before, report([{ ...complexity(19), ruleId: 'new-rule' }]), src, src),
        /Unexpected legacy/,
    );
});
