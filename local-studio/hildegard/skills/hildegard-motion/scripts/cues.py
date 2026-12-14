# SPDX-License-Identifier: AGPL-3.0-only
"""Print a poster or animate a type mask, a contour field and two 48 kHz stems from frame cues."""
import argparse
import json
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFont


def sample(frame, fps):
    return round(frame * 48000 / fps)


def art(size, font, colors, word, phase, progress):
    w, h = size
    bg, ink, accent = colors
    scale = 2 if max(size) <= 2160 else 1
    im = Image.new("RGB", (w * scale, h * scale), bg)
    pen = ImageDraw.Draw(im)
    # Turn one traveling wave into a stack of closed, offset contours.
    a = np.linspace(0, 2 * np.pi, 361)
    for u in np.linspace(-1, 1, 70):
        r = 1 + .28 * np.sin(3 * a + phase + 1.8 * u)
        x = w * (.50 + .23 * r * np.cos(a) + .15 * u)
        y = h * ((.50 if word is None else .33) + .19 * r * np.sin(a) + .05 * np.cos(4 * u + phase))
        pen.line(list(zip(x * scale, y * scale)), fill=accent, width=max(1, min(size) * scale // 620))
    im = im.resize(size, Image.Resampling.LANCZOS)
    if word is None:
        return im
    pen = ImageDraw.Draw(im)
    mask = Image.new("L", size)
    left, top, right, bottom = font.getbbox(word)
    scale = min(w * .9 / (right - left), h * .28 / (bottom - top))
    face = font.font_variant(size=max(1, int(font.size * scale)))
    l, t, r, b = face.getbbox(word)
    pos = ((w - r - l) // 2, int(h * .94) - b)
    stroke = max(1, min(size) // 420)
    pen.text(pos, word, font=face, fill=bg, stroke_width=stroke, stroke_fill=ink)
    ImageDraw.Draw(mask).text(pos, word, font=face, fill=255)
    mask.paste(0, (round(pos[0] + l + progress * (r - l)), 0, w, h))
    im.paste(ink, mask=mask)
    return im


def stems(n, note, rng):
    t = np.arange(n) / 48000
    p = 2 * np.pi * 440 * 2 ** ((note - 69) / 12) * t
    # Detuned felt keys with a short hammer transient, plus a falling drum and sand attack.
    chord = sum(np.sin(p * k + .5 * np.sin(2 * p) * np.exp(-14 * t))
                for k in (1, 1.003, 1.5, 2.25))
    hit = np.sin(2 * np.pi * (48 * t - 2 * np.exp(-42 * t))) * np.exp(-11 * t)
    noise = rng.uniform(-1, 1, n) * np.exp(-95 * t)
    fade = np.minimum(1, t[::-1] * 50)
    return (.102 * chord * np.exp(-2 * t) * np.minimum(1, t * 180) * fade,
            (.36 * hit + .16 * noise) * fade * np.minimum(1, t * 2200))


def render(spec, out, poster=None):
    fps, end, size, cues = (spec[k] for k in ("fps", "frames", "size", "cues"))
    if not (type(fps) in (int, float) and 1 <= fps <= 120 and type(end) is int and 1 <= end <= 60 * fps
            and isinstance(cues, list) and cues and isinstance(size, list) and len(size) == 2 and all(type(x) is int and 128 <= x <= 8192 for x in size)
            and (poster is None or 0 <= poster < end)):
        raise ValueError("Check fps, duration (up to 60 s), dimensions and poster frame")
    colors = [ImageColor.getrgb(c) for c in spec["colors"]]
    if len(colors) != 3 or any(len(c) != 3 for c in colors):
        raise ValueError("Supply three RGB colors")
    font = ImageFont.truetype(spec["font"], 128) if spec.get("font") else ImageFont.load_default(size=128)
    last = -1
    for start, word, note, flip in cues:
        if not (type(start) is int and last < start < end and (last >= 0 or start == 0)
                and (word is None or (isinstance(word, str) and 0 < len(word) <= 32
                     and word.isprintable() and font.getmask(word).getbbox()))
                and type(note) is int and 24 <= note <= 96 and type(flip) is bool):
            raise ValueError("Use increasing frame cues from zero, visible type, MIDI 24 to 96 and a boolean")
        last = start
    out.mkdir()
    rng = np.random.default_rng(12)
    tracks = [np.empty(sample(end, fps)) for _ in range(2)] if poster is None else []
    for i, (start, word, note, flip) in enumerate(cues):
        stop = cues[i + 1][0] if i + 1 < len(cues) else end
        palette = (colors[2], colors[0], colors[0]) if flip else colors
        if poster is not None and not start <= poster < stop:
            continue
        for f in range(start, stop) if poster is None else [poster]:
            u = min(1, (f - start + 1) / (.72 * (stop - start)))
            img = art(size, font, palette, word, 2 * np.pi * f / end, u)
            img.save(out / f"{f:06}.png")
        if tracks:
            a, b = sample(start, fps), sample(stop, fps)
            for track, block in zip(tracks, stems(b - a, note, rng)):
                track[a:b] = block
    for name, track in zip(("keys", "hits"), tracks):
        with wave.open(str(out / (name + ".wav")), "wb") as wav:
            wav.setparams((1, 2, 48000, 0, "NONE", ""))
            wav.writeframes((track * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("spec", type=Path)
    cli.add_argument("out", type=Path)
    cli.add_argument("--poster", type=int)
    args = cli.parse_args()
    try:
        render(json.loads(args.spec.read_text(encoding="utf8")), args.out, args.poster)
    except (TypeError, ValueError, KeyError, OSError) as error:
        cli.error(str(error))
