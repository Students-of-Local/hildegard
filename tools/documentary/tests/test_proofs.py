# SPDX-License-Identifier: MIT
"""A project must earn its next step from present files, even after a restart."""
import contextlib
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_next import KIT, Project, proof

LINE = "The original recording was only rediscovered many years after the event."


class Proofs(Project):
    def setUp(self):
        super().setUp()
        self.root = Path(self.proj)
        self.env = dict(os.environ, PYTHONPATH=self.stubs)
        self.ready_for_clips()
        for src in self.root.glob("src/*.mp3"):
            src.write_bytes(src.name.encode())
            os.utime(src, (1000, 1000))
        self.clips = {str(i): {"src": "speech" if i % 2 else "interview", "in": i, "out": i + 2,
                               "text": "some words", "year": 1860, "about": "speech"} for i in range(6)}
        self.scenes = [{"type": "card", "min": 60, "items": [{"clip": str(i)} for i in range(4)]}, {"type": "end"}]
        self.film(title="TEST.", accent="#123456", clips=self.clips, scenes=self.scenes)
        for k, c in self.clips.items():
            self.cut(k, c)
            p = self.root / f"clips/{k}.json"
            p.write_text(json.dumps(dict(json.loads(p.read_text()), words=[], phrases=[], dur=2, heard=c["text"])))

    def script(self, name, *args, ok=True):
        r = subprocess.run([sys.executable, "scripts/" + name + ".py", *args], cwd=self.proj,
                           capture_output=True, text=True, env=self.env)
        self.assertEqual(r.returncode, 0 if ok else 1, r.stdout + r.stderr)
        return r.stdout

    def test_dropping_a_template_key_keeps_the_scene_list_clearable(self):
        self.film(clips={"cost": self.clips["0"]}, scenes=json.loads(proof.TEMPLATE.read_text())["scenes"])
        self.script("film", "drop", "clip", "cost")
        self.assertTrue(proof.untouched(json.loads((self.root / "film.json").read_text())["scenes"]))

    def test_repair_a_scene_without_discarding_the_others(self):
        for broken in ({"items": [{"clip": "lost"}]}, {"under": {"src": "lost"}}, {"heading": "<<DATE>>"}):
            self.film(scenes=[*self.scenes[:1], {"type": "card", **broken}, self.scenes[1]])
            p = self.root / "film.json"
            before = p.read_bytes()
            step = self.run_next()
            self.assertIn("Scene 2:", step)
            self.assertNotIn("scenes clear", step)
            self.script("film", "scenes", "clear", ok=False)
            self.assertEqual(p.read_bytes(), before)

    def test_replacement_drops_old_caption_even_at_same_word_count(self):
        self.clips["0"]["lines"] = ["some words"]
        self.film(clips=self.clips)
        self.script("film", "clip", "0", "interview", "20", "22", "other words", "1860", "speech", "--replace")
        self.assertNotIn("lines", json.loads((self.root / "film.json").read_text())["clips"]["0"])

    def test_replacing_the_recording_or_wav_invalidates_a_cut(self):
        self.assertIn("STEP 9", self.run_next())
        for name in ("src/speech.mp3", "clips/0.wav"):
            p = self.root / name
            old = p.read_bytes()
            p.write_bytes(b"modified")
            os.utime(p, (1000, 1000))
            self.assertIn("STEP 6", self.run_next())
            p.write_bytes(old)
            os.utime(p, (1000, 1000))
        (self.root / "clips/0.wav").unlink()
        self.assertIn("STEP 6", self.run_next())

    def test_narration_cache_and_unabridged_plan(self):
        self.scenes[0]["items"].insert(0, {"say": LINE})
        self.film(scenes=self.scenes)
        voice = json.loads((self.root / "film.json").read_text())["narrator"]
        nid = "n" + hashlib.md5(LINE.encode()).hexdigest()[:9]
        wav = self.root / f"narr/{nid}.wav"
        meta = {"id": nid, "text": LINE, "words": [], "tag": proof.voice_tags(voice)[0], "dur": 2}
        wav.write_bytes(b"spoken")
        meta["wav_sha256"] = proof.fingerprint(wav)
        for similarity, step in ((0.59, "STEP 8"), (1, "STEP 9")):
            wav.with_suffix(".json").write_text(json.dumps(dict(meta, similarity=similarity)))
            self.assertIn(step, self.run_next())
        self.script("plan")
        item = json.loads((self.root / "out/plan.json").read_text())["audio"][0]
        self.assertEqual(item["text"], LINE)
        self.assertEqual(item["label"], LINE[:40])
        self.assertEqual(proof.expected_words(item, []), LINE)
        self.assertFalse(proof.expected_words({"role": "narr", "label": LINE[:40]}, []))
        self.film(narrator=dict(voice, speed=1.2))
        self.assertIn("STEP 8", self.run_next())
        self.film(narrator=voice)
        wav.write_bytes(b"replacement")
        self.assertIn("STEP 8", self.run_next())
        wav.unlink()
        self.assertIn("STEP 8", self.run_next())

    def test_guests_and_unused_recordings(self):
        self.clips["3"]["speaker"] = "Guest"
        self.film(clips=self.clips)
        self.script("plan")
        plan = json.loads((self.root / "out/plan.json").read_text())
        self.assertEqual(proof.speech(plan["audio"], plan["subject"])[1:], (6, 2, 3))
        self.assertIn("give the subject the last word", self.run_next())
        self.scenes[0]["under"] = {"file": "src/speech.mp3", "out": 2}
        self.film(scenes=self.scenes)
        self.assertIn("Credit every used recording", self.script("plan", ok=False))
        self.scenes[0]["under"]["credit"] = "Stadium"
        self.film(scenes=self.scenes)
        self.script("plan")
        self.assertEqual(json.loads((self.root / "out/plan.json").read_text())["credits"],
                         ["interview (1860)", "speech (1860)", "Stadium"])
        self.scenes[0]["items"] = [{"clip": "0"}, {"clip": "2"}]
        self.film(scenes=self.scenes)
        self.assertIn("two distinct recordings", self.script("plan", ok=False))

    def test_failed_preview_and_misleading_success_log(self):
        self.script("plan")
        (self.root / "music").mkdir()
        for f in ("music/synth.wav", "out/mix.wav", "out/sheet.jpg", "out/final.mp4"):
            (self.root / f).write_bytes(b"test fixture")
        with contextlib.chdir(self.root):
            plan = json.loads(Path("out/plan.json").read_text())
            Path("out/mix-inputs.json").write_text(json.dumps(proof.mix_inputs(plan)))
        preview = self.root / "out/preview.json"
        files = {p: proof.fingerprint(self.root / p) for p in ("out/plan.json", "out/mix.wav", "out/sheet.jpg")}
        preview.write_text(json.dumps({"passed": False, "files": files}))
        self.assertIn("preview the frames", self.run_next())
        preview.write_text(json.dumps({"passed": True, "files": files}))
        scripts = self.root / "scripts"
        scripts.unlink()
        shutil.copytree(KIT, scripts)
        shutil.copytree(Path(KIT).parent / "templates", scripts / "templates")
        success = "ALL CHECKS PASSED  (out/final.mp4)"
        for code, line, expected in [(1, success, False), (0, success + "\nFAIL", False), (0, success, True)]:
            (scripts / "check.py").write_text(f"print({line!r})\nraise SystemExit({code})\n")
            (self.root / "out/check.txt").write_text(success)
            self.assertEqual("DONE:" in self.script("next"), expected)
            result = json.loads((self.root / "out/check.json").read_text())
            self.assertEqual(result["passed"], expected)
        (self.root / "out/sheet.jpg").write_bytes(b"replacement")
        self.assertIn("preview the frames", self.script("next"))

    def test_unsupported_symlinks_still_start_a_project(self):
        dest = Path(self.tmp) / "copy"
        for name in ("ffmpeg", "ffprobe"):
            stub = Path(self.stubs) / name
            stub.write_text("#!/bin/sh\nexit 0\n")
            stub.chmod(0o755)
        self.env["PATH"] = self.stubs + os.pathsep + os.environ["PATH"]
        code = ("import os, runpy, sys\ndef fail(*a): raise OSError('no links')\n"
                "os.symlink = fail\nsys.argv.pop(0)\nrunpy.run_path(sys.argv[0], run_name='__main__')")
        r = subprocess.run([sys.executable, "-c", code, str(Path(KIT) / "setup.py"), "--init", str(dest)],
                           cwd=self.tmp, env=self.env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        self.assertIn("STEP 2", r.stdout)
        self.assertTrue((dest / "fonts/Antonio-VF.ttf").is_file())
        resumed = subprocess.run([sys.executable, "scripts/next.py"], cwd=dest, env=self.env,
                                 capture_output=True, text=True, check=True)
        self.assertIn("STEP 2", resumed.stdout)

    def test_requested_isolation_and_live_words_need_evidence(self):
        src = Path(KIT) / "clip.py"
        env = {"__file__": str(src)}
        exec(compile(src.read_text().split("ap = argparse.ArgumentParser")[0], str(src), "exec"), env)
        fake = MagicMock()
        env.update(audio=lambda *a, **kw: fake, duration=lambda f: 8, isolate=lambda *a: None,
                   voicing=lambda *a: ([], []), voiced_islands=lambda *a: [(0.2, 1.2)],
                   align_words=lambda *a: [(0.2, 0.6), (0.7, 1.2)], words_of=lambda *a: [],
                   np=fake, die=lambda msg: self.fail(msg))
        film = {"sources": {"interview": {"file": str(src)}}, "clips": {"0": self.clips["0"]}}
        with patch.dict(sys.modules, librosa=fake):
            self.clips["0"]["isolate"] = True
            with self.assertRaisesRegex(AssertionError, "isolation needs Demucs"):
                env["make_one"]("0", film)
            self.clips["0"].update(isolate=False, live=True)
            with self.assertRaisesRegex(AssertionError, "independent recognition"):
                env["make_one"]("0", film)
        self.assertTrue(proof.corroborates("Some words.", [{"w": "some"}, {"w": "words"}]))
        self.assertFalse(proof.corroborates("Some words.", [{"w": "other"}, {"w": "words"}]))
        self.assertFalse(proof.caption_matches("I did lose the race", "I did win the race"))

    def test_drop_failed_quote_keeps_template_clearable(self):
        self.film(scenes=json.loads(proof.TEMPLATE.read_text())["scenes"])
        self.script("film", "drop", "clip", "0")
        self.script("film", "clip", "0", "interview", "12", "16", "another quote", "1997", "decision")
        self.script("film", "scenes", "clear")
        self.script("film", "scene", "add", "card", "--clip", "0")

    def test_unchecked_fact_never_becomes_a_receipt(self):
        self.script("film", "fact", "A claim from 1997", "https://a.invalid/a", "https://b.invalid/b")
        self.env.pop("PLUTARCH_FACTS", None)
        self.assertIn("6 fact(s) in story.md have not been checked", self.script("next"))

    def test_spoken_clips_need_visible_captions_and_attribution(self):
        for kind in ("title", "end"):
            self.script("film", "scene", "add", kind, "--clip", "0", "--accent-text", "IT WORKED.", ok=False)
            self.film(scenes=[dict(self.scenes[0], type=kind), self.scenes[1]])
            self.assertIn("caption", self.script("plan", ok=False))

    def test_guest_correction_preserves_speaker_and_event_year(self):
        self.clips["3"]["speaker"] = "Guest"
        sources = json.loads((self.root / "film.json").read_text())["sources"]
        sources["speech"]["credit"] = "Interview (2023)"
        self.film(clips=self.clips, sources=sources)
        self.script("film", "clip", "3", "speech", "3", "5", "corrected words", "1997", "decision")
        c = json.loads((self.root / "film.json").read_text())["clips"]["3"]
        self.assertEqual(c["speaker"], "Guest")
        self.cut("3", c)
        p = self.root / "clips/3.json"
        p.write_text(json.dumps(dict(json.loads(p.read_text()), words=[], phrases=[], dur=2, heard=c["text"])))
        self.script("plan")
        plan = json.loads((self.root / "out/plan.json").read_text())
        self.assertEqual(plan["audio"][-1]["year"], 1997)
        self.assertEqual(plan["audio"][-1]["credit"], "Interview (2023)")
        self.assertIn("give the subject the last word", self.run_next())
        self.script("film", "clip", "3", "speech", "10", "12", "new words", "1997", "decision",
                    "--replace", "--speaker", "Second guest")
        self.assertEqual(json.loads((self.root / "film.json").read_text())["clips"]["3"]["speaker"], "Second guest")

    def test_distinct_source_names_and_minimum_length(self):
        (self.root / "src/interview.wav").write_bytes(b"new")
        self.script("film", "source", "third", "src/interview.wav", "Recording (2023)", "https://a.invalid", ok=False)
        self.film(scenes=[dict(self.scenes[0], min=30), self.scenes[1]])
        self.assertIn("60", self.script("plan", ok=False))
        self.film(scenes=[dict(self.scenes[0], min=53.5), self.scenes[1]])
        self.script("plan")

    def test_scene_reuse_depends_on_visual_inputs_and_encoded_bytes(self):
        with contextlib.chdir(self.root):
            self.script("plan")
            plan = json.loads(Path("out/plan.json").read_text())
            scene = plan["scenes"][0]
            scene["heading"] = "Before"
            plan["captions"] = [{"text": "win", "scene": 0, "t0": 1, "off": 2}]
            movie = Path("out/test.mp4")
            movie.write_bytes(b"before")
            saved = proof.scene_receipt(plan, scene, movie)
            for target, key in ((scene, "heading"), (plan, "title"), (plan["captions"][0], "text"), (scene, "t1")):
                old = target[key]
                target[key] = old + 1 if isinstance(old, float) else "after"
                self.assertNotEqual(saved, proof.scene_receipt(plan, scene, movie))
                target[key] = old
            movie.write_bytes(b"swapped")
            self.assertNotEqual(saved, proof.scene_receipt(plan, scene, movie))

    def test_quoted_caption_and_named_video_fields(self):
        self.assertFalse(proof.caption_matches("I did lose the race", "I did win the race"))
        self.assertTrue(proof.caption_matches("I DID win the race!", "I did win the race"))
        stream = dict(codec_name="h264", pix_fmt="yuv420p", r_frame_rate="30/1", width=1080, height=1920)
        self.assertTrue(proof.vertical(stream))
        self.assertFalse(proof.vertical(dict(stream, width=1920, height=1080)))

    def test_video_only_download_preserves_recording(self):
        if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
            self.skipTest("real FFmpeg unavailable")
        path = self.root / "fixture.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=s=32x32:d=1",
                        "-an", "-c:v", "mpeg4", "-f", "mp4", str(path)], check=True)
        original = self.root / "src/interview.mp3"
        before = original.read_bytes()
        self.script("find_audio", "get", path.as_uri(), "--name", "interview", ok=False)
        self.assertEqual(before, original.read_bytes())

    def test_partial_and_mux_refuse_changed_scenes_before_writing(self):
        self.script("plan")
        with contextlib.chdir(self.root):
            path = Path("out/plan.json")
            plan = json.loads(path.read_text())
            Path("out/scenes").mkdir()
            scene = plan["scenes"][0]
            for s in plan["scenes"]:
                movie = Path(f"out/scenes/{s['i']:02d}.mp4")
                movie.write_bytes(b"old frames")
                movie.with_suffix(".mp4.json").write_text(json.dumps(proof.scene_receipt(plan, s, movie)))
            Path("out/final.mp4").write_bytes(b"previous")
            Path("out/sheet.jpg").write_bytes(b"new preview")
            Path("out/mix.wav").write_bytes(b"new mix")
            for target, key, change in [(scene, "heading", "After"), (plan, "title", "New"),
                                        (plan, "captions", [dict(t0=1, off=2, text="New")])]:
                old = target.get(key)
                target[key] = change
                path.write_text(json.dumps(plan))
                Path("out/preview.json").write_text(json.dumps(dict(passed=True, files=proof.preview_inputs())))
                for args in (("--mux",), ("--scene", plan["scenes"][1]["id"])):
                    self.assertIn("stale scene", self.script("render", *args, ok=False))
                    self.assertEqual(Path("out/final.mp4").read_bytes(), b"previous")
                if old is None: target.pop(key)
                else: target[key] = old
            scene["type"] = "title"
            path.write_text(json.dumps(plan))
            self.assertIn("visible captions", self.script("render", "--sheet", ok=False))

    def test_cmd_voice_survives_new_process_without_command(self):
        self.scenes[0]["items"].insert(0, {"say": LINE})
        voice = {"engine": "cmd"}
        self.film(scenes=self.scenes, narrator=voice)
        nid = "n" + hashlib.md5(LINE.encode()).hexdigest()[:9]
        wav = self.root / f"narr/{nid}.wav"
        wav.write_bytes(b"saved")
        command = "python3 ~/tts.py --text {text} --out {out}"
        with patch.dict(os.environ, PLUTARCH_NARRATOR_CMD=command):
            meta = dict(id=nid, text=LINE, words=[], tag=proof.voice_tags(voice)[0], dur=2,
                        similarity=1, heard=LINE, wav_sha256=proof.fingerprint(wav))
        wav.with_suffix(".json").write_text(json.dumps(meta))
        self.env["PLUTARCH_NARRATOR_CMD"] = command
        self.script("narrate")
        self.env.pop("PLUTARCH_NARRATOR_CMD")
        self.assertIn("STEP 9", self.script("next"))
        self.script("plan")
        wav.with_suffix(".json").write_text(json.dumps(dict(meta, text="Replacement")))
        self.assertIn("STEP 8", self.script("next"))

    def test_effects_and_crowd_inputs_invalidate_mix(self):
        self.script("plan")
        with contextlib.chdir(self.root):
            Path("music").mkdir()
            Path("sfx").mkdir()
            plan = json.loads(Path("out/plan.json").read_text())
            plan["audio"].append(dict(role="crowd", file="src/crowd.wav"))
            Path("out/plan.json").write_text(json.dumps(plan))
            Path("music/synth.wav").write_bytes(b"score")
            Path("out/mix.wav").write_bytes(b"mix")
            for path in map(Path, ("sfx/impact.wav", "sfx/riser.wav", "src/crowd.wav")):
                for content in (b"one", b"two", None):
                    Path("out/mix-inputs.json").write_text(json.dumps(proof.mix_inputs(plan)))
                    self.assertNotIn("mix the sound", self.run_next())
                    if content: path.write_bytes(content)
                    else: path.unlink()
                    self.assertIn("mix the sound", self.run_next())
