#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Universal 5-layer procedural physical & modal cinema SFX synthesizer for Hildegard.

Generates broadcast-ready 48 kHz stereo WAV sound effects across any film, animation,
documentary, or game genre by stacking five acoustic layers (sub-bass mass, razor
material transients, inharmonic modal body resonances, acoustic space reflections, and
broadcast peak control). Parametric --pitch, --room-size, --intensity, --duration, and
--seed let agents extrapolate any physical sound cleanly offline with zero paid APIs.

Usage:
  python3 cinema_sfx.py --list
  python3 cinema_sfx.py --preset structural_breach --out impact.wav [--pitch 1.0] [--duration 1.8] [--seed 7] [--intensity 0.9] [--room-size 0.65]
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import wave
from pathlib import Path

try:
    import numpy as np
except ImportError:  # pragma: no cover
    print("cinema_sfx.py requires numpy (python3 -m pip install numpy)", file=sys.stderr)
    raise SystemExit(2)

SR = 48000

PRESETS: dict[str, dict[str, object]] = {
    "heavy_impact": {"default_dur": 0.8, "desc": "Heavy physical plant or thud: sub-bass weight + surface modal ring + room slapback"},
    "sharp_crack": {"default_dur": 1.15, "desc": "High-energy impulse crack: supersonic snap + mechanical latch + chest boom + space tail"},
    "structural_breach": {"default_dur": 2.1, "desc": "Explosive breach or collapse: pre-transient click + hush + shockwave drop + tearing debris"},
    "energy_riser": {"default_dur": 2.4, "desc": "Rising turbine, coil, or dramatic tension swell: harmonic sweep + crackle + lock"},
    "metallic_ricochet": {"default_dur": 0.9, "desc": "Hard surface deflection: spark transient + high-velocity downward Doppler whine"},
    "mechanical_latch": {"default_dur": 0.65, "desc": "Precision mechanical/hydraulic lock: pneumatic hiss + dual hardened bolt clack"},
    "sub_drop": {"default_dur": 1.8, "desc": "Cinema chapter or reversal hit: pitch-swept sub-bass chest drop + dark harmonic shimmer"},
    "room_ambience": {"default_dur": 8.0, "desc": "Continuous atmospheric room/hall/facility bed: low ventilation rumble + subtle resonant hum"},
}


def _env_exp(t: np.ndarray, tau: float) -> np.ndarray:
    return np.exp(-t / max(1e-4, tau))


def _one_pole_lp(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * math.pi * max(20.0, cutoff_hz))
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    out = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha * (x[i] - acc)
        out[i] = acc
    return out


