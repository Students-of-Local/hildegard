import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { auditPronunciation, normalizeAmericanNarration } from '../pronounce.mjs';
import * as voice from '../voice.mjs';

describe('General American English pronunciation engine', () => {
  test('normalizes tech, hardware, and AI terms', () => {
    const { text, accent, replacements } = normalizeAmericanNarration(
      'Run kubectl and nginx with PostgreSQL on a 4.2 GHz RISC-V ASIC using CUDA and 24 GB VRAM.',
    );
    assert.equal(accent, 'en-US');
    assert.match(text, /kube-control/);
    assert.match(text, /engine-X/);
    assert.match(text, /Post-gress-Q-L/);
    assert.match(text, /4\.2 gigahertz/);
    assert.match(text, /risk five/);
    assert.match(text, /ay-sik/);
    assert.match(text, /koo-duh/);
    assert.match(text, /24 gigabytes V-ram/);
    assert.ok(replacements.length >= 7);
  });

  test('normalizes math, physics, and scientific notation', () => {
    const { text } = normalizeAmericanNarration(
      "Euler's Fourier transform and Cauchy's integral use 3.2 x 10^-6 Ω with π and eigenvalues.",
    );
    assert.match(text, /oy-ler's/i);
    assert.match(text, /for-ee-ay/);
    assert.match(text, /koh-shee's/);
    assert.match(text, /3\.2 times ten to the negative 6 power ohms/);
    assert.match(text, /\bpi\b/);
    assert.match(text, /eye-gen-values/);
  });

  test('normalizes history, battles, monarchs, currency, and BCE/CE', () => {
    const { text } = normalizeAmericanNarration(
      'After Cannae in 216 BCE and Austerlitz, Henry VIII and Louis XIV spent $4.2B before WWII.',
    );
    assert.match(text, /kan-ee/);
    assert.match(text, /216 B-C-E/);
    assert.match(text, /ow-ster-litz/);
    assert.match(text, /Henry the Eighth/);
    assert.match(text, /Louis the Fourteenth/);
    assert.match(text, /4\.2 billion dollars/);
    assert.match(text, /World War Two/);
  });

  test('applies custom lexicon overrides cleanly', () => {
    const { text } = normalizeAmericanNarration('Zorblax runs on QFlux-9.', {
      lexicon: { Zorblax: 'zor-blacks', 'QFlux-9': 'Q-flux nine' },
    });
    assert.equal(text, 'zor-blacks runs on Q-flux nine.');
  });

  test('audits unfamiliar ALL-CAPS, camelCase, and filenames', () => {
    const warnings = auditPronunciation('Check XYZQ in renderScene and motion.py.');
    const tokens = warnings.map((w) => w.token);
    assert.ok(tokens.includes('XYZQ'));
    assert.ok(tokens.includes('renderScene'));
    assert.ok(tokens.includes('motion.py'));
  });

  test('voice.mjs --audit-pronunciation runs cleanly without requiring --out', async () => {
    const chunks = [];
    const orig = process.stdout.write;
    process.stdout.write = (s) => {
      chunks.push(String(s));
      return true;
    };
    let code;
    try {
      code = await voice.main(
        ['--text', 'Euler studied Thermopylae at 60 fps.', '--audit-pronunciation'],
        { log: () => {} },
      );
    } finally {
      process.stdout.write = orig;
    }
    assert.equal(code, 0);
    const out = JSON.parse(chunks.join(''));
    assert.equal(out.ok, true);
    assert.equal(out.accent, 'en-US');
    assert.match(out.text, /oy-ler/);
    assert.match(out.text, /ther-mop-uh-lee/);
    assert.match(out.text, /60 frames per second/);
  });
});
