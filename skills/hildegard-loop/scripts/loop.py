#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Drive the render, critique, refine loop from files in the working folder.

    python3 loop.py start --kind model --for "..." --what "..." --specific "..." [--specific ...] [targets]
    python3 loop.py submit round-1.stl [--note "what changed"]
    python3 loop.py critique critique-1.json
    python3 loop.py status
    python3 loop.py finish --note "what it is and what still fails" [--round N]

State lives in loop.json in the current folder. A round can't be submitted until the one before it is critiqued, a
render can't overwrite an earlier round's file, and every answer needs evidence. `submit` runs the checker for the
kind (review_mesh.py for a model, review_media.py for an image, video or audio, both beside this script) and writes
spec-N.json and the sheet. A web round has no checker here: it prints the screenshot command and the checks to audit.

critique FILE is JSON: {"answers": [{"answer": "yes"|"no", "evidence": "the view, frame or check that shows it"}, ...],
"change": "the one change for the next round"}, one answer per question in the order `start` printed them.
Exit status: 0 done, 1 refused (the message says why), 2 the checker failed to run.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STATE = Path("loop.json")
KINDS = ("model", "web", "image", "video", "audio")
ROUNDS = {"model": 6, "web": 5}
COMMON = [
    "Does every specific in the brief show, and where?",
    "Is every failing check fixed, or named with the reason it stays?",
]
QUESTIONS = {
    "model": [
        "Does the silhouette read from every view on the sheet?",
        "Are the proportions and size the brief's (size_mm), measured, not guessed?",
        "Are there no merged, floating or paper-thin parts in any view?",
    ],
    "web": [
        "Does the first screen at 390 px serve the page's one sentence?",
        "Is the hierarchy clear at all three widths, light and dark?",
        "Is every word real (no stand-in copy, invented prices, quotes or logos)?",
    ],
    "image": [
        "From across the room, is there one clear impression?",
        "Up close, do hands, faces, text and edges hold?",
        "Is it free of every item in the slop catalogue (references/slop.md)?",
    ],
    "video": [
        "Does the arc read from the nine frames, start to end?",
        "Do people, places and light stay continuous between frames?",
        "Is it free of flicker, freezes and broken hands or faces in every frame you looked at?",
    ],
    "audio": [
        "Are loudness and true peak on target, as measured?",
        "Is the length what the brief asks, to the second?",
        "Does what you measured match the brief (you can't hear it: say what the user should listen for)?",
    ],
}
WEB_CHECKS = (
    "loads errors overflow contrast alt images names labels targets text-size measure fonts headings head "
    "placeholder stock-copy emoji-icons offline weight image-size dark motion focus"
)


def die(msg: str, code: int = 1) -> None:
    print(f"loop: {msg}", file=sys.stderr)
    sys.exit(code)


def load() -> dict:
    if not STATE.exists():
        die("no loop.json here; run `loop.py start` first")
    return json.loads(STATE.read_text())


def save(state: dict) -> None:
    STATE.write_text(json.dumps(state, indent=2) + "\n")


def dims(text: str | None) -> list[float] | None:
    if not text:
        return None
    parts = text.lower().split("x")
    if len(parts) != 3:
        die(f"{text!r} is not three sizes in mm, like 40x40x120")
    return [float(p) for p in parts]


def questions(state: dict) -> list[str]:
    return COMMON + QUESTIONS[state["kind"]]


def start(a) -> None:
    if STATE.exists() and not a.force:
        die("loop.json already exists; finish it, or pass --force to start over")
    if len(a.specific) < 1:
        die("give at least one --specific (three is best)")
    state = {
        "kind": a.kind, "for": a.for_, "what": a.what, "specifics": a.specific,
        "max_rounds": a.rounds or ROUNDS.get(a.kind, 3),
        "targets": {k: v for k, v in {
            "print": a.print or None, "size_mm": dims(a.size_mm), "bed_mm": dims(a.bed_mm),
            "max_triangles": a.max_triangles, "seconds": a.seconds, "audio": a.audio or None, "final": a.final or None,
        }.items() if v is not None},
        "rounds": [],
    }
    save(state)
    print(json.dumps({"loop": "started", "kind": a.kind, "max_rounds": state["max_rounds"],
                      "questions": questions(state)}, indent=2))


