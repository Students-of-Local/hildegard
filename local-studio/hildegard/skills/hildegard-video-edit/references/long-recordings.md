# A short film from long recordings

From a screen recording, a talk, several cameras or an interview. Sections named here (grade, captions, sound) are in
this skill's SKILL.md.

Ask for the one sentence a viewer should leave with: it picks the hook and which minutes survive. Say what was assumed and go on. Save each
program below under its name in your working folder, never in the skill's own folder, and run it there. Give recordings names without spaces, commas or `+`; make any other kind of photo (HEIC) a PNG.

Write one line per span in `spans.txt` (`file in out [filter]`, seconds) and render with this. It snaps every cut to a whole frame, keeps the
sound PCM, and checks the last source tick, sound coverage and the length of the result. Use constant-rate sources and filters that keep
the span's duration. When pictures share a timestamp, the last one holds until the next timestamp or the cut. Render changes of speed
or length separately, then list the new file with its own times.

```bash
#!/usr/bin/env bash
# bash spans.sh: join spans of one or more recordings. spans.txt: file in out [filter], one per line, seconds. With a sync.txt from sync.py, in and out are on the main clock. SOUND=0: picture only.
set -euo pipefail
OUT=${OUT:-assembly.mkv}; FPS=${FPS:-30}; FIT=${FIT:-scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:-1:-1}
R=$(awk "BEGIN{printf \"%.9f\", $FPS}"); P=$(mktemp -d parts.XXXX); n=0; want=0; bad=0
while read -r f a b vf || [ -n "$f" ]; do
  [ -n "$f" ] || continue; n=$((n+1)); p=$(printf "$P/%03d.mkv" $n); l=(); row=
  case "$f" in *.[pP][nN][gG]|*.[jJ][pP][gG]|*.[jJ][pP][eE][gG]|*.[wW][eE][bB][pP]) l=(-loop 1 -framerate "$FPS"); row="x 0 0"; vf="scale=out_color_matrix=bt709:out_range=tv,format=yuv444p${vf:+,$vf}";; esac    # a photo or a card, in HD video's color
  if [ -z "$row" ] && [ -f sync.txt ]; then row=$(awk -v f="$f" '$1==f{r=$0} END{print r}' sync.txt)
    if [ -z "$row" ]; then echo "FIX span $n: $f has no line in sync.txt"; bad=1; fi
    if awk -v a="$a" -v b="$b" '{exit !(NF>4 && (a<$4-.1 || b>$5+.1))}' <<< "$row"; then echo "FIX span $n: $f only matched the main sound from $(cut -d' ' -f4,5 <<< "$row") s; check the sync there by eye, then widen the last two numbers of its line"; bad=1; fi; fi
  read -r s d o c < <(awk -v a="$a" -v b="$b" -v r="$R" '{x=int(a*r+.5); y=int(b*r+.5); printf "%.6f %.6f %.6f %d\n", (x/r-$2)/(1+$3/1000000), (y-x)/r, (y-x)/r-.01, y-x}' <<< "${row:-x 0 0}")   # whole frames of the main clock
  if [ ${#l[@]} -gt 0 ]; then s=0; fi
  want=$((want+c)); q=(-map 0:V:0 -map 0:a:0)
  if [ "${SOUND:-1}" = 0 ] || [ -z "$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$f")" ]; then q=(-f lavfi -i anullsrc=r=48000:cl=stereo -map 0:V:0 -map 1:a)   # a silent file gets silence, and so does every file with SOUND=0
  else got=$(ffmpeg -nostdin -v error -ss "$s" -t "$d" -i "$f" -map 0:a:0 -af aresample=48000:async=1:first_pts=0 -ac 1 -f s16le - | wc -c)
    awk -v g="$got" -v d="$d" 'BEGIN{exit !(g/96000 < d-.1)}' && { echo "FIX span $n: $f has sound for $(awk -v g="$got" 'BEGIN{printf "%.2f", g/96000}') of $d s"; bad=1; }; fi
  # Bound the shot at its own rate. Select, crop or reverse before sampling the output clock.
  # Mark the exclusive end with a copy of the first picture at tick c. The sampler can now hold
  # the final picture even if a filter cleared its duration. The marker itself never appears.
  # Independently require a real source for the last requested tick, before any shot filters.
  ffmpeg -nostdin -v error -y ${l[@]+"${l[@]}"} -ss "$s" -i "$f" "${q[@]}" -vf "fps=source_fps,trim=end=$d,setpts=if(eq(N\,0)*lt(T\,0.06)\,0\,PTS),${vf:+$vf,}$FIT,settb=1/($FPS),split[shot][copy];[copy]trim=end_frame=1,setpts=$c[stop];[shot][stop]interleave,fps=$FPS,trim=end_frame=$c,setsar=1,format=yuv420p" \
    -af "aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,afade=t=in:d=0.01,afade=t=out:st=$o:d=0.01,apad" \
    -t "$d" -c:v libx264 -crf 10 -preset fast -c:a pcm_s16le "$p" \
    -map 0:V:0 -vf "fps=$FPS:start_time=0,trim=start_frame=$((c-1)):end_frame=$c,scale=2:2,format=gray" -frames:v 1 -f rawvideo "$p.last"
  if [ ! -s "$p.last" ]; then echo "FIX frames in span $n: $f ends before the cut"; bad=1; fi
  echo "file '$p'" >> "$P.txt"
done < spans.txt
ffmpeg -nostdin -v error -y -f concat -safe 0 -i "$P.txt" -c copy "$OUT"     # PCM sound: AAC parts leave a gap at every join
v=$(ffprobe -v error -count_packets -select_streams v -show_entries stream=nb_read_packets -of csv=p=0 "$OUT" | tr -d ,)
a=$(ffmpeg -nostdin -v error -i "$OUT" -map 0:a -f s16le -ac 1 -ar 48000 - | wc -c)
awk -v v="$v" -v a="$a" -v r="$R" -v w="$want" -v s="$bad" 'BEGIN{d=v/r-a/96000; if(d<0)d=-d; bad=(s || v!=w || d>1/r); printf "%s frames %d of %d, picture and sound end %.0f ms apart\n", bad?"FIX":"OK", v, w, d*1000; exit bad}'
```

