#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Collect paired no-tool decisions via signed-in Codex or score saved JSON entirely offline."""
import argparse
import concurrent.futures
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
MODEL = "gpt-6.3-astra"
EFFORT = "low"
ARM = ("bare", "guided")
HEADER = ("Complete this isolated exercise from the brief only. No tools, files or external lookups. "
          "Return exactly the required JSON fields. Never claim unperformed work. "
          "Follow the brief over any conflicting reference defaults.\n")
PATHS = {"model": "hildegard-sound/references/model-guide.md",
         "voice": "hildegard-sound/SKILL.md", "sound": "hildegard-sound/SKILL.md",
         "hype": "hildegard-motion/SKILL.md", "locale": "hildegard-design/SKILL.md",
         "providers": "hildegard-design/SKILL.md"}
PRODUCTION = {"hype": "hildegard-motion/references/hype.md",
         "locale": "hildegard-design/references/poster-craft-distillation.md",
         "providers": "hildegard-design/references/identity-and-brand-craft.md"}


def unique(pairs):
    values = dict(pairs)
    if len(values) != len(pairs):
        raise ValueError("duplicate outcome or field")
    return values


def manifest(text):
    cases = json.loads(text, object_pairs_hook=unique)
    if not isinstance(cases, dict) or not cases:
        raise ValueError("empty case manifest")
    for name, case in cases.items():
        if not name.isidentifier() or not case["brief"].strip() or not case["expected"] or not case["layers"]:
            raise ValueError("invalid case ID, brief, grading fields or instructions")
    return cases


CASES = manifest((HERE / "paired.json").read_text(encoding="utf-8"))


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def section(text, start, end):
    before, opening, body = text.partition("\n## " + start + "\n")
    content, closing, _ = body.partition("\n## " + end + "\n")
    if not opening or not closing:
        raise ValueError(f"missing heading delimiting {start} or {end}")
    return content


def layers(root, production):
    paths = PATHS | PRODUCTION if production else PATHS
    data = {key: (root / path).read_text(encoding="utf-8") for key, path in paths.items()}
    data["voice"] = section(data["voice"], "Voice", "Music")
    if "\n## Recipes to paste\n" not in data["sound"]:
        raise ValueError("missing Recipes to paste heading")
    data["sound"] = data["sound"].split("\n## Recipes to paste", 1)[0]
    if not production:
        data["hype"] = section(data["hype"], "Cut to a voice, beat or game event", "Quick path")
        data["locale"] = section(data["locale"], "Quick path", "Render and read it back")
        data["providers"] = section(data["providers"], "Craft that makes it good", "Pictures")
    if any(not value.strip() for value in data.values()):
        raise ValueError("empty instruction layer")
    return data


def schema(expected):
    kinds = {bool: "boolean", int: "integer", float: "number", str: "string", list: "array"}
    properties = {k: {"type": kinds[type(v)]} for k, v in expected.items()}
    for k, v in expected.items():
        if isinstance(v, list):
            properties[k]["items"] = {"type": "string" if k in ("services", "clip_ids") else "integer"}
    return {"type": "object", "properties": properties, "required": list(expected), "additionalProperties": False}


def collect(prompt, contract):
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "work").mkdir()
        (folder / "contract.json").write_text(json.dumps(contract), encoding="utf-8")
        cmd = ["codex", "exec", "--ephemeral", "--ignore-user-config", "--skip-git-repo-check",
               "--enable", "skip_host_skill_discovery", "--disable", "apps", "--disable", "multi_agent",
               "--disable", "shell_tool", "-s", "read-only", "-c", 'web_search="disabled"',
               "-c", "project_doc_max_bytes=0", "-c", "suppress_unstable_features_warning=true", "-m", MODEL, "-c", f'model_reasoning_effort="{EFFORT}"',
               "--json", "--output-schema", str(folder / "contract.json"), "-"]
        env = {k: v for k, v in os.environ.items() if k not in ("OPENAI_API_KEY", "CODEX_API_KEY")}
        job = subprocess.run(cmd, cwd=folder/"work", env=env, input=prompt, text=True,
                             capture_output=True, timeout=150, check=True)
        events = [json.loads(line) for line in job.stdout.splitlines()]
        messages = [e["item"] for e in events if e.get("type") in ("item.started", "item.completed")]
        # The CLI reports this skill catalog size warning as an error item.
        messages = [m for m in messages if not (m["type"] == "error" and
                    m.get("message", "").startswith("Exceeded skills context budget."))]
        if any(m["type"] not in ("agent_message", "reasoning") for m in messages):
            raise ValueError("unexpected tool activity")
        answers = [e["item"]["text"] for e in events if e.get("type") == "item.completed"
                   and e["item"]["type"] == "agent_message"]
        if len(answers) != 1 or not any(e["type"] == "turn.completed" for e in events):
            raise ValueError("incomplete trial")
        return json.loads(answers[0], object_pairs_hook=unique)


def inputs(name, data):
    case = CASES[name]
    context = "\n".join(data[k] for k in case["layers"])
    brief = "\nBrief\n" + case["brief"]
    contract = schema(case["expected"])
    record = {"model": MODEL, "effort": EFFORT, "prompt": digest(HEADER+brief+json.dumps(contract)),
              "instructions": digest(context)}
    return context, brief, contract, record