def _one_pole_hp(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    return x - _one_pole_lp(x, cutoff_hz)


def _modal_body(t: np.ndarray, freqs: list[float], decays: list[float], amps: list[float], pitch: float) -> np.ndarray:
    y = np.zeros_like(t)
    for f, d, a in zip(freqs, decays, amps):
        y += a * np.sin(2.0 * math.pi * (f * pitch) * t) * _env_exp(t, d)
    return y


def _space_reverb(x: np.ndarray, room_size: float) -> np.ndarray:
    if room_size <= 0.01:
        return x
    taps = [
        (int(SR * (0.019 + 0.025 * room_size)), 0.34 * room_size),
        (int(SR * (0.043 + 0.055 * room_size)), 0.25 * room_size),
        (int(SR * (0.089 + 0.095 * room_size)), 0.18 * room_size),
        (int(SR * (0.157 + 0.145 * room_size)), 0.12 * room_size),
        (int(SR * (0.241 + 0.210 * room_size)), 0.08 * room_size),
    ]
    out = x.copy()
    for delay, gain in taps:
        if 0 < delay < len(x):
            out[delay:] += x[:-delay] * gain
    return out


def synthesize_preset(
    preset: str,
    duration: float,
    seed: int,
    intensity: float,
    room_size: float,
    pitch: float = 1.0,
) -> tuple[np.ndarray, np.ndarray]:
    if preset not in PRESETS:
        raise ValueError(f"Unknown preset {preset!r}. Valid: {', '.join(PRESETS)}")
    n = max(int(SR * 0.15), int(round(SR * duration)))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(n)
    noise_r = rng.standard_normal(n)

    if preset == "heavy_impact":
        f_sub = (38.0 + 62.0 * _env_exp(t, 0.045)) * pitch
        sub = 0.85 * np.sin(2.0 * math.pi * np.cumsum(f_sub) / SR) * _env_exp(t, 0.11)
        snap = 0.55 * _one_pole_hp(noise, 1800.0 * pitch) * _env_exp(t, 0.012)
        body = _modal_body(t, [196.0, 342.0, 589.0, 912.0], [0.16, 0.11, 0.07, 0.04], [0.28, 0.22, 0.16, 0.1], pitch)
        mono = (sub + snap + body) * intensity
    elif preset == "sharp_crack":
        crack = 0.95 * _one_pole_hp(noise, 1600.0 * pitch) * _env_exp(t, 0.016)
        bolt_t = np.maximum(0.0, t - 0.028)
        bolt = np.where(t >= 0.028, _modal_body(bolt_t, [1420.0, 2680.0, 4120.0], [0.02, 0.015, 0.01], [0.4, 0.35, 0.25], pitch), 0.0)
        f_boom = (34.0 + 115.0 * _env_exp(t, 0.032)) * pitch
        boom = 0.9 * np.tanh(1.6 * np.sin(2.0 * math.pi * np.cumsum(f_boom) / SR)) * _env_exp(t, 0.18)
        blast = 0.55 * _one_pole_lp(noise, 680.0 * pitch) * _env_exp(t, 0.14)
        mono = (crack + bolt + boom + blast) * intensity
    elif preset == "structural_breach":
        click = np.where(t < 0.04, _modal_body(t, [2200.0, 3900.0], [0.008, 0.006], [0.22, 0.18], pitch), 0.0)
        tb = np.maximum(0.0, t - 0.11)
        active = t >= 0.11
        f_drop = (28.0 + 130.0 * _env_exp(tb, 0.06)) * pitch
        sub = np.where(active, 1.05 * np.tanh(1.9 * np.sin(2.0 * math.pi * np.cumsum(f_drop) / SR)) * _env_exp(tb, 0.42), 0.0)
        blast = np.where(active, 0.78 * _one_pole_lp(noise, 1100.0 * pitch) * _env_exp(tb, 0.34), 0.0)
        debris = np.where(active, 0.5 * _one_pole_hp(noise, 2400.0) * _env_exp(tb, 0.18) * (0.6 + 0.4 * np.sin(2.0 * math.pi * 17.0 * tb)), 0.0)
        steel = np.where(active, _modal_body(tb, [142.0, 278.0, 491.0, 814.0, 1290.0], [0.55, 0.42, 0.3, 0.2, 0.12], [0.3, 0.25, 0.18, 0.14, 0.1], pitch), 0.0)
        mono = (click + sub + blast + debris + steel) * intensity
    elif preset == "energy_riser":
        u = np.clip(t / max(0.2, duration * 0.85), 0.0, 1.0)
        env = np.power(u, 1.6) * np.where(t < duration * 0.88, 1.0, _env_exp(np.maximum(0.0, t - duration * 0.88), 0.08))
        f_main = (65.0 + 520.0 * np.power(u, 2.2)) * pitch
        ph = 2.0 * math.pi * np.cumsum(f_main) / SR
        coil = 0.55 * np.sin(ph) + 0.32 * np.sin(2.0 * ph + 0.4 * np.sin(3.0 * ph)) + 0.18 * np.sin(3.5 * ph)
        crackle = 0.28 * _one_pole_hp(noise, 3200.0) * (0.4 + 0.6 * np.maximum(0.0, np.sin(2.0 * math.pi * (14.0 + 38.0 * u) * t)))
        lock_t = np.maximum(0.0, t - duration * 0.84)
        lock = np.where(t >= duration * 0.84, _modal_body(lock_t, [840.0, 1680.0, 2940.0], [0.06, 0.04, 0.025], [0.45, 0.3, 0.2], pitch), 0.0)
        mono = ((coil + crackle) * env + lock) * intensity
    elif preset == "metallic_ricochet":
        spark = 0.85 * _one_pole_hp(noise, 2800.0) * _env_exp(t, 0.008)
        f_whine = (520.0 + 3400.0 * _env_exp(t, 0.19) + 180.0 * np.sin(2.0 * math.pi * 24.0 * t) * _env_exp(t, 0.25)) * pitch
        ph = 2.0 * math.pi * np.cumsum(f_whine) / SR
        whine = 0.72 * np.tanh(1.5 * np.sin(ph) + 0.4 * np.sin(2.02 * ph)) * _env_exp(t, 0.24)
        mono = (spark + whine) * intensity
    elif preset == "mechanical_latch":
        hiss = 0.35 * _one_pole_hp(_one_pole_lp(noise, 4500.0), 900.0) * np.exp(-((t - 0.14) ** 2) / 0.006)
        t1 = np.maximum(0.0, t - 0.24)
        t2 = np.maximum(0.0, t - 0.34)
        c1 = np.where(t >= 0.24, _modal_body(t1, [410.0, 1180.0, 2450.0], [0.05, 0.03, 0.018], [0.45, 0.38, 0.26], pitch), 0.0)
        c2 = np.where(t >= 0.34, _modal_body(t2, [280.0, 760.0, 1890.0], [0.09, 0.05, 0.025], [0.6, 0.45, 0.32], pitch), 0.0)
        mono = (hiss + c1 + c2) * intensity
    elif preset == "sub_drop":
        f_drop = (32.0 + 78.0 * _env_exp(t, 0.09)) * pitch
        sub = 0.95 * np.sin(2.0 * math.pi * np.cumsum(f_drop) / SR) * _env_exp(t, 0.48)
        shimmer = _modal_body(t, [118.0, 247.0, 513.0], [0.75, 0.55, 0.38], [0.22, 0.16, 0.1], pitch)
        thump = 0.4 * _one_pole_lp(noise, 320.0) * _env_exp(t, 0.08)
        mono = (sub + shimmer + thump) * intensity
    else:  # room_ambience
        fade_in = np.clip(t / min(0.8, duration * 0.2), 0.0, 1.0)
        fade_out = np.clip((duration - t) / min(0.8, duration * 0.2), 0.0, 1.0)
        env = fade_in * fade_out
        rumble = 0.42 * _one_pole_lp(noise, 110.0 * pitch)
        hum = 0.16 * np.sin(2.0 * math.pi * (55.0 * pitch) * t) + 0.09 * np.sin(2.0 * math.pi * (110.3 * pitch) * t)
        air = 0.06 * _one_pole_hp(_one_pole_lp(noise, 1400.0), 320.0) * (0.85 + 0.15 * np.sin(2.0 * math.pi * 0.23 * t))
        mono = (rumble + hum + air) * env * intensity

    left = _space_reverb(mono, room_size)
    right_seed = mono + 0.03 * _one_pole_hp(noise_r, 1200.0) * np.minimum(1.0, np.abs(mono) * 3.0)
    right = _space_reverb(right_seed, min(1.0, room_size * 1.08))

    # Apply intensity to output headroom and harmonic saturation drive AFTER peak normalization
    # so --intensity genuinely controls dynamics while clamping below -0.8 dBFS (~0.91 linear).
    base_ceiling = 0.34 if preset == "room_ambience" else 0.88
    norm_intensity = max(0.2, min(1.2, intensity))
    target_peak = min(0.89, base_ceiling * (0.28 + 0.62 * norm_intensity))
    drive = 0.85 + 1.15 * norm_intensity
    peak = max(1e-6, float(max(np.max(np.abs(left)), np.max(np.abs(right)))))
    left = np.tanh((left / peak) * drive) / math.tanh(drive) * target_peak
    right = np.tanh((right / peak) * drive) / math.tanh(drive) * target_peak
    # Close both boundaries without moving the contact. At 48 kHz the shortest
    # supported cue has 7200 frames, leaving both raised cosine ramps disjoint.
    for channel in (left, right):
        channel[:12] *= np.sin(np.linspace(0, math.pi / 2, 12)) ** 2
        channel[-288:] *= np.sin(np.linspace(math.pi / 2, 0, 288)) ** 2
    return left, right


def write_wav_stereo_16(path: Path, left: np.ndarray, right: np.ndarray) -> dict[str, float]:
    path.parent.mkdir(parents=True, exist_ok=True)
    interleaved = np.empty(len(left) * 2, dtype=np.int16)
    interleaved[0::2] = np.clip(np.round(left * 32767.0), -32768, 32767).astype(np.int16)
    interleaved[1::2] = np.clip(np.round(right * 32767.0), -32768, 32767).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(interleaved.tobytes())
    peak_lin = float(max(np.max(np.abs(left)), np.max(np.abs(right))))
    rms_lin = float(math.sqrt(0.5 * (float(np.mean(left**2)) + float(np.mean(right**2)))))
    return {
        "peak_dbfs": round(20.0 * math.log10(max(1e-9, peak_lin)), 2),
        "rms_dbfs": round(20.0 * math.log10(max(1e-9, rms_lin)), 2),
        "duration_s": round(len(left) / SR, 3),
    }


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Universal 5-layer procedural physical cinema SFX synthesizer.")
    parser.add_argument("--list", action="store_true", help="List available physical SFX archetypes")
    parser.add_argument("--preset", type=str, help="Physical archetype name")
    parser.add_argument("--out", type=Path, help="Output stereo 48kHz WAV path")
    parser.add_argument("--duration", type=float, default=None, help="Duration in seconds")
    parser.add_argument("--seed", type=int, default=7, help="Deterministic RNG seed")
    parser.add_argument("--intensity", type=float, default=0.9, help="Intensity 0.2..1.2")
    parser.add_argument("--room-size", type=float, default=0.6, help="Acoustic space reflection size 0.0..1.0")
    parser.add_argument("--pitch", type=float, default=1.0, help="Pitch multiplier 0.4..2.5 to extrapolate across materials/sizes")
    args = parser.parse_args(argv)

    if args.list:
        for name, info in PRESETS.items():
            print(f"{name:18s} ({info['default_dur']}s) - {info['desc']}")
        return 0

    if not args.preset or not args.out:
        parser.error("Provide --preset and --out (or --list).")
    if args.preset not in PRESETS:
        parser.error(f"Unknown preset {args.preset!r}. Use --list.")

    dur = float(args.duration) if args.duration is not None else float(PRESETS[args.preset]["default_dur"])
    if dur < 0.15 or dur > 60.0:
        parser.error("--duration must be between 0.15 and 60.0 seconds")
    intensity = max(0.2, min(1.2, float(args.intensity)))
    room_size = max(0.0, min(1.0, float(args.room_size)))
    pitch = max(0.4, min(2.5, float(args.pitch)))

    left, right = synthesize_preset(args.preset, dur, args.seed, intensity, room_size, pitch=pitch)
    metrics = write_wav_stereo_16(args.out.resolve(), left, right)
    print(json.dumps({"ok": True, "preset": args.preset, "out": str(args.out.resolve()), "sr": SR, "pitch": pitch, **metrics}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
