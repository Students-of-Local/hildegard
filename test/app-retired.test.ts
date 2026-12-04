// SPDX-License-Identifier: AGPL-3.0-only
// The app is retired (README). These checks hold the facts its deletion relied on.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from './support/vitest.ts';

const read = (p: string) => readFileSync(p, 'utf8');

describe('the retired app', () => {
  it('leaves nothing in the tree that installs, launches, updates or releases it', () => {
    for (const p of [
      'apps/cli',
      'apps/desktop',
      'install',
      'local-studio/hildegard/bin',
      'plugin/mcp.mjs',
      'INSTALL-FOR-AGENTS.md',
      '.github/workflows/release.yml',
      '.github/workflows/desktop.yml',
    ])
      expect(existsSync(p), p).toBe(false);
    for (const f of readdirSync('.github/workflows'))
      expect(read(`.github/workflows/${f}`), f).not.toMatch(
        /\bhildegard (install|start|update|mcp)\b|\bapps\/|pnpm/,
      );
  });

  it('keeps the listing workflow guard that the CLI tests also held', () => {
    expect(read('test/listing-workflow.test.ts')).toContain('LISTING_DEPLOY_KEY');
  });

  it('tells anyone who rented a Runpod pod how to delete it', () => {
    expect(read('README.md')).toContain('hildegard cloud runpod down --delete');
  });
});
