#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Compare short, approved English Kokoro phoneme takes on this CPU. No network client."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import random
import stat
import sys
import subprocess
import tempfile
import unicodedata
import wave

BASE = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/"
TOKENIZER_SHA256 = "77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34"
PINS = {
    "voices/af_bella.bin": "f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b",
    "voices/af_heart.bin": "d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b",
    "voices/af_nicole.bin": "cd2191ab31b914ed7b318416b0e4440fdf392ddad9106a060819aa600a64f59a",
    "voices/am_fenrir.bin": "c27989f741f7ee34d273a39d8a595cc0837d35f5ced9a29b7cc162614616df43",
    "voices/am_michael.bin": "1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1",
    "voices/bf_emma.bin": "669fe0647f9dd04fcab92f1439a40eeb4c8b4ab1f82e4996fe3d918ce4a63b73",
    "voices/bm_george.bin": "c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc",
    "onnx/model_quantized.onnx": "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478",
    "tokenizer.json": TOKENIZER_SHA256
}
VOICES = [Path(k).stem for k in PINS if k.startswith("voices/")]
RATE = 24000


def local_storage(path, device):
    if sys.platform == "win32":
        import ctypes
        return ctypes.windll.kernel32.GetDriveTypeW(path.anchor) == 3
    if sys.platform == "darwin":
        import ctypes
        # Darwin statfs64, sys/mount.h: f_flags follows type at byte 64.
        libc = ctypes.CDLL(None)
        statfs = getattr(libc, "statfs$INODE64", libc.statfs)
        buf = ctypes.create_string_buffer(4096)
        if statfs(os.fsencode(path), buf) != 0:
            return False
        return bool(ctypes.c_uint32.from_buffer(buf, 64).value & 0x1000)  # MNT_LOCAL
    if sys.platform.startswith("linux"):
        # Match by device, including bind mounts. Unknown and FUSE mounts fail closed.
        key = f"{os.major(device)}:{os.minor(device)}".encode()
        with open("/proc/self/mountinfo", "rb") as mounts:
            types = {line.split(b" - ", 1)[1].split()[0] for line in mounts if line.split()[2] == key}
        if not types:
            # Btrfs subvolumes have their own st_dev. Match the kernel mount ID
            # of this exact path so a nested network mount cannot inherit trust.
            fd = os.open(path, os.O_PATH | os.O_NOFOLLOW)
            try:
                info = os.fstat(fd)
                if info.st_dev != device or stat.S_ISLNK(info.st_mode):
                    return False
                with open(f"/proc/self/fdinfo/{fd}", "rb") as details:
                    mount_id = next((line[7:].strip() for line in details if line.startswith(b"mnt_id:")), None)
                with open("/proc/self/mountinfo", "rb") as mounts:
                    return any(line.split()[0] == mount_id and line.split(b" - ", 1)[1].split()[0] == b"btrfs"
                               for line in mounts)
            finally:
                os.close(fd)
        return bool(types) and types <= {b"ext2", b"ext3", b"ext4", b"xfs", b"btrfs", b"tmpfs",
                                         b"zfs", b"f2fs", b"vfat", b"exfat", b"ntfs3", b"overlay"}
    return False


def local_path(path):
    # Reject network and device namespaces before making any filesystem calls.
    if str(path).replace("\\", "/").startswith("//"):
        raise ValueError("network paths are not supported")
    path = path.absolute()
    if sys.platform == "win32" and (not path.drive or path.drive.startswith("\\")
                                    or not local_storage(path, None)):
        raise ValueError("use a fixed local drive")
    for part in (*reversed(path.parents), path):
        # macOS routes temporary paths through these system aliases.
        if sys.platform == "darwin" and part in (Path("/tmp"), Path("/var")) and part != path:
            continue
        try:
            info = part.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise ValueError("use a local path without links")
        if not local_storage(part, info.st_dev):
            raise ValueError("use verified local storage")
    return path


def read_line(path):
    if not local_path(path).is_file():
        raise ValueError("expected a regular phoneme file")
    with path.open(encoding="utf-8") as src:
        return src.read(511).removesuffix("\n")


def verified(folder, name):
    path = local_path(folder / Path(name).name)
    if not path.is_file():
        raise ValueError(f"need a local file: {path.name}")
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != PINS[name]:
        raise ValueError(f"checksum mismatch: {path.name}")
    return data


def tokens(sequence, vocab):
    # Kokoro's normalizer can silently discard unknown symbols. Fail before tokenizing.
    if not 1 <= len(sequence) <= 509 or not any(unicodedata.category(c) in ("Ll", "Lu", "Lo") for c in sequence):
        raise ValueError("use 1..509 phoneme characters with a spoken sound")
    for index, char in enumerate(sequence):
        if char not in vocab or vocab[char] == 0:
            raise ValueError(f"unsupported phoneme at index {index}: {char!r}")
    return [0, *(vocab[c] for c in sequence), 0]


