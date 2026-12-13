#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Lead-side, offline panel for comparing two matched frames. See SKILL.md."""
import argparse
import hashlib
import io
import json
import os
import secrets
import sqlite3
import sys
from pathlib import Path

from PIL import Image, ImageDraw


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def unique(pairs):
    require(len(pairs) == len(dict(pairs)), 'Duplicate JSON key')
    return dict(pairs)


def read(path):
    return json.loads(Path(path).read_text('utf8'), object_pairs_hook=unique)


def label(text):
    return isinstance(text, str) and 0 < len(text.strip()) <= 240


def named(items):
    return isinstance(items, list) and 1 <= len(items) <= 8 and all(map(label, items)) and len(set(items)) == len(items)


def frame(data):
    with Image.open(io.BytesIO(data)) as im:
        require(im.format == 'PNG' and im.mode in ('RGB', 'RGBA') and data[24] == 8 and im.n_frames == 1
                and im.width * im.height <= 24_000_000, 'Use one 8-bit RGB PNG, at most 24 MP')
        im.load()
        require(not {'transparency', 'exif', 'icc_profile', 'gamma', 'chromaticity'}.intersection(im.info)
                and ('A' not in im.mode or im.getchannel('A').getextrema() == (255, 255)),
                'Flatten on an opaque background and export untagged RGB')
        return Image.frombytes('RGB', im.size, im.convert('RGB').tobytes())


def pin(entry, axes):
    require(isinstance(entry, dict) and set(entry) == {'scores', 'blocked', 'box', 'impact', 'fix', 'retest'},
            'Give scores, blocked, box, impact, fix and retest only')
    scores, area = entry['scores'], entry['box']
    require(isinstance(scores, dict) and set(scores) == set(axes)
            and all(type(s) is int and 0 <= s <= 10 for s in scores.values()),
            'Score every axis with an integer from 0 to 10')
    require(type(entry['blocked']) is bool and all(label(entry[k]) for k in ('impact', 'fix', 'retest')),
            'Mark blocked true or false and give impact, fix and retest')
    require(isinstance(area, list) and len(area) == 4 and
            all(type(v) in (int, float) and 0 <= v <= 1 for v in area), 'Use normalized x,y,width,height')
    x, y, w, h = area
    require(w > 0 and h > 0 and x + w <= 1 and y + h <= 1, 'Pin must fit inside the frame')


def draw(im, box, dest):
    x, y, w, h = box
    x0, y0 = min(im.width - 1, int(x * im.width)), min(im.height - 1, int(y * im.height))
    coords = (x0, y0, max(x0, min(im.width - 1, int((x + w) * im.width))),
              max(y0, min(im.height - 1, int((y + h) * im.height))))
    pen = ImageDraw.Draw(im)
    pen.rectangle(coords, outline='black', width=5)
    pen.rectangle(coords, outline='#ffdb35', width=3)
    im.save(dest)


def decide(r, axes, checks):
    votes = [v for v in r['votes'].values()]
    left, right = r['order']
    wins = sum(sum(v[right]['scores'].values()) > sum(v[left]['scores'].values()) for v in votes)
    lost = [k for k in axes if sum(v[right]['scores'][k] - v[left]['scores'][k] for v in votes) < 0]
    veto = any(v[right]['blocked'] for v in votes)
    failed = [k for k in checks if not checks[k]]
    return dict(advance=wins * 2 > len(votes) and not (lost or veto or failed), wins=wins,
                seats=len(votes), regressed=lost, blocked=veto, failed=failed)


