# Choose a voice by ear

Keep a take from the original route only if authorized for this material. Never run auto for private or offline work. Preserve the speaker, prompt, language, reference
audio and transcript, style, seed, speed and timing when supplied. A shortlist is optional.
A reference-driven performance stays on a compatible engine with consent. Never approximate it
by silently switching to a catalog voice. Keep private material on a verified local engine.

| Need | Try | Verify |
| --- | --- | --- |
| Existing script, named speaker or direction | The original local service and its documented speaker and style controls | Reopen the actual WAV. Confirm every requested control reached the service. |
| Compare stock English voices on a CPU | The offline auditions below, with individually approved phonemes | Match dialect, stress, rhythm and meaning. A larger model can still win. |
| Another free voice without a server | The existing local Kokoro text route, after its runtime and weights are cached | Test with networking off. Keep its text normalization separate from the phoneme route. |
| Hosted inference | Only an explicitly permitted endpoint with checked terms, availability and retention | A free download does not make hosted speech free. Obtain permission before a script leaves the device. |

## Make matched takes

Choose a private, unsynced folder on a local disk outside the checkout. From the sound skill directory,
set up the workspace in the same shell as the render.

```sh
work="$(mktemp -d)" || exit 1
mkdir "$work/weights"
```

Check that the temporary folder meets those requirements before adding files. Use trusted, stable
paths. The helper checks each file and the output parent for links and recognized local storage.
It cannot detect sync clients, remote backing below a local filesystem or concurrent mount changes.
Use `python3 -B <folder>/scripts/audition.py sources` to print the [public model files](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX)
and hashes. This command makes no requests. Download the pinned tokenizer.json, model_quantized.onnx
and chosen voice .bin files separately from those URLs into `$work/weights` below. Keep just the filenames.
The script checks every digest before loading the graph. It takes no credentials and does no downloading.
Use a local Python with NumPy, ONNX Runtime CPU and FFmpeg with loudnorm. The optional model is about
92 MB plus about half a megabyte per voice. Keep it out of the initial page bundle.

Supply one short, reviewed line in Kokoro's phoneme alphabet. This is a model-specific spelling,
not ordinary text. A valid symbol can still be wrong. For example, the capital I in `tˈId`
carries the diphthong in “tide”. Compare the stressed word in context against the approved pronunciation.
For ordinary text, use a verified offline text engine or stop if none is available. Never guess a person's name from the letters alone.

```sh
printf '%s\n' 'ðə sˈiː lˈiːvz ə mˈɑɹk. bʌt juː kæn ˈOnli ɹˈiːd ɪt fɹəm əbˈʌv.' > "$work/line.txt"
python3 -B <folder>/scripts/audition.py render "$work/weights" "$work/line.txt" "$work/takes" --voices af_heart am_michael --speed 0.94
```

The line reads “The sea leaves a mark. But you can only read it from above.”
Check against the spoken reference before delivery. Do not silently strip symbols, split the sentence,
slow it down to fit or trim a breath. For another accent supply a matching transcription.
The output folder must be new. Audition A.wav and B.wav before opening private/key.json.
The private folder holds the original float arrays, raw WAVs, measured levels and speaker key.
Keep it private. The listening copies use constant gain to match levels within 0.4 LU at a common
target of -19 LUFS or lower and at most -1.5 dBTP. These are listening levels, not delivery targets.

Listen in both orders, solo, then over the actual bed and on a small mono speaker. Mark the first
misheard word, stress, missing ending, hiss, breath or distracting join by time. A transcript can flag
a word loss but cannot verify a performance. Keep the unchanged take if a critical word, nuance or
required control gets worse. If nobody listened, leave preference and pronunciation unverified.
Credit the synthetic voice and check model and speaker rights before release.
