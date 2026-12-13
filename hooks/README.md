# Hildegard Enforcement Hooks

`hooks/hooks.json` and `hooks/hildegard_hook.py` give coding agents real mechanical guardrails (PreToolUse + PostToolUse) tailored by `HILDEGARD_TIER=small|medium|frontier`.

## What the hook enforces

- **PreToolUse (`Bash`)**
  - **Infinite-FFmpeg-Guard:** Blocks any `ffmpeg` command with an unbounded synthetic `lavfi` input (`color=`, `anullsrc=`, `sine=`, `anoisesrc=`, `testsrc=`) that omits `:d=`, `duration=`, `-t`, `-to`, `-frames:v`, or `-shortest`.
  - **Retired-App-Guard:** Blocks calls to the retired `hildegard` CLI app (`hildegard cloud|studio|serve|desktop|voice|render`) and points to `skills/*/scripts/`.
- **PostToolUse (`Write`, `Edit`, `Bash`)**
  - Runs `skills/hildegard-design/scripts/check_design.py --html` on every written `.html` file and returns exact `FIX:` lines.
  - Runs `skills/hildegard-design/scripts/check_design.py --logo` on written logo/icon `.svg` files.
  - Under `HILDEGARD_TIER=small`, catches raw >120-line hand-coded HTML/Canvas files and hands the model the exact 1-line JSON builder command (`build_editorial.mjs`, `build_explainer.mjs`, `build_launch_reel.mjs`, `build_sprite_stack.mjs`, `build_particles.mjs`).
  - Reminds agents to run `check_video.py`, `contact_sheet.py`, or `measure.py` after encoding `.mp4` or `.wav` outputs.

## Standalone usage

```sh
HILDEGARD_TIER=small python3 -B hooks/hildegard_hook.py --check path/to/out.html
python3 -B hooks/hildegard_hook.py --check-bash "ffmpeg -f lavfi -i color=c=white:s=1920x1080 out.mp4"
```