def command(root, state, op, args):
    def copy(path, image=True):
        data = Path(path).read_bytes()
        require(data, 'Empty input')
        if image:
            frame(data)
        sha = digest(data)
        name = sha + ('.png' if image else '.bin')
        if not (root / name).exists():
            tmp = root / (name + '.' + secrets.token_hex(8) + '.tmp')
            tmp.write_bytes(data)
            os.replace(tmp, root / name)
        require(digest((root / name).read_bytes()) == sha, 'Changed snapshot')
        state['files'][name] = sha
        return sha

    def picture(sha):
        return frame((root / (sha + '.png')).read_bytes())

    if op == 'init':
        require(not state, 'Choose a new folder')
        rubric, ref, base = args
        spec = read(rubric)
        seats, axes, checks = spec['reviewers'], spec['axes'], spec['checks']
        require(label(spec['goal']) and label(spec['author']) and named(seats) and len(seats) >= 2
                and len({s.strip().casefold() for s in [spec['author'], *seats]}) == len(seats)+1,
                'Choose an author and 2 to 8 independent reviewers')
        for items in [axes, checks]:
            require(isinstance(items, dict) and named(list(items)) and all(map(label, items.values())),
                    'Define 1 to 8 axes and checks')
        state.update(job=secrets.token_hex(16), spec=spec, rubric=digest(json.dumps(spec, sort_keys=True).encode()),
                     files={}, rounds=[])
        state.update(reference=copy(ref), best=copy(base))
    require(state, 'Initialize a job first')
    for name, sha in state['files'].items():
        require(digest((root / name).read_bytes()) == sha, 'Snapshot changed: ' + name)
    spec, rounds = state['spec'], state['rounds']
    r = rounds[-1] if rounds else None
    if op == 'stage':
        require(not r or 'decision' in r, 'Finish this round first')
        candidate, = args
        current = picture(state['best'])
        sha = copy(candidate)
        im = picture(sha)
        require(im.size == current.size, 'Match dimensions')
        pixels = digest(im.tobytes())
        require(pixels != digest(current.tobytes()) and all(pixels != prev['pixels'] for prev in rounds),
                'Render a visibly different candidate')
        r = dict(base=state['best'], candidate=sha, pixels=pixels, votes={}, tokens={},
                 order=secrets.choice(['AB', 'BA']), number=len(rounds)+1)
        rounds.append(r)
        for seat in spec['reviewers']:
            token = secrets.token_hex(16)
            r['tokens'][seat] = token
            folder = root / token
            folder.mkdir()
            for key, source in sorted(zip(r['order']+'R', (current, im, picture(state['reference'])))):
                p = folder / (key + '.png')
                source.save(p)
                os.utime(p, (0, 0))
                state['files'][str(p.relative_to(root))] = digest(p.read_bytes())
            brief = dict(packet=token, goal=spec['goal'], axes=spec['axes'])
            p = folder / 'brief.json'
            p.write_text(json.dumps(brief), encoding='utf8')
            os.utime(p, (0, 0))
            state['files'][str(p.relative_to(root))] = digest(p.read_bytes())
    if op in ('vote', 'close', 'pin', 'cancel'):
        number = int(args[0])
        require(1 <= number <= len(rounds), 'Unknown round')
        r = rounds[number-1]
    if op == 'vote':
        _, seat, path = args
        reply = read(path)
        require(isinstance(reply, dict) and set(reply) == {'packet', 'A', 'B'}, 'Give packet, A and B only')
        require('decision' not in r and seat in r['tokens'] and seat not in r['votes']
                and reply['packet'] == r['tokens'][seat], 'Closed, duplicate or stale packet')
        for key in 'AB':
            pin(reply[key], spec['axes'])
        r['votes'][seat] = reply
        return dict(recorded=seat, number=number)
    if op == 'pin':
        _, seat, key = args
        require('decision' in r and key in ('A','B'), 'Close the round and pick A or B')
        note = r['votes'][seat][key]
        sha = [r['base'], r['candidate']][r['order'].index(key)]
        out = root / (r['tokens'][seat] + '-' + key + '.png')
        draw(picture(sha), note['box'], out)
        return {**note, 'image': str(out), 'sha256': sha}
    if op == 'cancel':
        _, reason = args
        require(label(reason), 'Explain cancellation')
        if 'decision' in r:
            require(r['decision'].get('cancelled') == reason, 'Round already decided')
        else:
            r['decision'] = dict(advance=False, cancelled=reason, winner=state['best'])
    if op == 'close':
        _, report, evidence = args
        raw = Path(report).read_bytes()
        ev_sha = digest(Path(evidence).read_bytes())
        if 'decision' in r:
            require('cancelled' not in r['decision'] and r.get('report') == digest(raw)
                    and r.get('evidence') == ev_sha, 'Round already decided differently')
        else:
            require(set(r['votes']) == set(spec['reviewers']), 'Missing reviewer')
            proof = json.loads(raw, object_pairs_hook=unique)
            require(proof['target'] == r['target'] and type(proof['target']['round']) is int,
                    'Wrong job, rubric, round or candidate')
            results = proof['results']
            require(set(results) == set(spec['checks']) and all(type(v) is bool for v in results.values()),
                    'Require one boolean per check')
            require(proof['evidence'] == copy(evidence, False) and proof['evidence'] != r['candidate']
                    and digest(raw) != proof['evidence'], 'Mismatched evidence')
            r['report'] = copy(report, False)
            r['evidence'] = proof['evidence']
            require(r['report'] == digest(raw), 'Report changed during check')
            r['decision'] = decide(r, spec['axes'], results)
            if r['decision']['advance']:
                state['best'] = r['candidate']
            r['decision']['winner'] = state['best']
    result = dict(goal=spec['goal'], best=state['best'] + '.png', rounds=len(rounds))
    if r:
        r['target'] = dict(job=state['job'], rubric=state['rubric'], round=r['number'], candidate=r['candidate'])
        result.update(target=r['target'], decision=r.get('decision'), packets=r['tokens'],
                      missing=[s for s in spec['reviewers'] if s not in r['votes']])
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('job', type=Path)
    parser.add_argument('action', choices=['init', 'stage', 'vote', 'close', 'pin', 'status', 'cancel'])
    parser.add_argument('args', nargs='*')
    a = parser.parse_args()
    root = a.job.resolve()
    if a.action == 'init':
        root.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(root / 'panel.db', timeout=30) as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS panel(id INTEGER PRIMARY KEY, data TEXT)')
        row = db.execute('SELECT data FROM panel WHERE id=1').fetchone()
        state = json.loads(row[0]) if row else {}
        result = command(root, state, a.action, a.args)
        db.execute('INSERT OR REPLACE INTO panel VALUES(1,?)', (json.dumps(state, allow_nan=False),))
    print(json.dumps(result))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, IndexError, TypeError, AttributeError, OSError, sqlite3.Error,
            Image.DecompressionBombError) as error:
        print(json.dumps({'error': str(error)}))
        sys.exit(2)
