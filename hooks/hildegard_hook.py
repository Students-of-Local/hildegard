#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Hildegard agent enforcement hook (PreToolUse / PostToolUse + standalone CLI).

Supports standard agent hook JSON on stdin (Claude Code / OpenCode / Local Studio / Antigravity):
  PreToolUse (Bash):
    - Infinite-FFmpeg-Guard: blocks unbounded lavfi sources (color, anullsrc, sine, anoisesrc, etc.)
      that lack a duration cap (d=/duration=, input/output -t/-to/-frames, or -shortest with a finite input).
    - Retired-App-Guard: blocks invocations of the removed hildegard CLI app commands.
  PostToolUse (Write / Edit / Bash):
    - Automatically runs check_design.py --html on written .html files and feeds exact FIX lines back.
    - Automatically runs check_design.py --logo on written logo .svg files.
    - Enforces model-tier hand-holding (HILDEGARD_TIER=small|medium|frontier): nudges small models
      away from hand-coding large HTML/Canvas files toward Hildegard's zero-CDN JSON builders.
    - Reminds agents to run check_video.py / measure.py on newly encoded .mp4 / .wav files.

Standalone CLI check:
  python3 -B hooks/hildegard_hook.py --check path/to/file.html [--tier small|medium|frontier]
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shlex
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHECK_DESIGN = ROOT / "skills" / "hildegard-design" / "scripts" / "check_design.py"
PROSE_LINT = ROOT / "skills" / "hildegard" / "scripts" / "prose_lint.py"

VALID_TIERS = ("small", "medium", "frontier")
MAX_SMALL_HTML_BYTES = 2 * 1024 * 1024
ENV_ASSIGN_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")
UNBOUNDED_LAVFI_SOURCES = frozenset(
    {
        "color",
        "anullsrc",
        "sine",
        "anoisesrc",
        "testsrc",
        "testsrc2",
        "smptebars",
        "smptehdbars",
        "rgbtestsrc",
        "nullsrc",
        "aevalsrc",
        "yuvtestsrc",
    }
)
UNBOUNDED_LAVFI_SOURCE_RE = re.compile(
    r"(?:^|[;,\[\]])\s*(?:" + "|".join(sorted(UNBOUNDED_LAVFI_SOURCES)) + r")(?:$|[=:,])",
    re.IGNORECASE,
)
LAVFI_SPEC_DURATION_RE = re.compile(
    r"(?:^|[=:,])(?:d|duration)\s*=\s*(?:"
    r"[0-9]+(?:\.[0-9]+)?"
    r"|[0-9]{1,2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?"
    r"|\$[A-Za-z_][A-Za-z0-9_]*"
    r"|\$\{[^}]+\}"
    r")",
    re.IGNORECASE,
)
DURATION_VALUE_FLAGS = frozenset({"-t", "-to", "-frames", "-frames:v", "-frames:a", "-vframes", "-aframes"})
RETIRED_SUBCOMMANDS = frozenset({"cloud", "studio", "serve", "desktop", "voice", "render"})
CMD_WRAPPERS = frozenset({"env", "command", "exec", "nice", "time", "nohup"})
SEP_TOKENS = frozenset({"&&", "||", ";", "|", "\n"})
VIDEO_EXTS = (".mp4", ".mov", ".mkv")
AUDIO_EXTS = (".wav", ".mp3", ".m4a")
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


