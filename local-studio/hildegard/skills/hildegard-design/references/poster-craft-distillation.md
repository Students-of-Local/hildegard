# Poster Craft Distillation (Public Archives & Structural Canon)

High-signal poster craft rules distilled from public museum and archival poster collections (International Typographic / Swiss Style, WPA Federal Art Project, NASA JPL Visions of the Future, Polish Poster School, Cooper Hewitt, and Cleveland Museum of Art Open Access).

**Copyright & licensing rule:** Mine structural patterns (grids, scale ratios, figure-ground tension, margin rhythm, palette economy) only. Never copy or trace protected artwork, never imitate living designers by name, and verify CC0 or public-domain status before using any archival image directly.

## 1. Five proven poster grammars

Pick **one** grammar that fits the subject before laying out a single pixel:

| Grammar | Archival lineage | Structural rule | Best for |
| --- | --- | --- | --- |
| **Swiss Modular Grid** | Josef Muller-Brockmann, Armin Hofmann (Zurich/Basel) | Strict mathematical column/module grid, asymmetrical balance, flush-left neo-grotesque type, active negative space (`>= 35%`), optical contrast between massive title and small tabular metadata | Concerts, exhibitions, talks, technical announcements, galleries |
| **WPA Flat-Plane Silhouette** | Library of Congress WPA Federal Art Project (1936-1943) | 3 to 4 flat opaque silkscreen inks, bold reduced silhouette filling `40-55%` of frame, zero muddy gradients, hand-proportioned display lettering locked to the silhouette's axis | Community events, civic campaigns, parks, festivals, heritage |
| **Scale-Contrast Horizon** | NASA JPL Visions of the Future / mid-century travel | Monumental background form juxtaposed against one small human/craft scale anchor, bold destination headline anchored in top or bottom calm band, hairline metadata footer | Travel, product launches, outdoor/space/architecture themes |
| **Metaphoric Isolation** | Polish Poster School (Tomaszewski, Lenica) | One unforgettable conceptual visual metaphor isolated on a stark flat ground (`>= 45%` open space), expressive integrated title lettering, zero literal stock clutter | Film, theater, documentaries, cultural commentary, albums |
| **Editorial Print Broadside** | Cooper Hewitt / Museum exhibition broadsides | High-contrast classic display serif (`>= 600` weight) paired with crisp grotesque/mono metadata on warm vellum or deep obsidian, 1px hairline dividers (`18%` opacity), 2-4% tactile paper grain | Books, lectures, dining menus, parish/academic broadsides |

## 2. Quantified structural invariants

Every poster must satisfy these numbers (checked by `scripts/poster_research.py audit-brief` before rendering and `scripts/check_design.py --html` before export):

1. **Three clear visual zones:** (1) primary display headline, (2) one commanding focal visual (`>= 33%` of canvas area) or deliberate typographic geometry, and (3) one quiet, aligned metadata strip (date, time, place, URL/credits).
2. **Active negative space (`>= 30%`):** Space frames the focal subject and separates groups. Never fill margins with decorative badges, floating icons, or extra boxes.
3. **Safe margin (`>= 6%` of short side):** Keep every glyph and rule inside the safe inset (plus `0.125 in` bleed for print deliverables).
4. **Thumbnail / squint hierarchy:**
   - Headline spans `>= 60%` of canvas width in bold or heavier weight.
   - Headline-to-body size ratio `>= 3.0:1` (target `3.5:1+` against metadata).
   - At 25% scale (phone feed / across the room), the headline plus when/where remain effortlessly readable.
5. **Two-font, four-ink ceiling:** At most 2 font families (1 display + 1 body/mono with `tabular-nums`) and 2 to 4 intentional colors pulled from the subject's physical world. Text contrast `>= 7:1` over imagery via calm sky/ground or a smooth scrim (`>= 4.5:1` minimum for small text, `>= 3:1` for large display).
6. **Zero copy invention:** Every word, date, address, price, and credit comes strictly from the user's copy deck.

## 3. Repeatable public archive search & distillation workflow

Use `scripts/poster_research.py` (pure Python 3 stdlib, zero API keys) to pull public-domain archival references and verify your poster brief before rendering:

```sh
# 1. Inspect distilled structural grammar rules offline
python3 -B <folder>/scripts/poster_research.py canon --school swiss --json

# 2. Search live CC0 / public-domain museum poster archives (Cleveland Museum of Art + Library of Congress WPA)
python3 -B <folder>/scripts/poster_research.py queries --query "concert" --limit 5
# Pipe CMA or LOC WPA JSON into distill:
# curl -fsSL "<api_url>" | python3 -B <folder>/scripts/poster_research.py distill --archive cma --json

# 3. Validate a poster brief JSON against the structural craft floor before HTML/SVG generation
python3 -B <folder>/scripts/poster_research.py audit-brief --spec brief.json
```

Pair this with `scripts/atlas.py` when a local Design Atlas catalog is available, and iterate at least 2 distinct compositional directions before inspecting rendered PNGs at full size and 25% squint scale.

## 4. Anti-slop rejections

Reject any draft that exhibits:
- Centered template soup (every line centered with medium-sized text and equal spacing).
- Stock clip-art flourishes (floating sparkles, swooshes, leaf vectors, or generic purple-to-blue gradients).
- Text colliding with busy photographic detail without a calm backdrop or scrim.
- More than 2 font families, more than 4 palette colors, or invented taglines/years/URLs not in the copy deck.
