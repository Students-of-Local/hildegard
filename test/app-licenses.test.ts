// SPDX-License-Identifier: AGPL-3.0-only
// While the app's folders are still in the tree, their licenses and notices stay. Deleted with the last of them.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from './support/vitest.ts';

const read = (p: string) => readFileSync(p, 'utf8');

describe('licenses of the app folders still in the tree', () => {
  it('keeps the MIT notices for the voice engine speaker check', () => {
    if (!existsSync('voice-engine/hildegard_voice/speaker.py')) return;
    const notices = read('THIRD_PARTY_NOTICES.md');
    expect(notices).toContain('## Code: Chatterbox voice encoder (MIT)');
    expect(notices).toContain('## Code: Real-Time-Voice-Cloning (MIT)');
    expect(existsSync('licenses/code/Chatterbox-MIT.txt')).toBe(true);
    expect(existsSync('licenses/code/Real-Time-Voice-Cloning-MIT.txt')).toBe(true);
  });

  it('names each remaining Apache folder in LICENSING.md', () => {
    const licensing = read('LICENSING.md');
    for (const dir of ['presets', 'packages/presets', 'comfy-nodes', 'voice-engine'])
      if (existsSync(dir)) expect(licensing, dir).toContain(`\`${dir}/\``);
  });
});
