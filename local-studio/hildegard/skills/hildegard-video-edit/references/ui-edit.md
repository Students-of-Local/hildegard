# Edit around the real screen

Start with the claim. What could a viewer repeat in the product after one viewing?
Keep the supplied take, sound, timing and model inputs intact. For a requested new recording,
use a clean profile, a local test account and invented data. Check every frame for secrets.
Match the target build, device, viewport, zoom, type, theme, language, permissions and input method.
A responsive browser emulation still needs a device check before claiming device parity.

## Read a reference as an editor

Log the instant the eye moves, the reason it moves and the sound on both sides of that cut.
Watch muted, then listen without looking. Draw the focal point over adjacent frames. Teach a term
by changing one decision, playing both versions and asking what the viewer could now follow.
Use the links for study. Permission to reuse a clip, design, likeness or score is separate.

- **Eye trace.** In [Vim mode](https://x.com/DanielSmolsky/status/2104085148782223863), follow the selection
  into the change. Keep a control at the same screen position through the click. Move the camera
  during the approach. Stop before the value changes and let the result breathe.
- **Match cut.** [OpenMono](https://x.com/anomalyco/status/2127905395503251521) moves between the
  letter and its construction. Find a contour in the actual output that can become a prop in a
  separate scene. [Baku](https://x.com/kmdrfx/status/2131825649447043423) goes from desk to an
  imagined world. Give that world its own lighting, depth and motion. Return to an untouched screen.
- **Setup, hold, reversal, button.** Keep one expectation alive a beat too long, then change scale
  or point of view once, as in this [short gag](https://x.com/anomalyco/status/2127484494932254871).
  A button is a last small joke after the payoff. Try the [late reaction](https://x.com/kmdrfx/status/2127947851481092280)
  without another explanation. Cut two versions six frames apart. Ask a fresh viewer what happened.
- **Counterpoint.** Try a [rising fill](https://x.com/satellitedown/status/2132219565815841193)
  against a restrained bed. Pull the bed just before the reversal. A J-cut lets the next sound
  arrive before its picture. An L-cut carries the old sound across. Keep the user's performance,
  pronunciation and sync. For an audio product, audition its real export alone and check mono.
- **Reveal.** [Cloud Lab](https://x.com/OdinLovis/status/2131825651758125216) gives the output
  space before and after the controls. Compare the [rotating focal point](https://x.com/paukraft/status/2132571999746826499)
  with a locked version. Keep spectacle off the evidence. Supply a steady alternative, captions
  for meaningful sounds and a still preview. Avoid flashing, forced autoplay and motion-only meaning.

## Capture and render

For gesture feel, latency, type-in, playback or physics, keep a continuous recording with the
original clock and audio. For discrete decisions use this optional stop-motion path. It records
stable viewport images, preserving keyboard focus. It invents no intermediate controls.
In a trusted local Playwright test, after navigating to your fixture, adapt the selectors and
assert the real result before each hold. Use a fresh output directory for each viewport.

```js
import { take } from './scripts/ui_take.mjs';
import assert from 'node:assert/strict';
await take(page, 'wide', async hold => {
  const dial = page.getByRole('slider', { name: 'Bass' });
  assert.equal(await dial.inputValue(), '2');
  await hold(45);
  await dial.press('End');
  assert.equal(await dial.inputValue(), '11');
  await hold(60);
}, 30);
```

Wait for loaded assets and the application to settle. Two identical samples can miss periodic motion.
Use even native dimensions, integer device scale and 24, 25, 30, 50 or 60 fps. The manifest records
environment and PNG digests. Keep these trusted originals outside the edit.

```sh
python3 -B <folder>/scripts/ui_cut.py render wide clean.mp4
python3 -B <folder>/scripts/ui_cut.py check wide final.mp4
```

Use PyAV, Pillow and NumPy. Render produces a silent H.264 proof cut and checks it. For external
edits, give each hold an optional second argument, its zero-based start frame in the final cut.
For example, hold(45, 60) reserves frames 60 through 104. Place the PNG there at native size.
Use the gaps for original titles, sound-led action, live footage and reactions. Use check alone
for edits with gaps. Keep a fixed clock starting at zero. Each hold lasts at least a second.

The check compares every held picture. It flags a four-pixel-square block above 27 mean absolute
luma error or 42 mean channel shift on an eight-bit scale. Compression can trip it. Subtle changes
can escape it. Check exact text, motion between holds, crop, audio, final duration and the platform
transcode yourself. Read it at delivery size with sound off. No score certifies authenticity, speed,
humor or comprehension. For a model comparison, lock brief, assets, settings and tools. Reject a
lost action, altered input, missing accessible version or failed output in any case.
