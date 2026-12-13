# Identity, Brand Mark, and Visual Craft (Distilled from Egyptian Gold)

High-signal creative craft rules distilled from blind head-to-head evaluations
for visual design, SVG brand marks, programmatic art, and video direction.
**The person's brief (exact name, wording, colors, motif, deliverable list)
wins over every default here.**

## 1. Identity first (anti-generic design)

Never start from empty adjectives ("modern, clean, sleek, futuristic"). Before
writing markup or SVG, decide three concrete anchors:

1. **Visitor and one action:** who is looking, on what device, and the single
   action or takeaway they came for.
2. **Three concrete character words:** drawn from real materials and craft in
   the subject (for example, "dark roast, kraft bag, brass steam" for a coffee
   roaster or "walnut grain, steel rule, canvas apron" for a woodshop).
3. **One signature visual above the fold:** a memorable, subject-built visual
   (inline SVG diagram, geometric product preview, live data comparison, or
   artifact) placed in the first viewport. Never overlap two text layers inside
   an SVG or diagram; never ship a text-only hero when visual craft is asked.

For full multi-page sites or brand explorations, ground the direction in 6 to
10 named real peers from the domain (extracting structure and hierarchy, never
copying pixels or marks), and explore distinct visual concepts rather than
color swaps. For a targeted edit or single self-contained file request, apply
the identity cues directly without multi-direction ceremony.

## 2. Subject-fitted palettes and contrast

- Fit colors to the subject's real materials (warm paper, espresso, and amber
  for hospitality; deep forest, stone, and terracotta for craft/outdoors; crisp
  ink and high-contrast accent for technical tools) rather than generic purple
  gradients or cold gray cards.
- Avoid nested card-inside-card boxes and tiny click targets. Use tonal
  contrast bands, generous spacing, and >= 44px touch targets on interactive
  controls.

## 3. SVG brand marks and 16px micro-legibility

- Build one ownable geometric hook tied to the brand's name or craft (4 to 14
  clean vector paths for the primary symbol), never stock clipart or generic UI
  icons.
- Use flat, opaque vector fills/strokes on a transparent `viewBox` with zero
  gradients, drop shadows, blurs, or `<text>` tags in final symbol/favicon SVGs
  so the silhouette reads cleanly at 16px and in 1-color monochrome.
- Keep primary structural strokes authoritative (roughly 12.5% to 18% of a
  64x64 symbol `viewBox`, >= 8 units so strokes stay >= 2px at 16px) and keep
  internal counter gaps at least 2x the secondary stroke width so shapes never
  plug up at favicon size.

## 4. Deterministic motion and generated video prompts

- Drive programmatic web/canvas animations strictly from `render(t)` in seconds
  (`0 <= t <= duration`), pausing `requestAnimationFrame` when `?t=` is passed
  so frame-by-frame inspection is exact. Never show an empty transition frame.
- For generated video clips (Veo, Sora, Kling), write one shot per prompt (4 to
  8 seconds) with concrete subject, physical action, one primary camera move,
  lighting, sound cue, and aspect ratio; avoid asking video models to render
  fine legible text.
