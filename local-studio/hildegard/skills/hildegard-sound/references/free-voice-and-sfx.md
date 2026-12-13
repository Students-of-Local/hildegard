# Free voice and sound effects

Two scripts in this skill's `scripts/` folder make speech and sound effects at no cost, and one browser page
reaches premium voices through the listener's own account. `<folder>` below is this skill's folder; run the
commands from your working folder, where the audio files go. Each script prints a JSON summary with the license;
copy its `license` and `attribution` into the credits.

| Exit code | Meaning | What to do |
| --- | --- | --- |
| 0 | Done | Use `out` |
| 2 | Bad arguments | Read `error`, fix the command |
| 3 | Engine unavailable (not installed, Space asleep, no key) | Run again with the `next` engine from the summary |
| 4 | Remote failure (quota, Space error) | Wait and retry once, or use `next` |

## Pick an engine

| Need | Engine | Quality | License | Commercial use | Command |
| --- | --- | --- | --- | --- | --- |
| Best free voice automatically (recommended) | `auto` | SOTA ladder: local neural -> Chatterbox -> Edge Multilingual Neural (never degrades to robotic TTS) | Per selected engine | Per selected engine | `node <folder>/scripts/voice.mjs --engine auto --file script.txt --out vo.wav` |
| Self-hosted local SOTA TTS server on GPU or Apple Silicon (Chatterbox, Qwen3-TTS, Orpheus 3B, F5-TTS, Dia 1.6B) | `local` | Natural studio prosody (free, offline) | Server's model license | Per model | `node <folder>/scripts/voice.mjs --engine local --url http://127.0.0.1:8880/v1/audio/speech --file script.txt --out vo.wav` |
| Expressive free read, or your own voice | `chatterbox` | High naturalness, emotive prosody | MIT, watermarked | Yes | `node <folder>/scripts/voice.mjs --engine chatterbox --text "..." --out vo.wav` |
| Free natural CDN multilingual voices (no local GPU) | `edge` | High naturalness (`en-US-AndrewMultilingualNeural`, `Brian`, `Ava`, `Emma`) | edge-tts LGPL-3.0; Microsoft online service terms unclear | Drafts / personal | `node <folder>/scripts/voice.mjs --engine edge --voice en-US-AndrewMultilingualNeural --text "..." --out vo.wav` |
| Close clone of a consenting voice | `f5` | Very good clone | CC-BY-NC-4.0 | **No** | `node <folder>/scripts/voice.mjs --engine f5 --ref me.wav --ref-text "..." --consent "my own voice" --text "..." --out vo.wav` |
| Offline CPU-only draft fallback (explicit opt-in only) | `kokoro` | Flat CPU baseline (avoid for hero videos) | Apache-2.0 | Yes | `node <folder>/scripts/voice.mjs --engine kokoro --file script.txt --out vo.wav` |
| Narration with no local install (CPU fallback) | `space-kokoro` | Same model as kokoro | Apache-2.0 | Yes | `node <folder>/scripts/voice.mjs --engine space-kokoro --text "..." --out vo.wav` |
| ElevenLabs, OpenAI, Gemini, xAI voices | Puter page | Premium | Provider terms; the listener's account pays | Per provider | Open `references/puter-voice.html` |
| Sound effect from a prompt | `tangoflux` (default) | Good, up to 30 s | Non-commercial research only | **No** | `node <folder>/scripts/sfx.mjs --prompt "door creaks open slowly" --seconds 3 --out door.wav` |
| Foley that follows a video | `mmaudio` | Good, synced to picture | CC-BY-NC-4.0 | **No** | `node <folder>/scripts/sfx.mjs --engine mmaudio --video clip.mp4 --prompt "footsteps on gravel" --seconds 8 --out foley.wav` |
| Real recorded sound, safe for anything | `freesound` | Real recordings (MP3 preview quality) | CC0 | Yes | `FREESOUND_API_KEY=... node <folder>/scripts/sfx.mjs --engine freesound --prompt "rain on a tin roof" --seconds 6 --out rain.wav` |

For a commercial project, use `kokoro`, `space-kokoro` or `chatterbox` for voice and `freesound` for effects.
TangoFlux, MMAudio and F5-TTS output is for personal, school and research work.

## Quick path for a small model

1. Write the script to `script.txt`, one paragraph per beat. Spell out numbers and abbreviations the way they are said.
2. Run `node <folder>/scripts/voice.mjs --file script.txt --out vo.wav`. It uses `af_heart` at speed 1. The first run
   installs kokoro-js into `~/.cache/hildegard-voice` and downloads the model (about 90 MB, one time).
3. If it exits 3, run the same command with `--engine space-kokoro`. If that exits 3 or 4, use `--engine chatterbox`.
4. Make each effect with `node <folder>/scripts/sfx.mjs --prompt "<what you hear, in plain words>" --seconds 3 --out fx1.wav`.
   If the project is commercial, add `--engine freesound` (it needs `FREESOUND_API_KEY` in the environment).
