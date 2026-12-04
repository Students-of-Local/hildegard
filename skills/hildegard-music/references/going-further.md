# Going further (for a strong model)

Once the preset path works, a capable model can leave it, and keeps the same checks.

- **Write a score from scratch** with `references/scores.md`: your own sections and progressions, custom drum grids
  (`{"grid": {"kick": "x...x...", "snare": "....x..."}}`), melodies from degrees or from note lists
  (`"notes": [[0, 1, "E4"], [1, 0.5, "G4", 0.8]]`), a second melody track as a countermelody, per-section `gain_db`,
  `swing`, humanize amounts, `octave`, `attack` and `release` per track, per-track `lowcut` and `highcut`, and ducking
  under the kick (`duck` in dB). Voice-leading for four parts is automatic when a track's role is `chorale`.
- **Build a new sound effect** with `references/recipes.md`: layers of a transient, a body and a tail; pitch sweeps;
  filter cutoff curves; `events` for repeated or scattered hits; a `sample` layer from the user's own file.
- **Stems and mixes.** Mute tracks (`"mute": true`) and render each role separately for a video editor; `--seed`
  gives alternate takes. Render at `--bits 24` for a master and join pieces with FFmpeg.
- **Targets.** Change `master.loudness` for a platform (podcast -16, broadcast -23); `limit_db` bounds how hard the
  limiter may work (it tells you when a mix cannot reach its target).
- **Write a soundscape from scratch** with `references/soundscapes.md`: any mix of the ten layer types, `automation`
  curves for slow changes (rain that builds over 20 minutes), `stages` with different carriers, `--chunk` for memory,
  `--bits 24` for a master, `.mp3` for a small file.
- **Layer sound and picture.** Time effects to the cut (**hildegard-sound**, **hildegard-video-edit**); duck the bed
  under speech with `duck` on the pad or with FFmpeg sidechain.
- **Judge it as music**: does the bar count give a real phrase shape (4 or 8 bars), does the melody land on chord
  tones on the strong beats (`--check` warns when it does not), is one instrument owning each register. Replace
  whatever fails; the templates are starting points, not finished art.
- **Reference check.** The audio check snippet in the **hildegard** skill's `sound-design.md` draws a
  spectrogram and measures a file; the scripts' `--json` output carries the same numbers.
