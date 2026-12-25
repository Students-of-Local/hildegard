# Cast, build and check the final sound

Use the requested tool and protected inputs. Save the dry takes. Silence, supplied speech and restoration need no new voice. Check permission for the performance, script, distribution and any upload separately. No default paid service, account, clone or online fallback.

## Make a shortlist

- In ChatGPT, when permitted, use included **Sound** first. For effects use `generate_audio` with the physical action, perspective, duration and tail. Render isolated elements. For a new speaking part, list VoiceCaster stock voices in Sound, check the selected profile and rights, then use `extend_audio` with that voice ID, exact transcript and performance direction. Confirm before creating or saving a voice. Keep the audio, continuation state and take notes private.
- Else default to free local voices. For private or offline work, stay local throughout. Verify the engine actually runs offline. Confirm the voice, language, license and pronunciation controls on that installation. Avoid automatic model fetches. A local URL alone cannot prove isolation.
- For expressive stock speech with direction, try [Qwen3-TTS 1.7B CustomVoice](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice). Compare the same line with a lighter [Pocket TTS stock model](https://huggingface.co/kyutai/pocket-tts-without-voice-cloning) on CPU. Check [each preset separately](https://huggingface.co/kyutai/tts-voices), including attribution and commercial restrictions. [Piper](https://github.com/OHF-Voice/piper1-gpl) has voice-specific model cards. Reserve Kokoro for requested drafts or a specified baseline.
- When an asset is missing and downloads are allowed, use the publisher's [pinned repository revision](https://huggingface.co/docs/huggingface_hub/en/guides/cli) or official CDN. Verify the files against publisher hashes and keep license, revision and provenance. Cache first. Disconnect for inference. No script, name list or recording belongs in an asset request. Online synthesis needs separate permission. A free preview establishes neither release rights nor master quality.
- Paid speech, including ElevenLabs, requires an explicit request and authorization. Do not silently change engine or accept a weaker take when a service fails.

## Listen for the turn

Mark the thought that changes, the word carrying it and where the listener needs space. Direct two contrasting performances in context. A whispered aside might need less projection and a hesitant restart. A demonstration might need one sharply stressed verb and room for the result. Keep approved words verbatim. Cut at breaths or room tone. Compare a complete thought against any stitched version.

Blind the labels and match loudness before comparing with the original. Check every line, including the quietest phrase and the last sentence. Record the time, defect and preferred take. Reject lost words, fatigue, flattened stress, accent changes, fabricated breaths and cut-off consonants. Redo the complete phrase with its neighbors. Keep the stronger original. If no take qualifies, omit optional speech and preserve meaning through picture or captions. Say what changed. Required speech stays pending until a take passes.

## Build the sound of an action

Start with what actually moved. For a latch, try an isolated spring under load, the instant of release, a wooden stop and a short room response. Compare a single close recording against the layers. Remove any layer that obscures the cause. For distance, compare a quieter, darker direct sound with more of the same room. For a change of viewpoint, test a close transient against a continuous far bed. Vary real repeated contacts with force, material and perspective.

Keep stems and timecodes. Solo each event, mute it in the mix, then play past the cut at normal speed. If removing the layer changes nothing, find the mask or cut the layer. Compare the intended transient to the decoded picture timestamp. Make room around the attack before adding gain. Leave the decay intact. Crossfade mismatched ambience on handles and compare in mono for phase loss. Bypass processing at equal levels to catch pumping or softened consonants.

## Inspect the delivery

Decode the actual encoded master to a new WAV with `ffmpeg -n -f mov -protocol_whitelist file -enable_drefs 0 -use_absolute_path 0 -i film.mp4 -map 0:a:0 -c:a pcm_f32le decoded.wav` for the intended first track. Work in an empty local folder with a regular MP4 file. If decoding fails, stop. Never measure a stale output or retry with automatic format detection. Confirm stream offsets and channel layout. Measure with `python3 -B <folder>/scripts/measure.py decoded.wav` and the delivery targets. Inspect peaks, joins and final decay. A local time-aligned transcript can flag missing, repeated and substituted words against the approved script. Check flags by ear, including proper names. Verify intelligibility under effects at low volume in mono, then listen in stereo on the target device.

Without hearing, report only measurements and timed questions for a listener. Without tools, mark the work untested. A successful render, transcript match, waveform or loudness reading cannot certify performance.
