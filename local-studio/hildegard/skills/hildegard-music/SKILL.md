---
name: hildegard-music
description: Use when making instrumental music, a jingle, a bed under a voice, sound effects, ambience, binaural beats or long nature soundscapes from recipes, rendered and loudness checked.
---

# Music and sound effects from recipes

## In Local Studio

The person's request is at the top of this message and after `</skill>`.

First pick the closest recipe: `python3 -B <folder>/scripts/sfx.py --list` for a sound effect, `music.py --list` for music, `soundscape.py --list` for a long bed. Copy it into your working folder (`cp <folder>/templates/lofi.json mine.json`) and change the copy, never the file in `<folder>`. Run every script from your working folder.

`<folder>` is the folder on the "References are relative to" line above. Run its scripts as `python3 -B <folder>/scripts/<name>.py`, and a script of yours that imports from `<folder>/scripts` as `python3 -B yours.py`: `-B` keeps Python from writing into the plugin's folder, which Local Studio hashes: a changed plugin must be allowed again.

Read **hildegard-craft** first. This skill makes instrumental music, sound effects and long soundscapes with code you
can run anywhere: `scripts/sfx.py` renders a sound effect from a JSON recipe, `scripts/music.py` renders a piece from a
JSON score, `scripts/soundscape.py` renders 10 to 60 minute beds that never loop (binaural beats, isochronic tones,
waves, rain, wind, creek, crickets, fire, noise) and `scripts/sheet.py` draws a picture of any audio. Each one checks
its own work, so a small model that fills in the recipe carefully gets a file that is in key, in time, unclipped and at
the right loudness.

**What this is not.** It is synthesized: subtractive, FM, additive and plucked-string models, played by a sequencer.
Expect synthesized instruments, not a recorded band; it has no singing voice and no speech. Say so every time you
deliver. For a real song with a voice, or spoken words, see "Words, voices and real songs" below.

