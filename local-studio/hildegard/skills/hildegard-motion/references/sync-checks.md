# Sync and camera checks with check_sync.py

Use these when a brief asks for a camera, zoom, shake, beat, timing, framing, seam, animation-principles, logo
sting or review-pass contract, or when you drive procedural animation yourself. `scripts/check_sync.py` checks the JSON
contract and a rendered video. Include only the blocks and keys the brief asks for, and recompute every number from the
brief.

## Procedural camera, zoom, shake seams, and beat sync

When driving custom procedural animation or camera moves in Python/Pillow/canvas, verify the camera and sync contract with
`python3 -B <folder>/scripts/check_sync.py --camera camera.json` (and for continuous procedural animation without reading holds, check liveness/sync with `--video out.mp4`):

- **Deterministic seed and contact sheet:** pass an explicit integer `"seed"` and preview `"contact_sheet_frames"` (`8` to
  `16`, typically `10` or `12`) before final render.
- **Log-space zoom and mipmaps:** interpolate scale multiplicatively (`scale(u) = start_scale * (end_scale / start_scale) ** u`),
  never linearly, so apparent zoom speed stays uniform (for 3 steps `u = 0, 0.5, 1`, the midpoint is the geometric mean
  `sqrt(start_scale * end_scale)`). Clamp `|pan_x| <= max_pan_x` and `|pan_y| <= max_pan_y`, and pre-build at least
  `mipmap_levels: 4` area-filtered mipmaps to eliminate shimmer.
- **Seamless cyclic camera shake:** for a loop of `period_s` seconds, every frequency `f` in `"freqs_hz"` MUST satisfy
  `f * period_s == integer`. For ANY whole-second `period_s` (`1.0`, `2.0`, `3.0`, `4.0`, `5.0`), integer frequencies
  `[1.0, 2.0, 3.0]` (or `[1.0, 2.0]` when 2 frequencies are asked) ALWAYS satisfy `f * period_s == integer` seamlessly.
- **Absolute beat-to-frame math:** compute every cue frame independently as `frame = round(t * fps)` on the master clock,
  never by accumulating rounded step durations and never keeping another frame rate's numbers. Standard frame rates:
  - `24 fps`: `1.0 s = 24`, `0.5 s = 12`, `0.25 s = 6` frames.
  - `30 fps`: `1.0 s = 30`, `0.5 s = 15`, `0.1 s = 3` frames.
  - `60 fps`: `1.0 s = 60`, `0.5 s = 30`, `0.25 s = 15` frames.

Exact `check_sync.py --camera` JSON shape (include only the blocks the brief asks for):

```json
{
  "seed": 42,
  "contact_sheet_frames": 10,
  "fps": 30,
  "zoom": {
    "start_scale": 1.0,
    "end_scale": 4.0,
    "samples": [1.0, 2.0, 4.0],
    "pan_x": 0,
    "pan_y": 0,
    "max_pan_x": 50,
    "max_pan_y": 50,
    "mipmap_levels": 4
  },
  "shake": {
    "period_s": 2.0,
    "freqs_hz": [1.0, 2.0, 3.0]
  },
  "beats": [
    { "t": 0.5, "frame": 15 },
    { "t": 1.2, "frame": 36 },
    { "t": 2.7, "frame": 81 }
  ]
}
```

**Always recompute every number from the brief:** multiply each beat's `t` by the brief's `fps` (`frame = round(t * fps)`;
never keep 30-fps frame numbers when `fps` is 24 or 60), compute 3-step log zoom as `[start, sqrt(start * end), end]`,
and use integer `freqs_hz` (`[1.0, 2.0, 3.0]`) for whole-second `period_s`.

## Motion QA, closed-form renderAt(t), master timing, framing, and seams

Stills alone pass frozen renders. For code-directed films and continuous loops, verify rendered video with
`python3 -B <folder>/scripts/check_sync.py --video out.mp4 --max-freeze 0.5 --post-aac-lufs -14 --post-aac-peak -2.0` (catches
unintended freezes >= 0.5 s via `freezedetect` and measures `-14 LUFS` / `<= -2.0 dBTP` AFTER AAC encoding, because AAC
raises true peak), and verify the JSON contract with `python3 -B <folder>/scripts/check_sync.py --camera spec.json`:

- **Closed-form `renderAt(t)` (`"motion"`):** every animation and spring is a pure closed-form function of `t` with zero
  carried frame-to-frame velocity state (`"closed_form": true`) so preview and headless render never diverge. Replace
  vague adjectives with numeric damping ratios (`"dead_still": 1.0`, `"single_bounce": 0.8`, `"playful": 0.5`) and
  numeric easing curves (`"ease_in": "cubic-bezier(0.16, 1, 0.3, 1)"`, `"ease_out": "cubic-bezier(0.7, 0, 0.84, 0)"`)
  with exit duration 40 to 50% shorter than entrance (`ease_out_ms = 0.5 * ease_in_ms`).
- **Master `timing.json` clock (`"timing"`):** derive every cut and sound cue from one clock:
  `frames_per_beat = fps * 60 / bpm`. Every audio hit lands 1 frame after its visual event (`audio_frame = visual_frame + 1`).
  Seamless loops render frames `0..N-1` (`last_frame = total_frames - 1`, never `N`).
- **Framing and geometric planes (`"framing"`):** measure hero pixel width on stills before full render (`>= 170 px` at
  1080p for `"main"` shots, `>= 95 px` for `"wide"` shots, scaled by `frame_height / 1080`). Design clipping out with
  separate geometric planes (`"separate_planes": true`).
- **Seam vector law (`"seams"`):** keep an opaque stage ground (`"stage_bg_opaque": true`) to prevent white flashes at
  opacity dips. Each cut keeps the same `"axis"` (`"x"`, `"y"`, `"z"`) and signed direction (`exit_dir == entry_dir`,
  including Z `"push"` vs `"pull"`), cuts mid-motion (`"cut_mid_motion": true`), and never flips opposing directions on
  consecutive cuts without an explicit `"cause"`.

Optional `check_sync.py --camera` Motion QA blocks (top-level keys: `"seed"`, `"contact_sheet_frames"`, plus only the
blocks requested by the brief; omit unused blocks and recompute every number from the brief):

```json
{
  "seed": 10,
  "contact_sheet_frames": 10,
  "motion": {
    "closed_form": true,
    "feel": "dead_still",
    "damping_ratio": 1.0,
    "ease_in": "cubic-bezier(0.16, 1, 0.3, 1)",
    "ease_out": "cubic-bezier(0.7, 0, 0.84, 0)",
    "ease_in_ms": 600,
    "ease_out_ms": 300
  },
  "timing": {
    "fps": 60,
    "bpm": 120,
    "frames_per_beat": 30,
    "events": [{ "visual_frame": 30, "audio_frame": 31 }],
    "seamless_loop": true,
    "total_frames": 120,
    "last_frame": 119
  },
  "framing": {
    "separate_planes": true,
    "shots": [
      { "kind": "main", "hero_width_px": 190, "frame_height": 1080 },
      { "kind": "wide", "hero_width_px": 110, "frame_height": 1080 }
    ]
  },
  "seams": {
    "stage_bg_opaque": true,
    "transitions": [
      { "axis": "x", "exit_dir": "left", "entry_dir": "left", "cut_mid_motion": true },
      { "axis": "z", "exit_dir": "push", "entry_dir": "push", "cut_mid_motion": true }
    ]
  }
}
```

**Recompute every Motion QA field from the brief:**
- `motion`: set `"closed_form": true`, map `"dead_still" -> 1.0`, `"single_bounce" -> 0.8`, `"playful" -> 0.5`, use `cubic-bezier(...)` curves, and set `ease_out_ms = round(0.5 * ease_in_ms)`.
- `timing`: compute `frames_per_beat = fps * 60 / bpm` (60 fps / 120 BPM = 30; 24 fps / 120 BPM = 12; 30 fps / 150 BPM = 12), set every event's `"audio_frame"` to `visual_frame + 1` (never equal), and set `"last_frame": total_frames - 1` when `"seamless_loop": true`.
- `framing`: verify `hero_width_px >= 170 * (frame_height / 1080)` for `"main"` and `>= 95 * (frame_height / 1080)` for `"wide"`.
- `seams`: keep `"stage_bg_opaque": true`, match `"exit_dir" == "entry_dir"` (`"left"`, `"right"`, `"up"`, `"down"`, `"push"`, `"pull"`), and set `"cut_mid_motion": true`. Include only the blocks the brief asks for.

## 12-Rules direction, logo sting structure, and 3-pass review

Apply classic animation principles to code-directed motion and verify the brief with `python3 -B <folder>/scripts/check_sync.py --camera spec.json`:

- **12-Rules brief (`"principles"`):** include ONLY the keys requested by the brief:
  - Separate **straight-ahead physics simulation** (`"straight_ahead"`: cloth, hair, water, rain, dust, particles, crowds) from **pose-to-pose keyframing** (`"pose_to_pose"`: hero beats, jumps, landings, UI cards, titles). Both lists must be non-empty and strictly disjoint.
  - Lock weight-bearing stance feet (`"planted_foot_lock": true`); when `"stride_speed_check"` is requested, compute exact `"travel_speed"` as a plain JSON number from `(stride / (duty * period_s)) * scale`.
  - Set wind-up `"anticipation_ms"` (`40..400` ms) and curved `"arc_motion": true` before impacts and hero paths.
  - For sibling UI grids, set directional `"stagger_ms"` (`25..80` ms) and `"overshoot_settle": true`.
  - Enforce staging restraint: `"staging_active_count"` in `1..3` and `"palette_colors"` with `2` or `3` distinct `#RRGGBB` hex colors (matching the exact count the brief asks for).
- **3-Act logo sting (`"logo_sting"`):** `"duration_s"` (`<= 30.0`), `"lockup_hold_s"` (`>= 1.0`), and `"acts"` in exact order `object -> transformation -> lockup`:
  - Default when no per-act durations are named: `["object", "transformation", "lockup"]`
  - When the brief names three per-act durations: `[{"kind": "object", "duration_s": A}, {"kind": "transformation", "duration_s": B}, {"kind": "lockup", "duration_s": C}]` using the brief's exact three durations (always key `"kind"`).
- **3-Pass frame-exact review (`"review_passes"`):** `"macro_sheet"` 4x3 grid at `<= 1.0` fps (`1.0` for `<= 12` s; lower for longer pieces), `"micro_strip"` `0.1..0.6` s with `"every_frame": true`, exactly 3 isolated `"passes"` (`"single_issue_only": true`, distinct `"focus"` values such as `"weight"`, `"overlap"`, `"staging"`), and `"frame1_mute_phone_checked": true`.
- **Generator-based engine (Motion Canvas, MIT):** for TypeScript/Canvas programmatic explainers and voiceover-synced vector motion without Remotion's >3-person company license, use MIT-licensed Motion Canvas generators (`yield* all(...)`, `yield* chain(...)`, `yield* waitUntil('cue')`) and hold the rendered MP4 to the same `check_sync.py` bars.

Optional `check_sync.py --camera` 12-rules JSON shape (include `"seed"`, `"contact_sheet_frames"`, and ONLY the blocks and keys requested by the brief):

```json
{
  "seed": 15,
  "contact_sheet_frames": 12,
  "principles": {
    "straight_ahead": ["cloth", "dust"],
    "pose_to_pose": ["hero_jump", "ui_card"],
    "planted_foot_lock": true,
    "stride_speed_check": { "stride": 18, "duty": 0.5, "period_s": 1.0, "scale": 1.0, "travel_speed": 36.0 },
    "anticipation_ms": 120,
    "arc_motion": true,
    "stagger_ms": 40,
    "overshoot_settle": true,
    "staging_active_count": 2,
    "palette_colors": ["#14161a", "#f4efe6"]
  },
  "logo_sting": {
    "duration_s": 10.0,
    "acts": ["object", "transformation", "lockup"],
    "lockup_hold_s": 1.5
  },
  "review_passes": {
    "macro_sheet": { "cols": 4, "rows": 3, "fps": 1.0 },
    "micro_strip": { "window_s": 0.5, "every_frame": true },
    "passes": [
      { "focus": "weight", "single_issue_only": true },
      { "focus": "overlap", "single_issue_only": true },
      { "focus": "staging", "single_issue_only": true }
    ],
    "frame1_mute_phone_checked": true
  }
}
```

**Recompute every 12-rules field from the brief as plain JSON numbers (never write operators or comments in JSON, and never copy example numbers or unrequested keys):**
- `principles`: omit keys the brief did not mention. Match the brief's exact `stagger_ms`, `anticipation_ms`, `staging_active_count`, and `palette_colors` count (`2` hex strings when asked for 2 colors, `3` hex strings when asked for 3 colors).
- `stride_speed_check.travel_speed`: NEVER copy `36.0`. For `duty` 0.5 and `period_s` 1.0: `travel_speed` is double the `stride` when `scale` is 1.0, and equals `stride` itself when `scale` is 0.5.
- `logo_sting`: use the brief's exact `duration_s` and `lockup_hold_s`; keep `acts` as `["object", "transformation", "lockup"]` unless the brief gives three per-act durations, in which case emit `[{"kind": "object", "duration_s": A}, {"kind": "transformation", "duration_s": B}, {"kind": "lockup", "duration_s": C}]`.
- `review_passes`: use the brief's exact `macro_sheet.fps` and `micro_strip.window_s`.
