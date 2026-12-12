# SPDX-License-Identifier: MIT
"""Documentary evidence shared by the editor, renderer and independent checks."""
from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path

KIT = Path(__file__).resolve().parent
TEMPLATE = (KIT if (KIT / "templates").is_dir() else KIT.parent) / "templates/film.json"


def untouched(scenes):
    return scenes == json.loads(TEMPLATE.read_text(encoding="utf8"))["scenes"]


def fingerprint(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


@lru_cache(maxsize=32)
def _recording(path, revision):
    return fingerprint(path)


def recording(path):
    # Multiple clips can share an hour-long source. Read it once per revision per command.
    path = Path(path).resolve()
    stat = path.stat()
    return _recording(path, (stat.st_ino, stat.st_ctime_ns, stat.st_mtime_ns, stat.st_size))


def clip_spec(c, source, root="."):
    fields = {k: c.get(k) for k in ("src", "in", "out", "text", "lines", "live", "isolate")}
    fields.update(file=str(source), recording=recording(Path(root) / source))
    return hashlib.sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest()


def current_cut(meta, clip, source, wav):
    return (meta and os.path.isfile(source) and os.path.isfile(wav) and os.path.getsize(wav) > 0
            and meta.get("spec") == clip_spec(clip, source)
            and meta.get("wav_sha256") == fingerprint(wav))


def voice_tags(settings):
    cmd = os.environ.get("PLUTARCH_NARRATOR_CMD") if settings.get("engine") == "cmd" else None
    fields = {k: settings.get(k) for k in ("engine", "voice", "speed", "model", "base_url")}
    for key in ("lang", "instructions"):
        if key in settings:
            fields[key] = settings[key]
    return tuple(json.dumps({**fields, "cmd": key}, sort_keys=True)
                 for key in (cmd and "sha256:" + hashlib.sha256(cmd.encode()).hexdigest(), cmd))


def current_voice(meta, settings, wav):
    return (meta and os.path.isfile(wav) and os.path.getsize(wav) > 0
            and meta.get("tag") in voice_tags(settings)
            and isinstance(meta.get("similarity"), (int, float)) and 0.6 <= meta["similarity"] <= 1)


def subject_clip(item, subject):
    return item["role"] in ("voice", "live") and item.get("speaker") == subject


def speech(audio, subject):
    spoken = sorted((q for q in audio if q["role"] in ("narr", "voice", "live")), key=lambda q: q["at"])
    own = [q for q in spoken if subject_clip(q, subject)]
    seconds = sum(q["dur"] for q in own)
    return spoken, seconds, sum(q["dur"] for q in spoken) - seconds, len({q["id"] for q in own})


def recordings(audio):
    return {q["recording"] for q in audio if q["role"] in ("voice", "live") and q.get("recording")}


def credits(audio):
    return list(dict.fromkeys(q.get("credit") for q in audio if q["role"] in ("voice", "live", "crowd")))


def preview_inputs():
    return {p: fingerprint(p) for p in ("out/plan.json", "out/sheet.jpg", "out/mix.wav")}


def current_preview(receipt):
    return bool(receipt and receipt.get("passed") and os.path.isfile("out/sheet.jpg")
                and receipt.get("files") == preview_inputs())


def check_inputs():
    return {p: fingerprint(p) for p in ("film.json", "story.md", "out/plan.json", "out/mix.wav", "out/final.mp4")}


def expected_words(item, captions):
    if item["role"] == "narr":
        return item.get("text", "")
    return " ".join(c["text"] for c in captions) or item.get("text", "")


def check_passed(result):
    return (result.returncode == 0 and result.stdout.rstrip().splitlines()[-1:]
            == ["ALL CHECKS PASSED  (out/final.mp4)"])


def corroborates(want, words):
    def normalized(text):
        return ["".join(c for c in token.casefold() if c.isalnum()) for token in text.split()]
    return bool(words and want and normalized(want) == normalized(" ".join(w["w"] for w in words)))