Needs Python 3.10 or newer and numpy (`python3 -m pip install "numpy>=1.24"`). ffmpeg is only needed to write `.mp3`
or `.ogg`. No GPU, no network, no account. Run the scripts from your working folder with their full path, `python3 -B <folder>/scripts/<name>.py`.
**HG** in a command is the folder that holds the Hildegard skills (this skill's folder sits in it).

**You cannot hear, so look.** Every script takes `--sheet out.png` and draws a contact sheet: the waveform, a
spectrogram on a log frequency axis, the short-term loudness against its target, and the energy in nine octave bands,
with the sections of a piece marked. Open the PNG before you deliver and read it with "What the sheet shows" below.
`python3 -B <folder>/scripts/sheet.py any.wav out.png` does the same for any file.

For a saved effect, run `python3 -B <folder>/scripts/sfx.py notification_chime --verify chime.wav --json`.
Use the original preset or recipe, seed and bit depth. A mismatch names the first altered frame or format error.
This checks PCM samples on the same setup. Listen separately for whether the effect fits the scene.

## Quick path

For a score tied to frames use **hildegard-motion** cue stems. Repeat a short motif, change its last interval on the reveal and drop the percussion under speech. For game loops audition three wraps and a mid-bar state change.
Loop on a bar line and cut at zero crossings. At 96 BPM a bar of four beats lasts 2.5 s.

If you read nothing else, do these steps.

**No shell or tools here** (a chat, or tools turned off)? Then you are writing a plan: give the user the commands
in order, with their file names, and the checks to run after. Never write tool-call markup or claim a result you
did not get.

1. **Pick the closest preset or template** from "Which one" below; `python3 -B <folder>/scripts/sfx.py --list`,
   `python3 -B <folder>/scripts/music.py --list` and `python3 -B <folder>/scripts/soundscape.py --list` print each with a note. Never write a
   recipe from nothing. Words or a singer in the brief: stop and use "Words, voices and real songs".
2. **Copy it** to your working folder (`cp <folder>/presets/coin.json mycoin.json`).
3. **Change only what the brief asks.** Each file has a `note` and a `vary` field that name the safe knobs. Mood words
   map to knobs through the mood table, and only through it. Defaults: music -14 LUFS, true peak -1 dBTP; length,
   key and tempo as the template has them.
4. **Check**: `python3 -B <folder>/scripts/music.py mine.json --check` (or `sfx.py`). Fix the first ERROR and run it again. Read
   the warnings; fix any your change caused. Each message and its fix: `references/check-messages.md`.
5. **Render**: `python3 -B <folder>/scripts/music.py mine.json out.wav --check --sheet out.png` (add `--bits 24` for a master). It
   writes the file only when there is no error. `.mp3` and `.ogg` work when ffmpeg is installed.
6. **Look and measure.** Open `out.png` and read it with the table below. The last line printed is the measurement.
7. **Deliver**: the file path, what it is (synthesized, not a recording), its length, measured loudness and true
   peak, key and tempo, and what you changed from the preset; offer an `.mp3` for a small file and say which part is a
   guess. You cannot hear it; the user listens and decides.

Shortcuts that need no copy: `python3 -B <folder>/scripts/sfx.py --preset coin out.wav`, `python3 -B <folder>/scripts/music.py --template lofi out.wav`.
Music accepts `--key "D major"`, `--tempo 90`, `--length 30` and `--seed 4` to change the key (everything is written
in scale degrees and roman numerals, so it transposes), the tempo, the exact length in seconds, and the random seed.
The same recipe and seed always give the same file.

## Which one

| The brief | Start from |
|---|---|
| a UI click, toggle, pop, notification, alert, error, success | `ui_click`, `ui_toggle`, `bubble_pop`, `notification_chime`, `alarm_beeps`, `error_buzz`, `success_jingle` |
| a game sound: coin, laser, sparkle | `coin`, `laser`, `magic_sparkle` |
| a transition: pass-by, rise, hit, scene change, map glide, data tick, battle clash, chapter gong | `whoosh`, `riser`, `impact_hit`, `swell`, `thunder`, `map_slide`, `data_tick`, `battle_clash`, `chapter_gong` |
| footsteps, a knock, typing, a camera, a page, a heartbeat | `footsteps_wood`, `door_knock`, `typewriter`, `camera_shutter`, `page_turn`, `heartbeat` |
| ambience: rain, wind, fire | `rain_bed`, `wind`, `fire_crackle` |
| a quiet bed under a spoken announcement, a church or school video | `church_announcement` |
| a corporate, product or explainer bed | `corporate_upbeat` |
| a chill, study, cozy, cafe bed | `lofi` |
| trailer, reveal, drama, a slow build | `cinematic_swell` |
| meditation, sleep, spa, a calm scene | `ambient_pad` |
| country, folk, a cheerful rustic tune | `country_shuffle` |
| a hymn, a worship or memorial piece in four parts | `hymn_chorale` |
| a 15 second radio or ad bed | `radio_jingle_15s` |
| a lullaby, a music box, a family video | `waltz_music_box` |
| science, AI, or tech explainer bed (Kurzgesagt, Rational Animations, CGP Grey feel) | `explainer_pulse` |
| math or physics derivation bed (3Blue1Brown, Physics and Animation feel) | `math_contemplation` |
| moody investigative documentary bed (fern, Chuppl feel) | `investigative_noir` |
| animated historical battle map score (Kings and Generals, HistoryMarche, Epic History TV feel) | `war_room_march` |
| archival photo and primary-source documentary score (Ken Burns feel) | `archival_pastoral` |

| a long calming bed: ocean, rain, wind, a creek, crickets, a fire, brown or pink noise | `ocean_beach`, `rain_roof_light`, `rain_roof_heavy`, `rain_leaves`, `rain_storm_build`, `wind_gentle`, `wind_strong`, `creek`, `crickets_night`, `campfire`, `brown_noise`, `pink_noise`, `white_noise` in `soundscapes/` |
| binaural beats (headphones) or isochronic tones (speakers) | `binaural_delta_3hz`, `binaural_theta_6hz`, `binaural_alpha_10hz`, `binaural_beta_14hz`, `binaural_wind_down`, `isochronic_10hz`, `isochronic_wind_down` |
| a mix of beds | `beach_rain_alpha`, `forest_night`, `rainy_fireside` |

Other lengths: change `--length`. A bed longer than the template: set `length_s` and repeat a section by raising its
`bars` (a progression cycles to fill the bars). Bars needed = seconds x tempo / (60 x beats per bar).

## Soundscapes: long, generated, never looping

`python3 -B <folder>/scripts/soundscape.py --list`, then `python3 -B <folder>/scripts/soundscape.py ocean_beach out.wav --minutes 60`. The hour
never loops, the length is exact, loudness lands at -20 to -26 LUFS and true peak under -1 dBTP.
`references/soundscapes.md` has the recipe format, the layer types, the mixing rules and why it never repeats.

- **Pick one preset and set the length.** `--minutes` stretches a journey's stages in proportion.
- **Mix with `gain_db`.** One bed at 0, a detail at about -8, a tone at about -12. At most four layers.
- **Binaural beats need stereo headphones.** Say so in the delivery. On speakers use the isochronic presets.
- **Make no health claim.** Never say a frequency helps sleep, focus, anxiety, pain or mood, or that it treats anything,
  and do not repeat the user's own claims as fact. Say what it is: two tones a set number of hertz apart, one per ear.
- `--check` measures the beat frequency from the finished file for each stage. A value more than 0.1 Hz off the recipe
  is an error.

## Rules for a small model

These exist because small models drift. Follow them literally.

1. **Start from a preset or template. Copy field names, pattern names and instrument names from `references/scores.md`
   and `references/recipes.md`. Never invent one.** An unknown name fails `--check` and the message lists the choices.
2. **Mood words in the brief are the only reason to change a musical choice**, and the mood table says what each one
   changes. A word that is not in the table changes nothing. Do not add a genre, an instrument or a section the brief
   did not ask for.
3. **One change, then `--check`.** Never change five things and then look.
4. **Fix the first ERROR first.** If the same error survives two tries, deliver the unmodified template and say
   what you could not do.
5. **Never claim** a recorded band, a real instrument, a voice, a famous sound or a style "in the manner of" a named
   artist or song. Never name an artist, band or tune in a recipe. The hymn template's tune is original.
6. **Never say how it sounds** ("warm, lush, beautiful"). Report the numbers and what the recipe does ("a nylon guitar
   pattern over a soft pad, 76 BPM, G major").
7. **Keep the loudness target** (music -14 LUFS, true peak -1 dBTP; effects as the preset says) unless the user names a
   platform that needs another, and then say which.
8. **No health claims, ever** (see Soundscapes). **No lyrics, no singing, no speech from these scripts.** Words go
   through "Words, voices and real songs", with the consent rules in **hildegard-sound**.
9. **Pieces stay short** (under three minutes). For more, render sections and join them with FFmpeg
   (**hildegard-video-edit**).

## Mood table

Find each mood word in the brief and set the row's values. When two rows conflict, the first word in the brief wins.
Everything not listed stays as the template has it.

| Mood words | Template | Tempo | Key and mode | Drums | Other changes |
|---|---|---|---|---|---|
| warm, gentle, reverent, hopeful, quiet, calm voice-over bed | `church_announcement` | 66 to 80 | major: G, D or F | none or soft shaker | no melody track while someone speaks |
| upbeat, energetic, bright, corporate, modern, confident | `corporate_upbeat` | 112 to 128 | major: C or G | `corporate` or `four_floor` | keep the bell hook; mute it under speech |
| relaxed, chill, cozy, study, cafe, mellow | `lofi` | 70 to 84 | major: F or C | `lofi`, swing 0.5 | keep the 7th chords |
| epic, dramatic, tense, powerful, cinematic, trailer | `cinematic_swell` | 50 to 72 | minor: D, A or E | `epic` toms | longer `rise` for more build |
| dreamy, peaceful, meditative, sleepy, floating, spa | `ambient_pad` | 54 to 70 | lydian or major | none | fewer melody notes |
| rustic, folksy, country, cheerful, farm, barn | `country_shuffle` | 96 to 120 | major: G, D or A | `country_shuffle`, swing 0.8 to 1 | keep the violin tune |
| sacred, solemn, hymn, worship, memorial, reverent choir | `hymn_chorale` | 60 to 84 | major: D, F, G or Bb | none | keep four parts; change the tune only on chord tones |
| playful, whimsical, childlike, lullaby, sweet | `waltz_music_box` | 80 to 112 | major: F or C | `waltz_soft` or none | keep the 3/4 time |
| sad, wistful, tender, longing | `cinematic_swell` | 56 to 70 | minor: A or D | none | `rise` and `fade` only, no `peak` drums |
| suspense, mystery, eerie, uneasy | `ambient_pad` | 50 to 62 | minor or phrygian | none | `--key "E phrygian"`, a quiet bell |
| fast, driving, sporty, racing | `corporate_upbeat` | 124 to 132 | major | `four_floor` | `pulse` or `eighths` bass |
| retro, game, 8-bit | sfx presets | | | | `coin`, `laser`, `success_jingle` |

If the brief names none of these words, use the "Which one" table and change nothing else. If it needs a mood the
table lacks, say so and pick the nearest row.

## Words, voices and real songs

For a real song, a singer, spoken words or a recorded sound, do not fake it here. Pick a route and say which.

- **A song for Suno.** When the **hildegard** skill's `song-suno.md` is with you, follow it: it owns lyrics, hooks,
  hymns and the Exclude box. Without it, deliver exactly two copyable blocks and nothing before them: **Style** (genre,
  tempo, named instruments, vocal type, mood; under 200 characters; no artist names) and **Lyrics** (`[Verse]`,
  `[Chorus]`, `[Bridge]`, `[Outro]` tags; 150 to 300 words; concrete things from the brief, such as a key machine or a
  bell on the door, not abstractions; a chorus that repeats; lines of similar length; no stage directions in
  parentheses, which Suno sings). Never mention a file you did not open. Fill this brief first, from the request and
  the mood table (not from your taste):
  - **Use and length**: "45 s bed under a talk" or "3 min worship song".
  - **Form**: sections and bar counts ("8 bars intro, verse, chorus, 4 bar outro").
  - **Tempo and key**: "76 BPM, G major", inside the mood table's ranges.
  - **Instruments**: named from the instrument list in `references/scores.md` where possible ("nylon guitar, felt
    piano, upright bass, brushes"), with exclusions ("no synth pads") in the negatives.
  - **Vocal**: "instrumental" or "female, close, plain" (voice traits, never a real singer's name).
  - **Where it sits**: under dialogue (no lead melody where words are) or in front.
- **A sketch to go with it.** Render the nearest template at that tempo and key as a demo of the form and chords.
- **An open model on the user's own GPU.** ACE-Step 1.5 (MIT, commercial use allowed, vocals, native in ComfyUI) is the
  pick (files and license terms: `references/models.md`). The user downloads it and accepts its license, never you.
- **Spoken words over the music** (an announcement, a jingle tag): free narration with
  `node "$HG/hildegard-sound/scripts/voice.mjs" --file tag.txt --out tag.wav` (Kokoro, Apache-2.0, no key), then mix
  it over this skill's bed with **hildegard-sound** (`HG/hildegard-sound/scripts/duck_mix.py`). Premium voices that the listener's own account
  pays for: the page at `HG/hildegard-sound/references/puter-voice.html`.
- **A recorded sound effect** (a real door, real rain, a real crowd): CC0 recordings through
  `node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "rain on a tin roof" --seconds 8 --out rain.wav`.
  Engines and licenses: `HG/hildegard-sound/references/free-voice-and-sfx.md`.

## Going further

A capable model can leave the preset path once it works, and keeps the same checks: scores from scratch, new effects
from layers, stems, other loudness targets, custom soundscapes with automation, and judging the result as music.
`references/going-further.md` has each one.

## What the sheet shows

Read the PNG from top to bottom.

| Panel | A good result | A problem and its fix |
|---|---|---|
| Waveform (top) | the body fills a steady band, with a clean fade at the end and the section lines where the sections change | a flat-topped block means clipping or over-limiting: lower `gain_db`; a huge spike means one hit dominates: lower it |
| Spectrogram | the bass and kick at the bottom, chords and melody as horizontal lines, drums as vertical lines, a gentle fade toward the top | a solid bright band under 60 Hz is rumble: lower the bass or kick `level_db`; harsh bright columns above 8 kHz are hats or noise: lower them or set `highcut` |
| Short-term loudness | close to the dashed target and steady; sections differ by a few LU on purpose | a long dip is a thin section; a rising line is a build. Fix unplanned jumps with `gain_db` per section |
| Octave bands | a gentle slope: the 125 to 500 Hz bars highest, then falling toward 16 kHz | the 60 Hz bar near the top is too much bass; a high 8 kHz bar is too bright |

A sheet shows what is in the file. It does not show whether the music is good: the user's ears decide that.

## Neon notes

For Gemini 4 Neon and other models that write long or skip constraints:

- Copy names from the tables and references; never invent a preset, field, pattern or instrument.
- One change, then `--check`. Show the checker's last line, not a status report.
- Report the measured numbers as printed. No adjectives about how it sounds, no health claims.
- For a Suno request, deliver the two boxes first and nothing before them.
