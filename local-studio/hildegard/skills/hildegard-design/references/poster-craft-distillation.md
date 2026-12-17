# Poster Craft Distillation (Public Archives & Structural Canon)

High-signal poster craft rules distilled from public museum and archival poster collections (International Typographic / Swiss Style, WPA Federal Art Project, NASA JPL Visions of the Future, Polish Poster School, Cooper Hewitt, and Cleveland Museum of Art Open Access).

**Copyright & licensing rule:** Mine structural patterns (grids, scale ratios, figure-ground tension, margin rhythm, palette economy) only. Never copy or trace protected artwork, never imitate living designers by name, and verify CC0 or public-domain status before using any archival image directly.

## 1. Five proven poster grammars

Pick **one** grammar that fits the subject before laying out a single pixel:

| Grammar key | Archival lineage | Enforced floor (`poster_research.py canon`) | Best for |
| --- | --- | --- | --- |
| `swiss` (**Swiss Modular Grid**) | Josef Muller-Brockmann, Armin Hofmann (Zurich/Basel) | Neg space `>= 35%`, margin `>= 6.0%`, scale `>= 3.5:1`, `<= 2` fonts, `<= 3` inks | Concerts, exhibitions, talks, technical announcements, galleries |
| `wpa` (**WPA Flat-Plane Silhouette**) | Library of Congress WPA Federal Art Project (1936-1943) | Neg space `>= 30%`, margin `>= 6.0%`, scale `>= 3.0:1`, `<= 2` fonts, `<= 4` inks | Community events, civic campaigns, parks, festivals, heritage |
| `jpl` (**Scale-Contrast Horizon**) | NASA JPL Visions of the Future / mid-century travel | Neg space `>= 30%`, margin `>= 6.0%`, scale `>= 3.5:1`, `<= 2` fonts, `<= 4` inks | Travel, product launches, outdoor/space/architecture themes |
| `polish` (**Metaphoric Isolation**) | Polish Poster School (Tomaszewski, Lenica) | Neg space `>= 45%`, margin `>= 7.0%`, scale `>= 3.0:1`, `<= 2` fonts, `<= 3` inks | Film, theater, documentaries, cultural commentary, albums |
| `exhibition` (**Editorial Print Broadside**) | Cooper Hewitt / Museum exhibition broadsides | Neg space `>= 35%`, margin `>= 6.5%`, scale `>= 3.5:1`, `<= 2` fonts, `<= 3` inks | Books, lectures, dining menus, parish/academic broadsides |

## 2. Quantified structural invariants

`scripts/poster_research.py canon` is the single source of truth for per-grammar thresholds. Every poster brief also obeys these baseline invariants (checked by `scripts/poster_research.py audit-brief` before rendering and `scripts/check_design.py --html` before export):

1. **Three clear visual zones:** (1) primary display headline (`>= 24px`), (2) one commanding focal visual (`>= 33%` of canvas area, `negative_space_pct + focal_area_pct <= 100%`) or `typographic_only: true`, and (3) one quiet, aligned metadata strip (`>= 10px`).
2. **Active negative space (`>= 30%` baseline, per-grammar floor above):** Space frames the focal subject and separates groups. Never fill margins with decorative badges, floating icons, or extra boxes.
3. **Safe margin (`>= 6.0%` baseline, `< 40%`, per-grammar floor above):** Keep every glyph and rule inside the safe inset (plus `0.125 in` bleed for print deliverables).
4. **Thumbnail / squint hierarchy:**
   - Headline spans `>= 60%` of canvas width in bold or heavier weight.
   - Headline-to-body size ratio meets the chosen grammar floor (`>= 3.0:1` or `>= 3.5:1`).
   - At 25% scale (phone feed / across the room), the headline plus when/where remain effortlessly readable.
5. **Distinct font and ink ceiling:** 1 to 2 distinct non-empty font families and 2 to `max_colors` (3 or 4 per grammar) distinct colors pulled from the subject's physical world. Text contrast `>= 7:1` over imagery via calm sky/ground or a smooth scrim (`>= 4.5:1` minimum for small text, `>= 3:1` for large display).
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

### `brief.json` schema (all 12 keys)

Valid `grammar` values: `swiss`, `wpa`, `jpl`, `polish`, `exhibition` (unknown values fail `grammar_known`).

```json
{
  "grammar": "swiss",
  "width": 1080,
  "height": 1350,
  "safe_margin_pct": 7.0,
  "negative_space_pct": 38.0,
  "fonts": ["Syne", "IBM Plex Sans"],
  "colors": ["#121418", "#F4EFE6", "#C84B31"],
  "headline_px": 120,
  "body_px": 30,
  "focal_area_pct": 42.0,
  "typographic_only": false,
  "copy_deck": ["AUTUMN CHAMBER CONCERT", "OCT 18 · 7:30 PM", "CIVIC HALL"]
}
```

Pair this with `scripts/atlas.py` when a local Design Atlas catalog is available, and iterate at least 2 distinct compositional directions before inspecting rendered PNGs at full size and 25% squint scale.

## 4. Anti-slop rejections

Reject any draft that exhibits:
- Centered template soup (every line centered with medium-sized text and equal spacing).
- Stock clip-art flourishes (floating sparkles, swooshes, leaf vectors, or generic purple-to-blue gradients).
- Text colliding with busy photographic detail without a calm backdrop or scrim.
- More than 2 font families, more than 4 palette colors, or invented taglines/years/URLs not in the copy deck.

## 5. Visual subtraction, classical composition ratios, and print prepress

- **High-impact poster devices:**
  - *Visual subtraction:* Let one conspicuous absence carry the message with a small, quiet caption rather than spelling out the joke with extra graphics.
  - *Cut-and-set geometric unity:* Derive graphic shapes, spacing rhythm, and typography from the exact same column grid and interval so image and type read as one system (especially for sound, music, or sequence posters).
  - *Street-distance reduction:* Reduce photographic imagery to high-contrast flat shapes that read cleanly across a street or at 160 px feed scale.
- **Measured fine-art composition ratios (when illustration or painting carries the poster):**
  - *Single-point perspective:* Place the horizon in the middle fifth of canvas height and converge architectural orthogonals inside the central 10% of width.
  - *Vertical figure triangle:* Stack ascending figures inside a tall central triangle reaching the upper third, keeping the poster's primary ink budget within the chosen grammar ceiling (`<= 3` or `<= 4` inks) with one saturated focal drape.
  - *Nocturne / atmospheric compression:* Compress values to 3-4 steps inside ~15% luminance span, place the horizon in the lower quarter (70-80% sky/water), and anchor the eye with one warm light point under 2% of canvas area.
  - *Ground-to-accent proportion:* Let calm neutral or pastel ground hold 60-70% of the canvas, reserve one warm focal accent for 5-10%, and keep the deepest dark anchor under 10%.
- **Print prepress & color management (`ISO 12647-2:2013`, `FOGRA51`, `GRACoL 2013 CRPC6`, `ICC.1:2022`):** Convert once into a defined print/working color space rather than stacking device profiles. Embed an ICC v4 profile in delivered stills (using `cicpTag` when signaling HDR primaries/transfer) and validate profiles before press handoff. When sourcing cultural-heritage images, verify explicit rights (`CC0` / `PD`) via `RightsStatements.org` or museum Open Access flags; never guess an unknown license or drop `CC BY-NC`/`ND` assets into commercial deliverables.
