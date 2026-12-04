# What `--check` tells you

| Message | Meaning and fix |
|---|---|
| `unknown field (did you mean x?)` | a misspelled or invented field; use the suggestion or delete it |
| `is out of range a to b` | a value outside what the renderer accepts; use a value in range |
| `the lengths add up to N beats but a bar is M` | a melody bar is too long or short; fix the numbers after the colons |
| `melody note(s) ... are outside G major` | a warning: a note not in the key; fine only if chosen |
| `first-beat notes that are not in the chord` | a warning: a held note on beat 1 that clashes; use a chord tone |
| `clipping` | the mix goes past full scale; leave `master.normalize` on and lower `gain_db` |
| `loudness ... from the target` | peaks stop the limiter; thin the loudest layer or track, or lower the target |
| `true peak ... above the limit` | a limiter failure on a very peaky mix; lower the loudest layer |
| `the result is silent` | gains or envelopes remove all sound, or a track has no entry for the section names |
| `DC offset` | a layer sits off zero; remove a low-frequency layer or add a high-pass |
