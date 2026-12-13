import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { auditPronunciation, normalizeAmericanNarration } from '../pronounce.mjs';
import * as voice from '../voice.mjs';

describe('General American English pronunciation engine', () => {
  test('normalizes tech, hardware, symbols, and accented math names', () => {
    const { text, accent, replacements } = normalizeAmericanNarration(
      'Run kubectl, C++, C#, F#, and nginx with PostgreSQL on a 4.2 GHz RISC-V ASIC using CUDA, 24 GB VRAM, Poincaré, and Ångström.',
    );
    assert.equal(accent, 'en-US');
    assert.match(text, /kube-control/);
    assert.match(text, /C plus plus/);
    assert.match(text, /C sharp/);
    assert.match(text, /F sharp/);
    assert.match(text, /engine-X/);
    assert.match(text, /Post-gress-Q-L/);
    assert.match(text, /4\.2 gigahertz/);
    assert.match(text, /risk five/);
    assert.match(text, /ay-sik/);
    assert.match(text, /koo-duh/);
    assert.match(text, /24 gigabytes V-ram/);
    assert.match(text, /pwan-kah-ray/);
    assert.match(text, /ong-strum/);
    assert.ok(replacements.length >= 10);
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

  test('normalizes history, battles, all monarch ordinals, currency, and B.C./B.C.E./A.D./C.E.', () => {
    const { text } = normalizeAmericanNarration(
      'After Cannae in 216 B.C. and 480 B.C.E., A.D. 1415 saw Henry V, Pope Leo X, Louis XV, Elizabeth I of England, Henry VIII, and Louis XIV spend $4.2B before WWII.',
    );
    assert.match(text, /kan-ee/);
    assert.match(text, /216 B-C/);
    assert.match(text, /480 B-C-E/);
    assert.match(text, /A-D 1415/);
    assert.match(text, /Henry the Fifth/);
    assert.match(text, /Pope Leo the Tenth/);
    assert.match(text, /Louis the Fifteenth/);
    assert.match(text, /Elizabeth the First of England/);
    assert.match(text, /Henry the Eighth/);
    assert.match(text, /Louis the Fourteenth/);
    assert.match(text, /4\.2 billion dollars/);
    assert.match(text, /World War Two/);
  });

  test('never corrupts ordinary prose with I contractions or first-person I clauses', () => {
    const { text } = normalizeAmericanNarration(
      "Tell John I'm ready. The King I met yesterday spoke clearly.",
    );
    assert.equal(text, "Tell John I'm ready. The King I met yesterday spoke clearly.");
  });

  test('applies custom lexicon overrides cleanly including digit-prefixed keys and ignores Object.prototype', () => {
    const { text } = normalizeAmericanNarration('Zorblax runs 4K on QFlux-9 constructor.', {
      lexicon: { Zorblax: 'zor-blacks', '4K': 'four-K', 'QFlux-9': 'Q-flux nine' },
    });
    assert.equal(text, 'zor-blacks runs four-K on Q-flux nine constructor.');
    assert.throws(() => normalizeAmericanNarration('hi', { lexicon: ['bad'] }), TypeError);
  });

  test('audits unfamiliar ALL-CAPS, camelCase, and filenames', () => {
    const warnings = auditPronunciation('Check XYZQ in renderScene and motion.py.');
    const tokens = warnings.map((w) => w.token);
    assert.ok(tokens.includes('XYZQ'));
    assert.ok(tokens.includes('renderScene'));
    assert.ok(tokens.includes('motion.py'));
  });

  test('voice.mjs --audit-pronunciation, --no-pronounce, and invalid --lexicon work cleanly', async () => {
    const runVoice = async (argv, deps = {}) => {
      const chunks = [];
      const orig = process.stdout.write;
      process.stdout.write = (s) => {
        chunks.push(String(s));
        return true;
      };
      let code;
      try {
        code = await voice.main(argv, { log: () => {}, ...deps });
      } finally {
        process.stdout.write = orig;
      }
      return { code, out: JSON.parse(chunks.join('')) };
    };

    const r1 = await runVoice(['--text', 'Euler studied Thermopylae at 60 fps.', '--audit-pronunciation']);
    assert.equal(r1.code, 0);
    assert.equal(r1.out.ok, true);
    assert.equal(r1.out.accent, 'en-US');
    assert.match(r1.out.text, /oy-ler/);
    assert.match(r1.out.text, /ther-mop-uh-lee/);
    assert.match(r1.out.text, /60 frames per second/);

    const r2 = await runVoice(['--text', 'Euler', '--no-pronounce', '--audit-pronunciation']);
    assert.equal(r2.code, 0);
    assert.equal(r2.out.text, 'Euler');

    const r3 = await runVoice(['--text', 'hi', '--lexicon', 'bad.json', '--audit-pronunciation'], {
      readFile: () => '["not-an-object"]',
    });
    assert.equal(r3.code, 2);
    assert.equal(r3.out.ok, false);
  });

  test('voice.mjs and sfx.mjs execute when invoked through symlinks', () => {
    const scriptsDir = dirname(dirname(fileURLToPath(import.meta.url)));
    const td = mkdtempSync(join(tmpdir(), 'hg-symlink-'));
    try {
      const linkDir = join(td, 'sound-link');
      symlinkSync(scriptsDir, linkDir, 'dir');
      const vOut = execFileSync(
        process.execPath,
        [join(linkDir, 'voice.mjs'), '--text', 'Euler at 60 fps.', '--audit-pronunciation'],
        { encoding: 'utf8' },
      );
      const parsed = JSON.parse(vOut);
      assert.equal(parsed.ok, true);
      assert.match(parsed.text, /oy-ler/);
      const sRes = spawnSync(process.execPath, [join(linkDir, 'sfx.mjs'), '--help'], {
        encoding: 'utf8',
      });
      assert.equal(sRes.status, 0);
      assert.match(`${sRes.stdout}${sRes.stderr}`, /--prompt/);
    } finally {
      rmSync(td, { recursive: true, force: true });
    }
  });
});