def run_checker(state: dict, n: int, path: Path) -> tuple[list[dict], str | None]:
    kind, t = state["kind"], state["targets"]
    if kind == "web":
        return [], None
    if kind == "model":
        sheet = f"sheet-{n}.png"
        spec = {"path": str(path), "sheet": sheet, "print": bool(t.get("print")), "size_mm": t.get("size_mm"),
                "bed_mm": t.get("bed_mm"), "max_triangles": t.get("max_triangles")}
        script = HERE / "review_mesh.py"
    else:
        sheet = None if kind == "audio" else f"sheet-{n}.jpg"
        audio = {"audio": True, "image": None}.get(kind, bool(t.get("audio")))
        spec = {"path": str(path), "sheet": sheet, "final": bool(t.get("final")), "seconds": t.get("seconds"),
                "audio": audio}
        script = HERE / "review_media.py"
    spec_path = Path(f"spec-{n}.json")
    spec_path.write_text(json.dumps(spec, indent=2) + "\n")
    r = subprocess.run([sys.executable, "-B", str(script), str(spec_path)], capture_output=True, text=True)
    try:
        out = json.loads(r.stdout.strip().splitlines()[-1])
    except (IndexError, json.JSONDecodeError):
        die(f"the checker printed no result: {r.stderr.strip()[-400:]}", 2)
    if not out.get("ok", True) and "checks" not in out:
        die(f"the checker could not read {path}: {out.get('error')}", 2)
    return out.get("checks", []), sheet


def submit(a) -> None:
    state = load()
    rounds = state["rounds"]
    if rounds and "critique" not in rounds[-1]:
        die(f"round {len(rounds)} has no critique yet; critique it before the next round")
    if rounds and rounds[-1]["critique"]["verdict"] in ("ready", "stop"):
        die(f"the loop is {rounds[-1]['critique']['verdict']}; run `loop.py finish`")
    if len(rounds) >= state["max_rounds"]:
        die(f"all {state['max_rounds']} rounds are used; run `loop.py finish`")
    path = Path(a.path)
    if not path.exists():
        die(f"{path} was not found")
    digest = hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None
    for r in rounds:
        if r["path"] == str(path):
            die(f"{path} is round {r['round']}'s file; render each round into a new file")
    n = len(rounds) + 1
    checks, sheet = run_checker(state, n, path)
    checks.sort(key=lambda c: {"fail": 0, "warn": 1}.get(c.get("status"), 2))
    rounds.append({"round": n, "path": str(path), "sha256": digest, "note": a.note, "sheet": sheet, "checks": checks})
    save(state)
    report = {
        "round": n, "of": state["max_rounds"], "sheet": sheet,
        "fail": [c["id"] for c in checks if c.get("status") == "fail"],
        "warn": [c["id"] for c in checks if c.get("status") == "warn"],
        "checks": checks, "questions": questions(state),
        "next": f"open the sheet, then write critique-{n}.json and run `loop.py critique critique-{n}.json`",
    }
    if state["kind"] == "web":
        report["screens"] = ("npx playwright screenshot --viewport-size=W,H --color-scheme=light|dark --full-page "
                             "file://$PWD/site/index.html shots/...png at 390,844 820,1180 1440,900")
        report["audit"] = WEB_CHECKS.split()
    print(json.dumps(report, indent=2))


