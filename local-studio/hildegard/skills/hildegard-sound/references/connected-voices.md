# Direct speech with an existing connection

Use only on request. A connected account, a voice ID or an available balance gives no permission
to transmit or spend. Keep private and offline work local. Follow the host's credential and spending
rules. If either rules out a request, stop at preview. Never paste a key into chat, a file or a flag.

Start with one approved line containing the hardest name and a change of intent. Keep the exact
spoken copy separate from subtitles. Choose a voice the user may use for this release.
No reference upload or cloning here. Keep any requested performance, pronunciation dictionary,
timing or reference controls on a compatible route if this helper cannot carry them.

## Preview from the sound folder

Use a clean Node 22.18 or later process without tracing or NODE_OPTIONS, a trusted local folder and a fresh WAV name. Replace the ID with the
authorized account voice. Each preview reads the UTF-8 file locally without accessing credentials.

```sh
node <folder>/scripts/connected_voice.mjs --provider elevenlabs --model eleven_v4 --voice VOICE_ID --file line.txt --out one.wav
node <folder>/scripts/connected_voice.mjs --provider fish --model s3-pro --voice VOICE_ID --file line.txt --out two.wav
```

- [ElevenLabs](https://elevenlabs.io/docs/api-reference/text-to-speech/convert) uses an injected
  `ELEVENLABS_API_KEY`. Try `eleven_v4`, `eleven_v4_turbo` or `eleven_v3` for expressive reads.
  This helper offers speed only with `eleven_multilingual_v2` and `eleven_flash_v2_5`.
- [Fish Audio](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech) uses an
  injected `FISH_API_KEY`. Supported IDs here are `s1`, `s2-pro`, `s2.1-pro`, `s2.1-pro-free`,
  `s3-pro` and `s3-pro-free`. Check availability first. Fish can substitute its default for an
  unrecognized model. If exact model identity or zero cost is mandatory, require account controls
  that guarantee it or stay local. A free tier name alone cannot guarantee either.

Optional `--speed 0.93` accepts 0.7 through 1.2 on supported models. Omit to leave the provider
default. Review every word, tag and setting, up to 2,000 characters. Get explicit approval for the
chosen provider to receive and potentially retain this text and to use credits at the applicable rate.
Only then repeat that exact command with `--approve DIGEST --allow-credits`, using its preview digest.
The digest detects changes. It cannot grant permission or cap a bill.

The script requests one mono PCM16 WAV at 24 kHz. It rejects redirects, malformed or unfinished WAVs,
silence, full scale and replies over 16 MiB. Use a local filesystem that supports hard links. Leave
the adjacent `.request` folder in place, even on failure. A timeout or bad file can still cost credits.
Check account history before considering another attempt. A new path needs a new preview and explicit
approval for another possible charge. Never automatically retry or fall back to a second provider.

Listen against the original at matched loudness, first dry and then in the cut. Check breaths,
word endings, names, stress and whether the emotion turns on the right word. Keep the original
if the candidate loses any required detail. If both fail, request another direction or a human read.