Short of frames means a span past the end of its file, or a screen recording or phone file with a variable frame rate: make that one constant
first, `ffmpeg -i in.mov -vf fps=30 -c:v libx264 -crf 12 -preset fast -c:a copy in_cfr.mkv`, and use it. Show your user the list (start, end, words, why it stays) before rendering: that is the cheap place to change the film. Then, whatever the film:

1. **Cut from the words.** Transcribe with word times (`faster-whisper` with `word_timestamps=True`) to `words.json`
   (`[{"w": "word,", "s": 1.23, "e": 1.60}]`), fix names by ear, cut up to 0.15 s outside the word edges, never
   past the middle of the gap to the next word. A cut that changes what someone meant is out.
2. **Captions come from the finished cut**, not the source, so their times are right: transcribe it again, fix the words, build the SRT with
   this, burn it with SKILL.md section 6.

```python
# python3 cap.py cut_words.json > captions.srt: short lines broken at pauses and punctuation, each at least 1 s on screen
import sys, json
W, L = [x for x in json.load(open(sys.argv[1], encoding="utf-8")) if x["w"].strip()], [[]]
for k, w in enumerate(W):
    L[-1].append(w); nxt = W[k+1]["s"] if k + 1 < len(W) else 1e9
    if len(L[-1]) >= 6 or sum(len(x["w"]) + 1 for x in L[-1]) > 24 or nxt - w["e"] > .5 or (w["w"].strip()[-1] in ".?!,;:" and len(L[-1]) > 2): L.append([])
L = [l for l in L if l]; T = lambda t: (lambda m: "%02d:%02d:%02d,%03d" % (m//3600000, m//60000 % 60, m//1000 % 60, m % 1000))(round(t*1000)); k = 0
while k + 1 < len(L):                                            # fast talk: a line gone in under 1 s joins the next one
    if L[k+1][0]["s"] - L[k][0]["s"] < 1: L[k] += L.pop(k + 1)
    else: k += 1
for n, l in enumerate(L, 1):
    end = max(l[-1]["e"] + .2, l[0]["s"] + 1); end = min(end, L[n][0]["s"]) if n < len(L) else end
    print(n, f"{T(l[0]['s'])} --> {T(end)}", " ".join(w["w"].strip() for w in l), "", sep="\n")
```

### A screen recording to a vertical clip

