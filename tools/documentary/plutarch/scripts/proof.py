# SPDX-License-Identifier: MIT
"""Documentary evidence shared by the editor, renderer and independent checks."""
from functools import lru_cache
import hashlib
import json
import os
import re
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


def current_voice(meta, settings, wav, text):
    tags = voice_tags(settings)
    if meta and settings.get("engine") == "cmd" and not os.environ.get("PLUTARCH_NARRATOR_CMD"):
        # A fresh process can verify an existing recording without access to the synthesis command.
        try: stored = json.loads(meta.get("tag", ""))
        except (ValueError, TypeError): return False
        if not isinstance(stored, dict) or not re.fullmatch(r"sha256:[0-9a-f]{64}", str(stored.pop("cmd", ""))):
            return False
        if json.dumps({**stored, "cmd": None}, sort_keys=True) != tags[0]: return False
        tags = (meta["tag"],)
    return (meta and os.path.isfile(wav) and os.path.getsize(wav) > 0
            and meta.get("tag") in tags and meta.get("text") == text
            and meta.get("wav_sha256") == fingerprint(wav)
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


def mix_inputs(plan):
    paths = {"out/plan.json", "sfx/impact.wav", "sfx/riser.wav",
             (plan.get("music") or {}).get("file") or "music/synth.wav"}
    paths.update(q[k] for q in plan["audio"] for k in ("file", "vocals") if q.get(k))
    return {p: recording(p) if os.path.isfile(p) else None for p in paths}


def scene_receipt(plan, scene, movie):
    inputs = {key: plan[key] for key in ("size", "fps", "accent", "title", "credits")}
    inputs["scene"] = scene
    inputs["captions"] = [c for c in plan["captions"]
                          if c["t0"] - 0.1 <= scene["t1"] and c["off"] + 0.25 >= scene["t0"]]
    inputs["tags"] = [t for t in plan["tags"] if t["t0"] <= scene["t1"] and t["t1"] >= scene["t0"]]
    paths = [KIT / "render.py", *(KIT.parent / "fonts").glob("*.ttf")]
    if scene["type"] in ("chart", "arena") or scene.get("bg") == "pulse": paths.append(Path("out/sync.json"))
    if scene["type"] == "arena": paths.append(Path("out/env.npz"))
    if scene.get("custom"): paths.append(Path("custom.py"))
    inputs["assets"] = {p.name: recording(p) if p.is_file() else None for p in paths}
    return {"inputs": hashlib.sha256(json.dumps(inputs, sort_keys=True).encode()).hexdigest(),
            "encoded": fingerprint(movie)}


def caption_matches(want, heard):
    return corroborates(want, [{"w": word} for word in heard.split()])


def vertical(stream):
    return all(stream.get(k) == v for k, v in dict(codec_name="h264", width=1080, height=1920,
                                                  r_frame_rate="30/1", pix_fmt="yuv420p").items())
