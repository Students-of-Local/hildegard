// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { it } from 'node:test';

const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const reader = resolve(import.meta.dirname, '../skills/hildegard/scripts/reader.py');

it('keeps cold recall separate from the evidence and binds each review to the text the reader saw', () => {
  execFileSync(python, ['-I', '-c', probe, reader], { encoding: 'utf8' });
});

const probe = `
import json, subprocess, sys, tempfile
from pathlib import Path

def run(*extra, want=0, reviewer='ada', writer='lee'):
    cmd = [sys.executable, '-I', sys.argv[1], writer, reviewer, 'brief', 'notes', 'draft', *extra]
    result = subprocess.run(cmd, cwd=folder, capture_output=True, text=True)
    assert result.returncode == want, (cmd, result)
    return json.loads(result.stdout)

def put(name, value):
    raw = value if isinstance(value, str) else json.dumps(value)
    (Path(folder)/name).write_bytes(raw.encode('utf8'))

with tempfile.TemporaryDirectory() as folder:
    put('brief', 'Prevent a duplicate export')
    put('notes', 'The WAV contains only the selection.')
    put('draft', 'The whole session is ready to share. Export again.')
    for old in (True, False):
        if not old:
            put('draft', 'You saved the selection. Check the WAV.')
            run('recall', 'review', want=2)
        form = run()
        assert set(form) == {'binding','happened','next'} and not form['happened'] and not form['next']
        assert len(json.dumps(form)) < 256
        put('recall', dict(form, happened='Whole session' if old else 'Selection saved',
                           next='Export' if old else 'Check file'))
        fields = run('recall')
        assert all(v is None or v == '' for k,v in fields.items() if k != 'binding')
        review = dict(fields, meaning=not old, facts=not old, action=not old, tone=True,
                      draft_quote='whole session' if old else 'saved the selection',
                      source_quote='only the selection', note='Name the selection' if old else 'Keep the scope')
        put('review', review)
        assert run('recall','review',want=int(old))['status'] == ('revise' if old else 'reader_agrees')
    for key in ('meaning', 'facts', 'action', 'tone'):
        put('review', dict(review, **{key:False}))
        assert run('recall','review',want=1)['failed'] == [key]
    for patch in (dict(meaning=1), dict(action='true'), dict(draft_quote='session'),
                  dict(source_quote='whole'), dict(note='  '), dict(unknown=True)):
        put('review', dict(review, **patch))
        run('recall', 'review', want=2)
    put('review', json.dumps(review)[:-1] + ', "tone":true}')
    run('recall', 'review', want=2)
    put('review', review)
    run('recall', 'review', reviewer='elise', want=2)
    run('recall', 'review', writer='ava', want=2)
    run(reviewer='lee', want=2)
    for name in ('brief', 'notes', 'draft', 'recall'):
        original = (Path(folder)/name).read_bytes().decode('utf8')
        put(name, original + ' ')
        run('recall', 'review', want=2)
        put(name, original)
    for malformed in (form, dict(form, happened='yes'), {}, [], None, '{'):
        put('recall', malformed)
        run('recall', want=2)
    put('brief',' ')
    run(want=2)
`;