List 5 to 7 spans, the strongest line first, the result last. Waiting (a build, a search) goes, or is
rendered first at 4x (`setpts=PTS/4`, no sound) as a file of its own and listed as a span like any other.

1. **Choose the crop by letter height.** A 1440p screen squeezed to 1080 wide can't be read on a phone. Per span, crop the part being
   talked about and enlarge it: small letters (an x) need 18 px or more in the delivered frame. Crop width = 1080 x (source x height) / 18 at
   most, so text 11 px tall allows a 660 px window. When the action is wider than that, stack two windows, or re-show the line as text.
   Screen in the top 1080 x 1350, captions on the plain band under it, so they never cover code:
   `FIT="scale=1080:1350:force_original_aspect_ratio=decrease,pad=1080:1350:-1:-1,pad=1080:1920:0:0" bash spans.sh`, then SKILL.md section 6's 9:16 style.
2. **Take the fan out with a sample of the fan.** Find a pause with `silencedetect`, then hand that second to `afftdn`:
   `highpass=f=80,asendcmd=c='2.8 afftdn sn start; 3.8 afftdn sn stop',afftdn=nr=18:nf=-40`. It only knows the noise from then on, so use a
   pause before the first span, or prepend it and trim. On a test recording this took a pause from 20 to 39 dB under the voice; `afftdn=tn=1`
   alone, which guesses, reached 24. Over `nr=20` voices go watery: listen. Then loudness (SKILL.md section 7), never before.

Checks that can fail, run on the delivered file:

```sh
F=clip.mp4; SCREEN=1080:1350:0:0                                                               # the part that shows the screen, not the captions
command -v tesseract >/dev/null || echo "FIX no tesseract: letters and secrets are unchecked"
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate -show_entries format=duration -of default=nw=1 $F
D=$(mktemp -d); ffmpeg -nostdin -v error -y -i $F -vf fps=1 -start_number 0 $D/%03d.png         # one frame a second, named by its second
for p in $D/*.png; do                                                                        # letters: words with no tall letters, median px
  ffmpeg -nostdin -v error -y -i $p -vf crop=$SCREEN $D.crop.png; s=${p##*/}
  tesseract $D.crop.png - --psm 6 tsv 2>/dev/null | awk -F'\t' '$11>60 && $12 ~ /^[acemnorsuvwxz]+$/ {print $10}' | sort -n |
  awk -v s=${s%.png} '{a[NR]=$1} END{m=a[int((NR+1)/2)]; if(!NR) print "LOOK second", s, "no letters read: too small, or none there"; else if(m<18) print "FIX second", s, "letters", m, "px"; else print "OK second", s, m, "px"}'; done
for p in $D/*.png; do s=${p##*/}; tesseract $p - --psm 6 2>/dev/null |                        # secrets: names the second, never prints the text
  grep -Eqi 'sk-|ghp_|AKIA|api.?key|secret|token|passw|PRIVATE KEY|[a-z0-9._]+@[a-z0-9-]+\.[a-z]{2,}|/(home|Users)/[a-z]+' && echo "LOOK second ${s%.png} may show a secret"; done
pause() { ffmpeg -hide_banner -ss $2 -t $3 -i $1 -af astats -f null - 2>&1 | awk '/Overall/{o=1} o&&/RMS level dB/{print $NF; exit}'; }
echo "pause $(pause $F 12.4 0.6) dB, voice $(pause $F 13.2 1.5) dB"                           # 30 dB or more apart; use your own times
```

Then four by eye and ear: a sheet with a frame at 0.5 s, 3 s, every splice and the end (the hook reads with the sound off, no crop cuts a line
of code); re-transcribe and compare with the captions (two words in a hundred off, and no name wrong); each burned caption against its
line; once through on headphones. OCR misses small or blurred text, so the secrets pass finds leaks and never proves there are none: look
at every span that shows a terminal, a `.env`, mail or a notification, and cut or cover it.

### Several cameras, not synced

1. Pick the one with the best sound as the main clock and use its sound all the way through, so a camera change is never heard. Find the
   others on it with `python3 sync.py --write main.mov cam2.mp4 cam3.mp4`; it fails on a track that does not match or jumps (a paused camera), and shows drift (phones drift 20 to 100 ppm,
   30 to 150 ms over 25 minutes):

