/**
 * @fileoverview Closed-loop verification: syntax check every changed file, then
 * run the full API test suite and parse the TAP summary.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';

const TEST_TIMEOUT_MS = 180_000;

/** `node --check` on each changed .js file. Returns errors. */
export function checkSyntax(repoRoot, repoPaths) {
  const errors = [];
  for (const p of repoPaths.filter((f) => f.endsWith('.js'))) {
    const r = spawnSync(process.execPath, ['--check', path.join(repoRoot, p)], { encoding: 'utf8' });
    if (r.status !== 0) {
      errors.push(`${p}: syntax error\n${(r.stderr || '').trim().split('\n').slice(0, 8).join('\n')}`);
    }
  }
  return errors;
}

/** Parses the `# tests N` / `# pass N` / `# fail N` summary of a TAP stream. */
export function parseTapSummary(output) {
  const read = (key) => {
    const matches = [...output.matchAll(new RegExp(`^# ${key} (\\d+)$`, 'gm'))];
    return matches.length ? Number(matches[matches.length - 1][1]) : null;
  };
  return {
    tests: read('tests'),
    pass: read('pass'),
    fail: read('fail'),
    cancelled: read('cancelled'),
  };
}

/** Environment variables a test process may inherit. Everything else is dropped. */
const SAFE_ENV_KEYS = ['PATH', 'HOME', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'SYSTEMROOT', 'CI'];

/**
 * Builds the environment for running model-written code. It is an ALLOW-list:
 * API keys, GitHub tokens and database credentials never reach the tests, so
 * generated code cannot read or exfiltrate them.
 */
export function buildTestEnv(parentEnv = process.env) {
  const env = {};
  for (const key of SAFE_ENV_KEYS) {
    if (parentEnv[key] !== undefined) env[key] = parentEnv[key];
  }
  env.NODE_ENV = 'test';
  env.JWT_SECRET = 'test-secret';
  return env;
}

/**
 * Runs the API test suite in a child process with a scrubbed environment.
 * No database env is passed, so a test that hits real Postgres fails fast.
 */
export function runTests(repoRoot) {
  const cwd = path.join(repoRoot, 'apps', 'api');
  const env = buildTestEnv();

  const r = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', '--test-timeout=20000', 'test/**/*.test.js'],
    { cwd, env, encoding: 'utf8', timeout: TEST_TIMEOUT_MS, maxBuffer: 20 * 1024 * 1024 }
  );

  const output = `${r.stdout || ''}\n${r.stderr || ''}`;
  const summary = parseTapSummary(output);
  const timedOut = r.error && r.error.code === 'ETIMEDOUT';
  const ok =
    !timedOut &&
    r.status === 0 &&
    summary.tests !== null &&
    summary.fail === 0 &&
    (summary.cancelled || 0) === 0;

  return { ok, timedOut, exitCode: r.status, ...summary, output };
}

/**
 * Builds the failure report from a TAP log: every failing test ("not ok") with
 * its YAML diagnostic block (error message, expected/actual values, location,
 * stack), failures FIRST. Passing tests and console noise are left out, so the
 * real reason is never pushed past the size limit. If the log has no "not ok"
 * line (for example the runner crashed), the last 200 lines are returned.
 */
export function failureExcerpt(output, maxChars = 12_000) {
  const lines = String(output || '').split('\n');
  const blocks = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\s*not ok\b/.test(lines[i])) continue;
    const block = [lines[i].trim()];
    // The YAML diagnostic block follows, indented, between "---" and "...".
    let j = i + 1;
    if (j < lines.length && /^\s*---\s*$/.test(lines[j])) {
      for (j += 1; j < lines.length && !/^\s*\.\.\.\s*$/.test(lines[j]); j += 1) {
        block.push(lines[j]);
        if (block.length > 60) {
          block.push('    ...[diagnostics truncated]');
          break;
        }
      }
    }
    blocks.push(block.join('\n'));
  }

  if (!blocks.length) {
    const tail = lines.slice(-200).join('\n');
    return tail.length > maxChars ? `...[truncated]\n${tail.slice(-maxChars)}` : tail;
  }

  // Leaf failures carry the real assertion; parent "not ok" lines repeat
  // "N subtests failed". Show the leaves first.
  const isParent = (b) => /subtests? failed|failureType: 'subtestsFailed'/.test(b);
  const ordered = [...blocks.filter((b) => !isParent(b)), ...blocks.filter(isParent)];
  const names = ordered.map((b) => `- ${b.split('\n')[0].replace(/^not ok \d+ - /, '')}`);
  const text = `${ordered.length} failing test(s):\n${names.join('\n')}\n\nDetails:\n${ordered.join('\n\n')}`;
  return text.length > maxChars ? `${text.slice(0, maxChars)}\n...[truncated]` : text;
}
