#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Inkfield. Render three authorized mobile screenshots into a 12-second launch cut."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import wave

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps

PAPER, INK, RED, GOLD, TEAL = "#f8f5ed", "#102e2d", "#ee5232", "#f9b82f", "#428e80"
SIZE, FPS, RATE = (1080, 1920), 30, 48000
CUTS = (0, 45, 90, 135, 180, 225, 270)


def proof(folder, centers):
    photos = []
    for name, cy in zip(("start", "selected", "confirmed"), centers):
        with Image.open(folder / (name + ".png"), formats=("PNG",)) as shot:
            if shot.size != (390, 844) or not 195 <= cy <= 649:
                raise ValueError(f"{name}: need 390x844 and a crop center in 195..649")
            if shot.convert("RGBA").getchannel("A").getextrema() != (255, 255):
                raise ValueError(f"{name}: use an opaque screenshot")
            crop = shot.convert("RGB").crop((0, cy - 195, 390, cy + 195))
            if any(crop.tobytes() == p.tobytes() for p in photos):
                raise ValueError(f"{name}: duplicate proof crop")
            photos.append(crop)
    return [p.resize((900, 900), Image.Resampling.LANCZOS) for p in photos]


def score(path):
    """120 BPM. Sync the three-beat phrases, stamp, paper drag and D pedal tail."""
    mix = np.zeros((12 * RATE, 2))
    random = np.random.default_rng(17)
    for step in range(96):
        t = np.arange(min(RATE, len(mix) - step * RATE // 8)) / RATE
        beat, off = divmod(step, 4)
        root = [50, 53, 57, 55, 53, 48, 50, 50][beat // 3]
        phase = 2 * np.pi * t * 440 * 2 ** ((root - 69) / 12)
        noise = random.normal(size=len(t))
        sound = np.zeros_like(t)
        if off == 0 and beat < 21:
            sound += .56 * np.sin(2*np.pi*(55*t + 2.1*(1-np.exp(-43*t)))) * np.exp(-13*t)
            sound += .33 * np.tanh(1.7*np.sin(phase/2)) * np.exp(-5*t)
        if step % 12 == 0 or step == 82:
            sound += .22 * noise * np.exp(-62*t)
        if step in (10, 22, 34, 52, 70):
            sound += .13 * np.convolve(noise, np.ones(9)/3, "same") * np.maximum(0, 1-abs(8*t-1))
        if off == 2 and beat < 18:
            sound += .1 * np.diff(noise, prepend=0) * np.exp(-48*t)
        if step % 12 in (0, 3, 6, 8, 10) and (beat < 9 or beat >= 18 or off == 0):
            note = (12, 19, 22, 26, 31)[(0, 3, 6, 8, 10).index(step % 12)]
            p = phase * 2 ** (note / 12)
            sound += .20 * np.sin(p + 1.6*np.sin(2*p)*np.exp(-11*t)) * np.exp(-5*t)
        sound *= np.minimum(1, t*900) * np.minimum(1, (t[-1]-t)*20)
        start = step * RATE // 8
        pan = .24 * math.sin(step) if off else 0
        mix[start:start+len(t)] += sound[:, None] * [1-pan, 1+pan]
    with wave.open(str(path), "wb") as wav:
        wav.setparams((2, 2, RATE, 0, "NONE", ""))
        wav.writeframes((np.tanh(mix)*23000).astype("<i2").tobytes())


def frame(n, shots, grain, font, serif):
    n = min(n, 330)  # Full one-second closing hold.
    scene = max(i for i, start in enumerate(CUTS) if start <= n)
    age = n - CUTS[scene]
    t = n / FPS
    settle = (1 - min(age/13, 1))**3
    img = Image.new("RGB", SIZE, PAPER)
    d = ImageDraw.Draw(img)

    def line(words, y, width, color=INK, face=font):
        probe = ImageFont.truetype(face, 100)
        f = ImageFont.truetype(face, min(288, int(100 * width / probe.getlength(words))))
        a, b, c, e = d.textbbox((0, 0), words, font=f)
        left, top = (1080-c-a)//2, round(y-(b+e)/2)
        if left+a < 80 or left+c > 1000 or top+b < 285 or top+e > 1635:
            raise ValueError(f"caption outside 4:5 crop: {words}")
        d.text((left, top), words, font=f, fill=color)

    proof_scene = 3 <= scene <= 5
    horizon = 1250 if scene < 3 else 1190
    sun = horizon - 205 + 205*settle if scene == 0 else horizon - 215
    radius = 330 + int(24*math.sin(t*1.7))
    for j in range(30):
        a = math.pi * (j/29 - .5) + .04*math.sin(t*1.1)
        d.line((540, sun, 540+1350*math.sin(a), sun-1350*math.cos(a)), "#eddec0", 3)
    d.ellipse((540-radius, sun-radius, 540+radius, sun+radius), GOLD)
    for i in range(12):
        y = sun + i*23
        d.rectangle((150, y, 930, y+2+i), PAPER)
    # Build the landscape one ink at a time. The slanted edge follows the paper drag.
    for i, color in enumerate((RED, TEAL, INK)):
        offset = 120*settle if scene == i else 0
        x = 540 + (i*85+40)*math.sin(t*.85+i)
        y = horizon - 200 + i*146 + offset
        d.polygon([(0, 1920), (0, y+70), (x-356, y), (x-205, y+70),
                   (x+260, y-128), (1080, y+20), (1080, 1920)], color)
    for i in range(45 if scene < 6 else 0):
        y = 1260 + i*16
        x = 540 + (90 + i*6)*math.sin(i*.155+t*.7)
        w = 20 + i*3
        d.polygon([(x-w, y), (x+w, y), (x+w+15, y+6), (x-w+15, y+6)], TEAL)
    if scene < 3:
        density = img.convert("L")
        mono = ImageOps.colorize(density, "#8d380a", PAPER, GOLD, midpoint=168, whitepoint=246)
        coral = ImageOps.colorize(density, "#681929", PAPER, RED, midpoint=110, whitepoint=246)
        mask = Image.new("L", SIZE)
        edge = -120 + 1380 * (1 - (1 - min(age/23, 1))**2)
        ImageDraw.Draw(mask).polygon([(0, 0), (edge, 0), (edge-140, 1920), (0, 1920)], 255)
        two = Image.composite(mono, coral, density.point(lambda l: 255 if l > 180 else 0))
        if scene == 0:
            img = mono
        elif scene == 1:
            img = Image.composite(two, mono, mask)
        else:
            img = Image.composite(img, two, mask)
    d = ImageDraw.Draw(img)
    for j in range(0 if proof_scene else 3):
        x = 187 + j*85 + 90*math.sin(t*1.3)
        y = 880 - j*41 + j*j*11
        flap = 22*math.sin(5*t+j)
        d.polygon([(x-38, y-flap), (x, y), (x+37, y-flap), (x, y+10)], INK)
    if scene < 3:
        first, second = (("Print", "the sun."), ("Pull one", "color."), ("Then", "another."))[scene]
        line(first, 411 + 13*settle, 555, face=serif)
        line(second, 635 + 32*settle, 825, face=serif)
    elif proof_scene:
        line(("Choose a date", "June 19", "Seat reserved")[scene-3], 435, 790)
        img.paste(shots[scene-3], (90, 605 + int(36*settle) * (scene == 3)))
    else:
        line("INKFIELD", 345, 306)
        line("Sunprint Studio", 496, 884, face=serif)
        line("PRINT WORKSHOP", 608, 653)
        d.rectangle((0, 1300, 1080, 1920), INK)
        line("JUNE 19, 2027   /   $85", 1377, 644, GOLD)
        line("Reserve a seat", 1515, 810, PAPER)
    return ImageChops.multiply(img, grain)


def check_clock(times):
    if len(times) != 360 or any(not abs(float(t)-n/FPS) <= .001 for n, t in enumerate(times)):
        raise ValueError("uneven frame timing")


def inspect(out):
    movie = str(out / "inkfield.mp4")
    probe = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", movie])
    v, a = json.loads(probe)["streams"]
    if (v["width"], v["height"], v["nb_frames"], v["r_frame_rate"]) != (*SIZE, "360", "30/1"):
        raise ValueError("wrong frame geometry or timing")
    if a["channels"] != 2 or max(abs(float(s["duration"])-12) for s in (v, a)) > 1/FPS:
        raise ValueError("wrong audio duration or channel count")
    times = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "frame=best_effort_timestamp_time", "-of", "json", movie])
    check_clock([f["best_effort_timestamp_time"] for f in json.loads(times)["frames"]])
    log = subprocess.run(["ffmpeg", "-i", movie, "-af", "loudnorm=print_format=json",
                          "-f", "null", "-"], stderr=subprocess.PIPE, check=True, text=True).stderr
    levels = json.loads(log[log.rindex("{"):log.rindex("}")+1])
    if not (-17 <= float(levels["input_i"]) <= -12 and float(levels["input_tp"]) <= -1):
        raise ValueError(f"check loudness or true peak: {levels}")
    frames = [0, 12, 21, 33, *[n+x for n in CUTS[1:] for x in (-1, 0, 23)], 315, 359]
    select = "+".join(f"eq(n\\,{n})" for n in frames)
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", movie, "-vf",
        f"select={select},scale=360:640", "-fps_mode", "vfr", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
    sheet = Image.new("RGB", (6*360, 4*640), INK)
    for i in range(len(frames)):
        size = 360*640*3
        photo = Image.frombytes("RGB", (360, 640), raw[i*size:(i+1)*size])
        sheet.paste(photo, (i%6*360, i//6*640))
    photo.crop((0, 95, 360, 545)).save(out / "ending.png")
    sheet.save(out / "sheet.jpg", quality=92)
    report = dict(frames=frames, duration=v["duration"], lufs=levels["input_i"], dBTP=levels["input_tp"])
    (out / "report.json").write_text(json.dumps(report, indent=2)+"\n", encoding="utf-8")
    print(report)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("captures", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--font", required=True)
    parser.add_argument("--serif")
    parser.add_argument("--centers", nargs=3, type=int, default=(504, 504, 504))
    args = parser.parse_args()
    shots = proof(args.captures, args.centers)
    args.out = args.out.resolve()
    args.out.mkdir(parents=True)
    score(args.out / "mix.wav")
    values = np.random.default_rng(8).normal(250, 6, SIZE[::-1]).clip(0, 255)
    grain = Image.fromarray(values.astype("uint8")).convert("RGB")
    command = ["ffmpeg", "-v", "error", "-n", "-f", "rawvideo", "-pixel_format", "rgb24",
               "-video_size", "1080x1920", "-framerate", "30", "-i", "-", "-i", str(args.out/"mix.wav"),
               "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
               "-af", "loudnorm=I=-14:TP=-2:LRA=8", "-ar", "48000", "-c:a", "aac", "-b:a", "192k",
               "-movflags", "+faststart", str(args.out/"inkfield.mp4")]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for n in range(360):
            encoder.stdin.write(frame(n, shots, grain, args.font, args.serif or args.font).tobytes())
    if encoder.returncode:
        raise SystemExit("encode failed")
    (args.out / "sound.vtt").write_text(
        "WEBVTT\n\n00:00:00.000 --> 00:00:04.500\n[Bright synth riff, paper slides]\n\n"
        "00:00:04.500 --> 00:00:09.000\n[Beat softens, three taps]\n\n"
        "00:00:09.000 --> 00:00:12.000\n[Synth melody returns]\n", encoding="utf-8")
    inspect(args.out)


if __name__ == "__main__":
    main()
