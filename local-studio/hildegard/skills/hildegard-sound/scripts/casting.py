#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Render a short stock English take locally or compare authorized mono WAVs blind."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tempfile
import wave

import audition as audio

BASE = "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/"
PINS = {
    "onnx/duration_predictor.onnx": "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db",
    "onnx/text_encoder.onnx": "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff",
    "onnx/tts.json": "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09",
    "onnx/unicode_indexer.json": "9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f",
    "onnx/vector_estimator.onnx": "883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c",
    "onnx/vocoder.onnx": "085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba",
    "voice_styles/F1.json": "bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2",
    "voice_styles/F2.json": "7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6",
    "voice_styles/F3.json": "12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab",
    "voice_styles/F4.json": "c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b",
    "voice_styles/F5.json": "45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d",
    "voice_styles/M1.json": "e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b",
    "voice_styles/M2.json": "b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50",
    "voice_styles/M3.json": "ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b",
    "voice_styles/M4.json": "ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303",
    "voice_styles/M5.json": "dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2"
}
STYLES = [Path(n).stem for n in PINS if n.startswith("voice_styles/")]


def checked(root, name):
    path = audio.local_path(root / name)
    if not path.is_file():
        raise ValueError("missing local model file")
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != PINS[name]:
        raise ValueError("wrong model revision or damaged data")
    return data


def line(path):
    if not audio.local_path(path).is_file() or path.stat().st_size > 162:
        raise ValueError("use one short line")
    text = path.read_bytes().decode("ascii").removesuffix("\n").removesuffix("\r")
    if not re.fullmatch(r"[A-Za-z][A-Za-z ,'.!?-]{0,158}[.!?]", text) or "  " in text:
        raise ValueError("review English spelling, spacing and punctuation before rendering")
    return text


def render(root, style, script, out, seed):
    import numpy as np
    import onnxruntime as ort
    if seed < 0 or seed > 2**32-1:
        raise ValueError("use a 32-bit unsigned seed")
    if audio.local_path(out).exists() or out.suffix.lower() != ".wav":
        raise ValueError("choose a fresh WAV path")
    profile = f"voice_styles/{style}.json"
    for name in [profile, *(n for n in PINS if n.startswith("onnx/"))]:
        audio.local_path(root / name)
    text = line(script)
    voice = json.loads(checked(root, profile))
    config = json.loads(checked(root, "onnx/tts.json"))
    rate = config["ae"]["sample_rate"]
    factor = config["ttl"]["chunk_compress_factor"]
    hop = config["ae"]["base_chunk_size"] * factor
    index = json.loads(checked(root, "onnx/unicode_indexer.json"))
    ids = [index[ord(c)] for c in f"<en>{text}</en>"]
    if min(ids) < 0:
        raise ValueError("unrepresented symbol")
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1

    def model(name):
        return ort.InferenceSession(checked(root, f"onnx/{name}.onnx"), sess_options=opts,
                                    providers=["CPUExecutionProvider"])

    def vector(key):
        return np.array(voice[key]["data"], np.float32).reshape(voice[key]["dims"])

    mask = np.ones((1, 1, len(ids)), np.float32)
    inputs = dict(text_ids=np.array([ids], np.int64), text_mask=mask)
    seconds = model("duration_predictor").run(None, dict(inputs, style_dp=vector("style_dp")))[0].item()
    if not .4 <= seconds <= 30:
        raise ValueError("try a line between 0.4 and 30 seconds")
    samples = int(seconds * rate)
    frames = (samples + hop - 1) // hop
    style_ttl = vector("style_ttl")
    encoded = model("text_encoder").run(None, dict(inputs, style_ttl=style_ttl))[0]
    shape = (1, config["ttl"]["latent_dim"] * factor, frames)
    latent = np.random.default_rng(seed).standard_normal(shape, dtype=np.float32)
    estimate = model("vector_estimator")
    params = dict(text_emb=encoded, text_mask=mask, style_ttl=style_ttl,
                  latent_mask=np.ones((1, 1, frames), np.float32), total_step=np.array([12], np.float32))
    for step in range(12):
        latent = estimate.run(None, dict(params, noisy_latent=latent, current_step=np.array([step], np.float32)))[0]
    raw = model("vocoder").run(None, {"latent": latent})[0].reshape(-1)
    if len(raw) < samples or not np.isfinite(raw).all() or not .001 <= np.abs(raw).max() < .99998:
        raise ValueError("invalid, quiet or clipped take")
    with out.open("xb") as handle, wave.open(handle, "wb") as wav:
        wav.setparams((1, 2, rate, 0, "NONE", ""))
        wav.writeframes(np.rint(raw[:samples] * 32767).astype("<i2").tobytes())


