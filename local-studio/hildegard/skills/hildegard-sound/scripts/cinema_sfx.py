#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Five-layer procedural physical & modal cinema SFX synthesizer for Hildegard.

Generates broadcast-ready 48 kHz mono/stereo WAV sound effects with real physical weight
(sub-bass chest punch, razor mechanical transients, inharmonic modal metallic resonances,
and metallic corridor slapback reflections) for animated documentaries, hard-surface 3D
shorts (Astartes-class weight and impact), and trailers. Zero external APIs or paid packs.

Usage:
  python3 cinema_sfx.py --list
  python3 cinema_sfx.py --preset hull_breach --out breach.wav [--duration 1.8] [--seed 7] [--intensity 0.9] [--room-size 0.65]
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
    "heavy_footstep": {"default_dur": 0.75, "desc": "Armored heavy boot plant: sub thud + steel deck ring + corridor slapback"},
    "weapon_crack": {"default_dur": 1.15, "desc": "Heavy autocannon/bolter shot: supersonic snap + breech clack + chest boom + hall echo"},
    "hull_breach": {"default_dur": 2.1, "desc": "Explosive bulkhead breach: pre-charge click + shockwave sub drop + tearing metal debris"},
    "plasma_charge": {"default_dur": 2.4, "desc": "High-energy plasma/coil wind-up: rising harmonic sweep + electrical crackle + capacitor lock"},
    "ricochet_whine": {"default_dur": 0.9, "desc": "Armor ricochet: hard tungsten spark impact + high-velocity downward Doppler scream"},
    "servo_lock": {"default_dur": 0.65, "desc": "Heavy mechanical hydraulic/armor lock: pneumatic hiss + dual steel bolt clack"},
    "sub_impact": {"default_dur": 1.8, "desc": "Cinema chapter/reveal sub-bass hit: pitch-swept chest drop + dark metallic shimmer"},
    "corridor_drone": {"default_dur": 8.0, "desc": "Atmospheric dark metallic ship/facility corridor bed: low ventilation rumble + subtle hum"},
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


def _modal_metal(t: np.ndarray, freqs: list[float], decays: list[float], amps: list[float]) -> np.ndarray:
    y = np.zeros_like(t)
    for f, d, a in zip(freqs, decays, amps):
        y += a * np.sin(2.0 * math.pi * f * t) * _env_exp(t, d)
    return y


def _corridor_reverb(x: np.ndarray, room_size: float) -> np.ndarray:
    if room_size <= 0.01:
        return x
    # Multi-tap early metallic corridor reflections + diffuse tail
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


