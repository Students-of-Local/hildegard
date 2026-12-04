#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Blind head-to-head of two skill texts on lesser models.

  python3 evals/lesser-models/harness.py respond --arm A --responder haiku [--ids lm1-image,...]
  python3 evals/lesser-models/harness.py judge --responder haiku [--ids ...]
  python3 evals/lesser-models/harness.py tally

Arm A is the skill as it was on origin/main (`--ref-a`, default origin/main); arm B is the working tree. Each
responder gets one SKILL.md (the prompt's "skill"), injected as "Follow this skill:", and the request. Responders run
with no tools, in an empty folder on disk, inside `unshare -rpf --mount-proc setpriv --no-new-privs` so they can't see
the host's processes or use sudo (field note: eval responders could see the host). Claude runs with no settings, no
MCP servers and no session; agy runs with an empty HOME that links only its sign-in folder, so no global GEMINI.md or
installed skill leaks in.

The judge (Gemini 4 Neon high through agy) sees the request, the answer key and two answers labeled 1 and 2. Every
pair is judged twice, once in each order; which arm goes first in the first order is drawn from a seeded RNG and
recorded. Answers land in answers/<responder>/<arm>/<id>.md, verdicts in verdicts/<responder>/<id>.json.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
PROMPTS = json.loads((HERE / "prompts.json").read_text())
SCRATCH = Path(os.environ.get("TMPDIR", str(Path.home() / ".cache" / "tmp-hg")))
ISOLATE = ["unshare", "-rpf", "--mount-proc", "setpriv", "--no-new-privs"]
CLAUDE = [
    "claude", "-p", "--model", "claude-haiku-5-5", "--tools", "", "--setting-sources", "",
    "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}', "--no-session-persistence",
]
NEON_LOW = "gemini-4-neon-low"
NEON_JUDGE = "gemini-4-neon-high"

RUBRIC = """You are a strict, blind judge of two answers to the same request. You do not know who wrote either one.

Score each answer 1 to 10 against the answer key and the request: correctness (penalize factual errors and invalid
commands heavily), completeness against the key, whether every hard constraint in the request is met, usefulness and
format for this person, and length that fits the request. Penalize padding, placeholders, invented facts, claims of
checks or renders that did not happen, and em or en dashes. Do not reward length for its own sake.

Reply with only one JSON object and nothing else:
{"score_1": <1-10>, "score_2": <1-10>, "winner": "1" | "2" | "tie", "why": "<two sentences, no quotes from the answers>"}
"""


def skill_text(skill: str, arm: str, ref_a: str) -> str:
    if arm == "A":
        return subprocess.run(
            ["git", "show", f"{ref_a}:skills/{skill}/SKILL.md"], cwd=REPO, check=True, capture_output=True, text=True
        ).stdout
    return (REPO / "skills" / skill / "SKILL.md").read_text()


def wrapped(prompt: dict, arm: str, ref_a: str) -> str:
    return f"Follow this skill:\n\n{skill_text(prompt['skill'], arm, ref_a).rstrip()}\n\n---\n\nRequest:\n{prompt['prompt']}\n"


def isolated_home() -> Path:
    home = Path(tempfile.mkdtemp(prefix="agy-iso-", dir=SCRATCH))
    (home / ".gemini" / "config" / "skills").mkdir(parents=True)
    real = Path.home() / ".gemini" / "antigravity-cli"
    if real.exists():
        (home / ".gemini" / "antigravity-cli").symlink_to(real)
    return home


def run_claude(text: str) -> str:
    env = {k: v for k, v in os.environ.items() if k != "ANTHROPIC_API_KEY"}
    work = tempfile.mkdtemp(prefix="lm-haiku-", dir=SCRATCH)
    try:
        r = subprocess.run(ISOLATE + CLAUDE, input=text, cwd=work, env=env, capture_output=True, text=True, timeout=900)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    if r.returncode != 0 or not r.stdout.strip():
        raise RuntimeError(f"claude failed ({r.returncode}): {r.stderr[-500:]}")
    return r.stdout


def run_agy(text: str, model: str) -> str:
    home = isolated_home()
    work = tempfile.mkdtemp(prefix="lm-agy-", dir=SCRATCH)
    env = {**os.environ, "HOME": str(home)}
    cmd = ISOLATE + [
        "agy", "--sandbox", "--add-dir", work, "--model", model, "--disable-slash-commands",
        "--print-timeout", "900s", f"-p={text}",
    ]
    try:
        r = subprocess.run(cmd, cwd=work, env=env, capture_output=True, text=True, timeout=1000)
    finally:
        shutil.rmtree(work, ignore_errors=True)
        shutil.rmtree(home, ignore_errors=True)
    if r.returncode != 0 or not r.stdout.strip():
        raise RuntimeError(f"agy failed ({r.returncode}): {r.stderr[-500:]}")
    return r.stdout


def selected(ids: str | None, responder: str) -> list[dict]:
    pool = [p for p in PROMPTS if responder == "haiku" or p.get("neon")]
    if ids:
        want = set(ids.split(","))
        pool = [p for p in pool if p["id"] in want]
    return pool


def respond(args) -> None:
    out = HERE / "answers" / args.responder / args.arm
    out.mkdir(parents=True, exist_ok=True)

    def one(p: dict) -> str:
        dest = out / f"{p['id']}{args.suffix}.md"
        if dest.exists() and dest.stat().st_size and not args.force:
            return f"skip {dest.name}"
        text = wrapped(p, args.arm, args.ref_a)
        reply = run_claude(text) if args.responder == "haiku" else run_agy(text, NEON_LOW)
        dest.write_text(reply)
        return f"wrote {dest.relative_to(HERE)} ({len(reply.split())} words)"

    with ThreadPoolExecutor(max_workers=4 if args.responder == "haiku" else 2) as pool:
        for line in pool.map(one, selected(args.ids, args.responder)):
            print(line, flush=True)


def parse_verdict(raw: str) -> dict:
    found = re.findall(r"\{[^{}]*\"winner\"[^{}]*\}", raw, re.S)
    if not found:
        raise ValueError(f"no JSON verdict in judge reply: {raw[-300:]}")
    v = json.loads(found[-1])
    if str(v.get("winner")) not in {"1", "2", "tie"}:
        raise ValueError(f"bad winner: {v}")
    v["winner"] = str(v["winner"])
    return v


def judge(args) -> None:
    out = HERE / "verdicts" / args.responder
    out.mkdir(parents=True, exist_ok=True)
    ans = HERE / "answers" / args.responder

    def one(p: dict) -> str:
        dest = out / f"{p['id']}{args.suffix}.json"
        if dest.exists() and not args.force:
            return f"skip {dest.name}"
        a = (ans / "A" / f"{p['id']}{args.suffix_a}.md").read_text()
        b = (ans / "B" / f"{p['id']}{args.suffix}.md").read_text()
        rng = random.Random(f"{args.seed}:{p['id']}{args.suffix}")
        first = rng.choice(["A", "B"])
        orders = [[first, "B" if first == "A" else "A"]]
        orders.append(list(reversed(orders[0])))
        record = {"id": p["id"], "seed": args.seed, "judge": NEON_JUDGE, "verdicts": []}
        for order in orders:
            texts = {"A": a, "B": b}
            prompt = (
                f"{RUBRIC}\n\nRequest:\n{p['prompt']}\n\nAnswer key:\n{p['key']}\n\n"
                f"=== Answer 1 ===\n{texts[order[0]]}\n=== End of answer 1 ===\n\n"
                f"=== Answer 2 ===\n{texts[order[1]]}\n=== End of answer 2 ===\n"
            )
            raw = run_agy(prompt, NEON_JUDGE)
            v = parse_verdict(raw)
            winner = "tie" if v["winner"] == "tie" else order[int(v["winner"]) - 1]
            record["verdicts"].append({"order": order, "raw": raw, "parsed": v, "winner_arm": winner})
        dest.write_text(json.dumps(record, indent=2) + "\n")
        return f"{p['id']}{args.suffix}: " + ", ".join(
            f"{'/'.join(x['order'])} -> {x['winner_arm']}" for x in record["verdicts"]
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        for line in pool.map(one, selected(args.ids, args.responder)):
            print(line, flush=True)


def tally(_args) -> None:
    rows = []
    totals = {}
    for f in sorted((HERE / "verdicts").glob("*/*.json")):
        r = json.loads(f.read_text())
        responder = f.parent.name
        wins = [v["winner_arm"] for v in r["verdicts"]]
        scores = [
            (v["parsed"][f"score_{v['order'].index('A') + 1}"], v["parsed"][f"score_{v['order'].index('B') + 1}"])
            for v in r["verdicts"]
        ]
        rows.append({"responder": responder, "run": f.stem, "orders": [v["order"] for v in r["verdicts"]],
                     "winners": wins, "scores_A_B": scores})
        t = totals.setdefault(responder, {"A": 0, "B": 0, "tie": 0})
        for w in wins:
            t[w] += 1
    print(json.dumps({"rows": rows, "totals": totals}, indent=2))


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("respond", "judge", "tally"):
        s = sub.add_parser(name)
        s.add_argument("--responder", choices=["haiku", "neon"], default="haiku")
        s.add_argument("--ids")
        s.add_argument("--suffix", default="", help="answer or verdict file suffix, for a rerun (-r2)")
        s.add_argument("--suffix-a", default="", help="which A answer a rerun is judged against")
        s.add_argument("--force", action="store_true")
        s.add_argument("--ref-a", default="origin/main")
        s.add_argument("--seed", default="hg-lesser-2026-12-04")
        if name == "respond":
            s.add_argument("--arm", choices=["A", "B"], required=True)
    args = ap.parse_args()
    SCRATCH.mkdir(parents=True, exist_ok=True)
    {"respond": respond, "judge": judge, "tally": tally}[args.cmd](args)


if __name__ == "__main__":
    sys.exit(main())
