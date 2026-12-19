# Direct the ear and the cut

Checked 2026-12-19. Keep editable originals, a source timecode map and separate dialogue, room, action and music tracks. Change one variable per comparison. These are proposed production tests.

## Voice direction

Use Jocqueline Protho's casting advice and Martine Powers' conversational approach. Name the listener, what they already know and what the speaker wants them to understand. Mark the one word that changes the meaning. A routine instruction may need a dry, unhurried read. For a warning, try shortening the pause before the consequence. Keep direction outside the spoken text.

Only audition when requested. Preserve exact words, locale, pronunciations, approved voice, source audio, model settings and timing. Require written consent to clone. Listen across three adjacent lines for identical pitch resets, misplaced emphasis, clipped breaths and unnatural endings. Have a listener transcribe names and numbers from the mix without seeing the script. Reject any mismatch.

## Foley

Ronnie van der Veer records direct sound and room response separately. Mark first contact, weight transfer and release against picture. Match surface, footwear, load, gait and apparent distance. Perform several passes to picture. Try one close layer with a separate room return. Compare with production ambience at the cut. A wide shot should still sound as distant as it looks.

Play once without picture and identify material and weight. Restore picture and check alignment at speed, then frame by frame. Mute each layer. Remove anything that adds a second impact, masks speech or makes consecutive steps sound copied.

## Editing

Write down what the viewer must notice or feel at each cut. Try holding on the listener's reaction across the line, as suggested by the Frame.io interview with the editor of Arcadian. Compare a hard cut with incoming audio before picture or outgoing audio after it. For excerpts retain the original question, qualifiers and causal order. Reject an edit if the source and clip imply different answers. Check the decoded export for lost syllables, duplicate frames and abrupt room changes.

## Blind replacement gate

Match playback loudness on identical excerpts without clipping. Hide identities, rotate order, repeat reversed and insert a disguised duplicate. Borrow the hidden-reference principle from ITU-R BS.1116. This informal comparison cannot establish standards compliance.

Per line or cue record timestamps, intelligibility, realism, fit and preference in isolation and in the final mix. A loss on any requirement vetoes replacement. If order changes the winner, the duplicate sounds different or nobody listened, retain the original and report uncertainty. Production needs explicit listener approval.

For offline measurement see pyloudnorm's meter (MIT, revision b8d67bfd3ce5deef872f688fcfa491a0ca69fddd). Its length check rejects clips shorter than the default 400 ms block. Compare short hits within equal scene windows. A meter cannot judge a performance.

## Respond to a listening note or a visual pin

Keep the source, edited export and three separate JSON files. Run in a separate project folder with Python 3.11+ and FFprobe. Keep all media and records there. Replace SOUND with the absolute installed sound skill folder. In Local Studio this is `<folder>`. Never write inside the skill. Work locally on trusted WAV, MP4, PNG or JPEG files. Record each SHA-256 from the file itself. Keep the original notes digest with the reviewer before editing.

```json
{"sha256":"ORIGINAL_DIGEST","items":{"A3":{"at":{"ms":810},"issue":"Double impact","request":"Keep only the latch"}}}
```

For stills replace the time with `"box":[x,y,width,height]` in source pixels from the top left. Video needs both time and box. Measure time from the first frame of the video stream. For audio notes export the audio track as a WAV and use its own timeline. A removal may point to the exact end. On a contact sheet identify the cell and map its original time to the actual source. Keep the original ID even if the new cut changes its place.

```json
{"notes":"NOTES_DIGEST","sha256":"EDIT_DIGEST","editor":"editor","items":{"A3":{"at":{"ms":610},"response":"Muted the duplicate layer","status":"changed"}}}
```

Use `open` for an unresolved note. For a removed passage anchor the new join with `{"ms":610,"removed":true}`. Preserve every ID. If a new issue appears, pin an expanded set with the old issues intact and obtain a fresh review.

```sh
python3 -B "SOUND/scripts/revision.py" old.wav new.wav notes.json edit.json --pinned NOTES_DIGEST
```

Exit 1 requests a separate review. The reviewer plays both files, inspects the corresponding points and nearby transitions and records the returned reply digest with one verdict per ID.

```json
{"reply":"REPLY_DIGEST","reviewer":"listener","items":{"A3":{"pass":true,"regression":false,"observation":"One click at closure, speech remains clear"}}}
```

Repeat the command with `--review verdict.json`. Exit 2 holds malformed, stale, disputed or incomplete work. Exit 0 records the declared review. Names are self-reported. This checks correspondence, never identity, human consent, listening quality or permission to release.

## Keep a clean performance intact

For clean mono or stereo 16-bit PCM speech that only needs a level change, use `python3 -B "SOUND/scripts/level_take.py" in.wav out.wav --gain-db -3` with NumPy and FFmpeg. Choose gain from the mix. This skips gates, compression, added noise and timing changes. It rejects unsafe peaks instead of limiting. Use repair only for a named defect. Compare the first consonant, quietest word and final breath at equal playback level. Keep the original if the repair changes the performance.
