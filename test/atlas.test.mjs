// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

test('offline design lookup preserves attribution and rejects broken joins', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'input.json');
  const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const script = resolve('skills/hildegard-design/scripts/atlas.py');
  const run = (...args) =>
    spawnSync(py, [script, '--atlas', path, ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, DESIGN_ATLAS_PATH: join(dir, 'unused') },
    });
  const read = (...args) => {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const entry = {
    category: 'Art',
    title: 'Study',
    source: 'Archive',
    rights: 'review',
    url: 'https://example.org/a',
  };
  const sheet = {
    title: 'Light',
    prepare: 'Units',
    compare: 'Axes',
    verify: 'Scale',
    reference_ids: ['b'],
    research_ids: ['a'],
    formula_ids: ['ratio'],
  };
  const expression = "open('executed', 'w')";
  const data = {
    version: '2.0',
    directory: { Art: { start_here: ['b', 'a'], review: 'Read the labels' } },
    entries: [
      { ...entry, id: 'a', topic: 'Cyan' },
      { ...entry, id: 'b', rights: 'CC0' },
    ],
    engineering: {
      workflows: {
        scientific_figure: { sheets: ['Light'], variables: 'Size', hard_checks: 'Units', search: 'Read' },
      },
      quick_sheets: [sheet],
      formulas: { ratio: { title: 'Ratio', expression, output_unit: '1', limits: 'Positive' } },
    },
  };
  const save = (obj) => writeFileSync(path, JSON.stringify(obj));
  assert.equal(run('--figure').status, 2);
  writeFileSync(path, JSON.stringify(data).replace('"rights":"review"', '"rights":"review","rights":"CC0"'));
  assert.equal(run('--figure').status, 2);
  save(data);
  assert.deepEqual(
    read('--category', 'Art').entries.map((e) => e.id),
    ['b', 'a'],
  );
  assert.deepEqual(
    read('--category', 'Art', '--query', 'cyan').entries.map((r) => r.id),
    ['a'],
  );
  const boundary = structuredClone(data);
  boundary.entries[0].topic = 'x'.repeat(8192);
  boundary.entries[0].url = 'https://example.org:65535/a';
  save(boundary);
  assert.equal(read('--category', 'Art', '--query', 'xx').entries[0].id, 'a');
  boundary.entries[0].topic += 'x';
  save(boundary);
  assert.equal(run('--category', 'Art', '--query', 'xx').status, 2);
  boundary.entries[0].topic = 'x';
  boundary.entries[0].tags = { hidden: 'cyan' };
  save(boundary);
  assert.equal(run('--category', 'Art', '--query', 'cyan').status, 2);
  const many = structuredClone(data);
  many.entries.unshift({ ...entry, category: 'Other', id: 'x', title: 'cyan' });
  many.entries.push(...Array.from({ length: 11 }, (_, i) => ({ ...entry, id: String(i), tags: ['Cyan'] })));
  save(many);
  assert.deepEqual(
    read('--category', 'Art', '--query', 'cyan').entries.map((r) => r.id),
    ['a', '0', '1', '2', '3', '4', '5', '6', '7', '8'],
  );
  save(data);
  assert.equal(read('--id', 'b').rights, 'CC0');
  const [s] = read('--figure').sheets;
  assert.equal(s.references[0].url, entry.url);
  assert.equal(s.references[0].id, 'b');
  assert.equal(s.references[0].rights, 'CC0');
  save({ ...data, directory: { ['x'.repeat(8192)]: data.directory.Art } });
  assert.equal(read('--categories')[0].length, 8192);
  save({ ...data, directory: { ['x'.repeat(8193)]: data.directory.Art } });
  assert.equal(run('--categories').status, 2);
  writeFileSync(path, JSON.stringify(data).replace('{', `{"unused":[${'{},'.repeat(500000)}0],`));
  assert.equal(run('--figure').status, 2);
  assert.equal(s.research[0].id, 'a');
  assert.equal(s.formulas[0].expression, expression);
  assert.equal(existsSync(join(dir, 'executed')), false);
  for (const change of [
    (d) => d.entries.push(d.entries[0]),
    (d) => {
      const key = 'x'.repeat(8193);
      d.engineering.formulas[key] = d.engineering.formulas.ratio;
      d.engineering.quick_sheets[0].formula_ids = [key];
    },
    (d) => {
      const ids = ['c', 'd', 'e', 'f', 'g'];
      for (const id of ids) d.entries.push({ ...entry, id, title: 'a'.repeat(8000) });
      d.engineering.quick_sheets = Array.from({ length: 32 }, (_, i) => ({
        ...sheet,
        title: String(i),
        reference_ids: ids,
      }));
      d.engineering.workflows.scientific_figure.sheets = d.engineering.quick_sheets.map((s) => s.title);
    },
    (d) => {
      d.engineering.formulas = [];
      d.engineering.quick_sheets[0].formula_ids = [0];
    },
    (d) => {
      d.entries[0].url = 'https://example.org:65536/study';
    },
    (d) => {
      d.entries[0].url = 'file:///private';
    },
    (d) => {
      d.entries[1].rights = '';
    },
    (d) => {
      d.engineering.formulas = {};
    },
    (d) => {
      d.engineering.quick_sheets = [];
    },
    (d) => {
      d.engineering.quick_sheets[0].research_ids = ['missing'];
    },
  ]) {
    const bad = structuredClone(data);
    change(bad);
    save(bad);
    const result = run('--figure');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.ok(!result.stderr.includes(dir));
    assert.ok(!result.stderr.includes('Traceback'));
  }
});
