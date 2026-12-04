// SPDX-License-Identifier: AGPL-3.0-only
// The prose lint every writing skill runs (skills/hildegard/scripts/prose_lint.py). prose/golden.json holds what the
// lint gave on the shared fixtures when it had a TypeScript twin in the Hildegard app, which agreed with it to the
// column; the corpus ratchet (prose/quality.mjs, prose/baseline.json) holds how well it separates people's writing
// from machine drafts. A rule change that moves a fixture's findings on purpose updates golden.json in the same change.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { corpusHalf, lintAll, loadCommitted, measure, noWorse, strictNoWorse } from './prose/quality.mjs';
import { afterAll, describe, expect, it } from './support/vitest.ts';

const FIXTURES = JSON.parse(readFileSync(new URL('./prose/fixtures.json', import.meta.url), 'utf8'));
const GOLDEN = JSON.parse(readFileSync(new URL('./prose/golden.json', import.meta.url), 'utf8'));
const BASELINE = JSON.parse(readFileSync(new URL('./prose/baseline.json', import.meta.url), 'utf8'));
interface ProseLint {
  ok: boolean;
  words: number;
  findings: Array<{
    id: string;
    severity: string;
    why: string;
    fix: string;
    matches: Array<{ text: string }>;
  }>;
}

const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const root = resolve(import.meta.dirname, '..');
const script = join(root, 'skills/hildegard/scripts/prose_lint.py');
const dir = mkdtempSync(join(tmpdir(), 'prose-py-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function lintPy(text: string, name = 'in.md', strict = false): ProseLint {
  const file = join(dir, name);
  writeFileSync(file, text);
  try {
    return JSON.parse(
      execFileSync(python, ['-I', script, '--json', ...(strict ? ['--strict'] : []), file], {
        encoding: 'utf8',
      }),
    );
  } catch (e) {
    // Exit status 1 means the text fails; the lint is still on stdout.
    const out = (e as { status?: number; stdout?: string }).stdout;
    if ((e as { status?: number }).status === 1 && out) return JSON.parse(out);
    throw e;
  }
}

interface Attack {
  name: string;
  head: string;
  unit: string;
  times: number;
  tail: string;
}

describe('prose lint: the Python script against the golden lints', () => {
  for (const c of FIXTURES.cases as Array<{
    name: string;
    text: string;
    strict?: boolean;
    reports?: Record<string, string>;
  }>) {
    it(c.name, () => {
      const py = lintPy(c.text, 'in.md', c.strict);
      expect(py).toEqual(GOLDEN.cases[c.name]);
      for (const [id, at] of Object.entries(c.reports ?? {}))
        expect(py.findings.find((f) => f.id === id)?.matches[0]?.text).toBe(at);
    });
  }

  it('gives the golden strict lint on every fixture, and --strict changes only severities and ok', () => {
    const cases = FIXTURES.cases as Array<{ name: string; text: string }>;
    const strict = lintAll(
      cases.map((c) => c.text),
      true,
    ) as ProseLint[];
    const plain = lintAll(cases.map((c) => c.text)) as ProseLint[];
    cases.forEach((c, i) => {
      expect(strict[i], c.name).toEqual(GOLDEN.strict[c.name]);
      expect(
        strict[i]!.findings.map((f) => [f.id, f.matches]),
        c.name,
      ).toEqual(plain[i]!.findings.map((f) => [f.id, f.matches]));
    });
  }, 30_000);

  it('exits 1 in the strict profile on an em dash, and 0 by default', () => {
    const run = (args: string[], input: string) => {
      try {
        execFileSync(python, ['-I', script, ...args, '-'], { input, encoding: 'utf8' });
        return 0;
      } catch (e) {
        return (e as { status: number }).status;
      }
    };
    const dashed = 'We planted the beans in May\u2014the soil was still cold.';
    expect(run([], dashed)).toBe(0);
    expect(run(['--strict'], dashed)).toBe(1);
    expect(run(['--strict'], 'The bees need water in July.')).toBe(0);
  });

  for (const a of FIXTURES.attacks as Attack[]) {
    it(`lints 200,000 characters of ${a.name} in seconds, and agrees`, () => {
      const text = a.head + a.unit.repeat(a.times) + a.tail;
      const started = performance.now();
      const py = lintPy(text);
      expect(performance.now() - started).toBeLessThan(5000);
      expect(py).toEqual(GOLDEN.attacks[a.name]);
    });
  }

  it('counts columns in UTF-16 units, as JavaScript does', () => {
    const { text, lint } = GOLDEN.extra.utf16;
    expect(lint.findings.length).toBeGreaterThan(0);
    expect(lintPy(text)).toEqual(lint);
  });

  it('gives the golden lint on Windows line endings', () => {
    const { text, lint } = GOLDEN.extra.crlf;
    expect(lintPy(text)).toEqual(lint);
  });

  it('exits 2, not the 1 of a failing lint, for bad usage or a file it cannot read', () => {
    const status = (args: string[]) => {
      try {
        execFileSync(python, ['-I', script, ...args], { encoding: 'utf8', stdio: 'pipe' });
        return 0;
      } catch (e) {
        return (e as { status: number }).status;
      }
    };
    const bad = join(dir, 'exit-bad.md');
    const good = join(dir, 'exit-good.md');
    writeFileSync(bad, 'We will delve into it.');
    writeFileSync(good, 'A plain sentence about a red barn.');
    expect(status([bad])).toBe(1);
    expect(status([good, '--max', '1'])).toBe(0);
    expect(status([])).toBe(2);
    expect(status([join(dir, 'missing.md')])).toBe(2);
    expect(status([dir])).toBe(2);
    expect(status([bad, join(dir, 'missing.md')])).toBe(2);
    expect(status(['--bogus', good])).toBe(2);
    for (const max of ['0', '-1', 'many']) expect(status([good, '--max', max]), max).toBe(2);
  });

  it('exits 1 on a failing file and 0 on a passing one, and reads stdin', () => {
    const run = (input: string) => {
      try {
        execFileSync(python, ['-I', script, '-'], { input, encoding: 'utf8' });
        return 0;
      } catch (e) {
        return (e as { status: number }).status;
      }
    };
    expect(run('We will delve into it.')).toBe(1);
    expect(run('A plain sentence about a red barn.')).toBe(0);
  });

  it('finds phrases the way scanning each pattern over the whole text does', () => {
    const tricky = [
      'Kelvin \u212Adelve it. DELVE. Delve—delve, x-delve, delved, delves.',
      'İstanbul will delve into the realm, and we’re grateful to İ. It’s worth noting that it is IMPORTANT TO NOTE.',
      'Unlock the full potential, unlock the door. Whether you’re a baker or a brewer, we look forward to seeing you.',
      'ǅ delve ǅ tapestry ǅ',
      'delvedelve delve-delve delve_delve',
    ];
    const texts = [
      ...tricky,
      ...(FIXTURES.cases as Array<{ text: string }>).map((c) => c.text),
      ...loadCommitted().map((p: { text: string }) => p.text),
    ];
    const code = [
      'import importlib.util, json, sys',
      'spec = importlib.util.spec_from_file_location("p", sys.argv[1]); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)',
      'shape = lambda hits: [[(x.start(), x.group(0)) for x in h] for h in hits]',
      'bad = [i for i, t in enumerate(json.load(sys.stdin)) if shape(m.phrase_hits(t)) != shape(m.phrase_hits_naive(t))]',
      'print(json.dumps(bad))',
    ].join('\n');
    const out = execFileSync(python, ['-I', '-c', code, script], {
      input: JSON.stringify(texts),
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
    expect(JSON.parse(out)).toEqual([]);
  });
});

describe('prose lint quality: no worse than prose/baseline.json', () => {
  const { rows, report, strictReport } = measure();
  const counts = report.counts;

  it('fails no more human pieces, and at least as many AI drafts', () => {
    expect(noWorse(counts, BASELINE)).toEqual([]);
  });

  it('never fails a person’s piece in the default profile, em dashes and all', () => {
    expect(counts.humanFails).toBe(0);
    expect(counts.holdoutHumanFails).toBe(0);
    expect(BASELINE.humanFails).toBe(0);
    // The dash warns on a large share of people's pieces and fails none, so it is no basis for failing anyone.
    expect(report.rules['em-dash']?.humanFail ?? 0).toBe(0);
    expect(report.rules['em-dash']?.human ?? 0).toBeGreaterThan(40);
  });

  it('holds the strict profile to its recall, and to failing at least what the default fails', () => {
    expect(strictNoWorse(strictReport.counts, BASELINE.strict, counts)).toEqual([]);
    expect(rows.every((r) => r.l.findings.every((f) => f.id !== 'em-dash' || f.severity === 'warn'))).toBe(
      true,
    );
  });

  it('keeps the AI recall over 29 percent and the test split over 25 percent, whatever the baseline says', () => {
    expect(counts.aiFails / counts.aiN).toBeGreaterThan(0.29);
    expect(counts.testHumanFails).toBe(0);
    expect(counts.testAiFails / counts.testAiN).toBeGreaterThan(0.25);
  });
});

describe('prose corpus', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
    );

  it('has no human piece dated 2021 or later, and only the 18F site pages undated', () => {
    const manifest = JSON.parse(readFileSync(join(corpusHalf('human'), 'manifest.json'), 'utf8')) as Array<{
      id: string;
      date: string;
    }>;
    expect(manifest.length).toBeGreaterThan(200);
    const late = manifest
      .filter((m) => m.date !== 'undated')
      .filter((m) => !/^(1[89]\d\d|20[01]\d|2020)(-|$)/.test(m.date));
    expect(late.map((m) => `${m.id} ${m.date}`)).toEqual([]);
    const undated = manifest.filter((m) => m.date === 'undated');
    expect(undated.length).toBe(30);
    expect(undated.every((m) => m.id.startsWith('18f-pages-'))).toBe(true);
  });

  it('names no one: the owner’s name and email are in no piece', () => {
    const all = [...files(corpusHalf('human')), ...files(corpusHalf('ai'))];
    expect(all.length).toBeGreaterThan(300);
    const leaks = all.filter((f) => /baney|donovan/i.test(readFileSync(f, 'utf8')));
    expect(leaks).toEqual([]);
  });

  it('loads every piece the baseline counts', () => {
    const pieces = loadCommitted();
    expect(pieces.filter((p) => p.group === 'human')).toHaveLength(BASELINE.humanN);
    expect(pieces.filter((p) => p.group === 'ai')).toHaveLength(BASELINE.aiN);
  });
});
