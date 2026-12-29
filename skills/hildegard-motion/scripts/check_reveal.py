#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Measure the difference between a cue render and its synchronized control."""
import argparse
from itertools import zip_longest

import av
import numpy as np


def compare(shot, control, first, hold, box, pixels):
    left, top, right, bottom = box
    if first < 0 or hold < 1 or pixels < 1:
        raise ValueError("first must be nonnegative and hold and pixels positive")
    if not (0 <= left < right and 0 <= top < bottom and pixels <= (right-left)*(bottom-top)):
        raise ValueError("invalid box or pixel count")
    previous = size = None
    count = 0
    minimum = pixels_in_box = (right-left)*(bottom-top)
    for i, (a, b) in enumerate(zip_longest(shot, control)):
        if a is None or b is None:
            raise ValueError(f"frame {i}: unequal frame counts")
        if a.is_corrupt or b.is_corrupt:
            raise ValueError(f"frame {i}: corrupt image")
        if a.pts is None or b.pts is None or not a.time_base or not b.time_base:
            raise ValueError(f"frame {i}: missing timestamp")
        stamp = a.pts * a.time_base
        if stamp != b.pts * b.time_base or (previous is not None and stamp <= previous):
            raise ValueError(f"frame {i}: unequal or non-increasing timestamps")
        previous = stamp
        if size is None:
            size = (a.width, a.height)
        if size != (a.width, a.height) or size != (b.width, b.height) or right > a.width or bottom > a.height:
            raise ValueError(f"frame {i}: dimensions or box mismatch")
        for frame in (a, b):
            if frame.format.name not in {"rgb24", "bgr24", "bgr0", "rgb0"}:
                raise ValueError(f"frame {i}: unsupported pixel format {frame.format.name}, use 8-bit RGB without alpha")
        changed = np.any(a.to_ndarray(format="rgb24") != b.to_ndarray(format="rgb24"), axis=2)
        total = int(changed.sum())
        inside = int(changed[top:bottom, left:right].sum())
        if i < first and total:
            raise ValueError(f"frame {i}: early change ({total} pixels)")
        if total != inside:
            raise ValueError(f"frame {i}: outside box ({total-inside} changed)")
        if first <= i < first + hold:
            if inside < pixels:
                raise ValueError(f"frame {i}: only {inside} changed pixels, need {pixels}")
            minimum = min(minimum, inside)
        count += 1
    if count < first + hold:
        raise ValueError(f"only {count} frames, need {first+hold}")
    return f"{count} frames compared, minimum {minimum}/{pixels_in_box} pixels changed during hold"


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("shot")
    cli.add_argument("control")
    for key in ("first", "hold", "pixels"):
        cli.add_argument("--"+key, type=int, required=True)
    cli.add_argument("--box", type=int, nargs=4, required=True, metavar=("LEFT", "TOP", "RIGHT", "BOTTOM"))
    args = cli.parse_args()
    try:
        with av.open(args.shot) as shot, av.open(args.control) as control:
            if len(shot.streams.video) != 1 or len(control.streams.video) != 1:
                raise ValueError("each input needs exactly one video stream")
            print(compare(shot.decode(video=0), control.decode(video=0), args.first, args.hold, args.box, args.pixels))
    except (av.error.FFmpegError, ValueError, OSError) as error:
        cli.error(str(error))


if __name__ == "__main__":
    main()
