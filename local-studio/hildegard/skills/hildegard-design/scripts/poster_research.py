#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Public poster archive craft distillation and brief verifier (hildegard-design).

Pure Python 3 stdlib, zero network calls (composes cleanly with `lss` or `curl` via stdin/files).
Commands:
  canon        Emit distilled structural craft grammars from public poster canons offline.
  queries      Print ready-to-run `lss` and public museum API (`cma`, `loc-wpa`) fetch commands.
  distill      Parse CMA CC0 or Library of Congress WPA JSON from a file or stdin into craft cards.
  audit-brief  Verify a poster brief JSON against structural hierarchy, margin, palette,
               typography, negative-space, and anti-slop craft floors.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import shlex
import sys
from pathlib import Path

SLOP_PHRASES_RE = re.compile(
    r"\b(?:lorem\s+ipsum|unlock\s+the\s+power\s+of|reimagined|elevate\s+your|unleash\s+your)\b",
    re.I,
)

CANON: dict[str, dict[str, object]] = {
    "swiss": {
        "name": "Swiss Modular Grid (International Typographic Style)",
        "lineage": ["Josef Muller-Brockmann", "Armin Hofmann", "Zurich & Basel concert/exhibition posters"],
        "min_negative_space_pct": 35,
        "min_margin_pct": 6.0,
        "min_scale_ratio": 3.5,
        "max_fonts": 2,
        "max_colors": 3,
        "alignment": "flush-left asymmetric grid",
        "key_rules": [
            "Lock all typography and geometry to a strict mathematical column/module grid.",
            "Keep >=35% active negative space to frame the message cleanly.",
            "Use neo-grotesque display type with dramatic headline-to-metadata scale contrast (>=3.5:1).",
        ],
    },
    "wpa": {
        "name": "WPA Flat-Plane Silhouette (Federal Art Project)",
        "lineage": ["Library of Congress WPA Poster Collection (1936-1943)", "American silkscreen posters"],
        "min_negative_space_pct": 30,
        "min_margin_pct": 6.0,
        "min_scale_ratio": 3.0,
        "max_fonts": 2,
        "max_colors": 4,
        "alignment": "integrated geometric axis",
        "key_rules": [
            "Limit palette to 3-4 flat opaque inks with crisp figure-ground contrast and zero muddy gradients.",
            "Reduce the focal subject to one iconic silhouette filling 40-55% of canvas area.",
            "Integrate bold display lettering directly into the geometric weight of the composition.",
        ],
    },
    "jpl": {
        "name": "Scale-Contrast Horizon (Retro Travel / Science)",
        "lineage": ["NASA JPL Visions of the Future (public domain)", "Mid-century travel posters"],
        "min_negative_space_pct": 30,
        "min_margin_pct": 6.0,
        "min_scale_ratio": 3.5,
        "max_fonts": 2,
        "max_colors": 4,
        "alignment": "top/bottom calm sky band + grid-locked title",
        "key_rules": [
            "Contrast a monumental environmental form against a small human or craft scale anchor.",
            "Reserve a calm top or bottom horizon band for the destination headline.",
            "Place quiet mission/date metadata in a tight margin footer without cluttering the focal scene.",
        ],
    },
    "polish": {
        "name": "Metaphoric Isolation (Polish Poster School)",
        "lineage": ["Henryk Tomaszewski", "Jan Lenica", "Warsaw Poster Biennale heritage"],
        "min_negative_space_pct": 45,
        "min_margin_pct": 7.0,
        "min_scale_ratio": 3.0,
        "max_fonts": 2,
        "max_colors": 3,
        "alignment": "stark focal isolation",
        "key_rules": [
            "Replace literal scenes with one sharp conceptual visual metaphor.",
            "Isolate the single focal mark on >=45% open flat ground so it dominates from across the street.",
            "Keep typography expressive and tightly coupled to the metaphor rather than boxed in a card.",
        ],
    },
    "exhibition": {
        "name": "Editorial Print Broadside (Museum & Archival)",
        "lineage": ["Cooper Hewitt Smithsonian Design Museum", "Cleveland Museum of Art exhibition posters"],
        "min_negative_space_pct": 35,
        "min_margin_pct": 6.5,
        "min_scale_ratio": 3.5,
        "max_fonts": 2,
        "max_colors": 3,
        "alignment": "3-zone hairline broadside",
        "key_rules": [
            "Pair one high-contrast serif display face (>=600 weight) with crisp sans/mono tabular metadata.",
            "Separate the 3 zones (headline, focal plate, metadata strip) with 1px structural hairlines.",
            "Use archival paper or obsidian grounds with subtle 2-4% tactile grain and >=7:1 text contrast.",
        ],
    },
}