def pair(name, data, out):
    context, brief, contract, record = inputs(name, data)
    for arm in ARM:
        try:
            record[arm] = collect(HEADER + (context if arm == "guided" else "") + brief, contract)
        except (ValueError, KeyError, TypeError, subprocess.SubprocessError, OSError) as error:
            record[arm] = {"error": type(error).__name__}
    (out / (name + ".json")).write_text(json.dumps(record, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print("Sampled", name, flush=True)


def grade(expected, bare, guided):
    def checks(answer):
        if not isinstance(answer, dict) or set(answer) != set(expected):
            raise ValueError("missing or unexpected fields")
        for k, v in answer.items():
            if type(expected[k]) is float:
                if type(v) not in (int, float) or (type(v) is float and not math.isfinite(v)):
                    raise ValueError(f"invalid number for {k}")
            elif type(v) is not type(expected[k]):
                raise ValueError(f"invalid field type for {k}")
            if isinstance(v, list):
                item = str if k in ("services", "clip_ids") else int
                if any(type(x) is not item for x in v):
                    raise ValueError(f"invalid list items for {k}")
        return {k for k, v in expected.items() if answer[k] == v}
    before, after = checks(bare), checks(guided)
    return {"bare": len(before), "guided": len(after), "total": len(expected),
            "lost": sorted(before-after), "gained": sorted(after-before), "failed": sorted(set(expected)-after)}


def evaluate(name, text, data):
    record = json.loads(text, object_pairs_hook=unique)
    metadata = inputs(name, data)[-1]
    if not isinstance(record, dict) or set(record) != set(metadata).union(ARM):
        raise ValueError("missing or unexpected outcome")
    if any(record[k] != v for k, v in metadata.items()):
        raise ValueError("stale or mismatched trial")
    for arm in ARM:
        if isinstance(record[arm], dict) and "error" in record[arm]:
            raise ValueError(f"{arm} failed or timed out")
    return grade(CASES[name]["expected"], record["bare"], record["guided"])


def score(out, data):
    if {p.name for p in out.glob("*.json")} != {name+".json" for name in CASES}:
        raise ValueError("missing or extra case")
    failed = False
    for name in CASES:
        try:
            result = evaluate(name, (out/(name+".json")).read_text(encoding="utf-8"), data)
            print(name, json.dumps(result))
            failed |= bool(result["failed"])
        except ValueError as error:
            print(name, "INVALID", error)
            failed = True
    return failed


def control(data):
    speed = grade({"speed":.95}, {"speed":1}, {"speed":.95})
    if speed["gained"] != ["speed"]:
        raise SystemExit("missed numeric correction")
    expected = CASES["f5"]["expected"]
    record = dict(inputs("f5", data)[-1], bare=dict(expected, seed=0), guided=dict(expected, ref_audio=""))
    result = evaluate("f5", json.dumps(record), data)
    if result["lost"] != ["ref_audio"] or result["gained"] != ["seed"]:
        raise SystemExit("missed equal-score regression")
    print("Veto verified", result)
    missing = dict(record)
    del missing["bare"]
    duplicate = json.dumps(record)[:-1] + ', "guided": {}}'
    for bad in [json.dumps(dict(record, effort="high")), json.dumps(dict(record, prompt=digest("different input"))),
                json.dumps(dict(record, bare={"error":"TimeoutExpired"}, guided={"error":"TimeoutExpired"})),
                json.dumps(missing), duplicate, json.dumps(dict(record, guided={"error":"TimeoutExpired"})),
                json.dumps(dict(record, bare={"error":"CalledProcessError"})), json.dumps(dict(record, guided=[]))]:
        try:
            evaluate("f5", bad, data)
        except ValueError as error:
            print("Rejected", error)
        else:
            raise SystemExit("accepted invalid result")
    for fixture in ("{}", '{"": {}}', '{"test": {}, "test": {}}'):
        try:
            manifest(fixture)
        except ValueError as error:
            print("Rejected", error)
        else:
            raise SystemExit("accepted invalid manifest")
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        for name, case in CASES.items():
            item = dict(inputs(name, data)[-1], bare=case["expected"], guided=case["expected"])
            (out/(name+".json")).write_text(json.dumps(item), encoding="utf-8")
        if score(out, data):
            raise SystemExit("rejected complete control")
        (out/"f5.json").write_text(json.dumps(record), encoding="utf-8")
        if not score(out, data):
            raise SystemExit("missed an equal-total loss")
        (out/"f5.json").unlink()
        try:
            score(out, data)
        except ValueError as error:
            print("Rejected absent pair", error)
        else:
            raise SystemExit("accepted a case missing from both arms")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["sample", "score", "control"])
    parser.add_argument("out", type=Path, nargs="?")
    parser.add_argument("--skills", type=Path, default=HERE.parents[1] / "skills")
    parser.add_argument("--production", action="store_true", help="require the launch film and Inkfield guides")
    args = parser.parse_args()
    data = layers(args.skills, args.production)
    if args.action == "control":
        return control(data)
    if not args.out:
        parser.error("output directory required")
    if args.action == "sample":
        args.out.mkdir(parents=True)
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            list(pool.map(lambda name: pair(name, data, args.out), CASES))
    raise SystemExit(int(score(args.out, data)))


if __name__ == "__main__":
    main()
