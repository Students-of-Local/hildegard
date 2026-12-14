// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';

it('routes a narrated essay without forcing speech, cuts or cues on unrelated briefs', () => {
  for (const base of ['../skills/', '../local-studio/hildegard/skills/']) {
    const read = (file: string) => readFileSync(new URL(base + file, import.meta.url), 'utf8');
    const film = read('hildegard-film/SKILL.md');
    const master = read('hildegard-motion/references/master-explainer-styles.md');
    assert.doesNotMatch(
      master,
      /Zero static slides|every visual transition gets|Pair every visual lane|every \*\*1\.5 to 3\.0/i,
    );
    assert.match(read('hildegard/SKILL.md'), /faceless.*hildegard-film/i);
    assert.match(film, /references\/narrated-films.md/);
    assert.match(master, /narrated films lesson/);
    assert.match(master, /Time the final edit to\s+the actual performance/);
    assert.doesNotMatch(master, /write for the ear at \*\*145/);
    assert.doesNotMatch(film, /a sound 1 frame after|original recordings, a stock narrator/);
    assert.match(film, /Only for beat-locked work/);
    assert.match(film, /Keep the supplied performance/);
    assert.match(film, /proposed quotes with source credits/);
    for (const route of [
      'build_battle_map.mjs',
      'build_math_proof.mjs',
      'build_explainer.mjs',
      'build_launch_reel.mjs',
    ])
      assert.ok(master.includes(route));
    const guide = read('hildegard-film/references/narrated-films.md');
    for (const term of [
      'scratch read only when',
      'counterexample',
      'reconstruction',
      'pronunciation',
      'without sound',
      'frame 108',
      'frame 102',
    ])
      assert.ok(guide.includes(term), term);
  }
});