def feed(ids, profile, speed):
    import numpy as np
    if not 0.5 <= speed <= 2:
        raise ValueError("speed must be between 0.5 and 2")
    style = np.frombuffer(profile, dtype="<f4").reshape(510, 256)
    return dict(input_ids=np.array([ids], dtype=np.int64), style=style[[len(ids)-2]],
                speed=np.array([speed], dtype=np.float32))


def validate(audio):
    import numpy as np
    if audio.ndim != 1 or not RATE // 4 <= len(audio) <= RATE * 30:
        raise ValueError("expected a mono take lasting 0.25 to 30 seconds")
    if not np.isfinite(audio).all() or not .001 <= np.max(np.abs(audio)) < 1:
        raise ValueError("silent, clipped or invalid model output")


def write(path, samples):
    import numpy as np
    validate(samples)
    pcm = np.rint(samples * 32767).astype("<i2")
    if np.max(np.abs(pcm)) >= 32767:
        raise ValueError("full scale after conversion")
    with wave.open(str(path), "wb") as out:
        out.setparams((1, 2, RATE, 0, "NONE", ""))
        out.writeframes(pcm.tobytes())


def meter(path):
    cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", str(path.resolve()),
           "-af", "loudnorm=print_format=json", "-f", "null", "-"]
    log = subprocess.run(cmd, capture_output=True, check=True, timeout=60).stderr.decode(errors="replace")
    result, _ = json.JSONDecoder().raw_decode(log[log.rindex("{"):])
    pair = float(result["input_i"]), float(result["input_tp"])
    if not all(map(math.isfinite, pair)):
        raise ValueError("unmeasurable take")
    return pair


def match(folder, takes):
    import numpy as np
    raw = folder / "private"
    raw.mkdir()
    stats = {}
    for name, audio in takes.items():
        np.save(raw / name, audio, allow_pickle=False)
        wav = raw / (name + ".wav")
        write(wav, audio)
        stats[name] = meter(wav)
    target = min(-19.1, min(lufs - peak - 2 for lufs, peak in stats.values()))
    order = list(takes)
    random.SystemRandom().shuffle(order)
    key = {}
    for index, name in enumerate(order):
        label = chr(65 + index)
        gain = target - stats[name][0]
        path = folder / (label + ".wav")
        write(path, takes[name] * 10**(gain/20))
        loudness, peak = meter(path)
        if loudness > -19 or abs(loudness - target) > .19 or peak > -1.5:
            raise ValueError(f"listening level outside tolerance for {label}")
        key[label] = dict(voice=name, gain_db=gain, lufs=loudness, dbtp=peak,
                          samples=len(takes[name]), raw_sha256=hashlib.sha256(takes[name].tobytes()).hexdigest())
    return key


def audition(folder, sequence, names, speed, out):
    if not 2 <= len(names) <= len(VOICES) or len(set(names)) != len(names) or not set(names) <= set(VOICES):
        raise ValueError("choose at least two distinct listed voices")
    if local_path(out).exists():
        raise FileExistsError("use a fresh output folder")
    # Check all mounts before opening even the first input. Recheck each file at use.
    for filename in ("tokenizer.json", "model_quantized.onnx", *(v + ".bin" for v in names)):
        local_path(folder / filename)
    if isinstance(sequence, Path):
        sequence = read_line(sequence)
    ids = tokens(sequence, json.loads(verified(folder, "tokenizer.json"))["model"]["vocab"])
    inputs = {v: feed(ids, verified(folder, f"voices/{v}.bin"), speed) for v in names}
    model = verified(folder, "onnx/model_quantized.onnx")
    import onnxruntime as ort
    config = ort.SessionOptions()
    config.intra_op_num_threads = 2
    config.inter_op_num_threads = 1
    session = ort.InferenceSession(model, sess_options=config, providers=["CPUExecutionProvider"])
    takes = {}
    for name, request in inputs.items():
        takes[name] = session.run(["waveform"], request)[0][0]
        validate(takes[name])
    with tempfile.TemporaryDirectory(dir=out.parent) as scratch:
        stage = Path(scratch) / "takes"
        stage.mkdir(mode=0o700)
        key = match(stage, takes)
        report = dict(revision=BASE, speed=speed, phoneme_sha256=hashlib.sha256(sequence.encode()).hexdigest(),
                      rate=RATE, key=key)
        (stage / "private/key.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        if local_path(out).exists():
            raise FileExistsError("use a fresh output folder")
        stage.rename(out)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="action", required=True)
    sub.add_parser("sources", help="print pinned public URLs and hashes without fetching")
    run = sub.add_parser("render")
    run.add_argument("folder", type=Path)
    run.add_argument("phonemes", type=Path)
    run.add_argument("out", type=Path)
    run.add_argument("--voices", action="extend", choices=VOICES, nargs="+", required=True)
    run.add_argument("--speed", type=float, action="append")
    args = ap.parse_args()
    if args.action == "sources":
        for name, digest in PINS.items():
            print(digest, BASE + name)
    else:
        if args.speed and len(args.speed) > 1:
            ap.error("specify --speed only once")
        audition(args.folder, args.phonemes, args.voices, args.speed[0] if args.speed else 1, args.out)
