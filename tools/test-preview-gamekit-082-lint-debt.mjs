import test from 'node:test';
import assert from 'node:assert/strict';
import { migrationMetricDiff } from './preview-gamekit-082-lint-debt.mjs';
const source = 'function f(x = Math.sin(0)) {\n  return x;\n}\n';
const changed = source.replace('Math.', 'M.');
const metric = (ruleId, message, line = 1) => ({ ruleId, severity: 2, line, column: 1, message });
const lines = (n) => metric('max-lines-per-function', `Function 'f' has too many lines (${n}). Maximum allowed is 80.`);
const complexity = (n) =>
    metric(
        'sonarjs/cognitive-complexity',
        `Refactor this function to reduce its Cognitive Complexity from ${n} to the 15 allowed.`,
    );
const report = (bloom) => ({ basic: [], bloom });
test('pin migration records exact corresponding normalized line increases, never new or cognitive debt', () => {
    const before = report([lines(90), complexity(20)]);
    assert.deepEqual(migrationMetricDiff(before, report([lines(92), complexity(20)]), source, changed, 'src/a.js'), [
        { ruleId: 'max-lines-per-function', anchor: 'function f(x = Math.sin(0)) {', before: 90, after: 92 },
    ]);
    assert.throws(
        () => migrationMetricDiff(before, report([lines(92), complexity(21)]), source, changed, 'src/a.js'),
        /Increased cognitive/,
    );
    assert.throws(
        () => migrationMetricDiff(before, report([lines(92), lines(82), complexity(20)]), source, changed, 'src/a.js'),
        /New normalized/,
    );
    assert.throws(
        () => migrationMetricDiff(before, report([lines(92)]), source, changed.replace(' f(', ' g('), 'src/a.js'),
        /New normalized/,
    );
});
