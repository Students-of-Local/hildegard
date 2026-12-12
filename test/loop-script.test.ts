// SPDX-License-Identifier: AGPL-3.0-only
// skills/hildegard-loop/scripts/loop.py: the loop's gates (critique before the next round, a new file per round,
// evidence for every answer) and the checker it runs for each kind.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from './support/vitest.ts';

const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const script = resolve(import.meta.dirname, '../skills/hildegard-loop/scripts/loop.py');
const havePillow = spawnSync(python, ['-c', 'import numpy, PIL']).status === 0;
let dir: string;

function loop(...args: string[]) {
  const r = spawnSync(python, ['-B', script, ...args], { cwd: dir, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr, json: r.status === 0 ? JSON.parse(r.stdout) : null };
}

function saved() {
  return JSON.parse(readFileSync(join(dir, 'loop.json'), 'utf8'));
}

function critique(name: string, answers: { answer: string; evidence: string }[], change = '') {
  const submission = saved().rounds.at(-1).submission;
  writeFileSync(join(dir, name), JSON.stringify({ submission, answers, change }));
  return loop('critique', name);
}

const yes = (n: number) =>
  Array.from({ length: n }, () => ({ answer: 'yes', evidence: 'phone 390 light: first screen' }));

describe('loop.py', () => {
  beforeEach(() => {
    dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'hg-loop-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('starts a loop with the kind default rounds and refuses to start over it', () => {
    const s = loop(
      'start',
      '--kind',
      'model',
      '--for',
      'a shelf',
      '--what',
      'a heron finial',
      '--specific',
      'beak',
    );
    expect(s.code).toBe(0);
    expect(s.json.max_rounds).toBe(6);
    expect(s.json.questions.length).toBe(5);
    const again = loop('start', '--kind', 'web', '--for', 'x', '--what', 'y', '--specific', 'z');
    expect(again.code).toBe(1);
    expect(again.err).toMatch(/already exists/);
    expect(
      loop('start', '--kind', 'web', '--for', 'x', '--what', 'y', '--specific', 'z', '--force').code,
    ).toBe(0);
  });

  it('refuses a submit with no loop and a missing file', () => {
    expect(loop('submit', 'site').err).toMatch(/no loop\.json/);
    loop('start', '--kind', 'web', '--for', 'neighbours', '--what', 'a bakery page', '--specific', 'prices');
    expect(loop('submit', 'nope').err).toMatch(/nope was not found/);
  });

  it('gates every round: critique first, evidence for each answer, a new file, one named change', () => {
    loop(
      'start',
      '--kind',
      'web',
      '--for',
      'neighbours',
      '--what',
      'a bakery page',
      '--specific',
      'prices',
      '--rounds',
      '3',
    );
    mkdirSync(join(dir, 'site-1'));
    mkdirSync(join(dir, 'site-2'));
    const r1 = loop('submit', 'site-1', '--note', 'first draft');
    expect(r1.code).toBe(0);
    expect(r1.json.audit).toContain('overflow');
    expect(r1.json.audit.length).toBeGreaterThan(20);
    expect(loop('submit', 'site-2').err).toMatch(/round 1 has no critique/);
    expect(critique('c1.json', yes(2)).err).toMatch(/5 questions need 5 answers/);
    const noEvidence = [...yes(4), { answer: 'no', evidence: '' }];
    expect(critique('c1.json', noEvidence).err).toMatch(/needs evidence/);
    const oneNo = [...yes(4), { answer: 'no', evidence: 'dark 1440: headline lost on the ground' }];
    expect(critique('c1.json', oneNo).err).toMatch(/name the one change/);
    const c1 = critique('c1.json', oneNo, 'lift the dark ground to #16181d');
    expect(c1.json.verdict).toBe('revise');
    expect(loop('submit', 'site-1').err).toMatch(/render each round into a new file/);
    expect(loop('submit', 'site-2').code).toBe(0);
    expect(critique('c2.json', yes(5)).json.verdict).toBe('ready');
    mkdirSync(join(dir, 'site-3'));
    expect(loop('submit', 'site-3').err).toMatch(/the loop is ready/);
    const f = loop('finish', '--note', 'Checked at three widths; not on a real phone.');
    expect(f.json.delivered).toBe(2);
    expect(readFileSync(join(dir, 'final.md'), 'utf8')).toContain('Questions answered no: none');
  });

  it('stops when the rounds run out and delivers the best round, not the last', () => {
    loop('start', '--kind', 'web', '--for', 'x', '--what', 'y', '--specific', 'z', '--rounds', '2');
    mkdirSync(join(dir, 'a'));
    mkdirSync(join(dir, 'b'));
    loop('submit', 'a');
    critique('c1.json', [...yes(4), { answer: 'no', evidence: 'phone 390: overflow' }], 'clip the overflow');
    loop('submit', 'b');
    const two = [
      ...yes(3),
      ...Array.from({ length: 2 }, () => ({ answer: 'no', evidence: 'desktop 1440: broken' })),
    ];
    expect(critique('c2.json', two, 'revert').json.verdict).toBe('stop');
    expect(loop('finish', '--note', 'Round 1 is better.').json.delivered).toBe(1);
  });

  it.skipIf(!havePillow)('runs the media checker on an image round and writes the spec and the sheet', () => {
    const make =
      'import sys, numpy as np; from PIL import Image; y, x = np.mgrid[0:480, 0:640]; ' +
      'Image.fromarray(np.dstack([x % 256, y % 256, (x + y) % 256]).astype(np.uint8)).save(sys.argv[1])';
    expect(spawnSync(python, ['-c', make, join(dir, 'round-1.png')]).status).toBe(0);
    loop('start', '--kind', 'image', '--for', 'a cover', '--what', 'a test card', '--specific', 'gradient');
    const r = loop('submit', 'round-1.png');
    expect(r.code).toBe(0);
    expect(r.json.checks.length).toBeGreaterThan(0);
    expect(existsSync(join(dir, 'spec-1.json'))).toBe(true);
    const sheet = join(dir, 'sheet-1.jpg');
    expect(existsSync(sheet)).toBe(true);
    const original = readFileSync(sheet);
    const state = saved();
    delete state.rounds[0].submission;
    delete state.rounds[0].sheet_hash;
    writeFileSync(join(dir, 'loop.json'), JSON.stringify(state));
    writeFileSync(sheet, 'obsolete sheet');
    expect(loop('recheck').code).toBe(0);
    const fresh = readFileSync(sheet);
    expect(fresh).toEqual(original);
    expect(saved().rounds[0].sheet_hash).toBe(createHash('sha256').update(fresh).digest('hex'));
    writeFileSync(sheet, 'different sheet');
    expect(critique('review.json', yes(r.json.questions.length), 'fix contrast').code).toBe(1);
    writeFileSync(sheet, fresh);
    expect(loop('critique', 'review.json').code).toBe(0);
    writeFileSync(sheet, 'different sheet');
    expect(loop('finish', '--note', 'invalid sheet').code).toBe(1);
  });
});

describe('research rounds', () => {
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hg resume '));
    mkdirSync(join(dir, 'one'));
    mkdirSync(join(dir, 'two'));
    writeFileSync(join(dir, 'one', 'index.html'), 'First render');
    writeFileSync(join(dir, 'two', 'index.html'), 'Second render');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const siteUrl = (site: string) => pathToFileURL(fs.realpathSync.native(join(dir, site, 'index.html'))).href;

  const start = () =>
    loop(
      'start',
      '--kind',
      'web',
      '--for',
      'shop',
      '--what',
      'menu',
      '--specific',
      'prices',
      '--research',
      '--rounds',
      '2',
    );
  const cite = () => loop('reference', 'https://example.org/menu', 'Price in column two');
  const miss = () =>
    critique(
      'miss.json',
      [...yes(5), { answer: 'no', evidence: '390px: price column clipped' }],
      'narrow title',
    );
  it('resumes with the original goal, cited detail and failed comparison from a different cwd', () => {
    expect(start().code).toBe(0);
    expect(loop('submit', 'one').code).toBe(1);
    expect(loop('reference', 'guess', 'abc').code).toBe(1);
    expect(cite().code).toBe(0);
    expect(loop('submit', 'one').json.questions).toHaveLength(6);
    expect(critique('bad.json', yes(5)).code).toBe(1);
    expect(miss().json.verdict).toBe('revise');
    expect(loop('finish', '--note', 'done').code).toBe(1);
    const res = spawnSync(python, ['-B', script, '--project', dir, 'status'], { encoding: 'utf8' });
    const state = JSON.parse(res.stdout);
    expect(state.what).toBe('menu');
    expect(state.references[0].detail).toBe('Price in column two');
    expect(state.rounds[0].evidence).toContain('390px: price column clipped');
    expect(state.next).toContain('reference');
    expect(state.best).toBe(1);
    expect(state.goal_met).toBe(false);
    expect(loop('submit', 'two').code).toBe(1);
    expect(cite().code).toBe(1);
    expect(loop('reference', 'https://example.org/menu', 'Short name leaves room').code).toBe(0);
    expect(loop('submit', 'two').json.questions).toHaveLength(7);
    expect(critique('good.json', yes(7)).json.verdict).toBe('ready');
    expect(loop('finish', '--note', 'measured').json.goal_met).toBe(true);
    expect(readFileSync(join(dir, 'final.md'), 'utf8')).toContain('https://example.org/menu');
  });

  it('does not recommend a changed render as the best starting point', () => {
    start();
    cite();
    loop('submit', 'one');
    miss();
    writeFileSync(join(dir, 'one', 'index.html'), 'Changed after critique');
    const state = loop('status').json;
    expect(state.best).toBe(null);
    expect(state.rounds[0].verified).toBe(false);
    expect(state.next).toContain('reference');
  });

  it('refuses to claim success after a local reference changes', () => {
    start();
    const source = join(dir, 'drawing.txt');
    writeFileSync(source, 'Two equal columns');
    expect(loop('reference', source, 'Columns have equal width').code).toBe(0);
    loop('submit', 'one');
    expect(critique('good.json', yes(6)).json.verdict).toBe('ready');
    writeFileSync(source, 'A single column');
    expect(loop('status').code).toBe(1);
    expect(loop('finish', '--note', 'matched').code).toBe(1);
  });

  it('asks to restore a changed pending round before recommending critique', () => {
    start();
    cite();
    loop('submit', 'one');
    writeFileSync(join(dir, 'one', 'index.html'), 'Changed before critique');
    expect(loop('status').err).toMatch(/restore round 1/);
  });

  it('delivers the same verified round that status recommends when the best file changed', () => {
    start();
    cite();
    loop('submit', 'one');
    miss();
    loop('reference', 'https://example.org/menu', 'Another comparison');
    loop('submit', 'two');
    critique('bad.json', [...yes(6), { answer: 'no', evidence: '390px: still clipped' }], 'rebuild');
    writeFileSync(join(dir, 'two', 'index.html'), 'Changed after critique');
    expect(loop('status').json.best).toBe(1);
    expect(loop('finish', '--note', 'unresolved').json.delivered).toBe(1);
  });

  it('rejects stale or unbound answers after starting over with the same questions', () => {
    const args = ['start', '--kind', 'web', '--for', 'shop', '--what', 'menu', '--specific', 'prices'];
    loop(...args);
    const first = loop('submit', 'one').json;
    expect(critique('critique-1.json', yes(5)).json.verdict).toBe('ready');
    loop(...args, '--force');
    const second = loop('submit', 'two').json;
    expect(loop('critique', 'critique-1.json').code).toBe(1);
    expect(second.submission).not.toBe(first.submission);
    expect(loop('status').json.rounds[0].submission).toBe(second.submission);
    writeFileSync(join(dir, 'unbound.json'), JSON.stringify({ answers: yes(5) }));
    expect(loop('critique', 'unbound.json').code).toBe(1);
    expect(critique('new.json', yes(5)).json.verdict).toBe('ready');
  });

  for (const name of ['final.md', 'loop.json', 'spec-1.json', 'sheet-1.jpg', 'sheet-2.png']) {
    it(`keeps a local reference alias of ${name} out of the loop`, () => {
      start();
      const path = join(dir, name);
      if (name !== 'loop.json') writeFileSync(path, 'Previous project material');
      const original = readFileSync(path);
      expect(loop('reference', `one/../${name}`, 'Previous project material').code).toBe(1);
      expect(readFileSync(path)).toEqual(original);
      expect(loop('status').json.references).toEqual([]);
      expect(cite().code).toBe(0);
    });
  }

  it('resumes the delivered fallback when a later ready render changed', () => {
    start();
    cite();
    loop('submit', 'one');
    miss();
    loop('reference', 'https://example.org/menu', 'Another comparison');
    loop('submit', 'two');
    expect(critique('ready.json', yes(7)).json.verdict).toBe('ready');
    writeFileSync(join(dir, 'two', 'index.html'), 'Changed after critique');
    const before = loop('status');
    if (before.code === 0) expect(before.json.best).toBe(1);
    else expect(before.err).toMatch(/restore round 2/);
    const done = loop('finish', '--note', 'Round two changed').json;
    expect(done.delivered).toBe(1);
    expect(done.goal_met).toBe(false);
    const after = loop('status').json;
    expect(after.final).toBe(1);
    expect(after.goal_met).toBe(false);
    expect(after.rounds[1].verified).toBe(false);
    writeFileSync(join(dir, 'one', 'index.html'), 'Changed delivery');
    expect(loop('status').code).toBe(1);
  });

  it('resumes screenshot instructions for the exact submitted site from another directory', () => {
    start();
    cite();
    const submitted = loop('submit', 'two').json;
    const res = spawnSync(python, ['-B', script, '--project', dir, 'status'], { encoding: 'utf8' });
    const status = JSON.parse(res.stdout);
    expect(submitted.screens).toContain(siteUrl('two'));
    expect(status.screens).toBe(submitted.screens);
    expect(status.audit).toEqual(submitted.audit);
  });

  for (const legacy of ['pending', 'ready', 'finished', 'root']) {
    it(`requires a fresh review for a ${legacy} legacy web directory`, () => {
      loop('start', '--kind', 'web', '--for', 'shop', '--what', 'menu', '--specific', 'prices');
      const first = loop('submit', 'one').json;
      if (legacy === 'ready' || legacy === 'finished') {
        expect(critique('old.json', yes(5)).json.verdict).toBe('ready');
      }
      if (legacy === 'finished') expect(loop('finish', '--note', 'old delivery').json.delivered).toBe(1);
      const state = saved();
      const round = state.rounds[0];
      round.sha256 = null;
      if (legacy === 'root') round.path = '.';
      delete round.submission;
      delete round.sources;
      delete state.references;
      delete state.research;
      writeFileSync(join(dir, 'loop.json'), JSON.stringify(state));
      expect(loop('status').json.next).toContain('recheck');
      expect(loop('finish', '--note', 'skip review').code).toBe(1);
      if (legacy === 'root') {
        expect(loop('recheck').code).toBe(1);
        expect(saved()).toEqual(state);
      }
      const checked = (legacy === 'root' ? loop('recheck', '--site', 'one') : loop('recheck')).json;
      if (legacy === 'finished') {
        expect(saved().previous_delivery.final).toBe(1);
        expect(saved().previous_delivery.rounds).toEqual(state.rounds);
        expect(checked.goal_met).toBe(false);
      }
      expect(loop('status').json.screens).toContain(siteUrl('one'));
      const fresh = saved().rounds[0];
      expect(fresh.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(checked.submission).not.toBe(first.submission);
      expect(checked.submission).toBe(fresh.submission);
      expect(fresh.critique).toBe(undefined);
      if (legacy === 'ready') {
        expect(fresh.previous_critique).toEqual(round.critique);
        expect(loop('critique', 'old.json').code).toBe(1);
      }
      expect(loop('finish', '--note', 'unreviewed').code).toBe(1);
      expect(critique('fresh.json', yes(5)).json.verdict).toBe('ready');
      expect(loop('finish', '--note', 'checked again').json.goal_met).toBe(true);
    });
  }

  it('resumes an exhausted research budget with a fresh comparison', () => {
    start();
    expect(loop('extend', '--rounds', '1').code).toBe(1);
    cite();
    loop('submit', 'one');
    miss();
    loop('reference', 'https://example.org/menu', 'Another comparison');
    loop('submit', 'two');
    critique('bad.json', [...yes(6), { answer: 'no', evidence: '390px: still clipped' }], 'rebuild');
    expect(loop('status').json.next).toContain('finish');
    expect(loop('extend', '--rounds', '1').code).not.toBe(0);
    expect(loop('extend', '--rounds', '11', '--approved').code).not.toBe(0);
    expect(loop('status').json.max_rounds).toBe(2);
    const resume = loop('extend', '--rounds', '1', '--approved').json;
    expect(resume.max_rounds).toBe(3);
    expect(resume.next).toContain('reference');
    expect(resume.goal_met).toBe(false);
  });

  it('refuses altered renders and does not count an exhausted budget as success', () => {
    start();
    cite();
    loop('submit', 'one');
    miss();
    loop('reference', 'https://example.org/menu', 'Another comparison');
    loop('submit', 'two');
    expect(
      critique('bad.json', [...yes(6), { answer: 'no', evidence: '390px: still clipped' }], 'rebuild').json
        .verdict,
    ).toBe('stop');
    expect(loop('status').json.goal_met).toBe(false);
    writeFileSync(join(dir, 'two', 'index.html'), 'unreviewed');
    expect(loop('finish', '--round', '2', '--note', 'looks fine').code).toBe(1);
    expect(loop('finish', '--round', '1', '--note', 'unresolved').json.goal_met).toBe(false);
  });
});
