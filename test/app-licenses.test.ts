// SPDX-License-Identifier: AGPL-3.0-only
// LICENSING.md and THIRD_PARTY_NOTICES.md no longer carry the app folders' Apache line or the voice engine's MIT
// notices. That holds only while none of those folders is back in the tree.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from './support/vitest.ts';

const read = (p: string) => readFileSync(p, 'utf8');

describe('licenses after the app folders are gone', () => {
  it('has no app folder left that needs its own license line', () => {
    for (const dir of ['presets', 'packages/presets', 'comfy-nodes', 'voice-engine']) {
      expect(existsSync(dir), dir).toBe(false);
      expect(read('LICENSING.md'), dir).not.toContain(`\`${dir}/\``);
    }
  });

  it('has no voice engine speaker check that needs the Chatterbox and RTVC notices', () => {
    expect(existsSync('voice-engine/hildegard_voice/speaker.py')).toBe(false);
    expect(read('THIRD_PARTY_NOTICES.md')).not.toContain('Chatterbox');
  });
});
