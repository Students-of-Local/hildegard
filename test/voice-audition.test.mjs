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

test('canonically equivalent names cannot silently replace a requested pronunciation', () => {
  for (const keys of [
    ['Renée', 'Rene\u0301e'],
    ['Rene\u0301e', 'Renée'],
    ['Renée', 'RENÉE'],
  ]) {
    const lexicon = { [keys[0]]: 'ruh-NAY', [keys[1]]: 'RENN-ee' };
    assert.throws(() => read('Renée', { lexicon }), /conflicting pronunciations/i);
    lexicon[keys[1]] = 'ruh-NAY';
    assert.equal(read('Rene\u0301e', { lexicon }).text, 'ruh-NAY');
  }
});

test('later punctuation rules cannot rewrite a protected name or literal slot', () => {
  const lexicon = { Niamh: 'Neev', '@': 'at', '.+': 'plus' };
  const result = read('Niamh @ .+ Niamh', { lexicon });
  assert.equal(result.text, 'Neev at plus Neev');
  assert.equal(result.replacements.filter((hit) => hit.source === 'custom').length, 4);
});

test('Unicode matching and conflict checks agree on final sigma', () => {
  for (const [a, b] of [
    ['σ', 'ς'],
    ['ς', 'σ'],
  ]) {
    assert.throws(() => read('Σ ς', { lexicon: { [a]: 'one', [b]: 'two' } }), /conflicting pronunciations/);
    assert.equal(read('Σ ς', { lexicon: { [a]: 'one', [b]: 'one' } }).text, 'one one');
  }
});

test('a longer name wins even if the overlapping phrase starts earlier', () => {
  const lexicon = { 'St. John': 'Saint John', 'John Smith': 'Jon Smyth' };
  const result = read('St. John Smith', { lexicon });
  assert.equal(result.text, 'St. Jon Smyth');
  assert.deepEqual(
    result.replacements.filter((hit) => hit.source === 'custom'),
    [{ from: 'John Smith', to: 'Jon Smyth', source: 'custom' }],
  );
});

test('an overlap cannot hide a later repeat of the same name', () => {
  const lexicon = { 'Miss Li': 'Miss Lee', 'Li Li': 'Lee Lee' };
  const result = read('Miss Li Li Li', { lexicon });
  assert.equal(result.text, 'Miss Lee Lee Lee');
  assert.deepEqual(
    result.replacements.map((hit) => hit.from),
    ['Miss Li', 'Li Li'],
  );
});

test('an expansion is not another source pronunciation', () => {
  const result = read('π pi', { lexicon: { pi: 'pie' } });
  assert.equal(result.text, 'pi pie');
  assert.deepEqual(
    result.replacements.filter((hit) => hit.source === 'custom').map((hit) => hit.from),
    ['pi'],
  );
});
