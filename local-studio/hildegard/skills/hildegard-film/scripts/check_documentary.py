#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Pre-render and post-render anti-slop gate for Hildegard animated documentaries and cinema.

Enforces universal studio craft invariants aligned with build_doc_scene.mjs:
  - Locked art_bible (aspect ratio, canonical palette keys bg/surface/ink/accent/secondary, style)
  - Real visual plates (verifies valid base64 data:image URIs or existing local image files
    confined inside the spec directory; blocks programmer-art placeholder scenes unless
    --allow-blocking is passed for rough timing animatics)
  - Shot-grammar rotation (no >2 consecutive scenes of the same shot kind)
  - Real motion / state-change density aligned with build_doc_scene.mjs defaults
  - Primary-source provenance and required fields on every scene kind
  - Post-render frame-to-frame motion delta & blackout audit via ffmpeg

Usage:
  python3 check_documentary.py --spec doc.json [--allow-blocking] [--json]
  python3 check_documentary.py --video doc.mp4 [--spec doc.json] [--max-static-s 2.5] [--json]
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
DATA_IMG_RE = re.compile(r"^data:image/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$")
ALLOWED_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}
ALLOWED_PALETTE_KEYS = {"bg", "surface", "ink", "accent", "secondary"}
VALID_KINDS = {"chapter_card", "parallax", "tilted_map", "split_panel", "archival_doc"}


def _safe_float(val: object, default: float) -> float | None:
    if val is None:
        return default
    if isinstance(val, bool) or not isinstance(val, (int, float)):
        return None
    return float(val)


def _scene_has_motion(scene: dict) -> bool:
    kind = scene.get("kind")
    if kind in {"tilted_map", "split_panel", "archival_doc", "chapter_card"}:
        return True
    if kind == "parallax":
        cam = scene.get("camera") if isinstance(scene.get("camera"), dict) else {}
        # Align defaults with build_doc_scene.mjs (zoom 1.02->1.12, pan_x -0.04, pan_y -0.01)
        z_from = _safe_float(cam.get("zoom_from"), 1.02)
        z_to = _safe_float(cam.get("zoom_to"), 1.12)
        pan_x = _safe_float(cam.get("pan_x"), -0.04)
        pan_y = _safe_float(cam.get("pan_y"), -0.01)
        if z_from is None or z_to is None or pan_x is None or pan_y is None:
            return False
        zoom_delta = abs(z_to - z_from)
        pan_delta = abs(pan_x) + abs(pan_y)
        pt = scene.get("particles") if isinstance(scene.get("particles"), dict) else {}
        p_density = _safe_float(pt.get("density"), 40.0 if pt.get("kind", "none") != "none" else 0.0)
        has_particles = pt.get("kind", "none") != "none" and (p_density or 0.0) > 0
        has_rack = isinstance(scene.get("rack_focus"), dict)
        return zoom_delta > 0.01 or pan_delta > 0.005 or has_particles or has_rack
    return False


def _validate_image_ref(val: object, base_dir: Path) -> str | None:
    """Returns None when valid, or an error string."""
    if not isinstance(val, str) or not val.strip():
        return "missing image reference"
    s = val.strip()
    if s.startswith("data:"):
        return None if DATA_IMG_RE.match(s) else "invalid base64 data:image URI"
    if len(s) > 400:
        return "image path exceeds 400 chars"
    p = Path(s)
    if p.is_absolute() or s.startswith("~"):
        return f"absolute image path rejected ({s})"
    real_base = base_dir.resolve()
    cand = real_base / p
    if not cand.exists():
        return f"image file not found ({s})"
    real_full = cand.resolve()
    try:
        real_full.relative_to(real_base)
    except ValueError:
        return f"image path escapes spec directory ({s})"
    if not real_full.is_file():
        return f"image path is not a file ({s})"
    if real_full.suffix.lower() not in ALLOWED_EXTS:
        return f"unsupported image extension ({real_full.suffix})"
    return None


