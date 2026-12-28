#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Save a cut and its neighbors by decoded frame number. Requires PyAV and Pillow."""

import argparse
import hashlib
import json
import os
import re
import shutil
import stat
import tempfile
import zipfile
from pathlib import Path

import av
from PIL import Image, ImageChops, ImageStat


FORMATS = {".mp4": "mov", ".mov": "mov", ".m4v": "mov", ".mkv": "matroska", ".webm": "matroska"}


def deny_open(*args):
    raise ValueError("external media references are disabled")


def add_sheet(archive, name, order, pictures):
    width = max(pic.width for pic in pictures.values())
    height = max(pic.height for pic in pictures.values())
    rows = 1 if len(order) <= 6 else 2
    columns = (len(order) + rows - 1) // rows
    board = Image.new("RGB", (columns * width, rows * height), "#383838")
    for i, mark in enumerate(order):
        pic = pictures[mark]
        board.paste(pic, ((i % columns) * width + (width - pic.width) // 2,
                          (i // columns) * height + (height - pic.height) // 2))
    with archive.open(name, "w") as out:
        board.save(out, format="PNG")


def extract(frames, marks, archive, pictures=None, sample_aspect=None):
    wanted = {m + offset for m in marks for offset in (-1, 0, 1)}
    rows = []
    previous = None
    last = max(marks)
    for index, frame in enumerate(frames):
        if index not in wanted and index + 1 not in wanted:
            previous = None
            continue
        if frame.is_corrupt:
            raise ValueError(f"corrupt picture at frame {index}")
        image = frame.to_image()
        if pictures is not None and index in marks:
            # Only the sheet uses square display pixels. Preserve the decoded raster below.
            sar = sample_aspect if sample_aspect and sample_aspect > 0 else 1
            width = image.width * sar
            scale = min(1, 288 / width, 224 / image.height)
            size = (max(1, round(width * scale)), max(1, round(image.height * scale)))
            pictures[index] = image.resize(size, Image.Resampling.LANCZOS)
        if index in wanted:
            if frame.pts is None or frame.time_base is None:
                raise ValueError(f"unusable picture or timestamp at frame {index}")
            change = None
            if previous is not None and image.size == previous.size:
                diff = ImageChops.difference(previous, image)
                change = sum(ImageStat.Stat(diff).mean) / 3
            name = f"frame-{index:08d}.png"
            with archive.open(name, "w") as png:
                image.save(png, format="PNG")
            rows.append(dict(index=index, file=name, size=image.size,
                             pts=frame.pts, time_base=str(frame.time_base),
                             seconds=float(frame.pts * frame.time_base), mean_abs_rgb=change))
        if index == last + 1:
            break
        previous = image
    if not marks.issubset(row["index"] for row in rows):
        raise ValueError("requested frame outside the decoded video")
    return rows


def open_film(source):
    flags = os.O_RDONLY | getattr(os, "O_BINARY", 0)
    flags |= getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    wire = os.fdopen(os.open(source, flags), "rb")
    try:
        info = os.fstat(wire.fileno())
        if not stat.S_ISREG(info.st_mode) or not os.path.samestat(info, source.lstat()):
            raise ValueError("need a regular local file without redirection")
        return wire
    except BaseException:
        wire.close()
        raise


def review(source, output, marks, compare=None):
    selected = set(marks)
    if compare is not None:
        if not 2 <= len(marks) <= 12 or len(selected) != len(marks):
            raise ValueError("select 2 to 12 distinct source frames for comparison")
        if not compare or len(set(compare)) != len(compare) or not selected.issuperset(compare):
            raise ValueError("use distinct selected frame numbers in the alternative")
        if compare == sorted(selected):
            raise ValueError("reorder or omit at least one frame")
    marks = selected
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_ -]{0,99}\.zip", output):
        raise ValueError("use a plain ZIP name in the local working directory")
    if str(source).startswith(("//", "\\")) or ".." in source.parts:
        raise ValueError("choose a local film without redirection")
    if os.name == "nt":
        import ctypes
        def device(path):
            return os.path.isreserved(path) if hasattr(os.path, 'isreserved') else path.is_reserved()

        for path in (Path.cwd(), source.absolute(), Path(output).absolute()):
            if (path.drive.startswith("\\") or ":" in str(path)[2:]
                    or device(path)
                    or ctypes.windll.kernel32.GetDriveTypeW(path.anchor) not in (2, 3, 6)):
                raise ValueError("choose local files on a local drive")
    if os.name == "nt":
        for path in (source.absolute(), Path.cwd()):
            if any(p.lstat().st_file_attributes & 1024 for p in (*reversed(path.parents), path)):
                raise ValueError("avoid reparse points")
    fmt = FORMATS.get(source.suffix.lower())
    if not fmt or source.is_symlink() or not source.is_file():
        raise ValueError("choose a local MP4, MOV, M4V, MKV or WebM film")
    if min(marks) < 0:
        raise ValueError("frame numbers start at zero")
    if os.path.lexists(output):
        raise ValueError("output already exists")
    # Never create intermediate output paths or unlink anything by a caller-supplied name.
    with tempfile.SpooledTemporaryFile(max_size=8 << 20, dir=".") as packet:
        with zipfile.ZipFile(packet, "w") as archive, open_film(source) as wire:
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
                pictures = {} if compare is not None else None
                sar = video.sample_aspect_ratio if pictures is not None else None
                rows = extract(film.decode(video), marks, archive, pictures, sar)
            after = source.lstat()
            if (not os.path.samestat(before, after) or before.st_mtime_ns != after.st_mtime_ns
                    or before.st_size != after.st_size):
                raise ValueError("source changed during decoding")
            result = dict(source=source.name, sha256=digest.hexdigest(), stream=stream,
                          marks=sorted(marks), frames=rows)
            if compare is not None:
                result["sheets"] = {"source.png": sorted(marks), "alternative.png": compare}
                for name, order in result["sheets"].items():
                    add_sheet(archive, name, order, pictures)
            archive.writestr("report.json", json.dumps(result, indent=2, allow_nan=False))
        packet.seek(0)
        flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY | getattr(os, "O_BINARY", 0)
        with os.fdopen(os.open(output, flags, 0o600), "wb") as out:
            shutil.copyfileobj(packet, out)
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("new_zip")
    parser.add_argument("frames", type=int, nargs="+", help="zero-based presentation frame numbers")
    parser.add_argument("--compare", type=int, nargs="+", action="extend",
                        help="test another order or omission of the selected frames")
    args = parser.parse_args()
    try:
        print(review(args.source, args.new_zip, args.frames, args.compare))
    except (OSError, ValueError, av.FFmpegError) as error:
        parser.error(str(error))
