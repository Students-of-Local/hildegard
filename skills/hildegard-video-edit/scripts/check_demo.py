#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Check marked changes in a local MP4. Read the sheet to confirm what changed."""
import argparse
import json
from fractions import Fraction
from pathlib import Path

import av
import numpy as np
from PIL import Image, ImageDraw

HOLD = Fraction(4, 5)


def rectangle(values, bounds):
    if not isinstance(values, list) or len(values) != 4 or any(type(v) is not int for v in values):
        raise ValueError("supply [x,y,width,height] in whole pixels")
    x, y, w, h = values
    l, t, r, b = bounds
    if not (l <= x < x+w <= r and t <= y < y+h <= b):
        raise ValueError("empty or out-of-bounds rectangle")
    return x, y, x+w, y+h


def pictures(video):
    origin = last = None
    for frame in video.decode(video=0):
        if frame.pts is None or frame.rotation or frame.is_corrupt:
            raise ValueError("need intact unrotated pictures with timestamps")
        pts = frame.pts * frame.time_base
        if origin is None:
            origin, size = pts, (frame.width, frame.height)
        if (last is not None and pts <= last) or size != (frame.width, frame.height):
            raise ValueError("need increasing timestamps and a fixed frame size")
        last = pts
        yield pts - origin, frame


class Timeline:
    """Keep one frame of lookahead so a long VFR frame counts until its successor."""
    def __init__(self, video):
        self.frames = pictures(video)
        self.pending = next(self.frames, None)
        self.time = None

    def advance(self, until):
        while self.pending and self.pending[0] <= until:
            self.time, self.current = self.pending
            self.pending = next(self.frames, None)
            yield self.current
        if not self.pending and self.time != until:
            raise ValueError(f"need decoded video through {float(until):g} s")

    def at(self, when):
        for _ in self.advance(when):
            pass
        return self.current.to_image()


def different(a, b):
    return np.max(np.abs(np.asarray(a, dtype=np.int16) - b), axis=2) >= 32


def inspect(timeline, beat, earliest, sheet, row):
    if not isinstance(beat, dict) or set(beat) - {"before", "result", "box", "line"}:
        raise ValueError("expected before, result, box and optionally line")
    if any(type(beat.get(k)) not in (int, float) for k in ("before", "result")):
        raise ValueError("supply numeric before and result seconds")
    start, result = (Fraction(str(beat[k])) for k in ("before", "result"))
    if not earliest <= start < result:
        raise ValueError("use ordered, nonoverlapping beats starting at or after zero")
    before = timeline.at(start)
    box = rectangle(beat.get("box"), (0, 0, *before.size))
    first = before.crop(box)
    after = timeline.at(result)
    held = after.crop(box)
    reference = np.asarray(held, dtype=np.int16)
    mask = different(first, reference)
    changed = int(mask.sum())
    worst = 0
    for frame in timeline.advance(result + HOLD):
        lost = different(frame.to_image().crop(box), reference) & mask
        worst = max(worst, int(lost.sum()))
    issues = []
    if result - start > 3:
        issues.append("more than 3 s to result")
    if changed * 50 <= mask.size:
        issues.append("too little change in target")
    if worst * 4 > changed:
        issues.append("result did not hold")
    height = None
    if "line" in beat:
        line = np.asarray(after.crop(rectangle(beat["line"], box)), dtype=np.int16)
        background = np.median(line[0], axis=0)
        rows = np.flatnonzero((np.abs(line - background).max(axis=2) >= 64).any(axis=1))
        height = int(rows[-1] - rows[0] + 1) if rows.size else 0
        if height * 1000 < 35 * after.height:
            issues.append("marked ink below 3.5% of frame height")
    for x, label, time, crop in [(12, "Before", start, first), (508, "Result", result, held)]:
        scale = min(480/crop.width, 164/crop.height)
        tile = crop.resize(tuple(max(1, round(n * scale)) for n in crop.size))
        sheet.paste(tile, (x + (480-tile.width)//2, row + 31 + (164-tile.height)//2))
        ImageDraw.Draw(sheet).text((x, row+8), f"{row//208+1}   {label}   {float(time):g} s",
                                   fill="#202f2a", font_size=16)
    print(json.dumps({"beat": row//208+1, "changed_px": changed, "max_lost_px": worst,
                      "ink_height_px": height, "issues": issues}))
    return result + HOLD, bool(issues)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("beats", type=Path)
    parser.add_argument("sheet", type=Path, help="new PNG path")
    args = parser.parse_args()
    beats = json.loads(args.beats.read_text(encoding="utf-8"))
    if not isinstance(beats, list) or not 1 <= len(beats) <= 24:
        raise ValueError("supply 1 to 24 beats per sheet")
    sheet = Image.new("RGB", (1000, 208 * len(beats)), "#f5f3ec")
    failed, earliest = False, 0
    with args.video.open("rb") as source, av.open(source, format="mov") as video:
        if len(video.streams.video) != 1:
            raise ValueError("supply one video stream")
        timeline = Timeline(video)
        for i, beat in enumerate(beats):
            try:
                earliest, issue = inspect(timeline, beat, earliest, sheet, i*208)
            except ValueError as exc:
                raise ValueError(f"beat {i+1}: {exc}") from exc
            failed |= issue
    with args.sheet.open("xb") as output:
        sheet.save(output, format="PNG")
    return int(failed)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ValueError, OSError, av.FFmpegError) as error:
        raise SystemExit(f"Cannot check demo: {error}")
