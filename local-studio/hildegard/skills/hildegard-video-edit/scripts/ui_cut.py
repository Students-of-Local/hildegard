#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Render a clean cut or check full-screen UI holds inside a finished edit."""
import argparse
import hashlib
import io
import json
import os
import tempfile
from fractions import Fraction
from pathlib import Path

import av
import numpy as np
from PIL import Image, ImageChops


def regular(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_nlink != 1:
        raise ValueError(f"need regular file {path.name} without links")
    return path


def plan(folder):
    doc = json.loads(regular(folder / "take.json").read_text(encoding="utf-8"))
    fps, (w, h), holds = doc["fps"], doc["size"], doc["holds"]
    if type(fps) is not int or fps not in (24, 25, 30, 50, 60):
        raise ValueError("unsupported fps")
    if any(type(n) is not int or not 16 <= n <= 4096 or n % 2 for n in (w, h)):
        raise ValueError("use even device dimensions in 16..4096")
    info = doc.get("environment", {})
    viewport, dpr = info.get("viewport"), info.get("dpr")
    if (not isinstance(viewport, list) or len(viewport) != 2
            or any(type(n) is not int or n < 1 for n in viewport)
            or type(dpr) is not int or dpr < 1 or [n*dpr for n in viewport] != [w, h]):
        raise ValueError("capture size must match the viewport and integer DPR")
    if not isinstance(holds, list) or not 1 <= len(holds) <= 60:
        raise ValueError("need 1..60 holds")
    end = 0
    for hold in holds:
        start, length = hold["start"], hold["frames"]
        if (type(start) is not int or type(length) is not int
                or start < end or length < fps or start + length > 300 * fps):
            raise ValueError("invalid hold")
        end = start + length
    return fps, (w, h), holds


def reference(folder, i, hold, size):
    path = folder / f"{i}.png"
    data = regular(path).read_bytes()
    if hashlib.sha256(data).hexdigest() != hold["sha256"]:
        raise ValueError(f"changed reference {i}")
    with Image.open(io.BytesIO(data), formats=["PNG"]) as im:
        if im.size != size or im.is_animated or im.convert("RGBA").getchannel("A").getextrema() != (255, 255):
            raise ValueError("need one opaque native-size frame")
        return im.convert("RGB")


def render(folder, movie):
    # Publish only the verified file. A concurrent destination must survive.
    with tempfile.TemporaryDirectory(dir=movie.parent) as scratch:
        temp = Path(scratch) / "cut.mp4"
        encode(folder, temp)
        check(folder, temp)
        os.link(temp, movie)


def encode(folder, movie):
    fps, size, holds = plan(folder)
    if any(h["start"] != sum(p["frames"] for p in holds[:i]) for i, h in enumerate(holds)):
        raise ValueError("use check on an external edit with gaps")
    with movie.open("xb") as file, av.open(file, "w", format="mp4") as out:
        stream = out.add_stream("libx264", rate=fps, options={"crf": "12"})
        stream.width, stream.height = size
        stream.pix_fmt = "yuv420p"
        stream.codec_context.sample_aspect_ratio = Fraction(1)
        for i, hold in enumerate(holds):
            img = reference(folder, i, hold, size)
            for n in range(hold["frames"]):
                frame = av.VideoFrame.from_image(img)
                frame.pts, frame.time_base = hold["start"] + n, Fraction(1, fps)
                out.mux(stream.encode(frame))
        out.mux(stream.encode())


def differs(actual, expected):
    # Preserve fine type in luma. Average chroma noise over a 4x4 neighborhood.
    gray, color = expected
    delta = ImageChops.difference(actual.convert("L"), gray)
    if np.asarray(delta.reduce(4)).max() > 27:
        return True
    return any(hi > 42 for _, hi in ImageChops.difference(actual.reduce(4), color).getextrema())


def check(folder, movie):
    fps, size, holds = plan(folder)
    i = n = 0
    with movie.open("rb") as data, av.open(data, format="mp4", options={"protocol_whitelist": "file"}) as src:
        if src.metadata.get("major_brand", "").strip() not in ("isom", "iso2", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V"):
            raise ValueError("need an MP4 container")
        if len(src.streams.video) != 1:
            raise ValueError("need one video track")
        stream = src.streams.video[0]
        if stream.codec_context.name != "h264" or stream.sample_aspect_ratio != 1:
            raise ValueError(f"need square pixel H.264 {stream.codec_context.name} {stream.sample_aspect_ratio}")
        for frame in src.decode(video=0):
            if any(key.name == "DISPLAYMATRIX" for key in frame.side_data):
                raise ValueError("flatten display transforms before checking")
            if (frame.pts is None or frame.pts * frame.time_base != Fraction(n, fps)
                    or frame.duration * frame.time_base != Fraction(1, fps)
                    or frame.rotation or frame.is_corrupt or (frame.width, frame.height) != size):
                raise ValueError(f"geometry or frame clock at {n}")
            if i < len(holds) and n >= holds[i]["start"]:
                entry = holds[i]
                if n == entry["start"]:
                    img = reference(folder, i, entry, size)
                    expected = img.convert("L"), img.reduce(4)
                if differs(frame.to_image(), expected):
                    raise ValueError(f"reference {i} differs at frame {n}")
                if n + 1 == entry["start"] + entry["frames"]:
                    i += 1
            n += 1
        if i != len(holds) or stream.duration is None or stream.duration * stream.time_base != Fraction(n, fps):
            raise ValueError("missing hold or incomplete frame clock")
    print(f"{n} frames, {i} holds, {sum(h['frames'] for h in holds)} pictures compared")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["render", "check"])
    parser.add_argument("folder", type=Path)
    parser.add_argument("movie", type=Path)
    args = parser.parse_args()
    if args.action == "render":
        render(args.folder, args.movie)
    else:
        check(args.folder, args.movie)
