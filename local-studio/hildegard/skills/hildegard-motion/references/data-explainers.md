# Editorial data explainers and documentary motion graphics

Weak explainer edits fail in predictable ways: heavy-stroked Impact captions colliding with map labels, truncated city or country names, flat stock clipart pasted over muddy maps, dead empty pauses while a narrator talks, and white text dropped directly onto busy buildings with low contrast. Build explainers at a broadcast documentary bar (clean editorial typography, tactile maps, kinetic data spikes, and archival photo depth) using HTML/SVG/Canvas rendered cleanly at 30 or 60 fps via `scripts/render_web.mjs`.

## 1. Anti-slop bans (fix every one before shipping)

- **Zero truncated or colliding labels:** Never let a country name, year, or callout clip at a box edge or overlap the caption strip. Reserve explicit vertical bands:
  - Top 8% to 12%: quiet chapter/location header or brand mark.
  - Middle 60% to 68%: hero visual stage (map, animated chart, or framed archival photo).
  - Bottom 18% to 22%: dedicated caption band + 1 small muted `Source:` line above or below it, never overlapping map pins.
- **Zero Impact-style thick black-stroked word art:** Use crisp editorial typography: condensed grotesk or classic editorial serif for headlines, clean geometric sans for labels, and `font-variant-numeric: tabular-nums` for every animated counter and axis tick.
- **Zero flat clipart icons on muddy backgrounds:** Replace generic flat building/person clip-art with real public-domain or open-licensed archival photography (framed with subtle paper border, soft drop shadow, and 3D-feel parallax) or clean precision vector diagrams with hairline axes.
- **Zero un-scrimmed text over photos:** Whenever a stat or title sits over architecture or footage, place a smooth dark gradient scrim (`rgba(11, 15, 22, 0.72)` to `0.0`) behind it so contrast stays at or above 7:1.
- **Zero dead frames during narration:** Every 1.5 to 3.0 seconds of spoken argument must visibly advance the visual proof (region fill, curved ink arc, counter climb, highlighted archival detail, or chart spike).

## 2. High-craft visual building blocks

1. **Tactile editorial map stage:** Warm paper/parchment (`#e9e2d0`) or deep slate obsidian (`#141922`) canvas with 3% procedural film/paper grain, subtle muted borders for neighboring regions, one bold accent ink (`#9e1c26` crimson or `#d97706` amber) for the focus country, and animated curved Bezier migration/trade arcs (`stroke-dashoffset` driven by smoothstep `t`).
2. **Kinetic chart spikes and comparisons:** Draw clean horizontal gridlines at 15% opacity, animate bars and line spikes with cubic ease-out (`1 - (1 - u)^3`), pause 0.6 s at peak value (`500%`) with a hairline callout pin and exact date, and show a crisp baseline benchmark line ("Developed-world avg.") instead of floating unlabeled boxes.
3. **Archival cutouts with parallax depth:** Place a desaturated/graded full-bleed background plate behind a slightly faster-moving foreground archival photo card (`scale(1.0 -> 1.05)` + subtle tilt and soft shadow) so 2D photos read with documentary camera depth.
4. **Talking-head / speaker integration:** Never cram a speaker into an awkward tiny 50/50 split box with floating clipart overhead. Either cut cleanly full-frame to the speaker with a gentle 5% push-in and crisp lower-third caption, or place a rounded picture-in-picture card only during tight visual callouts while keeping the chart/map unobstructed.

## 3. Render, inspect, and hillclimb

```sh
node <folder>/scripts/render_web.mjs explainer.html explainer.mp4 --seconds 15 --fps 30 --size 1080x1920 --verify-determinism --preview explainer-sheet.jpg
python3 -B <folder>/scripts/check_sync.py --video explainer.mp4 --max-freeze 0.5
```

Open `explainer-sheet.jpg` and check every single tile for: (1) zero clipped letters or overlapping labels, (2) crisp contrast on every number and source line, (3) visual progression on every tile, and (4) cohesive editorial palette. If any tile looks busy or flat, simplify the layout, widen margins, and re-render before mixing voice, room tone, ducked music, and transition SFX.
