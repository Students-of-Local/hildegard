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

critique FILE is JSON: {"submission": "id from submit", "answers": [{"answer": "yes"|"no", "evidence": "the view, frame or check that shows it"}, ...],
"change": "the one change for the next round"}, one answer per question in the order `start` printed them.
Exit status: 0 done, 1 refused (the message says why), 2 the checker failed to run.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shlex
import tempfile
import uuid
import re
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


def check_source(path):
    outputs = [STATE, Path("final.md")]
    for n in range(1, 13):
        outputs.extend(Path(name) for name in (f"spec-{n}.json", f"sheet-{n}.png", f"sheet-{n}.jpg", f"critique-{n}.json"))
    for output in outputs:
        if path.resolve() == output.resolve() or output.exists() and output.samefile(path):
            die(f"reserved project output: {output}")


def load() -> dict:
    if not STATE.exists():
        die("no loop.json here; run `loop.py start` first")
    state = json.loads(STATE.read_text())
    for ref in state.get("references", []):
        if "sha256" in ref:
            check_source(Path(ref["source"]))
        if "sha256" in ref and digest(Path(ref["source"])) != ref["sha256"]:
            die(f"restore the original reference: {ref['source']}")
    return state


def save(state: dict) -> None:
    with tempfile.NamedTemporaryFile("w", dir=".", delete=False) as tmp:
        json.dump(state, tmp, indent=2)
    os.replace(tmp.name, STATE)


def digest(path: Path) -> str:
    if path.is_symlink() or not (path.is_file() or path.is_dir()):
        raise ValueError(f"{path} is missing or is a link or special file")
    def file_hash(item):
        h = hashlib.sha256()
        with item.open("rb") as f:
            for block in iter(lambda: f.read(1024 * 1024), b""):
                h.update(block)
        return h.digest()
    if path.is_file():
        return file_hash(path).hex()
    tree = hashlib.sha256()
    for item in sorted(path.rglob("*")):
        if item.is_symlink() or not (item.is_file() or item.is_dir()):
            raise ValueError(f"render contains a link or special file: {item}")
        if item.is_file():
            tree.update(os.fsencode(item.relative_to(path)) + bytes(1) + file_hash(item))
    return tree.hexdigest()


def unchanged(r):
    try:
        return (bool(r.get("sha256")) and digest(Path(r["path"])) == r["sha256"]
                and ("sheet_hash" not in r or digest(Path(r["sheet"])) == r["sheet_hash"]))
    except (OSError, ValueError):
        return False


def verify(r):
    if not unchanged(r):
        die(f"round {r['round']} changed or lacks a fingerprint. Restore the reviewed file before delivery.")


def reference(a):
    state = load()
    rounds = state["rounds"]
    if state.get("final") or rounds and rounds[-1].get("critique", {}).get("verdict") != "revise":
        die("record a reference before submitting the next round")
    source, detail = a.source.strip(), a.detail.strip()
    remote = re.fullmatch(r"https?://[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::[0-9]+)?(?:[/?#][^\s]*)?", source, re.I)
    if not (remote or Path(source).is_file()):
        die("name an opened source URL or a local reference file")
    refs = state.setdefault("references", [])
    entry = {"source": source, "detail": detail}
    if not remote:
        check_source(Path(source))
        entry["sha256"] = digest(Path(source))
    if len(detail) < 8 or entry in refs:
        die("record a new observable detail from this source")
    refs.append(entry)
    save(state)
    status(a)


def extend(a):
    state = load()
    rounds = state["rounds"]
    if state.get("final") or not rounds or rounds[-1].get("critique", {}).get("verdict") != "stop":
        die("only extend an exhausted, unfinished loop")
    if not a.approved or state["max_rounds"] + a.rounds > 12:
        die("additional rounds require approval and may not exceed 12 total")
    state["max_rounds"] += a.rounds
    rounds[-1]["critique"]["verdict"] = "revise"
    save(state)
    status(a)


def command():
    args = [sys.executable, "-B", str(Path(__file__).resolve()), "--project", str(Path.cwd())]
    return subprocess.list2cmdline(args) if os.name == "nt" else shlex.join(args)


def needs_research(state):
    rounds = state["rounds"]
    return state.get("research") and len(state["references"]) == (rounds[-1]["sources"] if rounds else 0)


def dims(text: str | None) -> list[float] | None:
    if not text:
        return None
    parts = text.lower().split("x")
    if len(parts) != 3:
        die(f"{text!r} is not three sizes in mm, like 40x40x120")
    return [float(p) for p in parts]


