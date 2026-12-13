#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Assemble beat-locked clip-to-message montages from video clips and/or still artwork:
cinematic color grades, smooth Ken Burns push-in, slow-motion speed ramps, optional fixed foreground
icon/subject compositing over cycling backgrounds, synchronized message typography, local voiceover
with auto-ducked music bed, 1-frame-offset SFX hits, and two-pass loudness mastering.

  python3 montage.py spec.json out.mp4 [--preview sheet.jpg]

Needs only Python 3, ffmpeg and ffprobe on PATH. Run check_video.py on the output MP4.
"""
import argparse, json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

FFMPEG = shutil.which("ffmpeg")
FFPROBE = shutil.which("ffprobe")
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}

GRADES = {
    "natural": "",
    "cinema": "eq=contrast=1.08:saturation=0.88:brightness=-0.02,colortemperature=temperature=6100,vignette=PI/6",
    "moody_doc": "eq=contrast=1.12:saturation=0.72:brightness=-0.04,curves=all='0/0.03 0.5/0.47 1/0.95',vignette=PI/5",
    "warm_gold": "eq=contrast=1.06:saturation=0.92:brightness=-0.01,colortemperature=temperature=5200,vignette=PI/6",
    "high_contrast_bw": "hue=s=0,eq=contrast=1.22:brightness=-0.03,vignette=PI/5",
}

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
    sys.stderr.write(f"montage.py: {msg}\n")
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
            "-v", "error",
            "-show_entries", "format=duration:stream=codec_type",
            "-of", "json",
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
    streams = data.get("streams", [])
    has_video = any(s.get("codec_type") == "video" for s in streams)
    has_audio = any(s.get("codec_type") == "audio" for s in streams)
    dur_raw = data.get("format", {}).get("duration")
    try:
        dur = float(dur_raw) if dur_raw is not None else 0.0
    except (TypeError, ValueError):
        dur = 0.0
    return dur, has_video, has_audio


def num(val, name, lo, hi, *, integer=False):
    if isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val):
        die(f"{name} must be a finite number")
    if integer and int(val) != val:
        die(f"{name} must be an integer")
    if val < lo or val > hi:
        die(f"{name} must be between {lo} and {hi}")
    return int(val) if integer else float(val)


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


def find_font():
    if shutil.which("fc-match"):
        r = subprocess.run(["fc-match", "-f", "%{file}", "sans:bold"], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode == 0 and os.path.isfile(r.stdout.strip()):
            return r.stdout.strip()
    for f in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/liberation/LiberationSans-Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "C:/Windows/Fonts/arialbd.ttf",
    ):
        if os.path.isfile(f):
            return f
    return None


def esc_ff(path):
    s = str(path).replace("\\", "/").replace("'", r"'\\\''").replace(":", r"\:")
    return "'" + s + "'"


def drawtext_phrase(font, textfile, w, h, text, dur, pos):
    size = max(24, min(h // 11, int(w * 0.84 / (max(7, len(text)) * 0.58))))
    y_expr = "(h-text_h)/2" if pos == "center" else "h*0.80"
    fade = min(0.18, max(0.04, dur / 5.0))
    return (
        f"drawtext=fontfile={esc_ff(font)}:textfile={esc_ff(textfile)}:expansion=none:fontcolor=white:fontsize={size}"
        f":x=(w-text_w)/2:y={y_expr}:box=1:boxcolor=black@0.58:boxborderw={size // 3}"
        f":shadowcolor=black@0.65:shadowx=2:shadowy=2"
        f":alpha='min(1,t/{fade:.3f})*min(1,({dur:.3f}-t)/{fade:.3f})'"
    )


def render_beat(beat, idx, base_dir, tmp, w, h, fps, default_grade, caption_pos, fg_spec, font):
    src = resolve_file(base_dir, beat.get("path"), f"beats[{idx}].path")
    dur = num(beat.get("duration", 1.5), f"beats[{idx}].duration", 0.25, 30.0)
    grade_name = beat.get("grade", default_grade)
    if grade_name not in GRADES:
        die(f"beats[{idx}].grade must be one of {', '.join(sorted(GRADES))}")
    push = num(beat.get("push", 1.06), f"beats[{idx}].push", 1.0, 1.4)
    speed = num(beat.get("speed", 1.0), f"beats[{idx}].speed", 0.4, 3.0)
    is_image = src.suffix.lower() in IMAGE_EXTS

    frames_n = max(1, int(round(dur * fps)))
    u = f"clip((in-1)/{max(1, frames_n - 1)},0,1)"
    ease = f"(({u})*({u})*(3-2*({u})))"
    zp = (
        f"zoompan=z='1+({push - 1.0:.4f})*{ease}'"
        f":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={w}x{h}:fps={fps}"
    )

    ins = []
    if is_image:
        ins += ["-loop", "1", "-t", f"{dur:.4f}", "-i", str(src)]
        base_chain = [
            f"fps={fps}",
            f"scale={w * 2}:{h * 2}:force_original_aspect_ratio=increase:flags=lanczos",
            f"crop={w * 2}:{h * 2}",
            "setsar=1",
            zp,
        ]
    else:
        src_dur, has_v, _ = probe_media(src)
        if not has_v:
            die(f"beats[{idx}]: no video stream in {src}")
        need_src = dur * speed
        t_in = num(beat.get("in", 0.0), f"beats[{idx}].in", 0.0, max(0.0, src_dur - 0.1))
        if t_in + need_src > src_dur + 0.05:
            die(f"beats[{idx}]: clip too short for duration {dur} at speed {speed}")
        ins += ["-ss", f"{t_in:.4f}", "-t", f"{need_src:.4f}", "-i", str(src)]
        base_chain = [
            f"setpts=(PTS-STARTPTS)/{speed:.4f}",
            f"fps={fps}",
            f"scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos",
            f"crop={w}:{h}",
            "setsar=1",
        ]
        if push > 1.001:
            base_chain.append(zp)

    if GRADES[grade_name]:
        base_chain.append(GRADES[grade_name])

    flash_raw = beat.get("flash", False)
    if isinstance(flash_raw, bool):
        if flash_raw:
            flash_d = min(0.14, dur * 0.45)
            base_chain.append(f"fade=t=in:st=0:d={flash_d:.3f}:color=white")
    elif flash_raw is not None:
        flash_d = min(num(flash_raw, f"beats[{idx}].flash", 0.04, 0.4), dur * 0.45)
        base_chain.append(f"fade=t=in:st=0:d={flash_d:.3f}:color=white")

    fc = [f"[0:v]{','.join(base_chain)}[bg]"]
    cur = "bg"

    if fg_spec is not None:
        fg_path = fg_spec["path"]
        fg_h = max(32, int(round(h * fg_spec["scale"])) & ~1)
        fg_y = int(round(h * fg_spec["y"] - fg_h / 2))
        ins += ["-i", str(fg_path)]
        fc.append(f"[1:v]scale=-2:{fg_h}:flags=lanczos[fg]")
        fc.append(f"[{cur}][fg]overlay=(W-w)/2:{fg_y}:eof_action=repeat[withfg]")
        cur = "withfg"

    phrase = beat.get("phrase")
    post = []
    if phrase is not None:
        if not isinstance(phrase, str):
            die(f"beats[{idx}].phrase must be a string")
        if phrase.strip():
            if font:
                tf = Path(tmp) / f"ph_{idx}.txt"
                tf.write_text(phrase.strip(), encoding="utf-8")
                pos = beat.get("caption_position", caption_pos)
                if pos not in ("lower", "center"):
                    die(f"beats[{idx}].caption_position must be 'lower' or 'center'")
                post.append(drawtext_phrase(font, tf, w, h, phrase.strip(), dur, pos))
            else:
                sys.stderr.write(f"montage.py: warning: no font found; phrase skipped on beats[{idx}]\n")

    post.append("scale=out_color_matrix=bt709:out_range=tv,format=yuv420p")
    fc.append(f"[{cur}]{','.join(post)}[vout]")

    out_seg = Path(tmp) / f"beat_{idx:03d}.mkv"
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
    return out_seg, dur


def mix_audio(total_dur, voice, music, sfx_events, base_dir, tmp, lufs, peak):
    ins = []
    fc = []
    mix_labels = []
    idx = 0

    voice_idx = None
    if voice is not None:
        if not isinstance(voice, dict):
            die("voice must be an object")
        vpath = resolve_file(base_dir, voice.get("path"), "voice.path")
        _, _, has_a = probe_media(vpath)
        if not has_a:
            die(f"voice.path has no audio stream: {vpath}")
        vstart = num(voice.get("start", 0.0), "voice.start", 0.0, total_dur)
        vdb = num(voice.get("volume_db", 0.0), "voice.volume_db", -24.0, 12.0)
        delay_ms = int(round(vstart * 1000.0))
        ins += ["-i", str(vpath)]
        voice_idx = idx
        idx += 1
        if music is not None:
            fc.append(
                f"[{voice_idx}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,"
                f"volume={vdb:.2f}dB,adelay={delay_ms}|{delay_ms},asetpts=N/SR/TB,apad=whole_dur={total_dur:.4f},atrim=0:{total_dur:.4f},"
                f"asplit=2[v_mix][v_sc]"
            )
            mix_labels.append("v_mix")
        else:
            fc.append(
                f"[{voice_idx}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,"
                f"volume={vdb:.2f}dB,adelay={delay_ms}|{delay_ms},asetpts=N/SR/TB[v_mix]"
            )
            mix_labels.append("v_mix")

    if music is not None:
        if not isinstance(music, dict):
            die("music must be an object")
        mpath = resolve_file(base_dir, music.get("path"), "music.path")
        _, _, has_a = probe_media(mpath)
        if not has_a:
            die(f"music.path has no audio stream: {mpath}")
        mdb = num(music.get("volume_db", -12.0), "music.volume_db", -40.0, 6.0)
        fin = num(music.get("fade_in", min(0.3, total_dur)), "music.fade_in", 0.0, total_dur)
        fout = num(music.get("fade_out", min(1.0, total_dur)), "music.fade_out", 0.0, total_dur)
        fo_st = max(0.0, total_dur - fout)
        ins += ["-stream_loop", "-1", "-i", str(mpath)]
        midx = idx
        idx += 1
        fc.append(
            f"[{midx}:a]atrim=0:{total_dur:.4f},asetpts=PTS-STARTPTS,"
            f"aformat=sample_rates=48000:channel_layouts=stereo,"
            f"afade=t=in:d={fin:.3f},afade=t=out:st={fo_st:.4f}:d={fout:.3f},"
            f"volume={mdb:.2f}dB[m_raw]"
        )
        if voice_idx is not None:
            fc.append("[m_raw][v_sc]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=250[m_mix]")
            mix_labels.append("m_mix")
        else:
            mix_labels.append("m_raw")

    for j, ev in enumerate(sfx_events):
        spath = ev["path"]
        _, _, has_a = probe_media(spath)
        if not has_a:
            die(f"sfx[{j}] has no audio stream: {spath}")
        delay_ms = int(round(ev["at"] * 1000.0))
        ins += ["-i", str(spath)]
        lbl = f"s{j}"
        fc.append(
            f"[{idx}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,"
            f"volume={ev['volume_db']:.2f}dB,adelay={delay_ms}|{delay_ms},asetpts=N/SR/TB[{lbl}]"
        )
        mix_labels.append(lbl)
        idx += 1

    master_wav = Path(tmp) / "master.wav"
    if not mix_labels:
        ff("-f", "lavfi", "-t", f"{total_dur:.4f}", "-i", "anullsrc=r=48000:cl=stereo", "-c:a", "pcm_s16le", str(master_wav))
        return master_wav

    raw_wav = Path(tmp) / "raw_mix.wav"
    if len(mix_labels) == 1:
        fc.append(f"[{mix_labels[0]}]apad=whole_dur={total_dur:.4f},atrim=0:{total_dur:.4f}[amixout]")
    else:
        joined = "".join(f"[{l}]" for l in mix_labels)
        fc.append(
            f"{joined}amix=inputs={len(mix_labels)}:normalize=0:dropout_transition=0,"
            f"apad=whole_dur={total_dur:.4f},atrim=0:{total_dur:.4f}[amixout]"
        )
    ff(*ins, "-filter_complex", ";".join(fc), "-map", "[amixout]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_f32le", str(raw_wav))

    base_ln = f"loudnorm=I={lufs}:TP={peak}:LRA=11"
    log = ff_stderr("-i", str(raw_wav), "-af", base_ln + ":print_format=json", "-f", "null", "-")
    sb, eb = log.rfind("{"), log.rfind("}")
    if sb != -1 and eb > sb:
        try:
            m = json.loads(log[sb : eb + 1])
        except json.JSONDecodeError:
            m = {}
        keys = ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")
        vals = {}
        ok_ln = True
        for k in keys:
            try:
                v = float(m[k])
                if not math.isfinite(v):
                    ok_ln = False
                    break
                vals[k] = v
            except (KeyError, TypeError, ValueError):
                ok_ln = False
                break
        if ok_ln:
            ff(
                "-i", str(raw_wav),
                "-af",
                f"{base_ln}:measured_I={vals['input_i']}:measured_TP={vals['input_tp']}:measured_LRA={vals['input_lra']}"
                f":measured_thresh={vals['input_thresh']}:offset={vals['target_offset']}:linear=true",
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

    size_str = str(spec.get("size", "1080x1920"))
    m = re.match(r"^(\d+)x(\d+)$", size_str, re.I)
    if not m:
        die("size must be WxH, for example 1080x1920 or 1920x1080")
    w, h = int(m.group(1)), int(m.group(2))
    if w < 64 or h < 64 or w > 4096 or h > 4096 or (w % 2) or (h % 2):
        die("size dimensions must be even integers between 64 and 4096")
    fps = num(spec.get("fps", 30), "fps", 1, 120, integer=True)
    default_grade = spec.get("grade", "cinema")
    if default_grade not in GRADES:
        die(f"grade must be one of {', '.join(sorted(GRADES))}")
    caption_pos = spec.get("caption_position", "lower")
    if caption_pos not in ("lower", "center"):
        die("caption_position must be 'lower' or 'center'")
    lufs = num(spec.get("lufs", -14.0), "lufs", -30.0, -5.0)
    peak = num(spec.get("peak", -1.5), "peak", -6.0, 0.0)

    beats = spec.get("beats")
    if not isinstance(beats, list) or not beats:
        die("beats must be a non-empty list")

    base_dir = spec_path.parent
    fg_spec = None
    if spec.get("foreground") is not None:
        fg = spec["foreground"]
        if not isinstance(fg, dict):
            die("foreground must be an object")
        fg_spec = {
            "path": resolve_file(base_dir, fg.get("path"), "foreground.path"),
            "scale": num(fg.get("scale", 0.45), "foreground.scale", 0.1, 0.9),
            "y": num(fg.get("y", 0.44), "foreground.y", 0.1, 0.9),
        }

    # Validate beat and audio media paths before checking ffmpeg so missing files fail clearly on every OS.
    for idx, beat in enumerate(beats):
        if not isinstance(beat, dict):
            die(f"beats[{idx}] must be an object")
        resolve_file(base_dir, beat.get("path"), f"beats[{idx}].path")
        flash_raw = beat.get("flash")
        if flash_raw is not None and not isinstance(flash_raw, bool):
            num(flash_raw, f"beats[{idx}].flash", 0.04, 0.4)
        if beat.get("sfx") is not None:
            resolve_file(base_dir, beat.get("sfx"), f"beats[{idx}].sfx")
    if spec.get("voice") is not None:
        if not isinstance(spec["voice"], dict):
            die("voice must be an object")
        resolve_file(base_dir, spec["voice"].get("path"), "voice.path")
    if spec.get("music") is not None:
        if not isinstance(spec["music"], dict):
            die("music must be an object")
        resolve_file(base_dir, spec["music"].get("path"), "music.path")

    if not (FFMPEG and FFPROBE):
        die("ffmpeg and ffprobe must be on PATH")

    font = find_font()
    tmp = tempfile.mkdtemp(prefix="montage-")
    try:
        segments = []
        sfx_events = []
        cursor = 0.0
        for idx, beat in enumerate(beats):
            seg, dur = render_beat(beat, idx, base_dir, tmp, w, h, fps, default_grade, caption_pos, fg_spec, font)
            if beat.get("sfx") is not None:
                # Place cut-impact SFX 1 frame after the visual cut so audio hits lock tightly to picture.
                sfx_events.append(
                    {
                        "path": resolve_file(base_dir, beat["sfx"], f"beats[{idx}].sfx"),
                        "at": cursor + (1.0 / fps),
                        "volume_db": num(beat.get("sfx_db", -6.0), f"beats[{idx}].sfx_db", -40.0, 6.0),
                    }
                )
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

        master_wav = mix_audio(total_dur, spec.get("voice"), spec.get("music"), sfx_events, base_dir, tmp, lufs, peak)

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
                "-vf", f"select='not(mod(n\\,{step}))',scale=420:-2,tile=4x2",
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
                "beats": len(beats),
                "seconds": round(total_dur, 3),
                "preview": str(Path(a.preview).resolve()) if a.preview else None,
            }
        )
    )


if __name__ == "__main__":
    main()
