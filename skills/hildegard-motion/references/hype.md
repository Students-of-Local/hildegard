# Cut a 12-second launch spot

Start with one sentence. For first-time printmakers scrolling a vertical feed, make the moment ink lands feel attainable, then invite them to reserve a seat. Change the audience, feeling, placement and action before borrowing the timing. If the offer depends on a fee or condition, keep it visible with the action.

## Give every cut a job

| Time | Picture | Sound and purpose |
| --- | --- | --- |
| 0 to 1.5 s | “Print the sun.” A gold disc rises through the first ink pass. | Start on the kick. The **hook** is a promise the next shots can keep. |
| 1.5 to 4.5 s | A diagonal edge reveals coral, then spruce over the same ridgeline. | Start the paper scrape before the change. This **J-cut** gives the ear a head start. Land the new color on the downbeat. |
| 4.5 to 9 s | Show the real date selector, selection and confirmed reservation. Keep the controls in place between cuts. | Thin the melody so the eye can follow the task. Accent each change. A **match cut** preserves the position of a shared shape or subject. |
| 9 to 12 s | Return to the finished print. Hold the class, date, price and invitation still through the last frame. | Bring the melody back. The **payoff** answers the opening promise. Read the invitation aloud before shortening the hold. |

A cut every three beats at 120 BPM gives each idea 45 frames at 30 fps. To teach the rhythm, mute the clip and have the learner mark the reveal frames. Then listen for the pickup before each change and try one cut six frames late. Keep the version where motion and sound tell the same story.

## Make the example

Use Python 3.10+, Pillow, NumPy and FFmpeg with ffprobe, libx264, AAC and loudnorm. Set `MOTION` to the absolute path of the installed motion skill. Work in a separate project folder outside every plugin or skill, with authorized captures in its `captures/` subfolder. Keep the output there too. Use licensed local fonts. The script draws the landscape and synthesizes the music and effects offline.

Capture one real test reservation in a 390 by 844 CSS pixel viewport at device scale 1. Choose English, wait for the content to settle and save opaque PNG files named `start.png`, `selected.png` after selecting June 19, 2027 and `confirmed.png` after the server accepts it. Keep personal data out of frame. Confirm permission for every capture. Never pass off a mockup as evidence of a working product.

```sh
python3 -B "$MOTION/scripts/reel.py" captures take --font "$BOLD" --serif "$SERIF" --centers 504 504 504
```

Set `BOLD` and `SERIF` to font paths. Use a new output directory. Each center is a vertical pixel coordinate for a square crop of the corresponding image. Adjust it to show the entire decision, fee and outcome. As a failing control, set the first center to 194. The crop must be rejected before encoding. Duplicate crops must also fail. Distinct pixels alone cannot establish a successful booking.

## Review the exported file

1. Inspect `sheet.jpg` in reading order. It samples the decoded MP4 at 360 pixels wide on both sides of each cut. Check the selected date, amount, confirmation and last frame. `ending.png` shows the centered 4:5 crop. Check real platform overlays separately.
2. Play `inkfield.mp4` once muted and once with sound. Check pacing, readable type, flicker, click timing, distortion and the tail. Keep the action legible without sound. Attach `sound.vtt` for the non-speech track, caption any added dialogue and supply a text alternative with the booking link. Offer a still for reduced motion.
3. Read `report.json`. This mix targets -14 LUFS integrated loudness with true peak below -1 dBTP after AAC. These are production choices. Check the destination's own requirements. The encoder keeps `mix.wav` for revision.
4. Show one of two openings to each new viewer once. Ask what they can make, which date they saw and how to reserve. Record correct answers and completed reservations per variant with denominators. Without viewers, report only technical checks and your own observations.

## Product and app reveal laws

Distilled from landmark live software and hardware demos:
1. **Demonstrate before naming:** Open with the product or interface operating on a real user problem before naming features or giving a menu tour.
2. **One capability per beat, cause and effect in one frame:** Keep the user gesture/trigger and the live on-screen result visible in the same frame, with the demo subject large and centered.
3. **Readable live holds:** Keep every live tool invocation, command output, or confirmation state on screen long enough to read cleanly before cutting to the next beat.
4. **Silent end-state proof:** Leave the finished file, artifact, or confirmed UI state visible on the closing hold so the demo proves its outcome even with audio muted.
