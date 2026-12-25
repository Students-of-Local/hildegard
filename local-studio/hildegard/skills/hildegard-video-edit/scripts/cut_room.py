#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Save a cut and its neighbors by decoded frame number. Requires PyAV and Pillow."""

import argparse
import hashlib
import json
import os
from pathlib import Path

import av
from PIL import ImageChops, ImageStat


FORMATS = {".mp4": "mov", ".mov": "mov", ".m4v": "mov", ".mkv": "matroska", ".webm": "matroska"}


def deny_open(*args):
    raise ValueError("external media references are disabled")


def extract(frames, marks, folder, created):
    wanted = {m + offset for m in marks for offset in (-1, 0, 1)}
    rows = []
    previous = None
    last = max(marks)
    for index, frame in enumerate(frames):
        if index not in wanted and index + 1 not in wanted:
            previous = None
            continue
        image = frame.to_image()
        if index in wanted:
            if frame.pts is None or frame.time_base is None or frame.is_corrupt:
                raise ValueError(f"unusable picture or timestamp at frame {index}")
            change = None
            if previous is not None and image.size == previous.size:
                diff = ImageChops.difference(previous, image)
                change = sum(ImageStat.Stat(diff).mean) / 3
            path = folder / f"frame-{index:08d}.png"
            with path.open("xb") as png:
                created.append(path)
                image.save(png, format="PNG")
            rows.append(dict(index=index, file=path.name, size=image.size,
                             pts=frame.pts, time_base=str(frame.time_base),
                             seconds=float(frame.pts * frame.time_base), mean_abs_rgb=change))
        if index == last + 1:
            break
        previous = image
    if not marks.issubset(row["index"] for row in rows):
        raise ValueError("requested frame outside the decoded video")
    return rows


def review(source, folder, marks):
    fmt = FORMATS.get(source.suffix.lower())
    if not fmt or str(source).startswith(("//", "\\\\")) or not source.is_file():
        raise ValueError("choose a local MP4, MOV, M4V, MKV or WebM film")
    if min(marks) < 0:
        raise ValueError("frame numbers start at zero")
    created = []
    folder.mkdir(mode=0o700)
    try:
        with source.open("rb") as wire:
            before = os.fstat(wire.fileno())
            digest = hashlib.sha256()
            for block in iter(lambda: wire.read(1024 * 1024), b""):
                digest.update(block)
            wire.seek(0)
            # Force the demuxer on an open file. Never autodetect a playlist or open a second input.
            with av.open(wire, format=fmt, io_open=deny_open,
                         container_options={"protocol_whitelist": "none"}) as film:
                covers = av.stream.Disposition.attached_pic | av.stream.Disposition.timed_thumbnails
                video = next((s for s in film.streams.video if not s.disposition & covers), None)
                if video is None:
                    raise ValueError("no movie stream")
                stream = video.index
                rows = extract(film.decode(video), marks, folder, created)
            after = source.stat()
            if (not os.path.samestat(before, after) or before.st_mtime_ns != after.st_mtime_ns
                    or before.st_size != after.st_size):
                raise ValueError("source changed during decoding")
        result = dict(source=source.name, sha256=digest.hexdigest(), stream=stream,
                      marks=sorted(marks), frames=rows)
        report = folder / "report.json"
        with report.open("x", encoding="utf-8") as out:
            created.append(report)
            json.dump(result, out, indent=2, allow_nan=False)
        return report
    except BaseException:
        for path in created:
            path.unlink(missing_ok=True)
        folder.rmdir()
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("new_folder", type=Path)
    parser.add_argument("frames", type=int, nargs="+", help="zero-based presentation frame numbers")
    args = parser.parse_args()
    try:
        print(review(args.source, args.new_folder, set(args.frames)))
    except (OSError, ValueError, av.FFmpegError) as error:
        parser.error(str(error))
