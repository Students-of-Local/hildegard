#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Save a cut and its neighbors by decoded frame number. Requires PyAV and Pillow."""

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import stat
import struct
import sys
import tempfile
import zipfile
from pathlib import Path

import av
from PIL import ImageChops, ImageStat


FORMATS = {".mp4": "mov", ".mov": "mov", ".m4v": "mov", ".mkv": "matroska", ".webm": "matroska"}


def deny_open(*args):
    raise ValueError("external media references are disabled")


def picture_plan(marks):
    def unique(items):
        if len(dict(items)) != len(items):
            raise ValueError("duplicate picture key")
        return dict(items)

    raw = sys.stdin.buffer.read(65537)
    if len(raw) > 65536 or len(marks) > 24:
        raise ValueError("limit the picture brief to 64 KiB and 24 marks")
    plan = json.loads(raw, object_pairs_hook=unique)
    keys = {"sha256", "subject", "previews"}
    if not isinstance(plan, dict) or set(plan) not in (keys, keys | {"approved", "seen"}):
        raise ValueError("supply sha256, subject and previews, optionally both approved and seen")
    sizes = plan["previews"]
    if (not isinstance(sizes, list) or not 1 <= len(sizes) <= 4
            or not all(isinstance(p, list) and len(p) == 2
                       and all(type(n) is int and 1 <= n <= 1024 for n in p) for p in sizes)):
        raise ValueError("supply one to four preview sizes up to 1024 pixels per side")
    box = plan["subject"]
    if not isinstance(box, list) or len(box) != 4 or not all(type(n) is int for n in box):
        raise ValueError("subject needs four integer coordinates")
    return plan


def compare_claims(plan, rows):
    approved, seen = plan.get("approved", {}), plan.get("seen", [])
    def text(value):
        return isinstance(value, str) and bool(value.strip())
    if (not isinstance(approved, dict) or not isinstance(seen, list)
            or not all(text(k) and text(v) for k, v in approved.items())):
        raise ValueError("use named, approved lines and a list of observations")
    times = {r["index"]: r["seconds"] for r in rows}
    observed, changes = set(), []
    for entry in seen:
        if not isinstance(entry, list) or len(entry) != 3:
            raise ValueError("each observation needs id, frame and transcript")
        key, at, line = entry
        if (not text(key) or type(at) is not int or at not in times or not text(line)
                or (key, at) in observed):
            raise ValueError("use one observation per claim per saved frame")
        observed.add((key, at))
        if key not in approved or approved[key].split() != line.split():
            changes.append(dict(id=key, frame=at, seconds=times[at], seen=line, approved=approved.get(key)))
    changes.sort(key=lambda c: c["frame"])
    missing = approved.keys() - {k for k, _ in observed}
    return changes + [dict(id=k, frame=None, seen=None, approved=approved[k]) for k in sorted(missing)]


def displayed(frame):
    # PyAV reports counterclockwise rotation. Reject a reflection, shear or non-cardinal angle.
    angle = frame.rotation % 360
    for side in frame.side_data.values():
        if side.type.name == "DISPLAYMATRIX":
            a, b, u, c, d, v, _, _, w = struct.unpack("=9i", bytes(side))
            if (angle % 90 or (a, b, u, v, w) != (d, -c, 0, 0, 1 << 30)
                    or sorted((abs(a), abs(b))) != [0, 65536]):
                raise ValueError("normalize the display matrix on a copy first")
    image = frame.to_image()
    return image.rotate(angle, expand=True) if angle else image


