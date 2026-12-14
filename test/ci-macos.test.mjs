// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('keep protected test names and the full suite when choosing a hosted Mac', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replaceAll(
    '\r\n',
    '\n',
  );
  const job = ci.split('\n  test:\n')[1].split('\n  evals:')[0];
  assert.match(job, /os: \[ubuntu-latest, macos-latest, windows-latest\]/);
  assert.match(ci, /^ {2}workflow_dispatch:/m);
  const runner = `    runs-on: \${{ matrix.os == 'macos-latest' && inputs.mac_arch != 'arm64' && 'macos-26-intel' || matrix.os }}`;
  const active = (text) => text.split('\n').filter((line) => /^ {4}runs-on:/.test(line));
  assert.deepEqual(active(job), [runner]);
  assert.deepEqual(active(job.replace(runner, '# ' + runner)), []);
  assert.doesNotMatch(job, /^ {4}name:/m);
  assert.match(
    ci,
    /mac_arch:\s+description: [^\n]+\s+type: choice\s+default: intel\s+options: \[intel, arm64\]/,
  );
  assert.match(
    job,
    /if: runner\.os == 'macOS'\s+shell: bash\s+run: echo .*runner\.arch.*>> "\$GITHUB_STEP_SUMMARY"/,
  );
  assert.match(job, /key: pip-.*runner\.arch/);
  assert.match(job, /if: steps.scope.outputs.full == 'true'\s+run: npm run test:node/);
  assert.doesNotMatch(job, /continue-on-error: true/);
});
