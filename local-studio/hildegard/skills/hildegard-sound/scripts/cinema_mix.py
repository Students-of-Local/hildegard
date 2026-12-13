#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Build a 4-layer cinema audio soundtrack (studio-EQ voice, continuous room tone,
sidechain-ducked lush ambient score or music file, and cue-locked risers/sub-hits/
whooshes/ticks/shimmers), two-pass mastered to -14 LUFS / -1.5 dBTP, and optionally
muxed directly onto a rendered MP4.

  python3 cinema_mix.py spec.json out.wav
  python3 cinema_mix.py spec.json out.mp4 --video silent.mp4

Needs Python 3, numpy, and ffmpeg/ffprobe on PATH.
"""
import argparse
import json
import math
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

try:
    import numpy as np
except ImportError:
    sys.stderr.write("cinema_mix.py: numpy is required (pip install numpy)\n")
    sys.exit(1)

SR = 48000
FFMPEG = shutil.which("ffmpeg")
FFPROBE = shutil.which("ffprobe")
MOODS = {"obsidian_pulse", "warm_documentary", "ethereal_abyss", "kinetic_tension"}
CUE_KINDS = {"sub_hit", "riser", "whoosh", "tick", "shimmer"}


def die(msg):
    sys.stderr.write(f"cinema_mix.py: {msg}\n")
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


def probe_duration(path):
    r = subprocess.run(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if r.returncode != 0:
        die(f"ffprobe failed on {path}")
    data = json.loads(r.stdout)
    try:
        dur = float(data["format"]["duration"])
    except (KeyError, TypeError, ValueError):
        die(f"could not read duration of {path}")
    if not math.isfinite(dur) or dur <= 0:
        die(f"invalid duration for {path}")
    return dur


def num(val, name, lo, hi):
    if isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val):
        die(f"{name} must be a finite number")
    if val < lo or val > hi:
        die(f"{name} must be between {lo} and {hi}")
    return float(val)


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


def write_stereo_wav(path, stereo):
    clipped = np.clip(stereo, -0.99, 0.99)
    pcm = (clipped * 32767.0).astype(np.int16)
    interleaved = np.empty(pcm.shape[0] * 2, dtype=np.int16)
    interleaved[0::2] = pcm[:, 0]
    interleaved[1::2] = pcm[:, 1]
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(interleaved.tobytes())


def one_pole_lp(x, cutoff_hz):
    n = len(x)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    H = 1.0 / np.sqrt(1.0 + (freqs / max(20.0, cutoff_hz)) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * H, n=n)


def synth_room_tone(total_dur, seed=101):
    n = max(1, int(round(total_dur * SR)))
    rng = np.random.default_rng(seed)
    L = one_pole_lp(rng.standard_normal(n), 280.0)
    R = one_pole_lp(rng.standard_normal(n), 280.0)
    peak = max(1e-6, float(np.max(np.abs(L))), float(np.max(np.abs(R))))
    # Subtle -38 dB continuous warm acoustic room floor
    gain = 10.0 ** (-38.0 / 20.0) / peak
    out = np.stack([L * gain, R * gain], axis=1)
    fade = min(n // 4, int(0.05 * SR))
    if fade > 0:
        ramp = np.linspace(0.0, 1.0, fade)
        out[:fade] *= ramp[:, None]
        out[-fade:] *= ramp[::-1, None]
    return out


def synth_bed(total_dur, mood, volume_db, fade_in, fade_out):
    n = max(1, int(round(total_dur * SR)))
    t = np.arange(n, dtype=np.float64) / SR

    # Lush harmonic chord voicings (sub + root + fifth + ninth/third)
    presets = {
        "obsidian_pulse": (55.0, [55.0, 110.0, 164.81, 220.0, 246.94], 750.0, 1.6),
        "warm_documentary": (65.41, [65.41, 130.81, 196.0, 246.94, 293.66], 920.0, 0.35),
        "ethereal_abyss": (49.0, [49.0, 98.0, 146.83, 220.0, 293.66, 369.99], 1100.0, 0.2),
        "kinetic_tension": (58.27, [58.27, 116.54, 174.61, 233.08, 277.18], 820.0, 2.5),
    }
    sub_f, chord, cutoff, pulse_hz = presets[mood]

    L = np.zeros(n, dtype=np.float64)
    R = np.zeros(n, dtype=np.float64)
    for k, f in enumerate(chord):
        detune = 0.0032 * (1 + k * 0.15)
        w = 1.0 / (1.0 + k * 0.45)
        ph_l = 2.0 * math.pi * f * (1.0 - detune) * t + k * 0.7
        ph_r = 2.0 * math.pi * f * (1.0 + detune) * t + k * 1.9
        # Warm soft-saturated saw-sine blend (rich harmonics without harsh buzz)
        vl = np.tanh(1.4 * np.sin(ph_l) + 0.32 * np.sin(2.0 * ph_l))
        vr = np.tanh(1.4 * np.sin(ph_r) + 0.32 * np.sin(2.0 * ph_r))
        L += vl * w
        R += vr * w

    # Gentle stereo lowpass filter + slow harmonic breathing
    L = one_pole_lp(L, cutoff)
    R = one_pole_lp(R, cutoff)
    breath = 0.78 + 0.22 * np.sin(2.0 * math.pi * (pulse_hz * 0.5) * t - math.pi / 2)
    # Warm sub foundation
    sub = 0.42 * np.sin(2.0 * math.pi * sub_f * t) * (0.75 + 0.25 * np.sin(2.0 * math.pi * pulse_hz * t))
    L = L * breath + sub
    R = R * breath + sub

    peak = max(1e-6, float(np.max(np.abs(L))), float(np.max(np.abs(R))))
    gain = (10.0 ** (volume_db / 20.0)) / peak
    out = np.stack([L * gain, R * gain], axis=1)

    fi = min(n // 2, int(round(fade_in * SR)))
    fo = min(n // 2, int(round(fade_out * SR)))
    if fi > 0:
        out[:fi] *= np.linspace(0.0, 1.0, fi)[:, None]
    if fo > 0:
        out[-fo:] *= np.linspace(1.0, 0.0, fo)[:, None]
    return out


def synth_cue(kind, seed):
    rng = np.random.default_rng(seed)
    if kind == "sub_hit":
        dur = 0.95
        n = int(round(dur * SR))
        t = np.arange(n, dtype=np.float64) / SR
        # Exponential pitch drop 115 Hz -> 32 Hz + crisp transient click + warm saturation
        f_inst = 32.0 + 83.0 * np.exp(-t / 0.09)
        phase = 2.0 * math.pi * np.cumsum(f_inst) / SR
        env = (1.0 - np.exp(-t / 0.004)) * np.exp(-t / 0.28)
        body = np.tanh(1.8 * np.sin(phase)) * env
        punch = one_pole_lp(rng.standard_normal(n), 420.0) * np.exp(-t / 0.025) * 0.45
        sig = body + punch
        return np.stack([sig, sig], axis=1), 0.0

    if kind == "riser":
        dur = 0.85
        n = int(round(dur * SR))
        t = np.arange(n, dtype=np.float64) / SR
        u = t / dur
        noise = rng.standard_normal(n)
        air = (one_pole_lp(noise, 2600.0) - one_pole_lp(noise, 280.0)) * (u ** 2.2)
        f_rise = 180.0 + 520.0 * (u ** 2.0)
        shimmer = np.sin(2.0 * math.pi * np.cumsum(f_rise) / SR) * 0.28 * (u ** 1.8)
        sig = (air * 0.55 + shimmer) * np.minimum(1.0, (dur - t) / 0.015)
        pan_l = np.sqrt(0.5 + 0.35 * np.sin(u * math.pi))
        pan_r = np.sqrt(0.5 - 0.35 * np.sin(u * math.pi))
        # Ends right at cue time `at`
        return np.stack([sig * pan_l, sig * pan_r], axis=1), -dur

    if kind == "whoosh":
        dur = 0.36
        n = int(round(dur * SR))
        t = np.arange(n, dtype=np.float64) / SR
        u = t / dur
        noise = rng.standard_normal(n)
        sw = (one_pole_lp(noise, 1800.0) - one_pole_lp(noise, 160.0)) * (np.sin(u * math.pi) ** 1.8)
        L = sw * (1.0 - 0.35 * u)
        R = sw * (0.65 + 0.35 * u)
        return np.stack([L, R], axis=1), -dur * 0.45

    if kind == "tick":
        dur = 0.045
        n = int(round(dur * SR))
        t = np.arange(n, dtype=np.float64) / SR
        sig = (0.7 * np.sin(2.0 * math.pi * 1850.0 * t) + 0.5 * np.sin(2.0 * math.pi * 680.0 * t)) * np.exp(-t / 0.008)
        return np.stack([sig, sig], axis=1), 0.0

    # shimmer
    dur = 1.25
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.06)) * np.exp(-t / 0.45)
    L = (
        0.5 * np.sin(2.0 * math.pi * 523.25 * t)
        + 0.35 * np.sin(2.0 * math.pi * 783.99 * t)
        + 0.25 * np.sin(2.0 * math.pi * 1174.66 * t)
    ) * env
    R = (
        0.5 * np.sin(2.0 * math.pi * 525.1 * t)
        + 0.35 * np.sin(2.0 * math.pi * 781.8 * t)
        + 0.25 * np.sin(2.0 * math.pi * 1178.0 * t)
    ) * env
    return np.stack([L, R], axis=1), 0.0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("spec", help="JSON mix spec")
    ap.add_argument("output", help="Output .wav or .mp4 path")
    ap.add_argument("--video", default=None, help="Optional input video to mux audio onto")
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

    base_dir = spec_path.parent
    out_path = Path(a.output).resolve()
    video_path = None
    if a.video is not None:
        video_path = Path(a.video).resolve()
        if not video_path.is_file():
            die(f"video file not found: {video_path}")
        if video_path == out_path:
            die("--video and output path must not be the same file")

    lufs = num(spec.get("lufs", -14.0), "lufs", -30.0, -5.0)
    peak = num(spec.get("peak", -1.5), "peak", -6.0, 0.0)
    room_tone = bool(spec.get("room_tone", True))

    voice_spec = spec.get("voice")
    voice_path = None
    if voice_spec is not None:
        if not isinstance(voice_spec, dict):
            die("voice must be an object")
        voice_path = resolve_file(base_dir, voice_spec.get("path"), "voice.path")

    music_spec = spec.get("music")
    music_path = None
    if music_spec is not None:
        if not isinstance(music_spec, dict):
            die("music must be an object")
        music_path = resolve_file(base_dir, music_spec.get("path"), "music.path")

    bed_spec = spec.get("bed")
    if bed_spec is not None:
        if not isinstance(bed_spec, dict):
            die("bed must be an object")
        mood = str(bed_spec.get("mood", "warm_documentary"))
        if mood not in MOODS:
            die(f"bed.mood must be one of {', '.join(sorted(MOODS))}")
        bed_db = num(bed_spec.get("volume_db", -16.0), "bed.volume_db", -36.0, 0.0)
    else:
        mood = None
        bed_db = -16.0

    cues_raw = spec.get("cues", [])
    if not isinstance(cues_raw, list) or len(cues_raw) > 120:
        die("cues must be a list of at most 120 events")
    cues = []
    for i, c in enumerate(cues_raw):
        if not isinstance(c, dict):
            die(f"cues[{i}] must be an object")
        kind = str(c.get("kind", "sub_hit"))
        if kind not in CUE_KINDS:
            die(f"cues[{i}].kind must be one of {', '.join(sorted(CUE_KINDS))}")
        at = num(c.get("at", 0.0), f"cues[{i}].at", 0.0, 3600.0)
        vol = num(c.get("volume_db", -6.0), f"cues[{i}].volume_db", -36.0, 6.0)
        cues.append({"kind": kind, "at": at, "volume_db": vol})

    if not (FFMPEG and FFPROBE):
        die("ffmpeg and ffprobe must be on PATH")

    if "seconds" in spec and spec["seconds"] is not None:
        total_dur = num(spec["seconds"], "seconds", 0.5, 1800.0)
    elif video_path is not None:
        total_dur = probe_duration(video_path)
    elif voice_path is not None:
        total_dur = probe_duration(voice_path) + 0.5
    else:
        die("give seconds in spec or pass --video")

    n_total = max(1, int(round(total_dur * SR)))
    bed_buf = np.zeros((n_total, 2), dtype=np.float64)
    if room_tone:
        bed_buf += synth_room_tone(total_dur)
    if mood is not None:
        fi = num(bed_spec.get("fade_in", min(0.4, total_dur * 0.25)), "bed.fade_in", 0.0, total_dur)
        fo = num(bed_spec.get("fade_out", min(0.9, total_dur * 0.35)), "bed.fade_out", 0.0, total_dur)
        bed_buf += synth_bed(total_dur, mood, bed_db, fi, fo)

    sfx_buf = np.zeros((n_total, 2), dtype=np.float64)
    for i, c in enumerate(cues):
        clip, rel_offset = synth_cue(c["kind"], seed=500 + i * 37)
        peak_c = max(1e-6, float(np.max(np.abs(clip))))
        clip = clip * ((10.0 ** (c["volume_db"] / 20.0)) / peak_c)
        start_idx = int(round((c["at"] + rel_offset) * SR))
        src_start = max(0, -start_idx)
        dst_start = max(0, start_idx)
        length = min(len(clip) - src_start, n_total - dst_start)
        if length > 0:
            sfx_buf[dst_start : dst_start + length] += clip[src_start : src_start + length]

    tmp = tempfile.mkdtemp(prefix="cinema-mix-")
    try:
        bed_wav = Path(tmp) / "bed.wav"
        sfx_wav = Path(tmp) / "sfx.wav"
        write_stereo_wav(bed_wav, bed_buf)
        write_stereo_wav(sfx_wav, sfx_buf)

        ins = ["-i", str(bed_wav), "-i", str(sfx_wav)]
        fc = []
        mix_labels = ["sfx_in"]
        fc.append("[1:a]asetpts=PTS-STARTPTS[sfx_in]")
        next_idx = 2

        has_voice = voice_path is not None
        if has_voice:
            vstart = num(voice_spec.get("start", 0.0), "voice.start", 0.0, total_dur)
            vdb = num(voice_spec.get("volume_db", 0.0), "voice.volume_db", -24.0, 12.0)
            delay_ms = int(round(vstart * 1000.0))
            ins += ["-i", str(voice_path)]
            v_idx = next_idx
            next_idx += 1
            # Broadcast studio voice chain: HPF + warmth + mud cut + 3.2kHz presence + smooth compression
            fc.append(
                f"[{v_idx}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,"
                f"highpass=f=75,equalizer=f=180:t=q:w=1.2:g=1.5,equalizer=f=340:t=q:w=1.4:g=-2.0,"
                f"equalizer=f=3200:t=q:w=1.1:g=2.5,acompressor=threshold=-18dB:ratio=3:attack=10:release=120:makeup=2,"
                f"volume={vdb:.2f}dB,adelay={delay_ms}|{delay_ms},asetpts=N/SR/TB,"
                f"apad=whole_dur={total_dur:.4f},atrim=0:{total_dur:.4f},asplit=2[v_mix][v_sc]"
            )
            mix_labels.append("v_mix")

        if music_path is not None:
            mdb = num(music_spec.get("volume_db", -14.0), "music.volume_db", -40.0, 6.0)
            mfi = num(music_spec.get("fade_in", min(0.3, total_dur)), "music.fade_in", 0.0, total_dur)
            mfo = num(music_spec.get("fade_out", min(0.9, total_dur)), "music.fade_out", 0.0, total_dur)
            ins += ["-stream_loop", "-1", "-i", str(music_path)]
            m_idx = next_idx
            next_idx += 1
            fc.append(
                f"[{m_idx}:a]atrim=0:{total_dur:.4f},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,"
                f"afade=t=in:d={mfi:.3f},afade=t=out:st={max(0.0, total_dur - mfo):.4f}:d={mfo:.3f},volume={mdb:.2f}dB[m_ext]"
            )
            fc.append("[0:a][m_ext]amix=inputs=2:normalize=0:dropout_transition=0[bed_raw]")
        else:
            fc.append("[0:a]asetpts=PTS-STARTPTS[bed_raw]")

        if has_voice:
            fc.append("[bed_raw][v_sc]sidechaincompress=threshold=0.018:ratio=6:attack=20:release=260[bed_duck]")
            mix_labels.append("bed_duck")
        else:
            mix_labels.append("bed_raw")

        joined = "".join(f"[{lbl}]" for lbl in mix_labels)
        fc.append(
            f"{joined}amix=inputs={len(mix_labels)}:normalize=0:dropout_transition=0,"
            f"apad=whole_dur={total_dur:.4f},atrim=0:{total_dur:.4f}[raw_mix]"
        )

        raw_wav = Path(tmp) / "raw_mix.wav"
        ff(*ins, "-filter_complex", ";".join(fc), "-map", "[raw_mix]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_f32le", str(raw_wav))

        master_wav = Path(tmp) / "master.wav"
        base_ln = f"loudnorm=I={lufs}:TP={peak}:LRA=11"
        log = ff_stderr("-i", str(raw_wav), "-af", base_ln + ":print_format=json", "-f", "null", "-")
        sb, eb = log.rfind("{"), log.rfind("}")
        used_two_pass = False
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
                    "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(master_wav),
                )
                used_two_pass = True
        if not used_two_pass:
            ff("-i", str(raw_wav), "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(master_wav))

        out_path.parent.mkdir(parents=True, exist_ok=True)
        if video_path is not None:
            ff(
                "-i", str(video_path),
                "-i", str(master_wav),
                "-map", "0:v:0", "-map", "1:a:0",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                "-movflags", "+faststart", "-shortest",
                str(out_path),
            )
        else:
            shutil.copyfile(master_wav, out_path)

        sys.stdout.write(
            json.dumps(
                {
                    "ok": True,
                    "output": str(out_path),
                    "seconds": round(total_dur, 3),
                    "lufs_target": lufs,
                    "peak_target": peak,
                    "two_pass_loudnorm": used_two_pass,
                    "cues": len(cues),
                    "voice": has_voice,
                    "mood": mood,
                    "muxed_video": video_path is not None,
                }
            )
            + "\n"
        )
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