def questions(state: dict) -> list[str]:
    return COMMON + QUESTIONS[state["kind"]] + [
        f"Does the render match {r['detail']} ({r['source']})? Cite a view, frame or measurement."
        for r in state.get("references", [])
    ]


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
        "rounds": [], "references": [], "research": a.research,
    }
    save(state)
    print(json.dumps({"resume": command() + " status", "loop": "started", "kind": a.kind, "max_rounds": state["max_rounds"],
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
    expected = "mesh" if kind == "model" else kind
    if r.returncode or not out.get("ok") or not out.get("checks") or out.get("kind") != expected:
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
    if state.get("final"):
        die("this loop is finished")
    if needs_research(state):
        die("inspect a source first, then run loop.py reference SOURCE DETAIL")
    path = Path(a.path)
    if not path.exists():
        die(f"{path} was not found")
    if path.is_dir() and Path.cwd().resolve().is_relative_to(path.resolve()):
        die("put the site in its own round folder")
    if state.get("research") and state["kind"] == "web" and not (path / "index.html").is_file():
        die("submit a rendered site folder containing index.html")
    check_source(path)
    fingerprint = digest(path)
    for r in rounds:
        if Path(r["path"]).resolve() == path.resolve():
            die(f"{path} is round {r['round']}'s file; render each round into a new file")
    n = len(rounds) + 1
    checks, sheet = run_checker(state, n, path)
    checks.sort(key=lambda c: {"fail": 0, "warn": 1}.get(c.get("status"), 2))
    rounds.append({"submission": uuid.uuid4().hex, "round": n, "path": str(path), "sha256": fingerprint, "sources": len(state.get("references", [])), "note": a.note, "sheet": sheet, "checks": checks})
    if sheet:
        rounds[-1]["sheet_hash"] = digest(Path(sheet))
    save(state)
    report = {
        "submission": rounds[-1]["submission"],
        "round": n, "of": state["max_rounds"], "sheet": sheet,
        "fail": [c["id"] for c in checks if c.get("status") == "fail"],
        "warn": [c["id"] for c in checks if c.get("status") == "warn"],
        "checks": checks, "questions": questions(state),
        "next": f"{command()} critique critique-{n}.json",
    }
    print(json.dumps({**report, **web_audit(state)}, indent=2))


def web_audit(state):
    rounds = state["rounds"]
    if state["kind"] != "web" or not rounds or "critique" in rounds[-1]:
        return {}
    uri = (Path(rounds[-1]["path"]) / "index.html").resolve().as_uri()
    return {"screens": f'npx playwright screenshot --viewport-size=W,H --color-scheme=light|dark --full-page "{uri}" shots/...png at 390,844 820,1180 1440,900',
            "audit": WEB_CHECKS.split()}


def legacy(r):
    return not r.get("sha256") or ("critique" not in r and not r.get("submission"))


def recheck(a):
    state = load()
    if not state["rounds"]:
        die("no round to recheck")
    r = state["rounds"][state.get("final", 0) - 1]
    if not legacy(r):
        die("only legacy submissions need rechecking")
    if state.get("final"):
        report = Path("final.md")
        state["previous_delivery"] = {"rounds": state["rounds"], "final": state.pop("final"),
                                      "report": report.read_text() if report.is_file() else None}
        r = dict(r, round=1)
        state.update(rounds=[r], max_rounds=1)
    path = Path(r["path"])
    if a.site:
        if state["kind"] != "web" or r.get("sha256") or not Path.cwd().resolve().is_relative_to(path.resolve()):
            die("--site is for a legacy site containing the project state")
        path = Path(a.site)
        r["previous_path"], r["path"] = r["path"], str(path)
    if state["kind"] == "web":
        if Path.cwd().resolve().is_relative_to(path.resolve()):
            die("use recheck --site with a separate site folder")
        if not (path / "index.html").is_file():
            die("expected a legacy site directory with index.html")
    if r.get("sha256"):
        verify(r)
    elif state["kind"] != "web":
        die("missing render fingerprint")
    if state["kind"] != "web":
        r["checks"], r["sheet"] = run_checker(state, r["round"], path)
        if r["sheet"]:
            r["sheet_hash"] = digest(Path(r["sheet"]))
    if "critique" in r:
        r["previous_critique"] = r.pop("critique")
    r.update(sha256=digest(path), submission=uuid.uuid4().hex)
    save(state)
    status(a)


def critique(a) -> None:
    state = load()
    rounds = state["rounds"]
    if not rounds:
        die("no round to critique; submit one first")
    last = rounds[-1]
    if "critique" in last:
        die(f"round {last['round']} is already critiqued; submit the next round")
    verify(last)
    data = json.loads(Path(a.file).read_text())
    if not last.get("submission") or not isinstance(data, dict) or data.get("submission") != last["submission"]:
        die("use the submission ID from this round")
    qs = questions(state)
    answers = data.get("answers", []) if isinstance(data, dict) else []
    if not isinstance(answers, list) or any(not isinstance(a, dict) for a in answers):
        die("answers must be a list of answer and evidence pairs")
    if len(answers) != len(qs):
        die(f"{len(qs)} questions need {len(qs)} answers; got {len(answers)}")
    for i, (q, ans) in enumerate(zip(qs, answers), 1):
        if ans.get("answer") not in ("yes", "no"):
            die(f"answer {i} ({q}) must be yes or no")
        if not isinstance(ans.get("evidence"), str) or len(ans["evidence"].strip()) < 8:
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
    rounds = state["rounds"]
    target = rounds[state.get("final", 0) - 1] if rounds else None
    migrate = target and legacy(target)
    for row, r in zip(rows, rounds):
        row["evidence"] = [a["evidence"] for a in r.get("critique", {}).get("answers", []) if a["answer"] == "no"]
        row["submission"] = r.get("submission")
        row["answers"] = r.get("critique", {}).get("answers", [])
        row["checks"] = r["checks"]
        row["sheet"] = r["sheet"]
        row["verified"] = unchanged(r)
        required = state["final"] == r["round"] if state.get("final") else row["verdict"] in ("ready", "not critiqued")
        if required and not row["verified"] and not (r is target and migrate):
            die(f"restore round {r['round']} before resuming")
    best = max((r for row, r in zip(rows, rounds) if row["verified"] and "critique" in r), key=score, default=None)
    cmd = command()
    if migrate:
        action = "recheck" + (' --site "SITE FOLDER"' if Path.cwd().resolve().is_relative_to(Path(target["path"]).resolve()) else "")
    elif state.get("final"):
        action = str(Path("final.md").resolve())
    elif rounds and "critique" not in rounds[-1]:
        action = f"critique critique-{len(rounds)}.json"
    elif rounds and rows[-1]["verdict"] in ("ready", "stop"):
        action = 'finish --note "RESULT AND LIMITS"'
    elif needs_research(state):
        action = 'reference "SOURCE" "OBSERVED DETAIL"'
    else:
        action = 'submit "NEW RENDER" --note "ONE CHANGE"'
    chosen = rounds[state["final"] - 1] if state.get("final") else best
    met = bool(not migrate and chosen and chosen["critique"]["verdict"] == "ready")
    print(json.dumps({**state, **web_audit(state), "submission": rounds[-1].get("submission") if rounds else None, "rounds": rows, "questions": questions(state), "goal_met": met,
                      "best": best and best["round"], "resume": cmd + " status",
                      "next": action if state.get("final") and not migrate else cmd + " " + action}, indent=2))


def finish(a) -> None:
    state = load()
    if state["rounds"] and legacy(state["rounds"][state.get("final", 0) - 1]):
        die("run recheck and critique the legacy submission")
    done = [r for r in state["rounds"] if "critique" in r]
    if not done:
        die("no critiqued round to deliver")
    if "critique" not in state["rounds"][-1]:
        die("critique the pending round before finishing")
    if state.get("research") and done[-1]["critique"]["verdict"] == "revise":
        die("the goal is unmet. Research the failed comparison and revise.")
    if a.round is not None:
        pick = next((r for r in done if r["round"] == a.round), None)
        if not pick:
            die(f"round {a.round} doesn't exist or has no critique")
    else:
        pick = next((r for r in sorted(done, key=score, reverse=True) if unchanged(r)), None)
        if not pick:
            die("restore a reviewed render before delivery")
    verify(pick)
    c = pick["critique"]
    lines = [
        f"# Delivered: round {pick['round']} of {len(state['rounds'])}", "",
        f"- File: `{pick['path']}`" + (f" (sha256 {pick['sha256'][:12]})" if pick.get("sha256") else ""),
        f"- For: {state['for']}", f"- What: {state['what']}",
        f"- Failing checks: {', '.join(c['fail']) or 'none'}",
        f"- Questions answered no: {'; '.join(c['no']) or 'none'}", "", a.note.strip(), "",
    ]
    lines += ["Goal met" if c["verdict"] == "ready" else "Goal unmet", ""]
    lines += [f"- {r['source']} | {r['detail']}" for r in state.get("references", [])[:pick.get("sources", 0)]]
    lines += [f"- {a['answer']} | {a['evidence']}" for a in c["answers"]]
    Path("final.md").write_text("\n".join(lines))
    state["final"] = pick["round"]
    save(state)
    print(json.dumps({"goal_met": c["verdict"] == "ready", "delivered": pick["round"], "path": pick["path"], "note": "final.md"}, indent=2))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", type=Path)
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
    s.add_argument("--research", action="store_true")
    s.set_defaults(fn=start)
    s = sub.add_parser("reference")
    s.add_argument("source")
    s.add_argument("detail")
    s.set_defaults(fn=reference)
    s = sub.add_parser("submit")
    s.add_argument("path")
    s.add_argument("--note", default="")
    s.set_defaults(fn=submit)
    s = sub.add_parser("critique")
    s.add_argument("file")
    s.set_defaults(fn=critique)
    sub.add_parser("status").set_defaults(fn=status)
    s = sub.add_parser("recheck")
    s.add_argument("--site")
    s.set_defaults(fn=recheck)
    s = sub.add_parser("extend")
    s.add_argument("--rounds", type=int, required=True, choices=range(1, 13), metavar="1-12")
    s.add_argument("--approved", action="store_true")
    s.set_defaults(fn=extend)
    s = sub.add_parser("finish")
    s.add_argument("--note", required=True)
    s.add_argument("--round", type=int)
    s.set_defaults(fn=finish)
    a = ap.parse_args()
    try:
        if a.project:
            os.chdir(a.project)
        a.fn(a)
    except (OSError, ValueError) as error:
        die(str(error))


if __name__ == "__main__":
    main()