def audit_spec(spec_path: Path, allow_blocking: bool = False) -> list[dict]:
    findings: list[dict] = []
    if not spec_path.is_file():
        return [{"check": "spec_file", "status": "FIX", "detail": f"Spec not found: {spec_path}"}]
    try:
        data = json.loads(spec_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [{"check": "spec_json", "status": "FIX", "detail": f"Invalid JSON: {exc}"}]
    if not isinstance(data, dict):
        return [{"check": "spec_root", "status": "FIX", "detail": "Spec root must be a JSON object"}]

    base_dir = spec_path.resolve().parent

    # 1. Art bible lock (aligned with build_doc_scene.mjs canonical palette keys)
    ab = data.get("art_bible")
    if not isinstance(ab, dict):
        findings.append({
            "check": "art_bible",
            "status": "FIX",
            "detail": "Missing art_bible object (required to lock visual style and prevent AI style drift).",
        })
    else:
        style = str(ab.get("style", "")).strip() if isinstance(ab.get("style"), str) else ""
        aspect = str(ab.get("aspect", "")).strip() if isinstance(ab.get("aspect"), str) else ""
        pal = ab.get("palette") if isinstance(ab.get("palette"), dict) else {}
        unknown_keys = sorted(k for k in pal if k not in ALLOWED_PALETTE_KEYS)
        valid_hex = [k for k, v in pal.items() if k in ALLOWED_PALETTE_KEYS and isinstance(v, str) and HEX_RE.match(v.strip())]
        bad_hex = [k for k, v in pal.items() if k in ALLOWED_PALETTE_KEYS and not (isinstance(v, str) and HEX_RE.match(v.strip()))]
        if not style or not aspect or unknown_keys or len(valid_hex) < 3 or bad_hex:
            findings.append({
                "check": "art_bible",
                "status": "FIX",
                "detail": (
                    f"art_bible needs non-empty aspect & style, >=3 valid canonical palette keys "
                    f"(bg, surface, ink, accent, secondary), and no unknown keys "
                    f"(valid={len(valid_hex)}, unknown={unknown_keys}, bad={bad_hex})."
                ),
            })
        else:
            findings.append({
                "check": "art_bible",
                "status": "OK",
                "detail": f"Locked {aspect} palette ({len(valid_hex)} canonical colors) and style bible.",
            })

    # 2. Scenes array, real visual plates, required fields, shot grammar variety, motion
    scenes = data.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        findings.append({"check": "scenes", "status": "FIX", "detail": "scenes must be a non-empty list."})
        return findings

    streak_kind = None
    streak_len = 0
    max_streak = 0
    bad_kinds: list[str] = []
    plate_violations: list[str] = []
    static_violations: list[str] = []
    source_violations: list[str] = []
    caption_violations: list[str] = []

    for i, sc in enumerate(scenes):
        if not isinstance(sc, dict):
            bad_kinds.append(f"scenes[{i}]")
            continue
        kind = sc.get("kind")
        if kind not in VALID_KINDS:
            bad_kinds.append(f"scenes[{i}]={kind!r}")
        if kind == streak_kind:
            streak_len += 1
        else:
            streak_kind = kind
            streak_len = 1
        max_streak = max(max_streak, streak_len)

        dur = _safe_float(sc.get("duration"), 3.5)
        if dur is None or dur < 0.8 or dur > 30.0:
            static_violations.append(f"scenes[{i}] ({sc.get('id', i)}): invalid duration {sc.get('duration')!r}")
            dur = 0.0

        if kind == "chapter_card":
            if not isinstance(sc.get("title"), str) or not sc["title"].strip():
                source_violations.append(f"scenes[{i}] ({sc.get('id', i)}): chapter_card requires non-empty title")
            if sc.get("backdrop_image") is not None and not allow_blocking:
                err = _validate_image_ref(sc.get("backdrop_image"), base_dir)
                if err:
                    plate_violations.append(f"scenes[{i}].backdrop_image: {err}")

        if not allow_blocking:
            if kind == "parallax":
                layers = sc.get("layers")
                if not isinstance(layers, list) or not layers:
                    plate_violations.append(f"scenes[{i}] ({sc.get('id', i)}): parallax requires non-empty layers list")
                else:
                    img_layers = [l for l in layers if isinstance(l, dict) and l.get("image") is not None]
                    if not img_layers:
                        plate_violations.append(f"scenes[{i}] ({sc.get('id', i)}): parallax needs >=1 real art image plate")
                    for j, l in enumerate(layers):
                        if isinstance(l, dict) and l.get("image") is not None:
                            err = _validate_image_ref(l.get("image"), base_dir)
                            if err:
                                plate_violations.append(f"scenes[{i}].layers[{j}].image: {err}")
            elif kind == "tilted_map":
                err = _validate_image_ref(sc.get("map_image"), base_dir)
                if err:
                    plate_violations.append(f"scenes[{i}].map_image: {err}")
            elif kind == "split_panel":
                left = sc.get("left") if isinstance(sc.get("left"), dict) else {}
                right = sc.get("right") if isinstance(sc.get("right"), dict) else {}
                err_l = _validate_image_ref(left.get("image"), base_dir)
                err_r = _validate_image_ref(right.get("image"), base_dir)
                if err_l:
                    plate_violations.append(f"scenes[{i}].left.image: {err_l}")
                if err_r:
                    plate_violations.append(f"scenes[{i}].right.image: {err_r}")

        if kind != "chapter_card" and (not _scene_has_motion(sc) or dur > 12.0):
            static_violations.append(f"scenes[{i}] ({sc.get('id', i)}): static or too long ({dur:.1f}s)")
        if kind == "archival_doc":
            if not isinstance(sc.get("heading"), str) or not sc["heading"].strip():
                source_violations.append(f"scenes[{i}] ({sc.get('id', i)}): archival_doc requires heading")
            lines = sc.get("lines")
            if not isinstance(lines, list) or not lines or len(lines) > 8:
                source_violations.append(f"scenes[{i}] ({sc.get('id', i)}): archival_doc requires 1..8 lines")
            if not isinstance(sc.get("source"), str) or not sc["source"].strip():
                source_violations.append(f"scenes[{i}] ({sc.get('id', i)}): missing primary source citation")
        cap = sc.get("caption", "")
        if isinstance(cap, str) and cap.strip() and len(cap.strip().split()) > 18:
            caption_violations.append(f"scenes[{i}] ({len(cap.strip().split())} words > 18)")

    if bad_kinds:
        findings.append({"check": "scene_kinds", "status": "FIX", "detail": f"Invalid scene kinds: {', '.join(bad_kinds)}"})
    else:
        findings.append({"check": "scene_kinds", "status": "OK", "detail": f"{len(scenes)} valid studio scenes."})

    if plate_violations:
        findings.append({"check": "real_art_plates", "status": "FIX", "detail": "; ".join(plate_violations)})
    else:
        findings.append({"check": "real_art_plates", "status": "OK", "detail": "All visual scenes use real art-directed plates or relief maps."})

    if max_streak > 2:
        findings.append({
            "check": "shot_variety",
            "status": "FIX",
            "detail": f"Found {max_streak} consecutive scenes of the same kind (limit <=2 to prevent slideshow fatigue).",
        })
    else:
        findings.append({"check": "shot_variety", "status": "OK", "detail": f"Max consecutive identical shot kind: {max_streak} (<=2)."})

    if static_violations:
        findings.append({"check": "motion_density", "status": "FIX", "detail": "; ".join(static_violations)})
    else:
        findings.append({"check": "motion_density", "status": "OK", "detail": "All scenes have real camera, depth, or state motion."})

    if source_violations:
        findings.append({"check": "primary_sources", "status": "FIX", "detail": "; ".join(source_violations)})
    else:
        findings.append({"check": "primary_sources", "status": "OK", "detail": "All scene titles, archival docs, and primary sources are present."})

    if caption_violations:
        findings.append({"check": "caption_economy", "status": "FIX", "detail": f"Captions too dense: {', '.join(caption_violations)}"})
    else:
        findings.append({"check": "caption_economy", "status": "OK", "detail": "All captions stay concise (<=18 words)."})

    return findings


def audit_video(video_path: Path, max_static_s: float = 2.5) -> list[dict]:
    findings: list[dict] = []
    resolved = video_path.resolve()
    if not resolved.is_file():
        return [{"check": "video_file", "status": "FIX", "detail": f"Video not found: {video_path}"}]
    ffmpeg = shutil.which("ffmpeg")
    ffprobe = shutil.which("ffprobe")
    if not ffmpeg or not ffprobe:
        return [{"check": "video_tools", "status": "FIX", "detail": "ffmpeg and ffprobe are required on PATH for video audit."}]

    # Prefix file: protocol on resolved absolute path so '-' or ':' in filenames cannot act as CLI options/protocols
    safe_input = f"file:{resolved}"
    probe = subprocess.run(
        [ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration", "-of", "json", "-i", safe_input],
        capture_output=True,
        text=True,
        check=False,
    )
    if probe.returncode != 0:
        return [{"check": "video_probe", "status": "FIX", "detail": f"ffprobe failed: {probe.stderr.strip()}"}]
    streams = json.loads(probe.stdout).get("streams", [])
    if not streams:
        return [{"check": "video_probe", "status": "FIX", "detail": "No video stream found."}]
    w = int(streams[0].get("width", 0))
    h = int(streams[0].get("height", 0))
    findings.append({"check": "video_stream", "status": "OK", "detail": f"{w}x{h} ({w / max(1, h):.2f}:1)"})

    sw, sh = 160, 90
    sample_fps = 2.0
    raw = subprocess.run(
        [ffmpeg, "-v", "error", "-i", safe_input, "-vf", f"fps={sample_fps},scale={sw}:{sh},format=gray", "-f", "rawvideo", "-"],
        capture_output=True,
        check=False,
    )
    if raw.returncode != 0:
        return findings + [{"check": "video_decode", "status": "FIX", "detail": "ffmpeg frame decode failed."}]
    frame_bytes = sw * sh
    buf = raw.stdout
    n_frames = len(buf) // frame_bytes
    if n_frames < 2:
        return findings + [{"check": "video_motion", "status": "FIX", "detail": "Video too short (<2 sampled frames)."}]

    static_run = 0
    max_static_run = 0
    mid_black_frames = 0
    deltas: list[float] = []

    prev = buf[0:frame_bytes]
    for i in range(1, n_frames):
        cur = buf[i * frame_bytes : (i + 1) * frame_bytes]
        mean_luma = sum(cur) / frame_bytes
        if 1 < i < n_frames - 2 and mean_luma < 3.5:
            mid_black_frames += 1
        diff = sum(abs(a - b) for a, b in zip(cur, prev)) / frame_bytes
        deltas.append(diff)
        if diff < 0.35:
            static_run += 1
            max_static_run = max(max_static_run, static_run)
        else:
            static_run = 0
        prev = cur

    max_static_found = max_static_run / sample_fps
    avg_delta = sum(deltas) / max(1, len(deltas))
    if max_static_found > max_static_s:
        findings.append({
            "check": "video_motion",
            "status": "FIX",
            "detail": f"Detected static slideshow segment of {max_static_found:.1f}s (limit <= {max_static_s:.1f}s; avg delta {avg_delta:.2f}).",
        })
    else:
        findings.append({
            "check": "video_motion",
            "status": "OK",
            "detail": f"Active visual motion verified (max static run {max_static_found:.1f}s <= {max_static_s:.1f}s; avg frame delta {avg_delta:.2f}).",
        })

    if mid_black_frames > 2:
        findings.append({
            "check": "video_blackouts",
            "status": "FIX",
            "detail": f"Detected {mid_black_frames} unexpected black frames mid-film.",
        })
    else:
        findings.append({"check": "video_blackouts", "status": "OK", "detail": f"No unexpected blackouts ({mid_black_frames} transition frames)."})

    return findings


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Anti-slop documentary storyboard and video gate.")
    parser.add_argument("--spec", type=Path, help="Path to documentary JSON spec")
    parser.add_argument("--video", type=Path, help="Path to rendered documentary MP4")
    parser.add_argument("--allow-blocking", action="store_true", help="Allow missing art plates for rough timing animatics only")
    parser.add_argument("--max-static-s", type=float, default=2.5, help="Max allowed consecutive static seconds in video")
    parser.add_argument("--json", action="store_true", dest="as_json", help="Emit JSON output")
    args = parser.parse_args(argv)

    if not args.spec and not args.video:
        parser.error("Provide --spec, --video, or both.")

    findings: list[dict] = []
    if args.spec:
        findings.extend(audit_spec(args.spec, allow_blocking=args.allow_blocking))
    if args.video:
        findings.extend(audit_video(args.video, max_static_s=args.max_static_s))

    ok = all(f["status"] == "OK" for f in findings)
    if args.as_json:
        print(json.dumps({"ok": ok, "result": "clean" if ok else "FIX", "findings": findings}, indent=2))
    else:
        for f in findings:
            print(f"{f['check']}: {f['status']} - {f['detail']}")
        print("RESULT: clean" if ok else "RESULT: FIX")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
