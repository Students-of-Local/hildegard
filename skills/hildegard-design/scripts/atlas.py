#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Read a local Design Atlas v2 as data. Never fetch links or run expressions."""
import argparse
import json
import os
import re
from pathlib import Path


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError
    return result


def invalid(value):
    return not isinstance(value, str) or not value.strip() or len(value) > 8192


def fields(record, names):
    result = {name: record[name] for name in names.split()}
    if any(map(invalid, result.values())):
        raise ValueError
    return result


def index(rows, key):
    if not isinstance(rows, list) or not rows:
        raise ValueError
    result = {fields(row, key)[key]: row for row in rows}
    if len(result) != len(rows):
        raise ValueError
    return result


def ids(values):
    if not isinstance(values, list) or len(values) > 64:
        raise ValueError
    if any(map(invalid, values)) or len(set(values)) != len(values):
        raise ValueError
    return values


def matches(row, needle):
    tags = row.get('tags', [])
    if not isinstance(tags, list):
        raise ValueError
    terms = [row[k] for k in ('title', 'topic', 'folder') if k in row] + tags
    if any(map(invalid, terms)):
        raise ValueError
    return any(needle in term.casefold() for term in terms)


def lookup(data, args):
    if data['version'] != '2.0' or not isinstance(data['directory'], dict) or not data['directory']:
        raise ValueError
    if any(map(invalid, data['directory'])):
        raise ValueError
    entries = index(data['entries'], 'id')

    def cite(key):
        record = fields(entries[key], 'id category title source url rights')
        link = re.fullmatch(r'https?://[a-zA-Z0-9.-]+(?::([0-9]{1,5}))?(?:[/?#][^\s\\]*)?', record['url'])
        if not link or (link[1] is not None and not 1 <= int(link[1]) <= 65535):
            raise ValueError
        return record

    if args.id is not None:
        return cite(args.id)
    if args.figure:
        eng = data['engineering']
        flow = eng['workflows']['scientific_figure']
        sheets = index(eng['quick_sheets'], 'title')
        if not isinstance(eng['formulas'], dict):
            raise ValueError
        output = []
        for name in ids(flow['sheets']):
            sheet = sheets[name]
            refs = [cite(i) for i in ids(sheet['reference_ids'])]
            if not refs:
                raise ValueError
            formulas = [dict(id=i, **fields(eng['formulas'][i], 'title expression output_unit limits'))
                        for i in ids(sheet['formula_ids'])]
            output.append(dict(**fields(sheet, 'title prepare compare verify'), references=refs,
                               research=[cite(i) for i in ids(sheet['research_ids'])], formulas=formulas))
        if not output:
            raise ValueError
        return dict(**fields(flow, 'variables hard_checks search'), sheets=output)

    directory = data['directory']
    if args.categories:
        return sorted(directory.keys())
    group = directory[args.category]
    keys = ids(group['start_here'])
    if args.query:
        needle = args.query.strip().casefold()
        keys = [key for key, row in entries.items() if row['category'] == args.category and matches(row, needle)][:10]
    selected = [cite(key) for key in keys]
    if not selected or any(row['category'] != args.category for row in selected):
        raise ValueError
    return dict(**fields(group, 'review'), entries=selected)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--atlas', type=Path, default=os.getenv('DESIGN_ATLAS_PATH', 'Design-Atlas-v2.json'))
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--categories', action='store_true')
    mode.add_argument('--category')
    mode.add_argument('--id')
    mode.add_argument('--figure', action='store_true')
    parser.add_argument('--query')
    args = parser.parse_args()
    if args.query is not None and (not args.category or not args.query.strip()):
        parser.error('Use a nonempty --query with --category')
    try:
        if not args.atlas.is_file():
            raise ValueError
        limit = 64 * 1024 * 1024
        with args.atlas.open('rb') as f:
            raw = f.read(limit + 1)
        # Bound container and element counts before decoding, including unused sections.
        if len(raw) > limit or sum(raw.count(token) for token in (b'{', b'[', b',')) > 1000000:
            raise ValueError
        result = lookup(json.loads(raw.decode('utf-8'), object_pairs_hook=unique), args)
        chunks = []
        remaining = 1024 * 1024
        for piece in json.JSONEncoder(indent=2).iterencode(result):
            remaining -= len(piece)
            if remaining < 0:
                raise ValueError
            chunks.append(piece)
    except (OSError, ValueError, TypeError, AttributeError, KeyError, RecursionError):
        parser.error('Check the local v2 file, selection, IDs, links and rights. No complete match.')
    print(''.join(chunks))


if __name__ == '__main__':
    main()
