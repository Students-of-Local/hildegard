#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Render seamless high-craft looping GIFs (and optional H.264 MP4s) from an image or video clip:
8x8 ordered Bayer dithering, curated phosphor/gold/ice/crimson/ivory tonal palettes, beat-pulsed RGB
chromatic split, subtle CRT scanlines, margin-safe HUD typography, and two-pass FFmpeg palettegen.

  python3 make_gif.py spec.json out.gif [--mp4 out.mp4] [--preview sheet.jpg] [--max-mb 8]

Spec JSON keys:
  image | video (required, mutually exclusive), size ("544x680"), fps (15), seconds (2.0),
  in (0.0, video start), pingpong (false), palette ("phosphor"|"gold_icon"|"ice_mono"|"crimson_ink"|"ivory_etch"|[4 hex]),
  dither (true), pixel_scale (2), contrast (1.25), rgb_pulse (4), scanlines (0.18), hud (true), lines ([]).

Needs Python 3, Pillow, numpy, and ffmpeg on PATH.
"""
import argparse, json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

FFMPEG = shutil.which("ffmpeg")
HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")

PALETTES = {
    "phosphor": ("#050a07", "#14532d", "#86efac", "#ecfdf5"),
    "gold_icon": ("#080706", "#5c3d0e", "#eab308", "#fef9c3"),
    "ice_mono": ("#06090f", "#1d4ed8", "#67e8f9", "#f0f9ff"),
    "crimson_ink": ("#090607", "#7f1d1d", "#fb7185", "#fff1f2"),
    "ivory_etch": ("#09090b", "#3f3f46", "#d4d4d8", "#fafafa"),
}

BAYER_8X8 = (
    (0, 48, 12, 60, 3, 51, 15, 63),
    (32, 16, 44, 28, 35, 19, 47, 31),
    (8, 56, 4, 52, 11, 59, 7, 55),
    (40, 24, 36, 20, 43, 27, 39, 23),
    (2, 50, 14, 62, 1, 49, 13, 61),
    (34, 18, 46, 30, 33, 17, 45, 29),
    (10, 58, 6, 54, 9, 57, 5, 53),
    (42, 26, 38, 22, 41, 25, 37, 21),
)


def die(msg):
    sys.stderr.write(f"make_gif.py: {msg}\n")
    sys.exit(1)


def num(val, name, lo, hi, *, integer=False):
    if isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val):
        die(f"{name} must be a finite number")
    if integer and int(val) != val:
        die(f"{name} must be an integer")
    if val < lo or val > hi:
        die(f"{name} must be between {lo} and {hi}")
    return int(val) if integer else float(val)


def parse_hex_rgb(val, name):
    if not isinstance(val, str) or not HEX_RE.match(val):
        die(f"{name} must be a #RRGGBB hex color")
    return (int(val[1:3], 16), int(val[3:5], 16), int(val[5:7], 16))


def resolve_file(base_dir, raw, name):
    if not isinstance(raw, str) or not raw.strip() or "\x00" in raw:
        die(f"{name} must be a non-empty path")
    p = Path(raw)
    if not p.is_absolute():
        p = base_dir / p
    p = p.resolve()
    if not p.is_file():
        die(f"{name} not found: {p}")
    return p


def find_font(mono=True):
    if shutil.which("fc-match"):
        q = "monospace:bold" if mono else "sans:bold"
        r = subprocess.run(["fc-match", "-f", "%{file}", q], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode == 0 and os.path.isfile(r.stdout.strip()):
            return r.stdout.strip()
    candidates = (
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
        "/usr/share/fonts/TTF/DejaVuSansMono-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/System/Library/Fonts/Menlo.ttc",
        "C:/Windows/Fonts/consolab.ttf",
    )
    for f in candidates:
        if os.path.isfile(f):
            return f
    return None


def load_font(ImageFont, font_path, size):
    if font_path:
        try:
            return ImageFont.truetype(font_path, max(8, int(size)))
        except OSError:
            pass
    return ImageFont.load_default()


def fit_caption(draw, ImageFont, font_path, text, base_size, max_width):
    """Shrink font or wrap onto two lines so caption text never overflows the pill or safe margin."""
    sz = base_size
    while sz >= 10:
        f = load_font(ImageFont, font_path, sz)
        bb = draw.textbbox((0, 0), text, font=f)
        if (bb[2] - bb[0]) <= max_width:
            return f, text, bb
        sz -= 2
    f = load_font(ImageFont, font_path, 10)
    words = text.split()
    lines_out = []
    cur = ""
    for word in words:
        cand = f"{cur} {word}".strip()
        bb = draw.textbbox((0, 0), cand, font=f)
        if cur and (bb[2] - bb[0]) > max_width:
            lines_out.append(cur)
            cur = word
        else:
            cur = cand
    if cur:
        lines_out.append(cur)
    wrapped = "\n".join(lines_out[:2])
    # Trim any single overlong token cleanly so it never leaves the safe margin.
    bb = draw.multiline_textbbox((0, 0), wrapped, font=f, align="center")
    while len(wrapped) > 4 and (bb[2] - bb[0]) > max_width:
        wrapped = wrapped[:-2].rstrip() + "…"
        bb = draw.multiline_textbbox((0, 0), wrapped, font=f, align="center")
    return f, wrapped, bb


def ff(*args):
    r = subprocess.run(
        [FFMPEG, "-hide_banner", "-nostats", "-v", "error", "-y", *args],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if r.returncode:
        die("ffmpeg failed:\n" + r.stderr[-2000:])


def bayer_dither(np, gray, stops_rgb, pixel_scale, contrast):
    """Apply crisp 8x8 ordered Bayer dithering onto a 4-stop tonal ramp."""
    h, w = gray.shape
    if pixel_scale > 1:
        sh, sw = max(1, h // pixel_scale), max(1, w // pixel_scale)
        small = gray[: sh * pixel_scale, : sw * pixel_scale].reshape(sh, pixel_scale, sw, pixel_scale).mean(axis=(1, 3))
    else:
        small = gray
        sh, sw = h, w

    norm = np.clip((small / 255.0 - 0.5) * contrast + 0.5, 0.0, 1.0)
    bayer = (np.array(BAYER_8X8, dtype=np.float32) + 0.5) / 64.0
    tiled = np.tile(bayer, ((sh + 7) // 8, (sw + 7) // 8))[:sh, :sw]

    n_stops = len(stops_rgb)
    scaled = norm * (n_stops - 1)
    idx = np.clip(np.floor(scaled + (tiled - 0.5) * 0.92).astype(np.int32), 0, n_stops - 1)
    lut = np.array(stops_rgb, dtype=np.uint8)
    out = lut[idx]
    if pixel_scale > 1:
        out = np.repeat(np.repeat(out, pixel_scale, axis=0), pixel_scale, axis=1)
        if out.shape[0] < h or out.shape[1] < w:
            canvas = np.zeros((h, w, 3), dtype=np.uint8)
            canvas[:] = lut[0]
            canvas[: out.shape[0], : out.shape[1]] = out
            out = canvas
        else:
            out = out[:h, :w]
    return out


def apply_rgb_split(np, arr, shift_px):
    if shift_px <= 0:
        return arr
    out = arr.copy()
    out[:, :, 0] = np.roll(arr[:, :, 0], shift_px, axis=1)
    out[:, :, 2] = np.roll(arr[:, :, 2], -shift_px, axis=1)
    return out


def apply_scanlines(np, arr, strength):
    if strength <= 0.0:
        return arr
    out = arr.astype(np.float32)
    out[1::2, :, :] *= max(0.2, 1.0 - strength)
    return np.clip(out, 0, 255).astype(np.uint8)


def load_palette(spec):
    pal = spec.get("palette", "phosphor")
    if isinstance(pal, str):
        if pal not in PALETTES:
            die(f"palette must be one of {', '.join(sorted(PALETTES))} or a 4-color hex array")
        return [parse_hex_rgb(c, "palette") for c in PALETTES[pal]]
    if isinstance(pal, list) and len(pal) == 4:
        return [parse_hex_rgb(c, f"palette[{i}]") for i, c in enumerate(pal)]
    die("palette must be a preset name or a list of 4 #RRGGBB colors")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("spec")
    ap.add_argument("output")
    ap.add_argument("--mp4", default=None)
    ap.add_argument("--preview", default=None)
    ap.add_argument("--max-mb", type=float, default=8.0)
    a = ap.parse_args()
    max_mb = num(a.max_mb, "--max-mb", 0.0, 200.0)

    spec_path = Path(a.spec).resolve()
    if not spec_path.is_file():
        die(f"spec file not found: {spec_path}")
    try:
        spec = json.loads(spec_path.read_text(encoding="utf-8"))
    except Exception as exc:
        die(f"invalid JSON spec: {exc}")
    if not isinstance(spec, dict):
        die("spec root must be a JSON object")

    size_str = str(spec.get("size", "544x680"))
    m = re.match(r"^(\d+)x(\d+)$", size_str, re.I)
    if not m:
        die("size must be WxH, for example 544x680 or 640x640")
    w, h = int(m.group(1)), int(m.group(2))
    if w < 64 or h < 64 or w > 1280 or h > 1280 or (w % 2) or (h % 2):
        die("size dimensions must be even integers between 64 and 1280")
    fps = num(spec.get("fps", 15), "fps", 4, 30, integer=True)
    seconds = num(spec.get("seconds", 2.0), "seconds", 0.4, 15.0)
    total_frames = max(4, int(round(seconds * fps)))
    stops_rgb = load_palette(spec)
    pixel_scale = num(spec.get("pixel_scale", 2), "pixel_scale", 1, 6, integer=True)
    contrast = num(spec.get("contrast", 1.25), "contrast", 0.5, 2.5)
    rgb_pulse = num(spec.get("rgb_pulse", 4), "rgb_pulse", 0, 24, integer=True)
    scanlines = num(spec.get("scanlines", 0.18), "scanlines", 0.0, 0.7)
    hud = bool(spec.get("hud", True))
    lines = spec.get("lines", [])
    if not isinstance(lines, list) or not all(isinstance(x, str) for x in lines):
        die("lines must be a list of strings")

    base_dir = spec_path.parent
    img_raw = spec.get("image")
    vid_raw = spec.get("video")
    if bool(img_raw) == bool(vid_raw):
        die("spec must provide exactly one of 'image' or 'video'")
    src_path = resolve_file(base_dir, img_raw or vid_raw, "image" if img_raw else "video")

    if not FFMPEG:
        die("ffmpeg must be on PATH")
    try:
        import numpy as np
        from PIL import Image, ImageDraw, ImageFont, ImageOps
    except ImportError:
        die("Pillow and numpy are required: python3 -m pip install pillow numpy")

    font_path = find_font(mono=True)
    font_sz = max(14, h // 28)
    small_font = load_font(ImageFont, font_path, max(11, h // 42))

    tmp = tempfile.mkdtemp(prefix="make-gif-")
    try:
        frames_dir = Path(tmp) / "frames"
        frames_dir.mkdir()
        base_img = None
        frame_paths = []
        if img_raw:
            try:
                with Image.open(src_path) as raw_im:
                    transposed = ImageOps.exif_transpose(raw_im).convert("RGB")
                    base_img = ImageOps.fit(transposed, (w, h), method=Image.Resampling.LANCZOS)
            except OSError as exc:
                die(f"could not read image {src_path}: {exc}")
        else:
            t_in = num(spec.get("in", 0.0), "in", 0.0, 3600.0)
            src_dir = Path(tmp) / "src"
            src_dir.mkdir()
            ff(
                "-ss", f"{t_in:.3f}",
                "-t", f"{seconds:.3f}",
                "-i", str(src_path),
                "-vf", f"fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h}",
                str(src_dir / "f_%04d.png"),
            )
            extracted = sorted(src_dir.glob("f_*.png"))
            if not extracted:
                die("no video frames extracted from source clip")
            if spec.get("pingpong", False) and len(extracted) > 2:
                extracted = extracted + list(reversed(extracted[1:-1]))
            total_frames = len(extracted)
            frame_paths = extracted

        bg_rgb, mid_rgb, hi_rgb, peak_rgb = stops_rgb
        dither_enabled = bool(spec.get("dither", True))
        pad = max(14, int(min(w, h) * 0.05))
        pill_pad_x = 12
        pill_pad_y = 7
        max_text_w = max(24, w - 2 * (pad + 6) - 2 * pill_pad_x)

        for k in range(total_frames):
            phase = (2.0 * math.pi * k) / total_frames
            if img_raw:
                zoom = 1.0 + 0.0175 * (1.0 - math.cos(phase))
                zw, zh = int(round(w * zoom)), int(round(h * zoom))
                scaled = base_img.resize((zw, zh), Image.Resampling.BICUBIC)
                ox, oy = (zw - w) // 2, (zh - h) // 2
                frame_img = scaled.crop((ox, oy, ox + w, oy + h))
            else:
                with Image.open(frame_paths[k]) as vim:
                    frame_img = vim.convert("RGB")

            arr = np.asarray(frame_img, dtype=np.uint8)
            if dither_enabled:
                gray = (0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]).astype(np.float32)
                pulse = 1.0 + 0.05 * math.sin(phase)
                arr = bayer_dither(np, np.clip(gray * pulse, 0, 255), stops_rgb, pixel_scale, contrast)

            beat_env = max(0.0, math.sin(phase * 2.0) - 0.55) / 0.45
            shift = int(round(rgb_pulse * beat_env))
            if shift > 0:
                arr = apply_rgb_split(np, arr, shift)
            arr = apply_scanlines(np, arr, scanlines)

            out_img = Image.fromarray(arr, mode="RGB")
            draw = ImageDraw.Draw(out_img)

            if hud:
                draw.rectangle((pad, pad, w - pad, h - pad), outline=mid_rgb, width=1)
                tick = max(8, pad // 2)
                for cx, cy, dx, dy in (
                    (pad, pad, tick, tick),
                    (w - pad, pad, -tick, tick),
                    (pad, h - pad, tick, -tick),
                    (w - pad, h - pad, -tick, -tick),
                ):
                    draw.line((cx, cy, cx + dx, cy), fill=hi_rgb, width=2)
                    draw.line((cx, cy, cx, cy + dy), fill=hi_rgb, width=2)
                draw.text((pad + 8, pad + 6), f"F{k + 1:02d}/{total_frames:02d}", fill=hi_rgb, font=small_font)

            if lines:
                active = lines[(k * len(lines)) // total_frames].strip()
                if active:
                    cap_font, cap_text, bb = fit_caption(draw, ImageFont, font_path, active, font_sz, max_text_w)
                    tw = bb[2] - bb[0]
                    th = bb[3] - bb[1]
                    bx0 = max(pad + 6, (w - tw) // 2 - pill_pad_x)
                    bx1 = min(w - pad - 6, bx0 + tw + 2 * pill_pad_x)
                    by1 = h - pad - 8
                    by0 = max(pad + 6, by1 - th - 2 * pill_pad_y)
                    draw.rectangle((bx0, by0, bx1, by1), fill=bg_rgb, outline=hi_rgb, width=1)
                    tx = (bx0 + bx1 - tw) // 2 - bb[0]
                    ty = (by0 + by1 - th) // 2 - bb[1]
                    if "\n" in cap_text:
                        draw.multiline_text((tx, ty), cap_text, fill=peak_rgb, font=cap_font, align="center")
                    else:
                        draw.text((tx, ty), cap_text, fill=peak_rgb, font=cap_font)

            out_img.save(frames_dir / f"out_{k:04d}.png")

        staged_gif = Path(tmp) / "staged.gif"
        palette_png = Path(tmp) / "palette.png"
        pattern = str(frames_dir / "out_%04d.png")
        ff("-framerate", str(fps), "-i", pattern, "-vf", "palettegen=stats_mode=diff", str(palette_png))
        ff(
            "-framerate", str(fps),
            "-i", pattern,
            "-i", str(palette_png),
            "-lavfi", "paletteuse=dither=bayer:bayer_scale=3",
            "-loop", "0",
            str(staged_gif),
        )

        size_mb = staged_gif.stat().st_size / (1024 * 1024)
        if max_mb > 0 and size_mb > max_mb:
            die(f"GIF size {size_mb:.2f} MB exceeds --max-mb {max_mb:.2f} (lower size, fps, or seconds)")

        out_gif = Path(a.output).resolve()
        out_gif.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(staged_gif), str(out_gif))

        mp4_path = None
        if a.mp4:
            mp4_path = Path(a.mp4).resolve()
            mp4_path.parent.mkdir(parents=True, exist_ok=True)
            ff(
                "-framerate", str(fps),
                "-i", pattern,
                "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
                "-c:v", "libx264",
                "-crf", "17",
                "-preset", "medium",
                "-pix_fmt", "yuv420p",
                "-colorspace", "bt709",
                "-color_primaries", "bt709",
                "-color_trc", "bt709",
                "-color_range", "tv",
                "-movflags", "+faststart",
                str(mp4_path),
            )

        preview_path = None
        if a.preview:
            preview_path = Path(a.preview).resolve()
            preview_path.parent.mkdir(parents=True, exist_ok=True)
            indices = [int(round(i * (total_frames - 1) / 7)) for i in range(8)]
            select_expr = "+".join(f"eq(n\\,{idx})" for idx in sorted(set(indices)))
            ff(
                "-framerate", str(fps),
                "-i", pattern,
                "-vf", f"select='{select_expr}',scale=360:-2,tile=4x2",
                "-frames:v", "1",
                "-q:v", "2",
                str(preview_path),
            )
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print(
        json.dumps(
            {
                "ok": True,
                "output": str(out_gif),
                "mp4": str(mp4_path) if mp4_path else None,
                "preview": str(preview_path) if preview_path else None,
                "width": w,
                "height": h,
                "fps": fps,
                "frames": total_frames,
                "size_mb": round(size_mb, 3),
            }
        )
    )


if __name__ == "__main__":
    main()