def _quote_query(q: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "+", (q or "poster").strip()).strip("+") or "poster"


def build_queries(query: str, limit: int = 5) -> dict[str, object]:
    q = _quote_query(query)
    safe_term = re.sub(r"\s+", " ", re.sub(r'["`$\\\x00-\x1f\x7f]', " ", query or "")).strip() or "poster"
    script_ref = shlex.quote(str(Path(__file__).resolve()))
    return {
        "query": safe_term,
        "lss_search": f'lss search "{safe_term} poster archive cooper hewitt OR moma OR swiss OR wpa"',
        "cma_cc0_api": f"https://openaccess-api.clevelandart.org/api/artworks/?q={q}+poster&cc0=1&has_image=1&limit={limit}",
        "loc_wpa_api": f"https://www.loc.gov/collections/works-progress-administration-posters/?fo=json&q={q}&c={limit}",
        "pipe_example": (
            f'curl -fsSL "https://openaccess-api.clevelandart.org/api/artworks/?q={q}+poster&cc0=1&has_image=1&limit={limit}" '
            f"| python3 -B {script_ref} distill --archive cma --json"
        ),
    }


def parse_cma_response(payload: object) -> list[dict[str, object]]:
    if not isinstance(payload, dict):
        raise ValueError("CMA payload must be a JSON object")
    rows: list[dict[str, object]] = []
    for item in payload.get("data", []) if isinstance(payload.get("data"), list) else []:
        if not isinstance(item, dict):
            continue
        images = item.get("images") if isinstance(item.get("images"), dict) else {}
        web_img = images.get("web") if isinstance(images.get("web"), dict) else {}
        rows.append({
            "archive": "cleveland-museum-of-art",
            "title": str(item.get("title") or "").strip(),
            "date": str(item.get("creation_date") or "").strip(),
            "license": str(item.get("share_license_status") or "").strip() or "unknown",
            "url": str(item.get("url") or "").strip(),
            "image_url": str(web_img.get("url") or "").strip(),
            "usage_note": "Study grid, silhouette, and hierarchy only; verify CC0 status on record before reuse.",
        })
    return rows


def parse_loc_wpa_response(payload: object) -> list[dict[str, object]]:
    if not isinstance(payload, dict):
        raise ValueError("LOC WPA payload must be a JSON object")
    rows: list[dict[str, object]] = []
    for item in payload.get("results", []) if isinstance(payload.get("results"), list) else []:
        if not isinstance(item, dict):
            continue
        imgs = item.get("image_url") if isinstance(item.get("image_url"), list) else []
        rows.append({
            "archive": "loc-wpa-posters",
            "title": str(item.get("title") or "").strip(),
            "date": str(item.get("date") or "").strip(),
            "license": "Public Domain (Library of Congress WPA Collection - verify rights statement on item)",
            "url": str(item.get("url") or "").strip(),
            "image_url": str(imgs[0]) if imgs else "",
            "usage_note": "Study flat-plane silkscreen palette, silhouette weight, and typographic integration.",
        })
    return rows


def _parse_float(value: object) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    return parsed if math.isfinite(parsed) else None


def _parse_int(value: object) -> int | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float) and math.isfinite(value) and value.is_integer():
        return int(value)
    return None