def _preprocess_shell(command: str) -> str:
    """Collapse POSIX backslash-newline continuations and strip true POSIX # comments, preserving newlines."""
    out: list[str] = []
    in_single = False
    in_double = False
    i = 0
    n = len(command)
    while i < n:
        ch = command[i]
        if in_single:
            out.append(ch)
            if ch == "'":
                in_single = False
            i += 1
            continue
        if in_double:
            if ch == "\\" and i + 1 < n:
                nxt = command[i + 1]
                if nxt == "\n":
                    i += 2
                    continue
                if nxt == "\r" and i + 2 < n and command[i + 2] == "\n":
                    i += 3
                    continue
                out.append(ch)
                out.append(nxt)
                i += 2
                continue
            out.append(ch)
            if ch == '"':
                in_double = False
            i += 1
            continue

        # Outside quotes
        if ch == "\\" and i + 1 < n:
            nxt = command[i + 1]
            if nxt == "\n":
                i += 2
                continue
            if nxt == "\r" and i + 2 < n and command[i + 2] == "\n":
                i += 3
                continue
            out.append(ch)
            out.append(nxt)
            i += 2
            continue
        if ch == "'":
            in_single = True
            out.append(ch)
            i += 1
            continue
        if ch == '"':
            in_double = True
            out.append(ch)
            i += 1
            continue
        if ch == "#" and (not out or out[-1] in " \t\r\n;|&"):
            while i < n and command[i] != "\n":
                i += 1
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def _split_commands(command: str) -> list[list[str]]:
    """Tokenize a shell command into quote-aware sub-commands split only on unquoted separators."""
    cleaned = _preprocess_shell(command)
    try:
        lexer = shlex.shlex(cleaned, posix=True, punctuation_chars=";&|\n")
        lexer.commenters = ""
        lexer.whitespace = " \t\r"
        lexer.whitespace_split = True
        tokens = list(lexer)
    except ValueError:
        # Unbalanced quotes: fall back to safe whitespace splitting per newline/operator.
        chunks = re.split(r"(?:&&|\|\||;|\||\n)", cleaned)
        return [c.split() for c in chunks if c.strip()]

    cmds: list[list[str]] = []
    cur: list[str] = []
    for tok in tokens:
        if tok in SEP_TOKENS or (tok and all(ch in ";|&\n" for ch in tok)):
            if cur:
                cmds.append(cur)
                cur = []
        else:
            cur.append(tok)
    if cur:
        cmds.append(cur)
    return cmds


def _unwrap_executable(argv: list[str]) -> tuple[str, list[str]]:
    """Skip leading VAR=val assignments and common wrapper commands, returning (exe_basename, rest)."""
    i = 0
    n = len(argv)
    while i < n:
        tok = argv[i]
        if ENV_ASSIGN_RE.match(tok):
            i += 1
            continue
        base = Path(tok).name.lower()
        if base in CMD_WRAPPERS:
            i += 1
            while i < n and argv[i].startswith("-"):
                flag = argv[i]
                i += 1
                if base == "env" and flag in ("-u", "--unset", "-C", "--chdir") and i < n:
                    i += 1
                elif base == "nice" and flag == "-n" and i < n:
                    i += 1
            continue
        return base, argv[i + 1 :]
    return "", []


def _has_duration_flag(opts: list[str]) -> bool:
    for i, tok in enumerate(opts):
        low = tok.lower()
        if low in DURATION_VALUE_FLAGS and i + 1 < len(opts):
            return True
        if "=" in low and low.split("=", 1)[0] in DURATION_VALUE_FLAGS:
            return True
    return False


def _is_lavfi_input(opts: list[str]) -> bool:
    for i, tok in enumerate(opts):
        low = tok.lower()
        if low == "-f" and i + 1 < len(opts) and opts[i + 1].lower() == "lavfi":
            return True
        if low == "-f=lavfi":
            return True
    return False


def _check_ffmpeg_subcommand(args: list[str]) -> str | None:
    inputs: list[tuple[list[str], str]] = []
    cur_opts: list[str] = []
    i = 0
    while i < len(args):
        tok = args[i]
        if tok == "-i" and i + 1 < len(args):
            inputs.append((cur_opts, args[i + 1]))
            cur_opts = []
            i += 2
            continue
        cur_opts.append(tok)
        i += 1
    output_opts = cur_opts

    if not inputs:
        return None

    has_output_duration = _has_duration_flag(output_opts)
    has_shortest = any(tok.lower() == "-shortest" for tok in output_opts)

    parsed: list[tuple[bool, bool]] = []  # (is_unbounded_lavfi_kind, is_input_finite)
    for in_opts, in_arg in inputs:
        if _is_lavfi_input(in_opts) and UNBOUNDED_LAVFI_SOURCE_RE.search(in_arg.strip()):
            in_finite = bool(LAVFI_SPEC_DURATION_RE.search(in_arg) or _has_duration_flag(in_opts))
            parsed.append((True, in_finite))
        else:
            parsed.append((False, True))

    any_finite_input = any(is_finite for _, is_finite in parsed)
    output_capped = has_output_duration or (has_shortest and any_finite_input)

    for is_lavfi, is_finite in parsed:
        if is_lavfi and not is_finite and not output_capped:
            return (
                "Blocked by Hildegard Infinite-FFmpeg-Guard: synthetic lavfi input "
                "(color/anullsrc/sine/anoisesrc/testsrc) has no duration cap "
                "(d=<sec>/duration=<sec> on that input, output -t/-to/-frames:v, or -shortest with a finite input) "
                "and will encode infinitely. Add :d=<seconds> on the lavfi source AND -t <total_seconds> on the "
                "output, or use montage.py 'flash': true."
            )
    return None


