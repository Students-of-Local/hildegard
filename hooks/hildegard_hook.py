#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Hildegard agent enforcement hook (PreToolUse / PostToolUse + standalone CLI).

Supports standard agent hook JSON on stdin (Claude Code / OpenCode / Local Studio / Antigravity):
  PreToolUse (Bash):
    - Infinite-FFmpeg-Guard: blocks unbounded lavfi sources (color=, anullsrc=, sine=, anoisesrc=)
      that lack a duration cap (:d=, duration=, -t, or -shortest) before ffmpeg burns gigabytes.
    - Retired-App-Guard: blocks invocations of the removed hildegard CLI app commands.
  PostToolUse (Write / Edit / Bash):
    - Automatically runs check_design.py --html on written .html files and feeds exact FIX lines back.
    - Automatically runs check_design.py --logo on written logo .svg files.
    - Enforces model-tier hand-holding (HILDEGARD_TIER=small|medium|frontier): nudges small models
      away from hand-coding large HTML/Canvas files toward Hildegard's zero-CDN JSON builders.
    - Reminds agents to run check_video.py / measure.py on newly encoded .mp4 / .wav files.

Standalone CLI check:
  python3 hooks/hildegard_hook.py --check path/to/file.html [--tier small|medium|frontier]
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHECK_DESIGN = ROOT / "skills" / "hildegard-design" / "scripts" / "check_design.py"
PROSE_LINT = ROOT / "skills" / "hildegard" / "scripts" / "prose_lint.py"

VALID_TIERS = ("small", "medium", "frontier")
UNBOUNDED_LAVFI_RE = re.compile(
    r"-f\s+lavfi\b[^;|&]*?-i\s+['\"]?(?:color|anullsrc|sine|anoisesrc|testsrc2?)=",
    re.IGNORECASE,
)
LAVFI_DURATION_RE = re.compile(
    r"(?::d(?:uration)?=\s*[0-9.]+|\b-t\s+[0-9.]+|\b-to\s+[0-9.]+|\b-frames(?::v)?\s+\d+|\b-shortest\b)",
    re.IGNORECASE,
)
RETIRED_CLI_RE = re.compile(
    r"(?:^|[;&|]\s*)hildegard\s+(?:cloud|studio|serve|desktop|voice|render)\b",
    re.IGNORECASE,
)
MEDIA_OUT_RE = re.compile(r"\b([^\s'\"|;&]+\.(?:mp4|mov|mkv|wav|mp3|m4a))\b", re.IGNORECASE)
SMALL_MODEL_HINT = (
    "[Hildegard Tier: small] You wrote a large raw HTML/Canvas file ({lines} lines). "
    "Small models get far higher reliability and visual polish by emitting a 10-20 line JSON spec "
    "into a zero-CDN Hildegard builder instead:\n"
    "- Site/poster/showcase: node skills/hildegard-design/scripts/build_editorial.mjs spec.json out.html\n"
    "- Data explainer video: node skills/hildegard-motion/scripts/build_explainer.mjs spec.json out.html\n"
    "- Kinetic launch reel:  node skills/hildegard-motion/scripts/build_launch_reel.mjs spec.json out.html\n"
    "- Voxel sprite-stack:   node skills/hildegard-motion/scripts/build_sprite_stack.mjs spec.json out.html\n"
    "- 3D particle morphs:   node skills/hildegard-motion/scripts/build_particles.mjs spec.json out.html"
)


def current_tier(override: str | None = None) -> str:
    raw = (override or os.environ.get("HILDEGARD_TIER") or "medium").strip().lower()
    return raw if raw in VALID_TIERS else "medium"


def check_bash_command(command: str) -> tuple[str | None, str]:
    """Return (decision, reason) where decision is 'deny' or None."""
    if not command or not isinstance(command, str):
        return None, ""

    if RETIRED_CLI_RE.search(command):
        return (
            "deny",
            "Blocked by Hildegard Retired-App-Guard: the standalone hildegard app CLI was retired in 0.2.0. "
            "Use the scripts inside skills/ (motion.py, render_web.mjs, montage.py, voice.mjs, cinema_mix.py, build_*.mjs).",
        )

    # Infinite-FFmpeg-Guard: inspect each ffmpeg command segment separated by &&, ||, ;, or newline.
    for seg in re.split(r"(?:&&|\|\||;|\n)", command):
        if "ffmpeg" not in seg.lower():
            continue
        if UNBOUNDED_LAVFI_RE.search(seg) and not LAVFI_DURATION_RE.search(seg):
            return (
                "deny",
                "Blocked by Hildegard Infinite-FFmpeg-Guard: synthetic lavfi input (color=/anullsrc=/sine=/anoisesrc=) "
                "has no duration cap (:d=<sec>, -t <sec>, -frames:v N, or -shortest) and will encode infinitely. "
                "Add :d=<seconds> on the lavfi source AND -t <total_seconds> on the output, or use montage.py 'flash': true.",
            )

    return None, ""


