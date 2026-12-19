#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Compare a pinned set of review notes with an editor's responses and a separate verdict."""
import argparse
import hashlib
import json
import subprocess
from fractions import Fraction
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def unique(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f"duplicate key: {key}")
        result[key] = value
    return result


def load(path):
    raw = path.read_bytes()
    record = json.loads(raw, object_pairs_hook=unique)
    require(type(record) is dict, "expected an object")
    return record, hashlib.sha256(raw).hexdigest()


def measure(path):
    require(path.is_file(), "missing media")
    result = subprocess.run([
        "ffprobe", "-v", "error", "-protocol_whitelist", "file",
        "-format_whitelist", "wav,mov,matroska,webm,png_pipe,jpeg_pipe",
        "-show_entries", "stream=codec_type,width,height,duration_ts,time_base:format=format_name",
        "-of", "json", str(path.resolve())
    ], stdout=subprocess.PIPE, check=True, timeout=30)
    info = json.loads(result.stdout)
    streams = [s for s in info["streams"] if s["codec_type"] == "video"]
    video = streams[0] if streams else None
    if not streams:
        streams = [s for s in info["streams"] if s["codec_type"] == "audio"]
    require(len(streams) == 1, "choose one stream and export it separately")
    size = (video["width"], video["height"]) if video else None
    still = info["format"]["format_name"] in ("png_pipe", "jpeg_pipe")
    stream = streams[0]
    duration = None if still else stream["duration_ts"] * Fraction(stream["time_base"]) * 1000
    require(still or duration > 0, "missing stream duration")
    return size, duration


def anchor(point, bounds, *, reply=False):
    size, duration = bounds
    require(isinstance(point, dict), "missing anchor")
    if duration is not None:
        pos = point.get("ms")
        join = point.get("removed") is True
        require(type(pos) is int and 0 <= pos and
                (pos <= duration if join and reply else pos < duration), "bad time")
        if join:
            require(reply and set(point) == {"ms", "removed"}, "invalid removal")
            return
    if size:
        box = point.get("box")
        require(type(box) is list and len(box) == 4 and all(type(v) is int for v in box), "bad box")
        x, y, w, h = box
        require(x >= 0 and y >= 0 and w > 0 and h > 0
                and x + w <= size[0] and y + h <= size[1], "outside frame")
    require(set(point) == ({"box"} if size else set()) | ({"ms"} if duration is not None else set()),
            "unexpected anchor fields")


def text(value):
    return isinstance(value, str) and bool(value.strip())


def inspect(before, after, notes, reply, pinned, review=None):
    original, notes_sha = load(notes)
    edited, reply_sha = load(reply)
    require(notes_sha == pinned == edited["notes"], "notes changed")
    require(original["sha256"] == digest(before) and edited["sha256"] == digest(after),
            "media changed")
    require(original["sha256"] != edited["sha256"], "unchanged media")
    left, right = measure(before), measure(after)
    require(original["sha256"] == digest(before) and edited["sha256"] == digest(after),
            "media changed during inspection")
    require([v is None for v in left] == [v is None for v in right], "media type changed")
    ids = original["items"]
    answers = edited["items"]
    require(type(ids) is dict and ids and all(text(i) for i in ids)
            and type(answers) is dict and ids.keys() == answers.keys(), "missing or new notes")
    require(text(edited["editor"]), "missing editor")
    for key, issue in ids.items():
        answer = answers[key]
        require(text(issue["issue"]) and text(issue["request"]) and text(answer["response"]),
                f"incomplete note {key}")
        anchor(issue["at"], left)
        anchor(answer["at"], right, reply=True)
        require(answer["status"] == "changed", f"open note {key}")
    if review is None:
        return {"state": "awaiting review", "reply": reply_sha, "ids": list(ids)}
    verdict, _ = load(review)
    require(verdict["reply"] == reply_sha, "stale review")
    require(text(verdict["reviewer"]) and
            verdict["reviewer"].strip().casefold() != edited["editor"].strip().casefold(),
            "independent reviewer required")
    require(type(verdict["items"]) is dict and ids.keys() == verdict["items"].keys(),
            "unreviewed notes")
    for key, decision in verdict["items"].items():
        require(decision["pass"] is True and decision["regression"] is False
                and text(decision["observation"]), f"hold {key}")
    return {"state": "review recorded", "ids": list(ids), "reply": reply_sha}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("before", "after", "notes", "reply"):
        parser.add_argument(arg, type=Path)
    parser.add_argument("--pinned", required=True)
    parser.add_argument("--review", type=Path)
    try:
        result = inspect(**vars(parser.parse_args()))
    except (ValueError, KeyError, TypeError, ZeroDivisionError, OSError, subprocess.SubprocessError) as error:
        parser.error(str(error))
    print(json.dumps(result))
    raise SystemExit(0 if result["state"] == "review recorded" else 1)