def picture(row, image, diff, plan, archive):
    W, H = image.size
    x, y, w, h = plan["subject"]
    if not (0 <= x < x+w <= W and 0 <= y < y+h <= H):
        raise ValueError("subject outside the displayed frame")
    inside = outside = None
    if diff is not None:
        inside = sum(ImageStat.Stat(diff.crop((x, y, x+w, y+h))).mean) / 3
        if W*H > w*h:
            outside = max(0, (row["mean_abs_rgb"]*W*H - inside*w*h) / (W*H - w*h))
    row.update(subject_mean_abs_rgb=inside, outside_mean_abs_rgb=outside, previews=[])
    for i, (pw, ph) in enumerate(plan["previews"]):
        left = max(0, (W - H*pw/ph) / 2)
        top = max(0, (H - W*ph/pw) / 2)
        box = (left, top, W-left, H-top)
        visible_w = max(0, min(x+w, W-left) - max(x, left))
        visible_h = max(0, min(y+h, H-top) - max(y, top))
        name = f"preview-{row['index']:08d}-{i}.png"
        with archive.open(name, "w") as png:
            # A resize filter can reach beyond its box. Isolate intersecting
            # pixels first, then retain the exact fractional inset on each edge.
            l, t = math.floor(left), math.floor(top)
            region = image.crop((l, t, math.ceil(W-left), math.ceil(H-top)))
            inset = (left-l, top-t, W-left-l, H-top-t)
            region.resize((pw, ph), box=inset).save(png, format="PNG")
        row["previews"].append(dict(file=name, size=[pw, ph], crop_ltrb=box,
                                    subject_fraction=visible_w*visible_h/(w*h)))


def extract(frames, marks, archive, plan=None):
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
        image = displayed(frame) if plan else frame.to_image()
        if plan and rows and (image.size != rows[0]["size"] or frame.rotation % 360 != rows[0]["rotation_ccw"]):
            raise ValueError("display geometry changed during the review")
        if index in wanted:
            if frame.pts is None or frame.time_base is None:
                raise ValueError(f"unusable picture or timestamp at frame {index}")
            diff = change = None
            if previous is not None and image.size == previous.size:
                diff = ImageChops.difference(previous, image)
                change = sum(ImageStat.Stat(diff).mean) / 3
            name = f"frame-{index:08d}.png"
            with archive.open(name, "w") as png:
                image.save(png, format="PNG")
            rows.append(dict(index=index, file=name, size=image.size,
                             pts=frame.pts, time_base=str(frame.time_base),
                             seconds=float(frame.pts * frame.time_base), mean_abs_rgb=change))
            if plan:
                rows[-1].update(coded_size=(frame.width, frame.height), rotation_ccw=frame.rotation % 360)
                picture(rows[-1], image, diff, plan, archive)
            else:
                # Keep the original coded frame and its measurements intact.
                try:
                    upright = displayed(frame)
                except ValueError:
                    rows[-1].update(display_file=None, display_size=None)
                else:
                    reference = name
                    if frame.rotation % 360:
                        reference = f"display-{index:08d}.png"
                        with archive.open(reference, "w") as png:
                            upright.save(png, format="PNG")
                    rows[-1].update(display_file=reference, display_size=upright.size)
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


def review(source, output, marks, plan=None):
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
            if plan and plan["sha256"] != digest.hexdigest():
                raise ValueError("source digest mismatch, inspect the new encode")
            wire.seek(0)
            # Force the demuxer on an open file. Never autodetect a playlist or open a second input.
            with av.open(wire, format=fmt, io_open=deny_open,
                         container_options={"protocol_whitelist": "none"}) as film:
                covers = av.stream.Disposition.attached_pic | av.stream.Disposition.timed_thumbnails
                video = next((s for s in film.streams.video if not s.disposition & covers), None)
                if video is None:
                    raise ValueError("no movie stream")
                stream = video.index
                if plan and video.sample_aspect_ratio not in (None, 0, 1):
                    raise ValueError("normalize non-square pixels on a copy first")
                rows = extract(film.decode(video), marks, archive, plan)
            after = source.lstat()
            if (not os.path.samestat(before, after) or before.st_mtime_ns != after.st_mtime_ns
                    or before.st_size != after.st_size):
                raise ValueError("source changed during decoding")
            result = dict(source=source.name, sha256=digest.hexdigest(), stream=stream,
                          marks=sorted(marks), frames=rows)
            if plan:
                result.update(picture=plan, claim_differences=compare_claims(plan, rows),
                              review_required="Inspect the cut in motion. Verify transcripts, meaning and legibility.")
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
    parser.add_argument("--picture", action="store_true", help="read a subject and preview brief from stdin")
    args = parser.parse_args()
    try:
        marks = set(args.frames)
        print(review(args.source, args.new_zip, marks, picture_plan(marks) if args.picture else None))
    except (OSError, ValueError, RecursionError, av.FFmpegError) as error:
        parser.error(str(error))
