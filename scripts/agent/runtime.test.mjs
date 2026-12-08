import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTestEnv, parseTapSummary } from './verify.mjs';
import {
  isDailyQuotaError,
  isRetryable,
  retryDelayMs,
  parseModelJson,
  escapeControlCharsInStrings,
  sanitizeAppliedContent,
} from './llm.mjs';

test('buildTestEnv never passes secrets to model-written code', () => {
  const env = buildTestEnv({
    PATH: '/usr/bin',
    HOME: '/home/runner',
    GEMINI_API_KEY: 'secret',
    GH_TOKEN: 'secret',
    GITHUB_TOKEN: 'secret',
    DB_PASSWORD: 'secret',
    ACTIONS_RUNTIME_TOKEN: 'secret',
  });
  assert.deepEqual(Object.keys(env).sort(), ['HOME', 'JWT_SECRET', 'NODE_ENV', 'PATH']);
  assert.ok(!Object.values(env).includes('secret'));
});

test('daily quota errors are not retried; per-minute ones are', () => {
  const daily = new Error('[429] Quota exceeded: GenerateRequestsPerDayPerProjectPerModel-FreeTier');
  const minute = new Error('[429 Too Many Requests] Quota exceeded. Please retry in 37.2s.');
  assert.equal(isDailyQuotaError(daily), true);
  assert.equal(isRetryable(daily), false);
  assert.equal(isRetryable(minute), true);
  assert.equal(retryDelayMs(minute, 2000), 37_700);
  assert.equal(retryDelayMs(new Error('503 overloaded'), 4000), 4000);
  assert.equal(retryDelayMs(new Error('retry in 900s'), 2000), 90_000);
});

test('parseModelJson tolerates fences and leading prose', () => {
  assert.deepEqual(parseModelJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseModelJson('Here you go: {"a":2}'), { a: 2 });
  assert.throws(() => parseModelJson('no json here'));
});

test('parseTapSummary reads the final TAP counters', () => {
  const s = parseTapSummary('ok 1 - a\n# tests 3\n# pass 2\n# fail 1\n# cancelled 0\n');
  assert.deepEqual(s, { tests: 3, pass: 2, fail: 1, cancelled: 0 });
});

test('parseModelJson repairs raw control characters inside strings (the buy-now failure)', () => {
  // A literal newline and tab inside "content", exactly what broke buy-now.
  const raw = '{"files":[{"path":"a.js","content":"line1\nline2\tend"}],"summary":"ok"}'
    .replace('line1\\n', 'line1\n').replace('line2\\t', 'line2\t');
  assert.throws(() => JSON.parse(raw), /control character/i);
  const parsed = parseModelJson(raw);
  assert.equal(parsed.files[0].content, 'line1\nline2\tend');
  assert.equal(parsed.summary, 'ok');
});

test('escapeControlCharsInStrings leaves valid JSON and existing escapes untouched', () => {
  const valid = '{\n  "a": "x\\ny \\"q\\" \\\\",\n  "b": [1, 2]\n}';
  assert.equal(escapeControlCharsInStrings(valid), valid);
  assert.deepEqual(parseModelJson(valid), JSON.parse(valid));
  assert.equal(escapeControlCharsInStrings('{"k":"a\u0001b"}'), '{"k":"a\\u0001b"}');
});

test('parseModelJson still reports genuinely broken JSON with the original reason', () => {
  assert.throws(() => parseModelJson('{"a": [1, 2'), /not valid JSON/);
});

test('parseModelJson repairs invalid backslash escapes like \\d (the seller-ratings failure)', () => {
  // The model wrote a regex with a single backslash inside a JSON string.
  const raw = String.raw`{"files":[{"path":"a.js","content":"const re = /^\d+$/; const p = 'C:\\temp';"}]}`;
  assert.throws(() => JSON.parse(raw), /escaped character/i);
  const parsed = parseModelJson(raw);
  assert.equal(parsed.files[0].content, String.raw`const re = /^\d+$/; const p = 'C:\temp';`);
});

test('escape repair keeps valid escapes and \\uXXXX intact, fixes a broken \\u', () => {
  const valid = String.raw`{"a":"q\"x\\y\/z\n\t\u00e9"}`;
  assert.equal(escapeControlCharsInStrings(valid), valid);
  assert.deepEqual(parseModelJson(String.raw`{"a":"bad \u12 here"}`), { a: String.raw`bad \u12 here` });
});

test('parseModelJson drops dangling backslash before a raw newline (seller-ratings syntax crash)', () => {
  // Invalid JSON: a backslash followed by a literal newline inside a string.
  const payload =
    '{"files":[{"path":"a.js","content":"return cleanClient === hash;\\' + '\n' + 'nextLine();"}]}';
  assert.throws(() => JSON.parse(payload));
  const parsed = parseModelJson(payload);
  assert.equal(parsed.files[0].content, 'return cleanClient === hash;\nnextLine();');
  assert.ok(!/hash;\\/.test(parsed.files[0].content));
});

test('sanitizeAppliedContent strips end-of-line dangling backslashes from JS', () => {
  assert.equal(
    sanitizeAppliedContent('return cleanClient === hash;\\\nnextLine();\n', 'apps/api/src/x.js'),
    'return cleanClient === hash;\nnextLine();\n'
  );
  assert.equal(sanitizeAppliedContent(String.raw`keep \d and C:\temp`, 'a.js'), String.raw`keep \d and C:\temp`);
});
