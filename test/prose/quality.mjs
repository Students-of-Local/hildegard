// SPDX-License-Identifier: AGPL-3.0-only
// How well the prose lint (skills/hildegard/scripts/prose_lint.py) tells machine writing from people's, on the corpus
// beside this file: how many human pieces it fails (it must fail none) and how many AI drafts it fails (recall). The
// counts in baseline.json may get better, never worse; test/prose-lint.test.ts holds the lint to them.
//
//   node test/prose/quality.mjs            print the counts for the default and strict profiles
//   node test/prose/quality.mjs --ratchet  write baseline.json when the counts are no worse and some are better
//
// The corpus: corpus/human (people's writing from 2020 or earlier, with its sources in manifest.json) and corpus/ai
// (drafts by four models from the briefs in briefs.json, each brief with the writer's facts and with the topic alone).
// `test` pieces are never read one by one while rules are tuned; `holdout` pieces are measured only when they are final.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
export const corpusDir = join(here, 'corpus');
// While the app's removal lands in steps, each half of the corpus is read from wherever it is now: here, or its old
// place in packages/craft/bench. The last step moves both and takes this out.
export const corpusHalf = (half) =>
  existsSync(join(corpusDir, half))
    ? join(corpusDir, half)
    : join(here, '../../packages/craft/bench/corpus', half);
export const baselinePath = join(here, 'baseline.json');
export const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');

/** Every committed piece: {id, group ('human' or 'ai'), from, genre, split, text}. */
export function loadCommitted() {
  const out = [];
  const human = JSON.parse(readFileSync(join(corpusHalf('human'), 'manifest.json'), 'utf8'));
  for (const m of human)
    out.push({
      id: m.id,
      group: 'human',
      from: m.id.replace(/-\d+$/, ''),
      genre: m.genre,
      split: m.split,
      text: readFileSync(join(corpusHalf('human'), `${m.id}.md`), 'utf8'),
    });
  const briefs = JSON.parse(readFileSync(join(corpusHalf('ai'), 'briefs.json'), 'utf8'));
  for (const model of readdirSync(corpusHalf('ai')).sort()) {
    if (!existsSync(join(corpusHalf('ai'), model, `${briefs[0].id}.md`))) continue;
    for (const b of briefs)
      for (const generic of [false, true]) {
        const id = `${b.id}${generic ? '-generic' : ''}`;
        const f = join(corpusHalf('ai'), model, `${id}.md`);
        if (!existsSync(f)) continue;
        out.push({
          id: `${model}/${id}`,
          group: 'ai',
          from: model,
          genre: b.genre,
          split: b.split,
          text: readFileSync(f, 'utf8'),
        });
      }
  }
  return out;
}

/** The Python lint of every text, in one process: a list of {ok, words, findings}. */
export function lintAll(texts, strict = false) {
  const dir = mkdtempSync(join(tmpdir(), 'hg-prose-'));
  try {
    const files = texts.map((t, i) => {
      const f = join(dir, `${i}.md`);
      writeFileSync(f, t);
      return f;
    });
    return JSON.parse(
      execFileSync(python, ['-I', join(here, 'lint_all.py'), ...(strict ? ['--strict'] : []), ...files], {
        encoding: 'utf8',
        maxBuffer: 1 << 28,
      }),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The counts baseline.json holds, and for each rule how often it fires on each group. */
export function summarize(rows) {
  const pick = (group, split) => rows.filter((r) => r.p.group === group && (!split || r.p.split === split));
  const fails = (rs) => rs.filter((r) => !r.l.ok).length;
  const warns = (rs) => rs.filter((r) => r.l.findings.some((f) => f.severity === 'warn')).length;
  const human = pick('human');
  const ai = pick('ai');
  const rules = {};
  for (const r of rows)
    for (const f of r.l.findings) {
      rules[f.id] ??= { human: 0, ai: 0, humanFail: 0, aiFail: 0 };
      const e = rules[f.id];
      e[r.p.group]++;
      if (f.severity === 'fail') e[`${r.p.group}Fail`]++;
    }
  return {
    counts: {
      humanN: human.length,
      humanFails: fails(human),
      humanWarns: warns(human),
      aiN: ai.length,
      aiFails: fails(ai),
      testHumanN: pick('human', 'test').length,
      testHumanFails: fails(pick('human', 'test')),
      testAiN: pick('ai', 'test').length,
      testAiFails: fails(pick('ai', 'test')),
      holdoutHumanN: pick('human', 'holdout').length,
      holdoutHumanFails: fails(pick('human', 'holdout')),
      holdoutAiN: pick('ai', 'holdout').length,
      holdoutAiFails: fails(pick('ai', 'holdout')),
    },
    rules,
  };
}

/** Lints the whole corpus in both profiles. */
export function measure(pieces = loadCommitted()) {
  const plain = lintAll(pieces.map((p) => p.text));
  const strict = lintAll(
    pieces.map((p) => p.text),
    true,
  );
  const rows = pieces.map((p, i) => ({ p, l: plain[i] }));
  const strictRows = pieces.map((p, i) => ({ p, l: strict[i] }));
  return { rows, report: summarize(rows), strictRows, strictReport: summarize(strictRows) };
}

/** What got worse than `then`: more human pieces failing, or fewer AI drafts. */
export function noWorse(now, then) {
  const bad = [];
  if (now.humanN !== then.humanN || now.aiN !== then.aiN)
    bad.push('the corpus changed size: rebase the baseline');
  for (const k of ['humanFails', 'testHumanFails', 'holdoutHumanFails'])
    if (now[k] > then[k]) bad.push(`${k}: ${now[k]} > ${then[k]}`);
  for (const k of ['aiFails', 'testAiFails', 'holdoutAiFails'])
    if (now[k] < then[k]) bad.push(`${k}: ${now[k]} < ${then[k]}`);
  return bad;
}

/** The strict profile is held to its recall, and to failing at least what the default fails. */
export function strictNoWorse(now, then, defaults) {
  const bad = [];
  for (const k of ['aiFails', 'testAiFails', 'holdoutAiFails'])
    if (now[k] < then[k]) bad.push(`strict ${k}: ${now[k]} < ${then[k]}`);
  if (now.aiFails < defaults.aiFails || now.humanFails < defaults.humanFails)
    bad.push('strict fails less than the default profile');
  return bad;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { report, strictReport } = measure();
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
  console.log(JSON.stringify({ default: report.counts, strict: strictReport.counts }, null, 2));
  const bad = [
    ...noWorse(report.counts, baseline),
    ...strictNoWorse(strictReport.counts, baseline.strict, report.counts),
  ];
  if (bad.length) {
    console.error(`Worse than baseline.json:\n  ${bad.join('\n  ')}`);
    process.exit(1);
  }
  if (process.argv.includes('--ratchet')) {
    writeFileSync(
      baselinePath,
      `${JSON.stringify({ ...report.counts, strict: strictReport.counts }, null, 2)}\n`,
    );
    console.log('baseline.json written.');
  }
}