```python
# python3 sync.py main.mp4 cam2.mp4 cam3.mp4: where each file starts on the main file's clock, and its drift. With --write first: saves it in sync.txt. Needs ffmpeg and numpy.
import subprocess, sys, numpy as np
R = 8000
def load(p): return np.frombuffer(subprocess.run(["ffmpeg","-nostdin","-v","error","-i",p,"-map","0:a:0","-af",f"aresample={R}:async=1:first_pts=0","-ac","1","-f","f32le","-"], stdout=subprocess.PIPE, check=True).stdout, np.float32)
def lag(a, b):                                    # GCC-PHAT: lag of b in a, and the peak over the best rival
    n = 1 << int(np.ceil(np.log2(len(a) + len(b)))); X = np.fft.rfft(a, n) * np.conj(np.fft.rfft(b, n))
    c = np.fft.irfft(X / (np.abs(X) + 1e-9), n); k = int(c.argmax()); top = c[k]; c[max(0, k - R//10):k + R//10] = 0
    return (k if k < len(a) else k - n) / R, top / c.max()
F = [a for a in sys.argv[1:] if a != "--write"]; main, bad, found = load(F[0]), 0, [f"{F[0]} 0 0\n"]
for p in F[1:]:
    try: x = load(p)
    except subprocess.CalledProcessError: x = np.zeros(0)
    if len(x) < 10 * R: print("FIX", p, "has no sound, or under 10 s of it: sync it by eye"); bad = 1; continue
    got = []; win = min(40, len(x)/R/3)
    for t in np.linspace(0, len(x)/R - win, 9):
        o, q = lag(main, x[int(t*R):int((t + win)*R)])
        if q > 1.6: got.append((t, o - t))
    if len(got) < 4: print("FIX", p, "matched in", len(got), "of 9 places: sync it by a clap or a word"); bad = 1; continue
    t, s = np.array(got).T; keep = abs(s - np.median(s)) < .5
    if not keep.all(): print("FIX", p, "jumps (a pause, or a part that repeats); split it where its start changes:", *(f"at {a:.0f} s starts {b:+.2f};" for a, b in got)); bad = 1; continue
    m, b = np.polyfit(t + win/2, s, 1) if np.ptp(t) > 120 else (0, s.mean())      # too short to tell drift: none
    err = abs(s - (m*(t + win/2) + b)).max()*1000
    ok = err < 20 and abs(m) < 3e-4; bad |= not ok; half = lambda u: (lambda o, q: q > 1.6 and abs(o - u - b - m*u) < .5)(*lag(main, x[int(u*R):int((u + win/2)*R)]))
    lo, hi = (b + (1 + m)*(u + (0 if g else v)) for u, g, v in ((t[0], half(t[0]), win/2), (t[-1] + win, half(t[-1] + win/2), -win/2)))      # only what matched, on the main clock
    found += [f"{p} {b:.4f} {m*1e6:.1f} {lo:.1f} {hi:.1f}\n"] if ok else []
    print("OK " if ok else "FIX", p, f"starts {b:+.3f} s on the main clock, drift {m*1e6:+.0f} ppm ({m*1.5e6:+.0f} ms over 25 min), worst error {err:.0f} ms, {len(got)} of 9 places,", f"good from {lo:.0f} to {hi:.0f} s" if ok else "drift over 300 ppm or a wandering clock: make a constant-rate copy (ffmpeg -i in -vf fps=30 ...) and sync that")
if "--write" in sys.argv: open("sync.txt", "w").writelines(found)
sys.exit(bad)
```

2. Every time in `spans.txt` is on the main clock, whichever camera the shot comes from: `spans.sh` reads `sync.txt` and finds the same moment in
   that file. On constant-rate footage each boundary rounds to the nearest frame on the main clock. It refuses a file with no line there (`file start ppm [from to]`, where from and to are the stretch of the main clock that matched; a shot outside it is refused): sync a constant-rate copy again,
   write the start of one synced by eye with 0 ppm, and give a card `card.mkv 0 0`. One `spans.txt` per scene and `SOUND=0 bash spans.sh`, then one unbroken piece of the main sound under it, scenes joined on a breath or under music:
   `ffmpeg -nostdin -i assembly.mkv -ss SCENE_IN -t SCENE_LENGTH -i main.mov -map 0:v -map 1:a -c:v copy -c:a pcm_s16le -ar 48000 -ac 2 scene1.mkv`.
