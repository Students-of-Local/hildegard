# SPDX-License-Identifier: AGPL-3.0-only
"""Cold reader forms for factual agent writing. See references/agent-writing.md."""
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

CHECKS = ("meaning", "facts", "action", "tone")


def digest(*parts):
    return sha256(json.dumps(parts, ensure_ascii=True).encode()).hexdigest()


def unique(pairs):
    if len(dict(pairs)) != len(pairs):
        raise ValueError("Duplicate field")
    return dict(pairs)


def check(text, form):
    record = json.loads(text, object_pairs_hook=unique)
    if not isinstance(record, dict) or record.keys() != form.keys():
        raise ValueError("Use precisely the fields in the blank form")
    if record["binding"] != form["binding"]:
        raise ValueError("Inputs changed. Start with fresh recall")
    for key, value in record.items():
        if key in CHECKS:
            if type(value) is not bool:
                raise ValueError(f"Answer {key} with true or false")
        elif not isinstance(value, str) or not value.strip():
            raise ValueError(f"Fill in {key}")
    return record


def main(writer, reader, *paths):
    if not all(re.fullmatch(r"[a-z][a-z0-9_-]{0,31}", name) for name in (writer, reader)) or writer == reader:
        raise ValueError("Use distinct lowercase aliases beginning with a letter")
    brief, source, draft, *records = [Path(p).read_bytes().decode("utf-8") for p in paths]
    if not all(t.strip() for t in (brief, source, draft)):
        raise ValueError("Supply a brief, source notes and draft")
    key = digest("recall-v1", writer, reader, brief, source, draft)
    recall = dict(binding=key, happened="", next="")
    if not records:
        return 0, recall
    check(records[0], recall)
    form = dict(binding=digest("review-v1", key, records[0]), draft_quote="", source_quote="", note="")
    form.update(dict.fromkeys(CHECKS))
    if len(records) == 1:
        return 0, form
    review = check(records[1], form)
    for field, text in (("draft_quote", draft), ("source_quote", source)):
        if review[field] not in text:
            raise ValueError(f"Copy {field} exactly")
    failed = [k for k in CHECKS if not review[k]]
    return int(bool(failed)), dict(status="revise" if failed else "reader_agrees",
                                   failed=failed, binding=form["binding"])


if __name__ == "__main__":
    try:
        if len(sys.argv) not in (6, 7, 8):
            raise ValueError("reader.py WRITER READER BRIEF SOURCE DRAFT [RECALL [REVIEW]]")
        status, output = main(*sys.argv[1:])
    except (OSError, ValueError, RecursionError) as error:
        status, output = 2, {"error": str(error)}
    print(json.dumps(output))
    sys.exit(status)
