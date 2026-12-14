// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('keep protected test names and the full suite when choosing a hosted Mac', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const job = ci.split('\n  test:\n')[1].split('\n  evals:')[0];
  assert.match(job, /os: \[ubuntu-latest, macos-latest, windows-latest\]/);
  assert.match(ci, /^ {2}workflow_dispatch:/m);
  assert.ok(
    job.includes(
      `runs-on: \${{ matrix.os == 'macos-latest' && github.event_name != 'workflow_dispatch' && 'macos-26-intel' || matrix.os }}`,
    ),
  );
  assert.match(job, /runner\.arch/);
  assert.match(job, /if: steps.scope.outputs.full == 'true'\s+run: npm run test:node/);
  assert.doesNotMatch(job, /continue-on-error: true/);
});