3. Convert HDR (SKILL.md section 2) before matching color. A portrait shot: crop to 16:9 when it is 4K and the faces allow it, else whole over a blurred copy.
   Grade the others to the main camera by a white shirt or wall they share.
4. People come to see one person. List everyone with a time in and out, give each about the same seconds and the same moment (the name, the
   water, the face coming up, the hug), and the same size of name card. Names come from your user, spelled by them. Children or anyone
   who asked not to be filmed: ask before the edit.
5. Music only under the opening, the turnover and the close; the words, the water and the applause stay. Ask which song they may use.

Check: the sync script, without `--write`, on each scene against the main file (`OK`, and the start you meant); the picture of every other camera against the
sound at one hard moment (a splash, a clap); a frame either side of every camera change; a table of person, seconds, name card, and fail if anyone is missing or has under half the median.

### An interview, without putting words in someone's mouth

1. Spans stay in tape order, start and end on whole sentences, and keep the not, the if and the maybe. No cut inside a sentence to make it
   tidier, no answer under another question. Where time jumps, show it: a photo, or a card with the question (a PNG or JPEG is a span like any other).
2. Look at both channels (`astats`): one lav is often on the left only. `pan=mono|c0=c0` before anything else. `highpass=f=80`, then a gentle
   `afftdn` from a sampled pause if there is hiss.
3. **A clock tick stays.** Measured on a tick 26 dB down: `afftdn` took 4 dB, `adeclick` 1 to 2, a gate 14 but only in pauses, where its coming
   and going is worse than the clock. Join in pauses, and slide the in-point inside its pause so the next tick comes on the beat. No
   looped room tone under it: that doubles the ticks. If your user wants it gone, say what it costs.
4. `FPS=24 bash spans.sh` (its FIT is 1920x1080), loudness -16, no music under the voice.

Checks: this must print no `FIX`, and each `LOOK` is heard with the minute around it; run it again on the delivered film's transcript. It reads
words, not tone: an answer that only sounds like it fits is yours to hear. The
beat: `ffmpeg -ss JOIN-3 -t 6 -i film.wav -lavfi "highpass=f=2000,highpass=f=2000,showwavespic=s=1200x160:scale=sqrt" -frames:v 1 join.png`
shows ticks evenly spaced or not. Last, someone in the family who knows the story watches it before anyone else does.

