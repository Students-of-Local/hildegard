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
import re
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
    safe_term = re.sub(r'["`$\\]', "", (query or "poster").strip()) or "poster"
    return {
        "query": safe_term,
        "lss_search": f'lss search "{safe_term} poster archive cooper hewitt OR moma OR swiss OR wpa"',
        "cma_cc0_api": f"https://openaccess-api.clevelandart.org/api/artworks/?q={q}+poster&cc0=1&has_image=1&limit={limit}",
        "loc_wpa_api": f"https://www.loc.gov/collections/works-progress-administration-posters/?fo=json&q={q}&c={limit}",
        "pipe_example": (
            f'curl -fsSL "https://openaccess-api.clevelandart.org/api/artworks/?q={q}+poster&cc0=1&has_image=1&limit={limit}" '
            "| python3 scripts/poster_research.py distill --archive cma --json"
        ),
    }


def parse_cma_response(payload: dict[str, object]) -> list[dict[str, object]]:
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
            "license": str(item.get("share_license_status") or "CC0").strip(),
            "url": str(item.get("url") or "").strip(),
            "image_url": str(web_img.get("url") or "").strip(),
            "usage_note": "Study grid, silhouette, and hierarchy only; verify CC0 status on record before reuse.",
        })
    return rows


def parse_loc_wpa_response(payload: dict[str, object]) -> list[dict[str, object]]:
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


def audit_brief(spec: dict[str, object]) -> dict[str, object]:
    checks: list[dict[str, object]] = []

    def add(cid: str, ok: bool, detail: str) -> None:
        checks.append({"id": cid, "ok": bool(ok), "detail": detail})

    school = str(spec.get("grammar") or "swiss").strip().lower()
    canon = CANON.get(school, CANON["swiss"])

    width = int(spec.get("width", 0) or 0)
    height = int(spec.get("height", 0) or 0)
    add("canvas_size", width >= 600 and height >= 600, f"{width}x{height} (require >=600x600)")

    margin_pct = float(spec.get("safe_margin_pct", 0.0) or 0.0)
    min_margin = float(canon["min_margin_pct"])
    add("safe_margin", margin_pct >= min_margin, f"{margin_pct:.1f}% (limit >={min_margin:.1f}%)")

    neg_space = float(spec.get("negative_space_pct", 0.0) or 0.0)
    min_neg = float(canon["min_negative_space_pct"])
    add("negative_space", neg_space >= min_neg, f"{neg_space:.1f}% (limit >={min_neg:.1f}%)")

    fonts = spec.get("fonts") if isinstance(spec.get("fonts"), list) else []
    max_fonts = int(canon["max_fonts"])
    add("font_budget", 1 <= len(fonts) <= max_fonts, f"{len(fonts)} fonts (limit 1..{max_fonts})")

    colors = spec.get("colors") if isinstance(spec.get("colors"), list) else []
    max_colors = int(canon["max_colors"])
    add("color_budget", 2 <= len(colors) <= max_colors, f"{len(colors)} inks (limit 2..{max_colors})")

    head_px = float(spec.get("headline_px", 0.0) or 0.0)
    body_px = float(spec.get("body_px", 0.0) or 0.0)
    ratio = (head_px / body_px) if body_px > 0 else 0.0
    min_ratio = float(canon["min_scale_ratio"])
    add("scale_hierarchy", ratio >= min_ratio, f"{ratio:.2f}:1 (limit >={min_ratio:.1f}:1)")

    copy_lines = spec.get("copy_deck") if isinstance(spec.get("copy_deck"), list) else []
    joined = " ".join(str(x) for x in copy_lines)
    slop_hit = SLOP_PHRASES_RE.search(joined)
    add(
        "copy_deck_clean",
        bool(copy_lines) and slop_hit is None,
        "clean copy deck" if (copy_lines and not slop_hit) else "empty copy_deck or slop filler phrase detected",
    )

    focal_pct = float(spec.get("focal_area_pct", 0.0) or 0.0)
    typographic_only = bool(spec.get("typographic_only", False))
    add(
        "focal_weight",
        typographic_only or focal_pct >= 33.0,
        "typographic-only composition" if typographic_only else f"focal={focal_pct:.1f}% (limit >=33% or typographic_only=true)",
    )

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
        raw = args.input.read_text(encoding="utf-8") if args.input else sys.stdin.read()
        data = json.loads(raw)
        rows = parse_cma_response(data) if args.archive == "cma" else parse_loc_wpa_response(data)
        if args.json:
            print(json.dumps({"archive": args.archive, "count": len(rows), "results": rows}, indent=2))
        else:
            for r in rows:
                print(f"[{r['archive']}] {r['title']} ({r['date']}) | {r['license']} | {r['url']}")
        return 0

    if args.cmd == "audit-brief":
        data = json.loads(args.spec.read_text(encoding="utf-8"))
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