def synthesize_preset(preset: str, duration: float, seed: int, intensity: float, room_size: float) -> tuple[np.ndarray, np.ndarray]:
    if preset not in PRESETS:
        raise ValueError(f"Unknown preset {preset!r}. Valid: {', '.join(PRESETS)}")
    n = max(int(SR * 0.15), int(round(SR * duration)))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(n)
    noise_r = rng.standard_normal(n)

    if preset == "heavy_footstep":
        # Sub-bass deck thud + steel plate modal ring + grit transient
        f_sub = 38.0 + 62.0 * _env_exp(t, 0.045)
        phase_sub = 2.0 * math.pi * np.cumsum(f_sub) / SR
        sub = 0.85 * np.sin(phase_sub) * _env_exp(t, 0.11)
        snap = 0.55 * _one_pole_hp(noise, 1800.0) * _env_exp(t, 0.012)
        metal = _modal_metal(t, [196.0, 342.0, 589.0, 912.0], [0.16, 0.11, 0.07, 0.04], [0.28, 0.22, 0.16, 0.1])
        mono = (sub + snap + metal) * intensity
    elif preset == "weapon_crack":
        # Supersonic crack + mechanical bolt + heavy explosive sub chest punch
        crack = 0.95 * _one_pole_hp(noise, 1600.0) * _env_exp(t, 0.016)
        bolt_t = np.maximum(0.0, t - 0.028)
        bolt = np.where(t >= 0.028, _modal_metal(bolt_t, [1420.0, 2680.0, 4120.0], [0.02, 0.015, 0.01], [0.4, 0.35, 0.25]), 0.0)
        f_boom = 34.0 + 115.0 * _env_exp(t, 0.032)
        boom = 0.9 * np.tanh(1.6 * np.sin(2.0 * math.pi * np.cumsum(f_boom) / SR)) * _env_exp(t, 0.18)
        blast = 0.55 * _one_pole_lp(noise, 680.0) * _env_exp(t, 0.14)
        mono = (crack + bolt + boom + blast) * intensity
    elif preset == "hull_breach":
        # 55 ms arming click -> 40 ms dramatic hush -> massive shockwave + tearing steel
        click = np.where(t < 0.04, _modal_metal(t, [2200.0, 3900.0], [0.008, 0.006], [0.22, 0.18]), 0.0)
        tb = np.maximum(0.0, t - 0.11)
        active = t >= 0.11
        f_drop = 28.0 + 130.0 * _env_exp(tb, 0.06)
        sub = np.where(active, 1.05 * np.tanh(1.9 * np.sin(2.0 * math.pi * np.cumsum(f_drop) / SR)) * _env_exp(tb, 0.42), 0.0)
        blast = np.where(active, 0.78 * _one_pole_lp(noise, 1100.0) * _env_exp(tb, 0.34), 0.0)
        shrapnel = np.where(active, 0.5 * _one_pole_hp(noise, 2400.0) * _env_exp(tb, 0.18) * (0.6 + 0.4 * np.sin(2.0 * math.pi * 17.0 * tb)), 0.0)
        steel = np.where(active, _modal_metal(tb, [142.0, 278.0, 491.0, 814.0, 1290.0], [0.55, 0.42, 0.3, 0.2, 0.12], [0.3, 0.25, 0.18, 0.14, 0.1]), 0.0)
        mono = (click + sub + blast + shrapnel + steel) * intensity
    elif preset == "plasma_charge":
        # Rising electromagnetic turbine + harmonic shimmer + discharge lock
        u = np.clip(t / max(0.2, duration * 0.85), 0.0, 1.0)
        env = np.power(u, 1.6) * np.where(t < duration * 0.88, 1.0, _env_exp(np.maximum(0.0, t - duration * 0.88), 0.08))
        f_main = 65.0 + 520.0 * np.power(u, 2.2)
        ph = 2.0 * math.pi * np.cumsum(f_main) / SR
        coil = 0.55 * np.sin(ph) + 0.32 * np.sin(2.0 * ph + 0.4 * np.sin(3.0 * ph)) + 0.18 * np.sin(3.5 * ph)
        crackle = 0.28 * _one_pole_hp(noise, 3200.0) * (0.4 + 0.6 * np.maximum(0.0, np.sin(2.0 * math.pi * (14.0 + 38.0 * u) * t)))
        lock_t = np.maximum(0.0, t - duration * 0.84)
        lock = np.where(t >= duration * 0.84, _modal_metal(lock_t, [840.0, 1680.0, 2940.0], [0.06, 0.04, 0.025], [0.45, 0.3, 0.2]), 0.0)
        mono = ((coil + crackle) * env + lock) * intensity
    elif preset == "ricochet_whine":
        # Tungsten impact spark + steep downward Doppler metallic scream
        spark = 0.85 * _one_pole_hp(noise, 2800.0) * _env_exp(t, 0.008)
        f_whine = 520.0 + 3400.0 * _env_exp(t, 0.19) + 180.0 * np.sin(2.0 * math.pi * 24.0 * t) * _env_exp(t, 0.25)
        ph = 2.0 * math.pi * np.cumsum(f_whine) / SR
        whine = 0.72 * np.tanh(1.5 * np.sin(ph) + 0.4 * np.sin(2.02 * ph)) * _env_exp(t, 0.24)
        mono = (spark + whine) * intensity
    elif preset == "servo_lock":
        # Pneumatic vent hiss -> heavy dual bolt clack
        hiss = 0.35 * _one_pole_hp(_one_pole_lp(noise, 4500.0), 900.0) * np.exp(-((t - 0.14) ** 2) / 0.006)
        t1 = np.maximum(0.0, t - 0.24)
        t2 = np.maximum(0.0, t - 0.34)
        c1 = np.where(t >= 0.24, _modal_metal(t1, [410.0, 1180.0, 2450.0], [0.05, 0.03, 0.018], [0.45, 0.38, 0.26]), 0.0)
        c2 = np.where(t >= 0.34, _modal_metal(t2, [280.0, 760.0, 1890.0], [0.09, 0.05, 0.025], [0.6, 0.45, 0.32]), 0.0)
        mono = (hiss + c1 + c2) * intensity
    elif preset == "sub_impact":
        f_drop = 32.0 + 78.0 * _env_exp(t, 0.09)
        sub = 0.95 * np.sin(2.0 * math.pi * np.cumsum(f_drop) / SR) * _env_exp(t, 0.48)
        shimmer = _modal_metal(t, [118.0, 247.0, 513.0], [0.75, 0.55, 0.38], [0.22, 0.16, 0.1])
        thump = 0.4 * _one_pole_lp(noise, 320.0) * _env_exp(t, 0.08)
        mono = (sub + shimmer + thump) * intensity
    else:  # corridor_drone
        fade_in = np.clip(t / min(0.8, duration * 0.2), 0.0, 1.0)
        fade_out = np.clip((duration - t) / min(0.8, duration * 0.2), 0.0, 1.0)
        env = fade_in * fade_out
        rumble = 0.42 * _one_pole_lp(noise, 110.0)
        hum = 0.16 * np.sin(2.0 * math.pi * 55.0 * t) + 0.09 * np.sin(2.0 * math.pi * 110.3 * t)
        air = 0.06 * _one_pole_hp(_one_pole_lp(noise, 1400.0), 320.0) * (0.85 + 0.15 * np.sin(2.0 * math.pi * 0.23 * t))
        mono = (rumble + hum + air) * env * intensity

    left = _corridor_reverb(mono, room_size)
    # Slight decorrelated stereo spread in right reflection channel
    right_seed = mono + 0.03 * _one_pole_hp(noise_r, 1200.0) * np.minimum(1.0, np.abs(mono) * 3.0)
    right = _corridor_reverb(right_seed, min(1.0, room_size * 1.08))

    # Broadcast-safe soft-clip limiter targeting -1.0 dBTP (0.891 linear)
    target_peak = 0.32 if preset == "corridor_drone" else 0.88
    peak = max(1e-6, float(max(np.max(np.abs(left)), np.max(np.abs(right)))))
    scale = target_peak / peak
    left = np.tanh(left * scale * 1.05) * (target_peak / math.tanh(target_peak * 1.05))
    right = np.tanh(right * scale * 1.05) * (target_peak / math.tanh(target_peak * 1.05))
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
    parser = argparse.ArgumentParser(description="Five-layer procedural physical cinema SFX synthesizer.")
    parser.add_argument("--list", action="store_true", help="List available cinema SFX presets")
    parser.add_argument("--preset", type=str, help="Preset name")
    parser.add_argument("--out", type=Path, help="Output stereo 48kHz WAV path")
    parser.add_argument("--duration", type=float, default=None, help="Duration in seconds")
    parser.add_argument("--seed", type=int, default=7, help="Deterministic RNG seed")
    parser.add_argument("--intensity", type=float, default=0.9, help="Intensity 0.2..1.2")
    parser.add_argument("--room-size", type=float, default=0.6, help="Metallic corridor reflection size 0.0..1.0")
    args = parser.parse_args(argv)

    if args.list:
        for name, info in PRESETS.items():
            print(f"{name:16s} ({info['default_dur']}s) - {info['desc']}")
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

    left, right = synthesize_preset(args.preset, dur, args.seed, intensity, room_size)
    metrics = write_wav_stereo_16(args.out.resolve(), left, right)
    print(json.dumps({"ok": True, "preset": args.preset, "out": str(args.out.resolve()), "sr": SR, **metrics}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
