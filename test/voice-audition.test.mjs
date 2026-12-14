// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeAmericanNarration as read } from '../skills/hildegard-sound/scripts/pronounce.mjs';

test('a verified name survives accents, possessives and a conflicting built-in', () => {
  const lexicon = { 'Zoë Euler': 'Zoh-ee YOU-ler', 'Rene\u0301e': 'ruh-NAY', Euler: 'YOUR-ler' };
  const result = read('Zoe\u0308 Euler’s paper cites Renée and Euler. Euleré stayed.', { lexicon });
  assert.equal(result.text, 'Zoh-ee YOU-ler’s paper cites ruh-NAY and YOUR-ler. Euleré stayed.');
  assert.equal(result.replacements.filter((hit) => hit.source === 'custom').length, 3);
});

test('an override cannot erase a name or change literal marker text', () => {
  for (const lexicon of [{ '': 'oops' }, { Mei: '  ' }, { Mei: null }, { Mei: '\u200b' }, { Mei: ['May'] }]) {
    assert.throws(() => read('Mei', { lexicon }), TypeError);
  }
  assert.equal(read('@@HGLEX_0@@ Mei', { lexicon: { Mei: 'May' } }).text, '@@HGLEX_0@@ May');
});
