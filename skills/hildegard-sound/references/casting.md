# Cast the line before rendering the scene

Ask who is speaking to whom and what changes mid-sentence. Direct the action in the voice.
For a frightened teammate, try “Get Maya's attention quietly. Listen for an answer. Admit the
last thought under your breath.” Compare that against a flatter reading before adding music.
For a documentary, let a discovery sound small. Try moving the stress from “only” to “above”.
Listen for a change in pitch, the length of the vowel and the pause before the reveal.

Keep the user's original, requested voice, reference, dialect, pacing and controls. An explicit
voice, an approved recording or an input the challenger cannot honor takes priority. Only run an audition on request.
Compare with the existing take. Include Kokoro only as a requested draft or an existing
baseline the user chose. Try a directed local model and a stock alternative when compatible. Keep the same words, intended performance and listening conditions. Log the
actual model revision, speaker, directions it accepted, seed, speed and any pronunciation edits.
Change one thing per retake. The Supertonic helper takes a style and seed. Never insert a direction into
the spoken text or claim the model followed a control it lacks.

## Stock voices without a service

For every example below, start in a private, unsynced project folder on a trusted local disk
outside all checkouts, plugins and skill folders. Keep model data, scripts, takes, notes and results
there. Use ordinary files and directories without links. Set CAST to the absolute path of the
installed sound skill's `scripts/casting.py`. Stay in the project folder. The public CDN distributes model files.
It never needs the script. Check the [Supertonic 3 model card and license](https://huggingface.co/Supertone/supertonic-3)
and rights for the release. List the pinned URLs and SHA-256 hashes.
When downloads are permitted, save the six files under `weights/onnx/` and chosen style files
under `weights/voice_styles/`, preserving names. Verify the checksums. No setup or downloads
run during synthesis. Use an existing Python 3.11+ environment with NumPy and ONNX Runtime.

```sh
python3 -B "$CAST" sources
python3 -B "$CAST" render weights F5 line.txt 432 take.wav
```

Use a reviewed English line of up to 160 ASCII characters with final punctuation. Spell out numbers,
check names and review contractions. Styles F1 through F5 and M1 through M5 are available.
The last number sets the seed. Keep the native 44.1 kHz master. For other languages, phonemes or
directed delivery use a compatible engine, then bring its authorized WAV to the listening test.

## Give a stock speaker a scene

A stock speaker can take direction if the engine supports it. With a verified local copy of
`mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit` in MLX Audio, try this three-line
sound check. Use the same private, offline setup and rights checks as for VoiceDesign below.
Record the installed revision and file hashes. Skip this example if the model is missing.
The stock speaker supplies the voice. No reference recording is needed.

| Spoken line | Speaker and seed | Acting note |
| --- | --- | --- |
| “Can you see the rings?” | Aiden, 57 | Ask the friend leaning into the telescope. Warm, close, curious. Keep your voice down so they can concentrate. |
| “The next tour starts at dome three.” | Serena, 57 | Address the whole observatory in a level, clear voice. Put the useful stress on three. |
| “Wait, we're in two.” | Aiden, 27 | Turn back to the same friend. Let the realization land on two without raising your voice. |

For each line, set `mx.random.seed(seed)` and call the loaded model's
`generate_custom_voice(text=line, speaker=speaker, language="English", instruct=note, temperature=0.75, top_p=0.92, max_tokens=260)`.
Keep the acting note out of the dialogue. These are starting settings. Compare each line blind
against its own baseline with the same speaker and brief. Change just the note or just the seed.

Play the question, announcement and reaction together.
Check that the returning speaker sounds like the same person at the same distance. Have a listener
repeat both dome numbers in order. Keep the dry takes. On a separate mix copy, try the
announcement 6% faster with a short PA echo if the scene needs it. Replay the encoded scene
on a phone. If the echo blurs “three” or masks the next entrance, shorten it or take it out.
Praise for the scene belongs to the scene until a listener picks a specific performance.

## Listen without seeing the engine

Use 2 to 12 distinct mono PCM16 or packed PCM24 WAVs, 16 to 96 kHz, each 0.4 to 30 seconds. Keep originals.
In `brief.txt` put the approved spoken line and on the next line the intended delivery.
For example, “The sea leaves a mark. But you can only read it from above.” and “Quiet discovery.
Land on above.” Keep each on one line. For each take, independently check the source record and
listen through. Write the same two fields to its own record, such as `take.wav.txt` and
`original.wav.txt`. Never bulk copy a brief to force agreement. Reject a lost word or a different
direction. The tool checks the records. It cannot hear a mismatch or prove who made a recording.

```sh
python3 -B "$CAST" compare blind brief.txt original.wav take.wav
```

FFmpeg makes 24 kHz listening copies. The tool applies constant gain, randomizes labels and checks
the measured spread is at most 0.2 LU with peaks at or below -1.5 dBTP. Discard an interrupted set without its key. Share only the lettered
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

## Direct a performance locally

When timing and intent matter more than throughput, audition a directed take too. On Apple silicon
with MLX Audio 0.6.10 already available, use the [Qwen3 VoiceDesign conversion](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-4bit)
at revision `5c390979e4b93af5f2932f90742ca99c7dd04687`. Verify the model card, rights and
file digests. Stage the JSON, TXT and safetensors files under `design/`, including the speech tokenizer,
before taking the workspace offline. Use a trusted, local, unsynced project folder. Keep networking
disabled for private work. Skip this route if the runtime or local files are missing.

Write one short approved line in `line.txt` and acting notes in `direction.txt`. Try this for a
suspense scene. “An American woman in her early thirties, low-mid pitch, close mic. A hushed
private warning to a friend. An actual moment of listening after Wait. An anxious little catch on
Maya, the question hushed, the final thought almost whispered, no theatrics.” For a reveal,
try “An adult American man, deep and resonant, warm documentary voice, natural grain, conversational
with a subtle hint of awe rather than an announcer. A measured first thought and brief reflective
pause. Stress only then let above settle, read pronounced reed.” These directions fit different
scenes. Keep the brief fixed when comparing models on one scene.

Run this Python example in that folder. It uses no reference speaker. For another take, change the
seed and output name. Test the next line too. A seed cannot guarantee the same actor across shots.

```python
import os
from pathlib import Path
import wave

os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
import mlx.core as mx
import numpy as np
from mlx_audio.tts.utils import load_model

folder = Path("design").absolute()
if any(p.is_symlink() for p in [folder, Path("line.txt"), Path("direction.txt"), Path("directed.wav")]):
    raise ValueError("use local paths without links")
if not folder.is_dir() or any(p.is_symlink() for p in folder.rglob("*")):
    raise ValueError("use a complete local model without links")
line, notes = [Path(name + ".txt").read_text(encoding="utf-8").removesuffix("\n")
               for name in ("line", "direction")]
out = Path("directed.wav")
if not folder.is_dir() or out.exists() or not line.strip() or not notes.strip() or "\n" in line:
    raise ValueError("check the local model, line, direction and fresh output")
model = load_model(str(folder))
mx.random.seed(182)
parts = list(model.generate_voice_design(text=line, language="English", instruct=notes,
                                         temperature=.82, max_tokens=155))
if not parts or any(t.sample_rate != 24000 for t in parts):
    raise ValueError("expected 24 kHz speech")
samples = np.concatenate([np.asarray(t.audio, dtype=np.float32).reshape(-1) for t in parts])
if not 9600 <= samples.size < 240000 or not .001 < np.abs(samples).max() < .99998:
    raise ValueError("check for silence, clipping or a truncated line")
with out.open("xb") as handle, wave.open(handle, "wb") as wav:
    wav.setparams((1, 2, 24000, 0, "NONE", ""))
    wav.writeframes(np.rint(samples * 32767).astype("<i2").tobytes())
```

Check the last syllable and the pauses. If it speaks the direction, loses a word or invents a sound,
reject the take. Keep notes out of the captions. A compelling voice for a single line may still fail
a conversation. With an approved character voice, use an engine that preserves that identity.
