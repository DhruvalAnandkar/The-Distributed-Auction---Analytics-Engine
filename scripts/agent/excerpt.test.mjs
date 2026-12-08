import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failureExcerpt } from './verify.mjs';

const passing = Array.from({ length: 300 }, (_, i) =>
  `# Subtest: AppError case ${i}\nok ${i + 1} - AppError case ${i}\n  ---\n  duration_ms: 1.2\n  ...`
).join('\n');
const failing = [
  '# Subtest: seller rating average is rounded',
  'not ok 301 - seller rating average is rounded',
  '  ---',
  "  failureType: 'testCodeFailure'",
  '  error: |-',
  '    Expected values to be strictly equal:',
  '    4.333 !== 4.33',
  "  location: '/repo/apps/api/test/ratings.test.js:12:1'",
  '  ...',
].join('\n');

test('failing tests come first with their diagnostics, passing noise is dropped', () => {
  const ex = failureExcerpt(`${passing}\n${failing}\n# tests 301\n# fail 1`);
  assert.match(ex, /^1 failing test\(s\):\n- seller rating average is rounded/);
  assert.match(ex, /4\.333 !== 4\.33/);
  assert.match(ex, /ratings\.test\.js:12:1/);
  assert.doesNotMatch(ex, /AppError case/);
  assert.ok(ex.length < 1000, `excerpt should be short, got ${ex.length}`);
});

test('without any "not ok" line the tail of the log is returned (runner crash)', () => {
  const ex = failureExcerpt('line\n'.repeat(500) + 'SyntaxError: Unexpected token');
  assert.match(ex, /SyntaxError: Unexpected token$/);
});