def check_bash_command(command: str) -> tuple[str | None, str]:
    """Return (decision, reason) where decision is 'deny' or None."""
    if not command or not isinstance(command, str):
        return None, ""

    for argv in _split_commands(command):
        exe, rest = _unwrap_executable(argv)
        if not exe:
            continue
        if exe in ("hildegard", "hildegard.exe") and rest and rest[0].lower() in RETIRED_SUBCOMMANDS:
            return (
                "deny",
                "Blocked by Hildegard Retired-App-Guard: the standalone hildegard app CLI was retired in 0.2.0. "
                "Use the scripts inside skills/ (motion.py, render_web.mjs, montage.py, voice.mjs, cinema_mix.py, build_*.mjs).",
            )
        if exe in ("ffmpeg", "ffmpeg.exe"):
            reason = _check_ffmpeg_subcommand(rest)
            if reason:
                return "deny", reason

    return None, ""


def _run_py(script: Path, *args: str) -> tuple[int, str]:
    if not script.is_file():
        return 0, ""
    try:
        proc = subprocess.run(
            [sys.executable, "-B", str(script), *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=20,
        )
    except (subprocess.TimeoutExpired, OSError):
        return 0, ""
    return proc.returncode, (proc.stdout + "\n" + proc.stderr).strip()


def _safe_regular_file(path_str: str) -> Path | None:
    """Resolve a regular non-symlink file, rejecting symlinked subdirectories."""
    if not path_str or "\x00" in path_str:
        return None
    try:
        p = Path(path_str)
        if p.is_symlink():
            return None
        if not p.is_absolute():
            cur = Path()
            for part in p.parts:
                cur = cur / part
                if cur.is_symlink():
                    return None
            resolved = p.resolve()
            if not resolved.is_relative_to(Path.cwd().resolve()):
                return None
        else:
            # Reject symlinks in nested path components while tolerating top-level OS aliases like macOS /var -> /private/var.
            for anc in (p, *p.parents):
                if len(anc.parts) <= 2:
                    break
                if anc.is_symlink():
                    return None
            resolved = p.resolve()
        if not resolved.is_file():
            return None
        return resolved
    except (OSError, ValueError):
        return None


def inspect_written_file(path_str: str, tier: str) -> list[str]:
    notes: list[str] = []
    resolved = _safe_regular_file(path_str)
    if resolved is None:
        return notes

    ext = resolved.suffix.lower()
    if ext in (".html", ".htm"):
        rc, out = _run_py(CHECK_DESIGN, "--html", str(resolved))
        if rc != 0:
            notes.append(f"[Hildegard design-hook] {resolved.name} failed check_design.py --html:\n{out[:1200]}")
        if tier == "small":
            try:
                if resolved.stat().st_size <= MAX_SMALL_HTML_BYTES:
                    text = resolved.read_text(encoding="utf-8", errors="replace")
                else:
                    text = ""
            except OSError:
                text = ""
            if text:
                lines = text.count("\n") + 1
                generated_marker = (
                    "window.__hildegardCanvas" in text
                    or "Procedural editorial focal artwork" in text
                    or "FIELD SHOWCASE" in text
                )
                if lines > 120 and not generated_marker:
                    notes.append(SMALL_MODEL_HINT.format(lines=lines))
    elif ext == ".svg":
        name_low = resolved.name.lower()
        if any(k in name_low for k in ("logo", "mark", "icon", "favicon", "monogram")):
            rc, out = _run_py(CHECK_DESIGN, "--logo", str(resolved))
            if rc != 0:
                notes.append(f"[Hildegard logo-hook] {resolved.name} failed check_design.py --logo:\n{out[:1200]}")
    elif ext in (".md", ".txt") and os.environ.get("HILDEGARD_LINT_PROSE") == "1":
        rc, out = _run_py(PROSE_LINT, str(resolved))
        if rc != 0 and out:
            notes.append(f"[Hildegard prose-hook] {resolved.name} prose_lint findings:\n{out[:1000]}")
    return notes


def _extract_media_outputs(command: str) -> tuple[list[str], list[str]]:
    video_outs: list[str] = []
    audio_outs: list[str] = []
    for argv in _split_commands(command):
        exe, rest = _unwrap_executable(argv)
        joined = " ".join(argv).lower()
        if exe in ("ffmpeg", "ffmpeg.exe"):
            # Skip tokens immediately after -i (inputs) and flag values for -f/-filter_complex_script.
            i = 0
            while i < len(rest):
                tok = rest[i]
                if tok in ("-i", "-f", "-filter_complex_script"):
                    i += 2
                    continue
                if not tok.startswith("-"):
                    low = tok.lower()
                    if low.endswith(VIDEO_EXTS):
                        video_outs.append(tok)
                    elif low.endswith(AUDIO_EXTS):
                        audio_outs.append(tok)
                i += 1
        elif any(k in joined for k in ("montage.py", "render_web.mjs", "cinema_mix.py")):
            for tok in rest:
                if tok.startswith("-"):
                    continue
                low = tok.lower()
                if low.endswith(VIDEO_EXTS):
                    video_outs.append(tok)
                elif low.endswith(AUDIO_EXTS):
                    audio_outs.append(tok)
    return video_outs, audio_outs


def inspect_bash_output(command: str, tier: str) -> list[str]:
    notes: list[str] = []
    if not command:
        return notes
    low = command.lower()
    if "ffmpeg" in low or "montage.py" in low or "render_web.mjs" in low or "cinema_mix.py" in low:
        has_check = any(k in low for k in ("check_video.py", "measure.py", "check_sync.py", "contact_sheet.py"))
        if not has_check:
            video_outs, audio_outs = _extract_media_outputs(command)
            if video_outs:
                target = video_outs[-1]
                qtarget = shlex.quote(target)
                notes.append(
                    f"[Hildegard verify-hook ({tier})] Before delivering {target}, run:\n"
                    f"  python3 -B skills/hildegard-video-edit/scripts/check_video.py {qtarget} --lufs -14\n"
                    f"  python3 -B skills/hildegard-video-edit/scripts/contact_sheet.py sheet.jpg --video {qtarget} --every 2\n"
                    "and visually inspect sheet.jpg."
                )
            elif audio_outs:
                target = audio_outs[-1]
                qtarget = shlex.quote(target)
                notes.append(
                    f"[Hildegard verify-hook ({tier})] Before delivering {target}, measure loudness and peak:\n"
                    f"  python3 -B skills/hildegard-sound/scripts/measure.py {qtarget} --lufs -14 --peak -1"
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
            print(reason, file=sys.stderr)
            return 2
        print(json.dumps({"ok": True, "decision": "allow"}))
        return 0

    if args.check_file is not None:
        tier = current_tier(args.tier)
        notes = inspect_written_file(args.check_file, tier)
        print(json.dumps({"ok": len(notes) == 0, "tier": tier, "notes": notes}))
        return 0 if not notes else 1

    try:
        raw = sys.stdin.buffer.read().decode("utf-8", errors="replace").strip()
    except OSError:
        return 0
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
        if code == 2:
            reason = out.get("hookSpecificOutput", {}).get("permissionDecisionReason")
            if reason:
                print(reason, file=sys.stderr)
    return code


if __name__ == "__main__":
    sys.exit(main())
