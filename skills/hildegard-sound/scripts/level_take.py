#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Adjust gain only. Keep every frame of a clean PCM take and verify decoded true peak."""
import argparse
import math
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

from clean_voice import loudness


def level(source, output, gain):
    if not math.isfinite(gain) or not -24 <= gain <= 24 or output.suffix.lower() != ".wav":
        raise ValueError("expected -24 to +24 dB and a new WAV file")
    with wave.open(str(source), "rb") as take, tempfile.TemporaryDirectory() as work:
        if take.getsampwidth() != 2 or take.getnchannels() not in (1, 2):
            raise ValueError("use mono or stereo 16-bit PCM")
        temp = Path(work) / "leveled.wav"
        with wave.open(str(temp), "wb") as target:
            target.setparams(take.getparams())
            left = take.getnframes()
            if not left:
                raise ValueError("empty take")
            while left:
                count = min(left, 65536)
                data = take.readframes(count)
                if len(data) != count * 2 * take.getnchannels():
                    raise ValueError("truncated take")
                values = np.rint(np.frombuffer(data, dtype="<i2") * 10 ** (gain / 20))
                if np.max(np.abs(values)) >= 32767:
                    raise ValueError("sample overload")
                target.writeframesraw(values.astype("<i2").tobytes())
                left -= count
        # Require a complete decode before trusting FFmpeg's rounded peak summary.
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", str(temp),
                        "-f", "null", "-"], check=True)
        lufs, peak = loudness(str(temp))
        if peak is None or not math.isfinite(peak) or peak > -1.6:
            raise ValueError("unverified or insufficient true peak headroom for -1.5 dBTP")
        with temp.open("rb") as raw, output.open("xb") as destination:
            shutil.copyfileobj(raw, destination)
        take.rewind()
        with wave.open(str(output), "rb") as copy:
            if copy.getparams() != take.getparams():
                raise ValueError("frame count or format changed")
            while data := take.readframes(65536):
                expected = np.rint(np.frombuffer(data, dtype="<i2") * 10 ** (gain / 20))
                if copy.readframes(65536) != expected.astype("<i2").tobytes():
                    raise ValueError("gain verification failed")
        print(f"{output}: verified {gain:g} dB, {take.getnframes()} frames, LUFS {lufs}")
        return peak


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--gain-db", type=float, required=True)
    args = parser.parse_args()
    try:
        print("true peak (dBTP)", level(args.source, args.output, args.gain_db))
    except (ValueError, wave.Error, OSError, subprocess.SubprocessError) as error:
        parser.error(str(error))
