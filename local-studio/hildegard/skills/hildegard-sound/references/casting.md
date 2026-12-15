# Cast the line before rendering the scene

Ask who is speaking to whom and what changes mid-sentence. Direct the action in the voice.
For a frightened teammate, try “Get Maya's attention quietly. Listen for an answer. Admit the
last thought under your breath.” Compare that against a flatter reading before adding music.
For a documentary, let a discovery sound small. Try moving the stress from “only” to “above”.
Listen for a change in pitch, the length of the vowel and the pause before the reveal.

Keep the user's original, requested voice, reference, dialect, pacing and controls. An explicit
voice, an approved recording or an input the challenger cannot honor takes priority. For an open
casting call include a good Kokoro reading and, where available, a directed local model and a
stock alternative. Keep the same words, intended performance and listening conditions. Log the
actual model revision, speaker, directions it accepted, seed, speed and any pronunciation edits.
Change one thing per retake. Stock voices have no acting prompt. Never insert a direction into
the spoken text or claim the model followed a control it lacks.

## Stock voices without a service

Use a private, unsynced folder on a trusted local disk. The public CDN distributes model files.
It never needs the script. Check the [Supertonic 3 model card and license](https://huggingface.co/Supertone/supertonic-3)
and rights for the release. From the sound folder, list the pinned URLs and SHA-256 hashes.
When downloads are permitted, save the six files under `weights/onnx/` and chosen style files
under `weights/voice_styles/`, preserving names. Verify the checksums. No setup or downloads
run during synthesis. Use an existing Python 3.11+ environment with NumPy and ONNX Runtime.

```sh
python3 -B <folder>/scripts/casting.py sources
python3 -B <folder>/scripts/casting.py render weights F5 line.txt 432 take.wav
```

Use a reviewed English line of up to 160 ASCII characters with final punctuation. Spell out numbers,
check names and review contractions. Styles F1 through F5 and M1 through M5 are available.
The last number sets the seed. Keep the native 44.1 kHz master. For other languages, phonemes or
directed delivery use a compatible engine, then bring its authorized WAV to the listening test.

## Listen without seeing the engine

Use 2 to 12 distinct mono PCM16 WAVs, 16 to 96 kHz, each 0.4 to 30 seconds. Keep originals.
In `brief.txt` put the approved spoken line and on the next line the intended delivery.
For example, “The sea leaves a mark. But you can only read it from above.” and “Quiet discovery.
Land on above.” Keep each on one line. For each take, independently check the source record and
listen through. Write the same two fields to its own record, such as `take.wav.txt` and
`original.wav.txt`. Never bulk copy a brief to force agreement. Reject a lost word or a different
direction. The tool checks the records. It cannot hear a mismatch or prove who made a recording.

```sh
python3 -B <folder>/scripts/casting.py compare blind brief.txt original.wav take.wav
```

FFmpeg makes 24 kHz listening copies. The tool applies constant gain, randomizes labels and checks
the measured spread is at most 0.2 LU with peaks at or below -1.5 dBTP. Share only the lettered
WAVs. Keep `private/key.json` closed until votes are recorded. Input numbers start at one. The
voice field holds the SHA-256 of the source file. Keep the private folder off shared drives.

1. Play the line once without captions. Have a listener write what they heard and who they think
   the speaker is addressing. On the second pass, check names, consonants, breaths, stress and
   clause endings. “Can read” must sound like “reed”. Transcripts can hide “red”.
2. Compare the complete scene on headphones and a phone, dry and in the final mix. Listen for
   clicks, cut breaths, metallic vowels, repeated pitch patterns, a changing accent, a new speaker
   across edits or tension that disappears under music. Recheck the first and last five seconds.
3. Record a preference, tie or neither for each required line. A listener must prefer the new
   performance and every requirement must survive. A single regression vetoes that replacement.
   On a tie keep the original if it clears the brief. If neither works, redirect or record a person.
   Without a listener, deliver candidates marked unreviewed. Never infer realism from loudness or ASR.
