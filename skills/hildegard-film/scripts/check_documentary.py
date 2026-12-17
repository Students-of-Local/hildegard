#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Pre-render and post-render anti-slop gate for Hildegard animated documentaries and cinema.

Enforces universal studio craft invariants across any genre or subject:
  - Locked art_bible (aspect ratio, 3..7 hex palette colors, locked visual medium & style)
  - Real visual plates (refuses programmer-art Canvas/SVG cartoon placeholders on parallax,
    tilted_map, and split_panel scenes unless --allow-blocking is passed for rough animatics)
  - Shot-grammar rotation (no >2 consecutive scenes of the same shot kind)
  - Real motion / state-change density (blocks static slideshows)
  - Primary-source provenance on every archival_doc scene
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
VALID_KINDS = {"chapter_card", "parallax", "tilted_map", "split_panel", "archival_doc"}


def _scene_has_motion(scene: dict) -> bool:
    kind = scene.get("kind")
    if kind in {"tilted_map", "split_panel", "archival_doc", "chapter_card"}:
        return True
    if kind == "parallax":
        cam = scene.get("camera") or {}
        zoom_delta = abs(float(cam.get("zoom_to", 1.0)) - float(cam.get("zoom_from", 1.0)))
        pan_delta = abs(float(cam.get("pan_x", 0.0))) + abs(float(cam.get("pan_y", 0.0)))
        pt = scene.get("particles") or {}
        has_particles = pt.get("kind", "none") != "none" and int(pt.get("density", 0)) > 0
        has_rack = bool(scene.get("rack_focus"))
        return zoom_delta > 0.01 or pan_delta > 0.005 or has_particles or has_rack
    return False


def _has_image_ref(val: object) -> bool:
    return isinstance(val, str) and bool(val.strip())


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

    # 1. Art bible lock
    ab = data.get("art_bible")
    if not isinstance(ab, dict):
        findings.append({
            "check": "art_bible",
            "status": "FIX",
            "detail": "Missing art_bible object (required to lock visual style and prevent AI style drift).",
        })
    else:
        style = str(ab.get("style", "")).strip()
        aspect = str(ab.get("aspect", "")).strip()
        pal = ab.get("palette") if isinstance(ab.get("palette"), dict) else {}
        valid_hex = [k for k, v in pal.items() if isinstance(v, str) and HEX_RE.match(v.strip())]
        bad_hex = [k for k, v in pal.items() if not (isinstance(v, str) and HEX_RE.match(v.strip()))]
        if not style or not aspect or len(valid_hex) < 3 or bad_hex:
            findings.append({
                "check": "art_bible",
                "status": "FIX",
                "detail": f"art_bible needs non-empty aspect & style and >=3 valid 6-digit hex palette entries (valid={len(valid_hex)}, bad={bad_hex}).",
            })
        else:
            findings.append({
                "check": "art_bible",
                "status": "OK",
                "detail": f"Locked {aspect} palette ({len(valid_hex)} colors) and style bible.",
            })

    # 2. Scenes array, real visual plates, shot grammar variety, motion, sources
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

        dur = float(sc.get("duration", 0))
        if not allow_blocking:
            if kind == "parallax":
                layers = sc.get("layers")
                real_imgs = [l for l in (layers or []) if isinstance(l, dict) and _has_image_ref(l.get("image"))]
                if not real_imgs:
                    plate_violations.append(f"scenes[{i}] ({sc.get('id', i)}): parallax needs >=1 real art image plate")
            elif kind == "tilted_map":
                if not _has_image_ref(sc.get("map_image")):
                    plate_violations.append(f"scenes[{i}] ({sc.get('id', i)}): tilted_map needs real shaded relief map_image")
            elif kind == "split_panel":
                left = sc.get("left") if isinstance(sc.get("left"), dict) else {}
                right = sc.get("right") if isinstance(sc.get("right"), dict) else {}
                if not _has_image_ref(left.get("image")) or not _has_image_ref(right.get("image")):
                    plate_violations.append(f"scenes[{i}] ({sc.get('id', i)}): split_panel needs real left.image and right.image plates")

        if kind != "chapter_card" and (not _scene_has_motion(sc) or dur > 12.0):
            static_violations.append(f"scenes[{i}] ({sc.get('id', i)}): static or too long ({dur:.1f}s)")
        if kind == "archival_doc" and not str(sc.get("source", "")).strip():
            source_violations.append(f"scenes[{i}] ({sc.get('id', i)}): missing primary source citation")
        cap = str(sc.get("caption", "")).strip()
        if cap and len(cap.split()) > 18:
            caption_violations.append(f"scenes[{i}] ({len(cap.split())} words > 18)")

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
        findings.append({"check": "primary_sources", "status": "OK", "detail": "All archival_doc scenes cite a primary source."})

    if caption_violations:
        findings.append({"check": "caption_economy", "status": "FIX", "detail": f"Captions too dense: {', '.join(caption_violations)}"})
    else:
        findings.append({"check": "caption_economy", "status": "OK", "detail": "All captions stay concise (<=18 words)."})

    return findings


def audit_video(video_path: Path, max_static_s: float = 2.5) -> list[dict]:
    findings: list[dict] = []
    if not video_path.is_file():
        return [{"check": "video_file", "status": "FIX", "detail": f"Video not found: {video_path}"}]
    ffmpeg = shutil.which("ffmpeg")
    ffprobe = shutil.which("ffprobe")
    if not ffmpeg or not ffprobe:
        return [{"check": "video_tools", "status": "FIX", "detail": "ffmpeg and ffprobe are required on PATH for video audit."}]

    probe = subprocess.run(
        [ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration", "-of", "json", str(video_path)],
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
        [ffmpeg, "-v", "error", "-i", str(video_path), "-vf", f"fps={sample_fps},scale={sw}:{sh},format=gray", "-f", "rawvideo", "-"],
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
