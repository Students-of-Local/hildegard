#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Measure required contact pixels that miss the support in a registered mask pair."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops


def check_end(stream):
    # Walk chunk boundaries. A suffix match accepts two images joined together,
    # and searching for IEND can match ordinary data inside another chunk.
    stream.seek(8)
    while True:
        header = stream.read(8)
        if len(header) != 8:
            raise ValueError("Incomplete PNG")
        size = int.from_bytes(header[:4], "big")
        if header[4:] == b"IEND":
            if size or stream.read(5) != b"\xaeB\x60\x82":
                raise ValueError("Invalid PNG end marker or trailing data")
            return
        stream.seek(size + 4, 1)  # Skip the chunk data and checksum.


def mask(path):
    with path.open("rb") as stream:
        with Image.open(stream, formats=["PNG"]) as probe:
            probe.verify()
        check_end(stream)
        return decode(stream)


def decode(stream):
    with Image.open(stream, formats=["PNG"]) as source:
        if source.mode not in ("1", "L") or source.n_frames != 1 or "transparency" in source.info:
            raise ValueError("Use a single opaque grayscale PNG for each mask")
        if source.getexif().get(274, 1) != 1:
            raise ValueError("Bake orientation into both masks")
        image = source.convert("L")
    counts = image.histogram()
    if any(counts[1:255]) or not counts[255]:
        raise ValueError("Use only black and white, with at least one white pixel")
    return image


def check(contact, support):
    if not contact.is_file() or not support.is_file() or contact.samefile(support):
        raise ValueError("Supply two separate mask files")
    need = mask(contact)
    land = mask(support)
    if need.size != land.size:
        raise ValueError("Mask dimensions differ")
    gaps = ImageChops.subtract(need, land)
    bounds = gaps.getbbox()
    first = None
    if bounds:
        y = bounds[1]
        row = gaps.crop((0, y, gaps.width, y + 1))
        first = [row.getbbox()[0], y]
    return dict(required=need.histogram()[255], unsupported=gaps.histogram()[255], first=first)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("contact", type=Path)
    parser.add_argument("support", type=Path)
    args = parser.parse_args()
    try:
        result = check(args.contact, args.support)
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as error:
        parser.error(str(error))
    print(json.dumps(result))
    raise SystemExit(1 if result["unsupported"] else 0)