def _distinct_nonempty(values: object) -> tuple[list[str], bool]:
    if not isinstance(values, list):
        return [], False
    cleaned: list[str] = []
    seen: set[str] = set()
    valid = True
    for item in values:
        text = str(item).strip() if isinstance(item, str) else ""
        if not text:
            valid = False
            continue
        norm = text.lower()
        if norm in seen:
            valid = False
            continue
        seen.add(norm)
        cleaned.append(text)
    return cleaned, valid


def audit_brief(spec: object) -> dict[str, object]:
    if not isinstance(spec, dict):
        return {
            "ok": False,
            "grammar": "unknown",
            "checks": [{"id": "spec_object", "ok": False, "detail": "brief must be a JSON object"}],
        }
    checks: list[dict[str, object]] = []

    def add(cid: str, ok: bool, detail: str) -> None:
        checks.append({"id": cid, "ok": bool(ok), "detail": detail})

    raw_grammar = spec.get("grammar")
    school = str(raw_grammar).strip().lower() if isinstance(raw_grammar, str) and raw_grammar.strip() else "swiss"
    known = school in CANON
    add(
        "grammar_known",
        known,
        f"{school} (valid: {', '.join(sorted(CANON.keys()))})",
    )
    canon = CANON[school] if known else CANON["swiss"]

    width = _parse_int(spec.get("width"))
    height = _parse_int(spec.get("height"))
    size_ok = width is not None and height is not None and width >= 600 and height >= 600
    add("canvas_size", size_ok, f"{width}x{height} (require integer >=600x600)")

    margin_pct = _parse_float(spec.get("safe_margin_pct"))
    min_margin = float(canon["min_margin_pct"])
    margin_ok = margin_pct is not None and min_margin <= margin_pct < 40.0
    add(
        "safe_margin",
        margin_ok,
        f"{margin_pct:.1f}% (limit {min_margin:.1f}%..<40.0%)" if margin_pct is not None else "invalid safe_margin_pct",
    )

    neg_space = _parse_float(spec.get("negative_space_pct"))
    min_neg = float(canon["min_negative_space_pct"])
    neg_ok = neg_space is not None and min_neg <= neg_space <= 100.0
    add(
        "negative_space",
        neg_ok,
        f"{neg_space:.1f}% (limit {min_neg:.1f}%..100.0%)" if neg_space is not None else "invalid negative_space_pct",
    )

    fonts, fonts_clean = _distinct_nonempty(spec.get("fonts"))
    max_fonts = int(canon["max_fonts"])
    add(
        "font_budget",
        fonts_clean and 1 <= len(fonts) <= max_fonts,
        f"{len(fonts)} distinct fonts (limit 1..{max_fonts}, no blanks/duplicates)",
    )

    colors, colors_clean = _distinct_nonempty(spec.get("colors"))
    max_colors = int(canon["max_colors"])
    add(
        "color_budget",
        colors_clean and 2 <= len(colors) <= max_colors,
        f"{len(colors)} distinct inks (limit 2..{max_colors}, no blanks/duplicates)",
    )

    head_px = _parse_float(spec.get("headline_px"))
    body_px = _parse_float(spec.get("body_px"))
    ratio = (head_px / body_px) if (head_px is not None and body_px is not None and body_px > 0) else 0.0
    min_ratio = float(canon["min_scale_ratio"])
    scale_ok = head_px is not None and body_px is not None and head_px >= 24.0 and body_px >= 10.0 and ratio >= min_ratio
    add(
        "scale_hierarchy",
        scale_ok,
        f"{ratio:.2f}:1 (head={head_px}px >=24, body={body_px}px >=10, ratio >={min_ratio:.1f}:1)",
    )

    copy_lines = spec.get("copy_deck") if isinstance(spec.get("copy_deck"), list) else []
    joined = " ".join(str(x).strip() for x in copy_lines if isinstance(x, str) and str(x).strip())
    slop_hit = SLOP_PHRASES_RE.search(joined)
    add(
        "copy_deck_clean",
        bool(joined) and slop_hit is None,
        "clean copy deck" if (joined and not slop_hit) else "empty copy_deck or slop filler phrase detected",
    )

    focal_pct = _parse_float(spec.get("focal_area_pct"))
    typographic_only = spec.get("typographic_only") is True
    if typographic_only:
        focal_ok = True
        focal_detail = "typographic-only composition"
    else:
        combined_ok = neg_space is not None and focal_pct is not None and (neg_space + focal_pct) <= 100.0
        focal_ok = focal_pct is not None and 33.0 <= focal_pct <= 100.0 and combined_ok
        focal_detail = (
            f"focal={focal_pct:.1f}% (limit 33.0%..100.0% and negative_space+focal<=100%)"
            if focal_pct is not None
            else "invalid focal_area_pct"
        )
    add("focal_weight", focal_ok, focal_detail)

    ok = all(c["ok"] for c in checks)
    return {"ok": ok, "grammar": school, "checks": checks}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Public poster archive craft distillation and brief verifier.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_canon = sub.add_parser("canon", help="Show distilled public poster craft grammars")
    p_canon.add_argument("--school", choices=["all", *sorted(CANON.keys())], default="all")
    p_canon.add_argument("--json", action="store_true")

    p_q = sub.add_parser("queries", help="Emit LSS and public museum API query commands")
    p_q.add_argument("--query", default="poster")
    p_q.add_argument("--limit", type=int, default=5)
    p_q.add_argument("--json", action="store_true")

    p_d = sub.add_parser("distill", help="Parse museum JSON payload from file or stdin into craft cards")
    p_d.add_argument("--archive", choices=["cma", "loc-wpa"], required=True)
    p_d.add_argument("--input", type=Path, help="JSON file (reads stdin if omitted)")
    p_d.add_argument("--json", action="store_true")

    p_audit = sub.add_parser("audit-brief", help="Verify a poster brief JSON against structural craft rules")
    p_audit.add_argument("--spec", type=Path, required=True)
    p_audit.add_argument("--json", action="store_true")

    args = parser.parse_args(argv)

    if args.cmd == "canon":
        payload = CANON if args.school == "all" else {args.school: CANON[args.school]}
        if args.json:
            print(json.dumps(payload, indent=2))
        else:
            for key, item in payload.items():
                print(
                    f"[{key}] {item['name']} | neg>={item['min_negative_space_pct']}% "
                    f"ratio>={item['min_scale_ratio']}:1 inks<={item['max_colors']}"
                )
                for rule in item["key_rules"]:
                    print(f"  - {rule}")
        return 0

    if args.cmd == "queries":
        payload = build_queries(args.query, limit=max(1, min(args.limit, 20)))
        if args.json:
            print(json.dumps(payload, indent=2))
        else:
            for k, v in payload.items():
                print(f"{k}: {v}")
        return 0

    if args.cmd == "distill":
        try:
            raw = args.input.read_text(encoding="utf-8") if args.input else sys.stdin.read()
            data = json.loads(raw)
            rows = parse_cma_response(data) if args.archive == "cma" else parse_loc_wpa_response(data)
        except (OSError, json.JSONDecodeError, ValueError) as exc:
            err = {"ok": False, "error": str(exc)}
            print(json.dumps(err, indent=2) if args.json else f"ERROR: {exc}", file=sys.stderr)
            return 1
        if args.json:
            print(json.dumps({"archive": args.archive, "count": len(rows), "results": rows}, indent=2))
        else:
            for r in rows:
                print(f"[{r['archive']}] {r['title']} ({r['date']}) | {r['license']} | {r['url']}")
        return 0

    if args.cmd == "audit-brief":
        try:
            data = json.loads(args.spec.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            err = {"ok": False, "error": str(exc)}
            print(json.dumps(err, indent=2) if args.json else f"ERROR: {exc}", file=sys.stderr)
            return 1
        res = audit_brief(data)
        if args.json:
            print(json.dumps(res, indent=2))
        else:
            for c in res["checks"]:
                print(f"{c['id']}: {c['detail']}  {'OK' if c['ok'] else 'FIX'}")
            print("RESULT: all checks pass" if res["ok"] else "RESULT: FIX the lines above")
        return 0 if res["ok"] else 1

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
