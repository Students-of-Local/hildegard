# Writing prompts for image and video models

## The shape

One or two plain sentences, in the order things happen:

> **Who or what** + **doing one thing** + **where** + **in what light, when** + **one specific detail**.

> An old fisherman in a yellow oilskin hauls a crab pot over the rail as spray hits the deck; grey dawn, gulls behind
> him, rust running from the winch bolts.

Rules:

- **Literal, not poetic.** "Rain runs down the window" works; "tears of the sky" gets you a crying sky.
- **One action per shot.** Video models give a few seconds; two actions become one blurred morph.
- **Say what is there, not what isn't.** "An empty street", not "a street with no people".
- **No quality words.** "8k", "masterpiece", "cinematic", "hyperrealistic", "award-winning", "stunning", "epic". They
  make every result look the same.
- **Camera in plain words, last.** Lens, height and move as one clause after the subject and light ("50mm, eye
  level, slow push-in"). When the tool has its own camera, motion or aspect settings, use those as well.
- **Repeat continuity details word for word** in every shot of a sequence (see slop.md, "A continuity list").
- **12 to 120 words.** Shorter leaves the frame to defaults; longer and the model drops details at random.

## Choosing the camera

| You want | Say |
| --- | --- |
| Intimate, a face, a hand | 50 to 85mm, f/1.4 to f/2.8, static or a slow push-in |
| A place, a person small in it | 24 to 35mm, f/5.6 to f/11, static, a crane up or a pull-back reveal |
| Tension | static, then a cut; or a slow push-in; hard light from a lamp in the frame |
| Memory, warmth | Super 8 or 16mm film grain, faded print colors |
| Plain truth | documentary handheld, flat daylight |
| Black and white | black and white; then light matters more, so name the source |

Use at most one camera move per shot unless the two belong together (a follow with a focus pull). Keep motion gentle
for people; strong motion makes faces and hands unstable.

## Models

| Model | Good at | Watch for |
| --- | --- | --- |
| LTX-2.5 distilled | Up to 10 s, with sound generated alongside; fast | Hands in fast motion; keep the action simple |
| LTX-2 distilled | Camera-move LoRAs | Same as above |
| Wan 2.2 5B | Apache-2.0 license, steady motion, up to 5 s, no sound | Short; plan sequences of 3 to 5 s shots |

Hosted tools (Veo, Kling, Runway and others) change often; check the user's tool for its longest clip and whether it
makes sound. Wan has no sound: add sound in the edit (hildegard-video-edit).

## Drafts and finals

Draft at the tool's fast or low setting, two takes. Review both. When one is right, render it again at full quality
with the **same seed**, and review again: finals can differ in detail.

## Start frames

A start frame (the tool's image-to-video input) anchors a shot to an image: a photo your user gave you, a still from a previous shot (for
continuity), or a frame you prepared. The shot begins exactly there, so put the composition right in the image first.
Only use photos of people who agreed to it.