def _run_py(script: Path, *args: str) -> tuple[int, str]:
    if not script.is_file():
        return 0, ""
    proc = subprocess.run(
        [sys.executable, "-B", str(script), *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=20,
    )
    return proc.returncode, (proc.stdout + "\n" + proc.stderr).strip()


def inspect_written_file(path_str: str, tier: str) -> list[str]:
    notes: list[str] = []
    if not path_str:
        return notes
    p = Path(path_str)
    if not p.is_file() or p.is_symlink():
        return notes

    ext = p.suffix.lower()
    if ext in (".html", ".htm"):
        rc, out = _run_py(CHECK_DESIGN, "--html", str(p))
        if rc != 0:
            notes.append(f"[Hildegard design-hook] {p.name} failed check_design.py --html:\n{out[:1200]}")
        if tier == "small":
            try:
                text = p.read_text(encoding="utf-8", errors="replace")
            except OSError:
                text = ""
            lines = text.count("\n") + 1
            generated_marker = (
                "window.__hildegardCanvas" in text
                or "Procedural editorial focal artwork" in text
                or "FIELD SHOWCASE" in text
            )
            if lines > 120 and not generated_marker:
                notes.append(SMALL_MODEL_HINT.format(lines=lines))
    elif ext == ".svg":
        name_low = p.name.lower()
        if any(k in name_low for k in ("logo", "mark", "icon", "favicon", "monogram")):
            rc, out = _run_py(CHECK_DESIGN, "--logo", str(p))
            if rc != 0:
                notes.append(f"[Hildegard logo-hook] {p.name} failed check_design.py --logo:\n{out[:1200]}")
    elif ext in (".md", ".txt") and os.environ.get("HILDEGARD_LINT_PROSE") == "1":
        rc, out = _run_py(PROSE_LINT, str(p))
        if rc != 0 and out:
            notes.append(f"[Hildegard prose-hook] {p.name} prose_lint findings:\n{out[:1000]}")
    return notes


def inspect_bash_output(command: str, tier: str) -> list[str]:
    notes: list[str] = []
    if not command:
        return notes
    low = command.lower()
    if "ffmpeg" in low or "montage.py" in low or "render_web.mjs" in low or "cinema_mix.py" in low:
        has_check = any(k in low for k in ("check_video.py", "measure.py", "check_sync.py", "contact_sheet.py"))
        if not has_check:
            outs = MEDIA_OUT_RE.findall(command)
            video_outs = [o for o in outs if o.lower().endswith((".mp4", ".mov", ".mkv"))]
            audio_outs = [o for o in outs if o.lower().endswith((".wav", ".mp3", ".m4a"))]
            if video_outs:
                target = video_outs[-1]
                notes.append(
                    f"[Hildegard verify-hook ({tier})] Before delivering {target}, run:\n"
                    f"  python3 skills/hildegard-video-edit/scripts/check_video.py {target} --lufs -14\n"
                    f"  python3 skills/hildegard-video-edit/scripts/contact_sheet.py sheet.jpg --video {target} --every 2\n"
                    "and visually inspect sheet.jpg."
                )
            elif audio_outs:
                target = audio_outs[-1]
                notes.append(
                    f"[Hildegard verify-hook ({tier})] Before delivering {target}, measure loudness and peak:\n"
                    f"  python3 skills/hildegard-sound/scripts/measure.py {target} --lufs -14 --peak -1"
                )
    return notes


def handle_event(payload: dict, tier_override: str | None = None) -> tuple[int, dict]:
    tier = current_tier(tier_override)
    event = str(payload.get("hook_event_name") or payload.get("event") or "")
    tool = str(payload.get("tool_name") or "")
    inp = payload.get("tool_input") or {}
    if not isinstance(inp, dict):
        inp = {}

    if event == "PreToolUse" or (not event and tool.lower() == "bash"):
        if tool.lower() == "bash":
            decision, reason = check_bash_command(str(inp.get("command") or ""))
            if decision == "deny":
                return 2, {
                    "hookSpecificOutput": {
                        "hookEventName": "PreToolUse",
                        "permissionDecision": "deny",
                        "permissionDecisionReason": reason,
                    }
                }
        return 0, {}

    # PostToolUse inspection
    notes: list[str] = []
    if tool.lower() in ("write", "edit", "multiedit", "patch", "apply_patch"):
        fpath = str(inp.get("file_path") or inp.get("filePath") or inp.get("path") or "")
        notes.extend(inspect_written_file(fpath, tier))
    elif tool.lower() == "bash":
        notes.extend(inspect_bash_output(str(inp.get("command") or ""), tier))

    if notes:
        return 0, {
            "hookSpecificOutput": {
                "hookEventName": "PostToolUse",
                "additionalContext": "\n\n".join(notes),
            }
        }
    return 0, {}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Hildegard pre/post agent hook and standalone file checker.")
    ap.add_argument("--check", dest="check_file", help="Run PostToolUse checks directly on a file path.")
    ap.add_argument("--check-bash", dest="check_bash", help="Run PreToolUse Bash guard on a command string.")
    ap.add_argument("--tier", choices=VALID_TIERS, default=None, help="Override model tier (small|medium|frontier).")
    args = ap.parse_args(argv)

    if args.check_bash is not None:
        decision, reason = check_bash_command(args.check_bash)
        if decision == "deny":
            print(json.dumps({"ok": False, "decision": "deny", "reason": reason}))
            return 2
        print(json.dumps({"ok": True, "decision": "allow"}))
        return 0

    if args.check_file is not None:
        tier = current_tier(args.tier)
        notes = inspect_written_file(args.check_file, tier)
        print(json.dumps({"ok": len(notes) == 0, "tier": tier, "notes": notes}))
        return 0 if not notes else 1

    raw = sys.stdin.read().strip()
    if not raw:
        return 0
    try:
        payload = json.loads(raw)
    except json.JSONDecodeError:
        return 0
    if not isinstance(payload, dict):
        return 0
    code, out = handle_event(payload, args.tier)
    if out:
        print(json.dumps(out))
    return code


if __name__ == "__main__":
    sys.exit(main())