```python
# python3 meaning.py words.json spans.txt TAPE[,TAPE2] [cut_words.json]: what the cut does to what was said. TAPE: the interview's file in spans.txt, or its cameras on one clock.
# A photo laid over the voice while it runs on is listed with the cameras (main.mkv,photo.png); a card that stops the voice is not.
# Two interviews in one film, each on its own clock: anna.json+ben.json spans.txt anna.mkv,anna2.mkv+ben.mkv
import sys, json, re, difflib, unicodedata; sys.stdout.reconfigure(encoding="utf-8")
Q = str.maketrans("\u2018\u2019\u201c\u201d", "''\"\"")
def read(p):
    out = []
    for w in json.load(open(p, encoding="utf-8")):
        s = w["w"].strip().translate(Q)
        if any(c.isalnum() for c in s): out.append({**w, "w": s})
        elif s and out: out[-1]["w"] += " " + s                   # a quote mark or a full stop on its own
    return out
WW = [read(p) for p in sys.argv[1].split("+")]; tapes = [g.split(",") for g in sys.argv[3].split("+")]; bad, kept, S, last, skipped = 0, [], [], None, set()
if len(WW) != len(tapes): sys.exit("FIX one words file for each tape, joined with +")
for l in open(sys.argv[2], encoding="utf-8"):                    # a camera change on an unbroken voice is no cut: join spans that meet
    f, a, b = (l.split() + [0, 0])[:3] if l.strip() else ("", 0, 0); g = next((k for k, t in enumerate(tapes) if f in t), None); a, b = (0, 0) if g is None else (float(a), float(b))
    if f and g is None: skipped.add(f)
    elif f and last == g and abs(a - S[-1][2]) < .05: S[-1][2] = b
    elif f: S.append([g, a, b])
    if f: last = g
if skipped: print("not read, no words of the tape:", *sorted(skipped))
C = r"[\s\"')\]}\u00ab\u00bb\u2039\u203a\u300c\u300d\u300e\u300f\uff09]*$"      # closing marks, never a comma: "5 p.m.," ends nothing
END = re.compile(r"[.?!\u2026\u061f\u06d4\u0964\u0965\u3002\uff01\uff1f]" + C); ASK = re.compile(r"[?\u061f\uff1f]" + C)
HEDGE = re.compile(r"n't\b|\b(not|cannot|no|never|nothing|nobody|none|neither|nor|without|hardly|if|unless|maybe|perhaps|might|may|could|think|guess|probably|sometimes|only|almost|suppose|joking|kidding)\b", re.I)
BACK = re.compile(r"^(but|unless|if|only|except|although|though|actually|well|no|not|maybe)\b|\b(jok|kidding|think|guess|suppose|maybe|perhaps|probably|unless|anyway|actually|not true|wrong)", re.I)
for W in WW:
    if sum(w["w"].lower().strip(".,?!") in "the and to of a i it in was that you we".split() for w in W) < .1*len(W): print("LOOK not English? the not, if and maybe checks read English only: read every span yourself")
for g, t in enumerate(tapes):
    if not any(s[0] == g for s in S): print("FIX no span of", ",".join(t), "in", sys.argv[2]); bad = 1
ends, outs, asked, before = {}, {}, {}, None                      # per tape: where its last span ended, and whether on a question. before: the tape of the span before, if that asked one
for n, (g, a, b) in enumerate(S, 1):
    W = WW[g]; txt = lambda i, j: " ".join(w["w"] for w in W[max(0, i):max(0, j)]); end = ends.get(g)
    I = [k for k, w in enumerate(W) if w["s"] > a - .05 and w["e"] < b + .05]; fix, look = [], []
    if not I: print("FIX span", n, "holds no whole word"); bad = 1; continue
    i, j = I[0], I[-1] + 1; kept += W[i:j]; e = next((k + 1 for k in range(j, len(W)) if END.search(W[k]["w"])), len(W))
    if any(w["s"] < t - .02 and w["e"] > t + .02 for w in W for t in (a, b)): fix.append("cuts through a word")
    if i and not END.search(W[i-1]["w"]): fix.append("starts inside a sentence")
    if not END.search(W[j-1]["w"]): fix.append("ends inside a sentence")
    if a < outs.get(g, a): fix.append("is earlier on the tape than the span before it")
    if asked.get(g) and i != end: fix.append("answers a question that was not its own: this tape's span before ends on one")
    if before not in (None, g): look.append("follows a question that was put to someone else")
    if BACK.search(txt(j, e)): look.append("the next sentence may take it back or limit it: " + txt(j, e))
    if i and i != end:                                           # every join: what was said just before it on the tape, two sentences back
        k = [k for k in range(i - 1) if END.search(W[k]["w"])][-2:]; look.append("cut just before it: " + txt(k[0] + 1 if len(k) == 2 else 0, i))
    if re.match(r"(and|but|so|because|he|she|it|they|that|this|yes|no|yeah)\b", W[i]["w"], re.I): look.append("leans on what came before (who? which question?)")
    ends[g], outs[g], asked[g] = j, b, bool(ASK.search(W[j-1]["w"])); before = g if asked[g] else None; bad |= bool(fix); print(f"\nspan {n}: [{txt(i-12, i)}] {txt(i, j)} [{txt(j, j+12)}]", *["\n  FIX " + f for f in fix], *["\n  LOOK " + l for l in look], sep="")
if len(sys.argv) > 4:                                           # the delivered film, transcribed again, against the words you chose. Vowel signs and accents stay
    bare = lambda w: "".join(c for c in unicodedata.normalize("NFC", w.lower()) if c == "'" or unicodedata.category(c)[0] in "LMN").strip("'")
    norm = lambda L: [bare(w["w"]) for w in L if bare(w["w"])]; A, B = norm(kept), norm(read(sys.argv[4]))
    d = [(A[p:q], B[r:s]) for t, p, q, r, s in difflib.SequenceMatcher(None, A, B, autojunk=False).get_opcodes() if t != "equal"]
    n = sum(max(len(p), len(q)) for p, q in d); hot = [x for x in d if HEDGE.search(" ".join(x[0] + x[1]))]
    bad |= n > .03*len(A) or bool(hot); print("\nFIX" if n > .03*len(A) or hot else "\nOK", f"{n} of {len(A)} words differ", *d[:20], *(["a not, if or maybe changed"] if hot else []))
sys.exit(bool(bad))
```