5. Mix with the command in [Mix voice, effects and music](#mix-voice-effects-and-music), set loudness with the
   two-pass command below, then check with `python3 -B <folder>/scripts/measure.py mix.wav --lufs -14` before you deliver.

## voice.mjs

```text
node <folder>/scripts/voice.mjs (--text "..." | --file script.txt) --out out.wav
  [--engine kokoro|local|space-kokoro|chatterbox|f5|edge] [--voice af_heart] [--speed 1]
  [--url http://127.0.0.1:8880/v1/audio/speech] [--model kokoro]
  [--ref ref.wav --ref-text "..." --consent "I own this voice"]
node <folder>/scripts/voice.mjs --list-voices [--engine kokoro]
```

- `--engine local` talks only to a loopback OpenAI-compatible `/v1/audio/speech` server (`127.0.0.1`, `localhost`, or `[::1]`) and rejects redirects and embedded URL credentials. Set `HILDEGARD_LOCAL_TTS_URL` and `HILDEGARD_LOCAL_TTS_MODEL` to avoid repeating `--url` and `--model`.

- Long text is split at sentence ends (then commas, then spaces), generated chunk by chunk and joined with 0.12 s of
  silence into one 16-bit mono WAV. Chunk size: kokoro 300 characters, chatterbox 280, the others 400.
- `--speed` (0.5 to 2) works with kokoro, space-kokoro and edge.
- Needs Node 22 or newer and npm. Set `HILDEGARD_VOICE_CACHE` to move the cache folder.
- Remote engines use free Hugging Face Spaces through `@gradio/client` 2.9.0, anonymously. ZeroGPU Spaces
  (chatterbox, f5, TangoFlux, MMAudio, and the second space-kokoro Space) give anonymous callers a few runs, then
  answer "You have exceeded your ZeroGPU runs limit" (exit 4). The quota refills over time. Until then, use kokoro
  (local) or space-kokoro (its first Space runs on CPU and has no GPU quota).

Spaces and endpoints, read with `view_api()` on 2026-12-03:

| Engine | Space | Endpoint | Inputs |
| --- | --- | --- | --- |
| space-kokoro | `Pendrokar/Kokoro-TTS` (CPU, no GPU quota) | `/predict` | text, voice, speed |
| space-kokoro, fallback | `hysts-mcp/Kokoro-TTS` (ZeroGPU) | `/generate` | text, voice, speed |
| chatterbox | `ResembleAI/chatterbox` | `/generate_tts_audio` | text_input (300 chars max), audio_prompt_path_input, exaggeration_input, temperature_input, seed_num_input, cfgw_input, vad_trim_input |
| f5 | `mrfakename/E2-F5-TTS` | `/predict` | ref_audio, ref_text, gen_text, remove_silence |
| tangoflux | `declare-lab/TangoFlux` | `/predict` | prompt, steps, guidance, duration |
| mmaudio | `hkchengrex/MMAudio` | `/video_to_audio` (returns an mp4) | video, prompt, negative_prompt, seed, num_steps, cfg_strength, duration |

The official `hexgrad/Kokoro-TTS` Space turns its API off on purpose, which is why space-kokoro uses duplicates.

### Kokoro voices

Grades are the model card's (A best). Start with `af_heart`; for a male narrator, `am_michael` or `am_fenrir`;
for British English, `bf_emma` or `bm_george`.

| Voice | Accent, gender | Grade |
| --- | --- | --- |
| `af_heart` | US female | A |
| `af_bella` | US female | A- |
| `af_nicole` | US female, whispery | B- |
| `af_aoede`, `af_kore`, `af_sarah` | US female | C+ |
| `af_alloy`, `af_nova` | US female | C |
| `af_sky` | US female | C- |
| `af_jessica`, `af_river` | US female | D |
| `am_fenrir`, `am_michael`, `am_puck` | US male | C+ |
| `am_echo`, `am_eric`, `am_liam`, `am_onyx` | US male | D |
| `am_santa` | US male | D- |
| `am_adam` | US male | F+ |
| `bf_emma` | UK female | B- |
| `bf_isabella` | UK female | C |
| `bf_alice`, `bf_lily` | UK female | D |
| `bm_fable`, `bm_george` | UK male | C |
| `bm_lewis` | UK male | D+ |
| `bm_daniel` | UK male | D |

## sfx.mjs

```text
node <folder>/scripts/sfx.mjs --prompt "..." --out out.wav [--seconds 4]
  [--engine tangoflux|mmaudio|freesound] [--video in.mp4] [--negative "music"]
```

- Describe the sound, not the scene: "heavy wooden door creaks open slowly, small room" beats "a haunted house".
- `mmaudio` needs `--video`; `--out` may be `.wav` (the audio alone) or `.mp4` (the clip with its new soundtrack).
- `freesound` searches CC0 sounds only, up to twice `--seconds` long, takes the best match's high-quality MP3
  preview and trims it. Get a free key at https://freesound.org/apiv2/apply. Without `FREESOUND_API_KEY` it exits 3.
- ffmpeg must be on PATH.

## Premium voices through Puter

Puter.js runs ElevenLabs, OpenAI, Gemini, xAI, Speechify and AWS Polly voices from a web page with no API key.
It is user-pays: whoever clicks Speak signs in to their own Puter account, and that account pays (a free monthly
allowance, then Puter's prices). It costs the page's author nothing, and it is not free for the listener past the
allowance. It runs in a browser; there is no command line path.

`references/puter-voice.html` is the full page: text box, provider, model and voice pickers, a voice list loader,
play, download, and a free test-mode sample. The smallest working page:

```html
<!doctype html>
<html>
<body>
  <script src="https://js.puter.com/v2/"></script>
  <textarea id="t">Hello from Hildegard.</textarea>
  <button id="go">Speak</button>
  <script>
    document.getElementById('go').addEventListener('click', async () => {
      const audio = await puter.ai.txt2speech(document.getElementById('t').value, {
        provider: 'elevenlabs',          // or 'openai', 'gemini', 'xai', 'speechify', 'aws-polly'
        model: 'eleven_multilingual_v2', // openai: 'gpt-4o-mini-tts'; gemini: 'gemini-3.8-flash-tts'
        voice: '21m00Tcm4TlvDq8ikWAM',   // openai: 'alloy'; gemini: 'Kore'
      });
      audio.play(); // an HTMLAudioElement; audio.src is the file to download
    });
  </script>
</body>
</html>
```

Limits from docs.puter.com (2026-12-03): 3,000 characters per call; `test_mode: true` returns a sample clip without
spending credits; `puter.ai.txt2speech.listVoices({ provider })` lists voice IDs.

## Consent and labels

- Clone only your own voice, or a voice whose owner gave written consent for this use. Keep the consent with the
  project. `voice.mjs` refuses `--ref` without `--consent "<whose voice and how they consented>"`.
- Never clone a public figure, a client's voice without a signed release, or a voice from a found recording.
- Say a voice is AI-generated where the work is published: the description, the credits, or a spoken line.
- Chatterbox adds an inaudible Perth watermark. Leave it in.
- Credit licensed sounds with the `attribution` text sfx.mjs prints, even when CC0 does not require it.

## Loudness

| Delivery | Integrated | True peak |
| --- | --- | --- |
| Podcast, stereo | -16 LUFS | -1.5 dBTP |
| Web and social video | -14 LUFS | -1 dBTP |
| Broadcast (EBU R128) | -23 LUFS | -1 dBTP |

One pass gets within about 1 LU:

```sh
ffmpeg -i mix.wav -af loudnorm=I=-16:TP=-1.5:LRA=11 -ar 48000 mix-16.wav
```

Two passes hit the target (measured -13.9 LUFS for a -14 target):

```sh
IN=mix.wav OUT=mix-web.wav I=-14 TP=-1.5 LRA=11
M=$(ffmpeg -hide_banner -i "$IN" -af loudnorm=I=$I:TP=$TP:LRA=$LRA:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
v() { printf '%s' "$M" | python3 -c "import json,sys; print(json.load(sys.stdin)['$1'])"; }
ffmpeg -hide_banner -y -i "$IN" -af "loudnorm=I=$I:TP=$TP:LRA=$LRA:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -ar 48000 "$OUT"
```

Check the result: `ffmpeg -i mix-web.wav -af ebur128=peak=true -f null - 2>&1 | tail -12`.

## Mix voice, effects and music

Voice at full level, the music bed 8 dB down and ducked under the voice by a sidechain compressor, one effect at
1.5 s, 6 dB down. The voice is padded by 2 s so the music rings out after the last word; the mix lasts as long as
the padded voice.

```sh
ffmpeg -i voice.wav -i sfx.wav -i music.wav -filter_complex "\
[0:a]aformat=sample_rates=48000:channel_layouts=stereo,apad=pad_dur=2,asplit=2[vo][key];\
[2:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=-8dB[bed];\
[bed][key]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=500[ducked];\
[1:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay=1500:all=1,volume=-6dB[fx];\
[vo][ducked][fx]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.89[mix]" \
-map "[mix]" -c:a pcm_s16le mix.wav
```

- More effects: add `-i fx2.wav`, a `[3:a]...adelay=<ms>:all=1,volume=<dB>[fx2]` line, and raise `inputs`.
- Ducking too strong (music vanishes): raise `threshold` to 0.05 or lower `ratio` to 4. Too weak: lower
  `threshold` to 0.01.
- Then run the two-pass loudness command on `mix.wav`.
- `<folder>/scripts/duck_mix.py` does the same ducking from Python when the cue list is long.

## Other free options, not wrapped here

- Piper (OHF-Voice/piper1-gpl on GitHub, GPL-3.0): fast CPU voices in many languages.
- Stable Audio Open Small (`stabilityai/stable-audio-open-small`, gated, Stability AI Community License): effects
  and loops on a local GPU.
