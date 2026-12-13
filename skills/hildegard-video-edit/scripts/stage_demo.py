#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Stage product demos and mixed-cut edits from a JSON timeline: smooth eased camera zooms,
framed dark stages, triptych/split-screen shots, J/L-cut audio overlaps, SFX hits, end-cards,
and two-pass loudness mastering.

  python3 stage_demo.py spec.json out.mp4 [--preview sheet.jpg]

Needs only Python 3, ffmpeg and ffprobe on PATH. Run check_video.py (and check_demo.py for product demos)
on the output MP4.
"""
import argparse, json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

FFMPEG = shutil.which("ffmpeg")
FFPROBE = shutil.which("ffprobe")
HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
DEFAULT_BG = "#1b2432"
SEGMENT_ENCODE_ARGS = (
    "-c:v", "libx264",
    "-crf", "17",
    "-preset", "medium",
    "-pix_fmt", "yuv420p",
    "-colorspace", "bt709",
    "-color_primaries", "bt709",
    "-color_trc", "bt709",
    "-color_range", "tv",
)


def die(msg):
    sys.stderr.write(f"stage_demo.py: {msg}\n")
    sys.exit(1)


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


def ff_stderr(*args):
    r = subprocess.run(
        [FFMPEG, "-hide_banner", "-nostats", *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    return r.stderr


def probe_media(path):
    r = subprocess.run(
        [
            FFPROBE,
            "-v",
            "error",
            "-show_entries",
            "format=duration:stream=codec_type,width,height",
            "-of",
            "json",
            str(path),
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if r.returncode != 0:
        die(f"{path}: ffprobe failed")
    data = json.loads(r.stdout)
    try:
        dur = float(data["format"]["duration"])
    except (KeyError, TypeError, ValueError):
        die(f"{path}: unreadable duration")
    streams = data.get("streams", [])
    has_audio = any(s.get("codec_type") == "audio" for s in streams)
    has_video = any(s.get("codec_type") == "video" for s in streams)
    return dur, has_video, has_audio


def num(val, name, lo, hi, *, integer=False):
    if isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val):
        die(f"{name} must be a finite number")
    if integer and int(val) != val:
        die(f"{name} must be an integer")
    if val < lo or val > hi:
        die(f"{name} must be between {lo} and {hi}")
    return int(val) if integer else float(val)


def hex_color(val, name):
    if not isinstance(val, str) or not HEX_RE.match(val):
        die(f"{name} must be a #RRGGBB hex color")
    return "0x" + val[1:].lower()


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


def find_font(mono=False):
    if shutil.which("fc-match"):
        q = "monospace:bold" if mono else "sans:bold"
        r = subprocess.run(["fc-match", "-f", "%{file}", q], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode == 0 and os.path.isfile(r.stdout.strip()):
            return r.stdout.strip()
    candidates = (
        ("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", "/usr/share/fonts/TTF/DejaVuSansMono-Bold.ttf",
         "/System/Library/Fonts/Menlo.ttc", "C:/Windows/Fonts/consolab.ttf")
        if mono
        else ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
              "/usr/share/fonts/liberation/LiberationSans-Bold.ttf", "/System/Library/Fonts/Helvetica.ttc",
              "C:/Windows/Fonts/arialbd.ttf")
    )
    for f in candidates:
        if os.path.isfile(f):
            return f
    return None


def esc_ff(path):
    """Escape a path for two-level FFmpeg filtergraph single-quoted option parsing."""
    s = str(path).replace("\\", "/").replace("'", r"'\\\''").replace(":", r"\:")
    return "'" + s + "'"


def drawtext_filter(font, textfile, w, h, text, start, end, y_expr, *, size_override=None, box=True):
    size = size_override or max(20, min(h // 14, int(w * 0.86 / (max(8, len(text)) * 0.56))))
    fade = min(0.25, max(0.05, (end - start) / 4.0))
    box_part = f":box=1:boxcolor=black@0.55:boxborderw={size // 3}" if box else ""
    return (
        f"drawtext=fontfile={esc_ff(font)}:textfile={esc_ff(textfile)}:expansion=none:fontcolor=white:fontsize={size}"
        f":x=(w-text_w)/2:y={y_expr}{box_part}:shadowcolor=black@0.5:shadowx=2:shadowy=2"
        f":enable='between(t,{start:.3f},{end:.3f})'"
        f":alpha='min(1,(t-{start:.3f})/{fade:.3f})*min(1,({end:.3f}-t)/{fade:.3f})'"
    )


def zoom_expr(z, fps, w, h):
    z0 = num(z.get("from", 1.0), "zoom.from", 1.0, 4.0)
    z1 = num(z.get("to", 1.5), "zoom.to", 1.0, 4.0)
    cx = num(z.get("cx", 0.5), "zoom.cx", 0.0, 1.0)
    cy = num(z.get("cy", 0.5), "zoom.cy", 0.0, 1.0)
    s = num(z.get("start", 0.0), "zoom.start", 0.0, 600.0)
    e = num(z.get("end", 1.0), "zoom.end", 0.0, 600.0)
    if e <= s:
        die("zoom.end must be greater than zoom.start")
    span = e - s
    # Smoothstep 3u^2 - 2u^3 over frame index `in` (1-based) so video stays sharp and locked during holds.
    u = f"clip(((in-1)/{fps}-{s:.4f})/{span:.4f},0,1)"
    ease = f"(({u})*({u})*(3-2*({u})))"
    zf = f"({z0:.4f}+({z1 - z0:.4f})*{ease})"
    xf = f"clip(iw*{cx:.4f}-iw/zoom/2,0,iw-iw/zoom)"
    yf = f"clip(ih*{cy:.4f}-ih/zoom/2,0,ih-ih/zoom)"
    return f"zoompan=z='{zf}':x='{xf}':y='{yf}':d=1:s={w}x{h}:fps={fps}"


def render_clip_shot(shot, idx, cursor, base_dir, tmp, w, h, fps, default_bg, font):
    src = resolve_file(base_dir, shot.get("path"), f"shots[{idx}].path")
    dur_full, has_v, has_a = probe_media(src)
    if not has_v:
        die(f"shots[{idx}]: no video stream in {src}")
    t_in = num(shot.get("in", 0.0), f"shots[{idx}].in", 0.0, dur_full)
    t_out = num(shot.get("out", dur_full), f"shots[{idx}].out", 0.0, dur_full + 0.05)
    t_out = min(t_out, dur_full)
    dur = round(t_out - t_in, 4)
    if dur < 0.2:
        die(f"shots[{idx}]: shot duration must be at least 0.2 s")

    stage = shot.get("stage")
    if stage is not None:
        if not isinstance(stage, dict):
            die(f"shots[{idx}].stage must be an object")
        pad = num(stage.get("padding", 0.06), f"shots[{idx}].stage.padding", 0.0, 0.25)
        bg = hex_color(stage.get("bg", default_bg), f"shots[{idx}].stage.bg")
    else:
        pad, bg = 0.0, hex_color(default_bg, "background")

    inner_w = max(64, int(round(w * (1.0 - 2.0 * pad))) & ~1)
    inner_h = max(64, int(round(h * (1.0 - 2.0 * pad))) & ~1)

    chain = [
        f"fps={fps}",
        f"scale={inner_w}:{inner_h}:force_original_aspect_ratio=decrease:flags=lanczos",
        f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color={bg}",
        "setsar=1",
        "setpts=PTS-STARTPTS",
    ]
    if "zoom" in shot and shot["zoom"] is not None:
        if not isinstance(shot["zoom"], dict):
            die(f"shots[{idx}].zoom must be an object")
        chain.append(zoom_expr(shot["zoom"], fps, w, h))

    cap = shot.get("caption")
    if cap is not None:
        if not isinstance(cap, str) or not cap.strip():
            die(f"shots[{idx}].caption must be a non-empty string")
        if font:
            default_cat = min(0.15, max(0.0, dur - 0.2))
            c_at = num(shot.get("caption_at", default_cat), f"shots[{idx}].caption_at", 0.0, dur)
            default_csecs = max(0.2, min(dur, dur - c_at))
            c_secs = num(shot.get("caption_secs", default_csecs), f"shots[{idx}].caption_secs", 0.2, dur)
            tf = Path(tmp) / f"cap_{idx}.txt"
            tf.write_text(cap, encoding="utf-8")
            chain.append(drawtext_filter(font, tf, w, h, cap, c_at, min(dur, c_at + c_secs), "h*0.84"))
        else:
            sys.stderr.write(f"stage_demo.py: warning: no font found; caption skipped on shots[{idx}]\n")

    chain.append("scale=out_color_matrix=bt709:out_range=tv,format=yuv420p")
    out_seg = Path(tmp) / f"seg_{idx:03d}.mkv"
    ff(
        "-ss", f"{t_in:.4f}",
        "-t", f"{dur:.4f}",
        "-i", str(src),
        "-vf", ",".join(chain),
        "-r", str(fps),
        "-t", f"{dur:.4f}",
        *SEGMENT_ENCODE_ARGS,
        "-an",
        str(out_seg),
    )

    audio_info = None
    if has_a and not shot.get("mute", False):
        lead = num(shot.get("audio_lead", 0.0), f"shots[{idx}].audio_lead", 0.0, 2.0)
        trail = num(shot.get("audio_trail", 0.0), f"shots[{idx}].audio_trail", 0.0, 2.0)
        vol_db = num(shot.get("volume_db", 0.0), f"shots[{idx}].volume_db", -40.0, 12.0)
        # Never lead earlier than timeline t=0 or source t=0, preserving exact A/V sync.
        actual_lead = min(lead, t_in, cursor)
        a_in = t_in - actual_lead
        a_out = min(dur_full, t_out + trail)
        a_dur = round(a_out - a_in, 4)
        if a_dur >= 0.05:
            audio_info = {
                "path": src,
                "in": a_in,
                "dur": a_dur,
                "at": max(0.0, cursor - actual_lead),
                "volume_db": vol_db,
            }
    return out_seg, dur, audio_info


def render_triptych_shot(shot, idx, base_dir, tmp, w, h, fps, default_bg):
    clips = shot.get("clips")
    if not isinstance(clips, list) or len(clips) not in (2, 3):
        die(f"shots[{idx}].clips must list 2 or 3 clips")
    dur = num(shot.get("duration", 2.0), f"shots[{idx}].duration", 0.2, 60.0)
    gap = num(shot.get("gap", 12), f"shots[{idx}].gap", 0, 100, integer=True)
    bg = hex_color(shot.get("bg", default_bg), f"shots[{idx}].bg")
    n = len(clips)
    panel_w = ((w - gap * (n + 1)) // n) & ~1
    panel_h = (h - gap * 2) & ~1
    if panel_w < 64 or panel_h < 64:
        die(f"shots[{idx}]: gap too large for {w}x{h}")

    ins = ["-f", "lavfi", "-t", f"{dur:.4f}", "-i", f"color=c={bg}:s={w}x{h}:r={fps}"]
    fc = []
    cur = "0:v"
    x = gap
    for j, item in enumerate(clips):
        if not isinstance(item, dict):
            die(f"shots[{idx}].clips[{j}] must be an object")
        src = resolve_file(base_dir, item.get("path"), f"shots[{idx}].clips[{j}].path")
        full_dur, has_v, _ = probe_media(src)
        if not has_v:
            die(f"shots[{idx}].clips[{j}]: no video stream")
        t_in = num(item.get("in", 0.0), f"shots[{idx}].clips[{j}].in", 0.0, max(0.0, full_dur - 0.1))
        if t_in + dur > full_dur + 0.05:
            die(f"shots[{idx}].clips[{j}]: clip too short for duration {dur}")
        ins += ["-ss", f"{t_in:.4f}", "-t", f"{dur:.4f}", "-i", str(src)]
        fc.append(
            f"[{j + 1}:v]fps={fps},scale={panel_w}:{panel_h}:force_original_aspect_ratio=increase:flags=lanczos,"
            f"crop={panel_w}:{panel_h},setsar=1,setpts=PTS-STARTPTS[p{j}]"
        )
        nxt = f"o{j}"
        fc.append(f"[{cur}][p{j}]overlay={x}:{gap}:shortest=1[{nxt}]")
        cur = nxt
        x += panel_w + gap
    fc.append(f"[{cur}]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[vout]")
    out_seg = Path(tmp) / f"seg_{idx:03d}.mkv"
    ff(
        *ins,
        "-filter_complex", ";".join(fc),
        "-map", "[vout]",
        "-r", str(fps),
        "-t", f"{dur:.4f}",
        *SEGMENT_ENCODE_ARGS,
        "-an",
        str(out_seg),
    )
    return out_seg, dur, None


def render_card_shot(shot, idx, tmp, w, h, fps, default_bg, font, mono_font):
    dur = num(shot.get("duration", 2.0), f"shots[{idx}].duration", 0.5, 30.0)
    bg = hex_color(shot.get("bg", default_bg), f"shots[{idx}].bg")
    title = shot.get("title", "")
    sub = shot.get("subtitle", "")
    if not isinstance(title, str) or not isinstance(sub, str) or (not title.strip() and not sub.strip()):
        die(f"shots[{idx}]: card needs title or subtitle")

    filters = []
    if not font and not mono_font:
        sys.stderr.write(f"stage_demo.py: warning: no font found; card text skipped on shots[{idx}]\n")
    if title.strip() and font:
        tf = Path(tmp) / f"card_t_{idx}.txt"
        tf.write_text(title.strip(), encoding="utf-8")
        y = "(h-text_h)/2-h*0.06" if sub.strip() else "(h-text_h)/2"
        filters.append(
            drawtext_filter(font, tf, w, h, title.strip(), 0.1, dur, y, size_override=max(28, h // 11), box=False)
        )
    if sub.strip() and (mono_font or font):
        sf = Path(tmp) / f"card_s_{idx}.txt"
        sf.write_text(sub.strip(), encoding="utf-8")
        filters.append(
            drawtext_filter(
                mono_font or font,
                sf,
                w,
                h,
                sub.strip(),
                0.2,
                dur,
                "(h-text_h)/2+h*0.08",
                size_override=max(18, min(h // 24, int(w * 0.82 / (max(12, len(sub)) * 0.6)))),
                box=True,
            )
        )
    filters.append("scale=out_color_matrix=bt709:out_range=tv,format=yuv420p")
    out_seg = Path(tmp) / f"seg_{idx:03d}.mkv"
    ff(
        "-f", "lavfi",
        "-t", f"{dur:.4f}",
        "-i", f"color=c={bg}:s={w}x{h}:r={fps}",
        "-vf", ",".join(filters),
        "-r", str(fps),
        "-t", f"{dur:.4f}",
        *SEGMENT_ENCODE_ARGS,
        "-an",
        str(out_seg),
    )
    return out_seg, dur, None


def mix_audio(total_dur, clip_audios, music, sfx_list, base_dir, tmp, lufs, peak):
    ins = []
    fc = []
    labels = []
    idx = 0

    for item in clip_audios:
        start_s = max(0.0, item["at"])
        delay_ms = int(round(start_s * 1000.0))
        d = item["dur"]
        fade_out_st = max(0.0, d - 0.015)
        ins += ["-ss", f"{item['in']:.4f}", "-t", f"{d:.4f}", "-i", str(item["path"])]
        lbl = f"a{idx}"
        # Reset PTS before fade and re-stamp sample timestamps after adelay so sought AAC clips keep exact delay.
        fc.append(
            f"[{idx}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,"
            f"afade=t=in:d=0.015,afade=t=out:st={fade_out_st:.4f}:d=0.015,"
            f"volume={item['volume_db']:.2f}dB,adelay={delay_ms}|{delay_ms},asetpts=N/SR/TB[{lbl}]"
        )
        labels.append(lbl)
        idx += 1

    if music is not None:
        if not isinstance(music, dict):
            die("music must be an object")
        mpath = resolve_file(base_dir, music.get("path"), "music.path")
        _, _, m_has_a = probe_media(mpath)
        if not m_has_a:
            die(f"music.path has no audio stream: {mpath}")
        mvol = num(music.get("volume_db", -16.0), "music.volume_db", -40.0, 6.0)
        fin = num(music.get("fade_in", min(0.5, total_dur)), "music.fade_in", 0.0, total_dur)
        fout = num(music.get("fade_out", min(1.2, total_dur)), "music.fade_out", 0.0, total_dur)
        fo_st = max(0.0, total_dur - fout)
        ins += ["-stream_loop", "-1", "-i", str(mpath)]
        lbl = f"a{idx}"
        fc.append(
            f"[{idx}:a]atrim=0:{total_dur:.4f},asetpts=PTS-STARTPTS,"
            f"aformat=sample_rates=48000:channel_layouts=stereo,"
            f"afade=t=in:d={fin:.3f},afade=t=out:st={fo_st:.4f}:d={fout:.3f},"
            f"volume={mvol:.2f}dB[{lbl}]"
        )
        labels.append(lbl)
        idx += 1

    for j, sfx in enumerate(sfx_list):
        if not isinstance(sfx, dict):
            die(f"sfx[{j}] must be an object")
        spath = resolve_file(base_dir, sfx.get("path"), f"sfx[{j}].path")
        _, _, s_has_a = probe_media(spath)
        if not s_has_a:
            die(f"sfx[{j}].path has no audio stream: {spath}")
        at = num(sfx.get("at", 0.0), f"sfx[{j}].at", 0.0, total_dur)
        svol = num(sfx.get("volume_db", -6.0), f"sfx[{j}].volume_db", -40.0, 6.0)
        delay_ms = int(round(at * 1000.0))
        ins += ["-i", str(spath)]
        lbl = f"a{idx}"
        fc.append(
            f"[{idx}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,"
            f"volume={svol:.2f}dB,adelay={delay_ms}|{delay_ms},asetpts=N/SR/TB[{lbl}]"
        )
        labels.append(lbl)
        idx += 1

    master_wav = Path(tmp) / "master.wav"
    if not labels:
        ff("-f", "lavfi", "-t", f"{total_dur:.4f}", "-i", "anullsrc=r=48000:cl=stereo", "-c:a", "pcm_s16le", str(master_wav))
        return master_wav

    raw_wav = Path(tmp) / "raw_mix.wav"
    if len(labels) == 1:
        fc.append(f"[{labels[0]}]apad=whole_dur={total_dur:.4f},atrim=0:{total_dur:.4f}[amixout]")
    else:
        joined = "".join(f"[{l}]" for l in labels)
        fc.append(f"{joined}amix=inputs={len(labels)}:normalize=0:dropout_transition=0,apad=whole_dur={total_dur:.4f},atrim=0:{total_dur:.4f}[amixout]")
    ff(*ins, "-filter_complex", ";".join(fc), "-map", "[amixout]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_f32le", str(raw_wav))

    base_ln = f"loudnorm=I={lufs}:TP={peak}:LRA=11"
    log = ff_stderr("-i", str(raw_wav), "-af", base_ln + ":print_format=json", "-f", "null", "-")
    start_b, end_b = log.rfind("{"), log.rfind("}")
    if start_b != -1 and end_b > start_b:
        try:
            m = json.loads(log[start_b : end_b + 1])
        except json.JSONDecodeError:
            m = {}
        keys = ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")
        if all(k in m for k in keys) and m["input_i"] not in (None, "-inf"):
            ff(
                "-i", str(raw_wav),
                "-af",
                f"{base_ln}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
                f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true",
                "-ar", "48000",
                "-c:a", "pcm_s16le",
                str(master_wav),
            )
            return master_wav
    ff("-i", str(raw_wav), "-ar", "48000", "-c:a", "pcm_s16le", str(master_wav))
    return master_wav


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("spec")
    ap.add_argument("output")
    ap.add_argument("--preview", default=None)
    a = ap.parse_args()

    spec_path = Path(a.spec).resolve()
    if not spec_path.is_file():
        die(f"spec file not found: {spec_path}")
    try:
        spec = json.loads(spec_path.read_text(encoding="utf-8"))
    except Exception as exc:
        die(f"invalid JSON spec: {exc}")
    if not isinstance(spec, dict):
        die("spec root must be a JSON object")

    size_str = str(spec.get("size", "1920x1080"))
    m = re.match(r"^(\d+)x(\d+)$", size_str, re.I)
    if not m:
        die("size must be WxH, for example 1920x1080")
    w, h = int(m.group(1)), int(m.group(2))
    if w < 64 or h < 64 or w > 4096 or h > 4096 or (w % 2) or (h % 2):
        die("size dimensions must be even integers between 64 and 4096")
    fps = num(spec.get("fps", 30), "fps", 1, 120, integer=True)
    default_bg = spec.get("background", DEFAULT_BG)
    hex_color(default_bg, "background")
    lufs = num(spec.get("lufs", -14.0), "lufs", -30.0, -5.0)
    peak = num(spec.get("peak", -1.5), "peak", -6.0, 0.0)

    shots = spec.get("shots")
    if not isinstance(shots, list) or not shots:
        die("shots must be a non-empty list")
    sfx_list = spec.get("sfx", [])
    if not isinstance(sfx_list, list):
        die("sfx must be a list")

    base_dir = spec_path.parent
    # Validate referenced media paths before checking ffmpeg so missing-file errors are reported everywhere.
    for idx, shot in enumerate(shots):
        if not isinstance(shot, dict):
            die(f"shots[{idx}] must be an object")
        kind = shot.get("kind", "clip")
        if kind == "clip":
            resolve_file(base_dir, shot.get("path"), f"shots[{idx}].path")
        elif kind == "triptych":
            clips = shot.get("clips")
            if not isinstance(clips, list) or len(clips) not in (2, 3):
                die(f"shots[{idx}].clips must list 2 or 3 clips")
            for j, item in enumerate(clips):
                if not isinstance(item, dict):
                    die(f"shots[{idx}].clips[{j}] must be an object")
                resolve_file(base_dir, item.get("path"), f"shots[{idx}].clips[{j}].path")
        elif kind != "card":
            die(f"shots[{idx}].kind must be clip, triptych, or card")

    if not (FFMPEG and FFPROBE):
        die("ffmpeg and ffprobe must be on PATH")

    font = find_font(mono=False)
    mono_font = find_font(mono=True)
    tmp = tempfile.mkdtemp(prefix="stage-demo-")
    try:
        segments = []
        clip_audios = []
        cursor = 0.0
        for idx, shot in enumerate(shots):
            kind = shot.get("kind", "clip")
            if kind == "clip":
                seg, dur, ainfo = render_clip_shot(shot, idx, cursor, base_dir, tmp, w, h, fps, default_bg, font)
            elif kind == "triptych":
                seg, dur, ainfo = render_triptych_shot(shot, idx, base_dir, tmp, w, h, fps, default_bg)
            else:
                seg, dur, ainfo = render_card_shot(shot, idx, tmp, w, h, fps, default_bg, font, mono_font)
            if ainfo is not None:
                clip_audios.append(ainfo)
            segments.append(seg)
            cursor += dur

        total_dur = round(cursor, 4)
        concat_list = Path(tmp) / "concat.txt"
        concat_list.write_text(
            "".join(f"file '{str(p).replace(chr(39), chr(39) + chr(92) + chr(39) + chr(39))}'\n" for p in segments),
            encoding="utf-8",
        )
        video_only = Path(tmp) / "video.mkv"
        ff("-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(video_only))

        master_wav = mix_audio(total_dur, clip_audios, spec.get("music"), sfx_list, base_dir, tmp, lufs, peak)

        out_path = Path(a.output).resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        ff(
            "-i", str(video_only),
            "-i", str(master_wav),
            "-map", "0:v:0",
            "-map", "1:a:0",
            "-c:v", "copy",
            "-c:a", "aac",
            "-b:a", "192k",
            "-ar", "48000",
            "-t", f"{total_dur:.4f}",
            "-movflags", "+faststart",
            str(out_path),
        )

        if a.preview:
            prev_path = Path(a.preview).resolve()
            prev_path.parent.mkdir(parents=True, exist_ok=True)
            total_frames = max(1, int(round(total_dur * fps)))
            step = max(1, total_frames // 8)
            ff(
                "-i", str(out_path),
                "-vf", f"select='not(mod(n\\,{step}))',scale=480:-2,tile=4x2",
                "-frames:v", "1",
                "-q:v", "2",
                str(prev_path),
            )
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print(
        json.dumps(
            {
                "ok": True,
                "output": str(out_path),
                "width": w,
                "height": h,
                "fps": fps,
                "shots": len(shots),
                "seconds": round(total_dur, 3),
                "preview": str(Path(a.preview).resolve()) if a.preview else None,
            }
        )
    )


if __name__ == "__main__":
    main()