def critique(a) -> None:
    state = load()
    rounds = state["rounds"]
    if not rounds:
        die("no round to critique; submit one first")
    last = rounds[-1]
    if "critique" in last:
        die(f"round {last['round']} is already critiqued; submit the next round")
    data = json.loads(Path(a.file).read_text())
    qs = questions(state)
    answers = data.get("answers", [])
    if len(answers) != len(qs):
        die(f"{len(qs)} questions need {len(qs)} answers; got {len(answers)}")
    for i, (q, ans) in enumerate(zip(qs, answers), 1):
        if ans.get("answer") not in ("yes", "no"):
            die(f"answer {i} ({q}) must be yes or no")
        if len(str(ans.get("evidence", "")).strip()) < 8:
            die(f"answer {i} ({q}) needs evidence: the view, frame or check that shows it")
    fails = [c["id"] for c in last["checks"] if c.get("status") == "fail"]
    noes = [q for q, ans in zip(qs, answers) if ans["answer"] == "no"]
    change = str(data.get("change", "")).strip()
    if (fails or noes) and not change:
        die("name the one change for the next round (`change`)")
    if not fails and not noes:
        verdict = "ready"
    else:
        verdict = "revise" if last["round"] < state["max_rounds"] else "stop"
    last["critique"] = {"answers": answers, "change": change, "verdict": verdict, "no": noes, "fail": fails}
    save(state)
    print(json.dumps({"round": last["round"], "verdict": verdict, "fix_first": fails or noes[:1], "change": change},
                     indent=2))


def score(r: dict) -> tuple:
    c = r.get("critique", {})
    return (-len(c.get("fail", [])), -len(c.get("no", [])), r["round"])


def status(_a) -> None:
    state = load()
    rows = [{"round": r["round"], "path": r["path"], "fail": [c["id"] for c in r["checks"] if c.get("status") == "fail"],
             "verdict": r.get("critique", {}).get("verdict", "not critiqued"), "change": r.get("critique", {}).get("change")}
            for r in state["rounds"]]
    print(json.dumps({"kind": state["kind"], "max_rounds": state["max_rounds"], "rounds": rows,
                      "final": state.get("final")}, indent=2))


def finish(a) -> None:
    state = load()
    done = [r for r in state["rounds"] if "critique" in r]
    if not done:
        die("no critiqued round to deliver")
    if a.round:
        pick = next((r for r in done if r["round"] == a.round), None)
        if not pick:
            die(f"round {a.round} doesn't exist or has no critique")
    else:
        pick = max(done, key=score)
    c = pick["critique"]
    lines = [
        f"# Delivered: round {pick['round']} of {len(state['rounds'])}", "",
        f"- File: `{pick['path']}`" + (f" (sha256 {pick['sha256'][:12]})" if pick.get("sha256") else ""),
        f"- For: {state['for']}", f"- What: {state['what']}",
        f"- Failing checks: {', '.join(c['fail']) or 'none'}",
        f"- Questions answered no: {'; '.join(c['no']) or 'none'}", "", a.note.strip(), "",
    ]
    Path("final.md").write_text("\n".join(lines))
    state["final"] = pick["round"]
    save(state)
    print(json.dumps({"delivered": pick["round"], "path": pick["path"], "note": "final.md"}, indent=2))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("start")
    s.add_argument("--kind", choices=KINDS, required=True)
    s.add_argument("--for", dest="for_", required=True)
    s.add_argument("--what", required=True)
    s.add_argument("--specific", action="append", default=[])
    s.add_argument("--rounds", type=int, choices=range(1, 13), metavar="1-12")
    s.add_argument("--print", action="store_true")
    s.add_argument("--size-mm")
    s.add_argument("--bed-mm")
    s.add_argument("--max-triangles", type=int)
    s.add_argument("--seconds", type=float)
    s.add_argument("--audio", action="store_true")
    s.add_argument("--final", action="store_true")
    s.add_argument("--force", action="store_true")
    s.set_defaults(fn=start)
    s = sub.add_parser("submit")
    s.add_argument("path")
    s.add_argument("--note", default="")
    s.set_defaults(fn=submit)
    s = sub.add_parser("critique")
    s.add_argument("file")
    s.set_defaults(fn=critique)
    sub.add_parser("status").set_defaults(fn=status)
    s = sub.add_parser("finish")
    s.add_argument("--note", required=True)
    s.add_argument("--round", type=int)
    s.set_defaults(fn=finish)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