def read_take(path):
    import numpy as np
    if not audio.local_path(path).is_file() or path.stat().st_size > 6_000_000:
        raise ValueError("use a short local WAV")
    data = path.read_bytes()
    if int.from_bytes(data[4:8], "little") != len(data) - 8:
        raise ValueError("inconsistent WAV length")
    # Python wave rounds an odd partial frame down. Inspect container boundaries first.
    pos = 12
    sizes, formats = [], []
    while pos < len(data):
        size = int.from_bytes(data[pos+4:pos+8], "little")
        if data[pos:pos+4] == b"fmt ":
            formats.append(data[pos+8:pos+8+size])
        if data[pos:pos+4] == b"data":
            sizes.append(size)
        pos += 8 + size + size % 2
    if pos != len(data) or len(sizes) != 1 or sizes[0] % 2:
        raise ValueError("broken WAV chunk")
    if len(formats) != 1 or len(formats[0]) < 16 or formats[0][:2] != b"\x01\x00" or formats[0][14:16] != b"\x10\x00":
        raise ValueError("expected a PCM16 format header")
    with wave.open(io.BytesIO(data)) as wav:
        rate, count = wav.getframerate(), wav.getnframes()
        if (wav.getnchannels(), wav.getsampwidth()) != (1, 2) or not 16000 <= rate <= 96000 or not .4 <= count/rate <= 30:
            raise ValueError("expected a short mono PCM16 WAV")
        raw = wav.readframes(count)
    if len(raw) != count*2 or np.abs(np.frombuffer(raw, "<i2").astype(float)).max() >= 32767:
        raise ValueError("truncated or clipped source")
    cmd = ["ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0",
           "-ar", str(audio.RATE), "-f", "f32le", "pipe:1"]
    samples = np.frombuffer(subprocess.run(cmd, input=raw, capture_output=True, check=True,
                                            timeout=30).stdout, "<f4")
    audio.validate(samples)
    return samples, hashlib.sha256(data).hexdigest()


def brief(path):
    if not audio.local_path(path).is_file() or path.stat().st_size > 8192:
        raise ValueError("expected a short local text record")
    lines = path.read_text(encoding="utf-8").splitlines()
    if len(lines) != 2 or not all(s.strip() for s in lines):
        raise ValueError("record one spoken line and its intended delivery on separate lines")
    return lines


def compare(out, reviewed, paths):
    if not 2 <= len(paths) <= 12 or audio.local_path(out).exists():
        raise ValueError("use a fresh folder and two to twelve takes")
    records = [Path(str(p) + ".txt") for p in paths]
    for path in [reviewed, *records, *paths]:
        audio.local_path(path)
    expected = brief(reviewed)
    if any(brief(record) != expected for record in records):
        raise ValueError("different words or delivery brief")
    sources = [read_take(path) for path in paths]
    takes = {digest: samples for samples, digest in sources}
    if len({samples.tobytes() for samples in takes.values()}) != len(paths):
        raise ValueError("duplicate takes")
    with tempfile.TemporaryDirectory(dir=out.parent) as folder:
        stage = Path(folder) / "blind"
        stage.mkdir(mode=0o700)
        key = audio.match(stage, takes)
        if len({hashlib.sha256((stage / (label + ".wav")).read_bytes()).digest() for label in key}) != len(key):
            raise ValueError("duplicate listening copies after gain matching")
        levels = [v["lufs"] for v in key.values()]
        if round(max(levels) - min(levels), 6) > .2:
            raise ValueError("listening levels differ by more than 0.2 LU")
        for entry in key.values():
            entry["input_number"] = list(takes).index(entry["voice"]) + 1
        report = dict(line_sha256=hashlib.sha256(expected[0].encode()).hexdigest(),
                      direction=expected[1], key=key)
        (stage / "private/key.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        if audio.local_path(out).exists():
            raise FileExistsError("choose a fresh folder")
        # Reserve the directory exclusively. The identity report appears last.
        out.mkdir(mode=0o700)
        for label in key:
            (stage / (label + ".wav")).rename(out / (label + ".wav"))
        (stage / "private").rename(out / "private")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("sources")
    run = commands.add_parser("render")
    run.add_argument("weights", type=Path)
    run.add_argument("style", choices=STYLES)
    run.add_argument("script", type=Path)
    run.add_argument("seed", type=int, metavar="SEED")
    run.add_argument("out", type=Path)
    pair = commands.add_parser("compare")
    pair.add_argument("out", type=Path)
    pair.add_argument("brief", type=Path)
    pair.add_argument("takes", nargs="+", type=Path)
    args = parser.parse_args()
    if args.command == "sources":
        for filename, sha in PINS.items():
            print(sha, BASE + filename)
    elif args.command == "render":
        render(args.weights, args.style, args.script, args.out, args.seed)
    else:
        compare(args.out, args.brief, args.takes)
