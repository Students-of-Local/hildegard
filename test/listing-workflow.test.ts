// SPDX-License-Identifier: AGPL-3.0-only
// .github/workflows/listing.yml builds and checks the store listings and publishes nothing: no job names a secret, a
// deploy key or a push to another repository, and every action is pinned to a commit. The publish job was removed on
// 2026-12-04 after the organization turned deploy keys off (docs/listings.md).
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the workflow's own ${{ }} expressions are the text under test
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from './support/vitest.ts';

const repo = join(import.meta.dirname, '..');
// A Windows checkout has CRLF line endings; the rules below are about lines, so read the file with LF.
const live = readFileSync(join(repo, '.github', 'workflows', 'listing.yml'), 'utf8').replace(/\r\n/g, '\n');

/** The publish job as it stood before 2026-12-04, cut to the lines that matter. */
const PUBLISH = `
  publish:
    needs: build
    if: (github.event_name == 'push' || github.event_name == 'workflow_dispatch') && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: listing
    steps:
      - name: Publish the Claude plugin to Students-of-Local/hildegard-plugin
        env:
          LISTING_DEPLOY_KEY: \${{ secrets.LISTING_DEPLOY_KEY }}
        run: git push --quiet origin HEAD:main
`;

function problems(yml: string): string[] {
  const bad: string[] = [];
  if (/secrets\./.test(yml)) bad.push('names a secret');
  if (/LISTING_DEPLOY_KEY|ssh-add|git push/.test(yml)) bad.push('publishes with a deploy key');
  if (/pull_request_target/.test(yml)) bad.push('runs on pull_request_target');
  if (/^ {2}publish:\s*$/m.test(yml)) bad.push('has a publish job');
  for (const m of yml.matchAll(/\buses:\s*(\S+)/g))
    if (!/@[0-9a-f]{40}$/.test(m[1] ?? '')) bad.push(`${m[1]} isn’t pinned to a commit`);
  return bad;
}

describe('the listing workflow', () => {
  it('builds and checks the listings, publishes nothing and pins every action', () => {
    expect(live).toMatch(/pack-listing\.mjs/);
    expect(live).toMatch(/check-listing\.mjs/);
    expect(problems(live)).toEqual([]);
  });

  it('fails when the old publish job or an unpinned action comes back', () => {
    const bad = problems(live.trimEnd() + '\n' + PUBLISH).join('\n');
    expect(bad).toContain('names a secret');
    expect(bad).toContain('publishes with a deploy key');
    expect(bad).toContain('has a publish job');
    expect(live).toMatch(/(setup-node)@[0-9a-f]{40}/);
    expect(problems(live.replace(/(setup-node)@[0-9a-f]{40}/, '$1@v4')).join('\n')).toContain('isn’t pinned');
  });

  it('says in the docs that the listing repository is archived and how to publish again', () => {
    const docs = readFileSync(join(repo, 'docs/listings.md'), 'utf8');
    expect(docs).toMatch(/hildegard-plugin`? is archived/);
    expect(docs).toMatch(/deploy keys/i);
  });
});
