// SPDX-License-Identifier: AGPL-3.0-only
// The scripts hold no zero-width or bidi characters: a hidden one can make code read differently than it runs, so a
// regex that needs one spells it as a \u escape.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from './support/vitest.ts';

const HIDDEN = /[​-‏‪-‮⁠-⁯﻿]/u;

describe('hidden characters', () => {
  it('appear in no script, only as escapes', () => {
    for (const f of readdirSync('scripts').filter((n) => /\.(mjs|js|py)$/.test(n)))
      expect(HIDDEN.test(readFileSync(`scripts/${f}`, 'utf8')), f).toBe(false);
  });
});
