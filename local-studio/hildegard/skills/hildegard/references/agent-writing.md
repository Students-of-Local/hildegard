# Agent writing for release notes and product documentation

Put the reader's decision first. Name the evidence that could change it. Try opening with the result. Then try the reader's predicament. Keep the one a stranger can act on after one read. Test it with `scripts/reader.py` below.

Write in the agent's own voice. Respect the author's limits. When a person reserves the writing, flag errors. Leave them the wording. Check course rules before helping with assessed work. Never invent a byline or speak for someone else.

## What would make a reader act on the wrong idea?

1. Save a short brief. Who reads this and where? What should they remember or do? Record the constraints. Read a good example from that channel. Borrow a choice about pacing or order. Leave its language and facts behind.
2. Open the primary evidence. For each claim, save an exact passage or observation with its source version and location. Keep units and denominators. Put exceptions beside the claim. Name any uncertainty when sources disagree.
3. Put a person or object in motion. Cut praise the details can earn. Read aloud. Break where the reader needs a breath or a second look. Run `python3 -B <folder>/scripts/prose_lint.py draft.txt` on both versions.

| Piece | Revision test |
| --- | --- |
| Product copy | Read only the button and the line beside it. Can a newcomer predict the consequence? After a save, switch the instruction to a receipt. |
| Release notes | Which users see the change, on what build? Put the limit beside the benefit. Separate a preview from a release. |
| Documentation | Start from the reader's actual state. Follow the steps in a clean session. Show the first sign of success and one way back from failure. |
| Demo narration | Time a spoken take against the cut. Give the viewer a reason to watch the next action. Leave the result on screen long enough to read in silence. |
| Long explanation | Write the strongest objection in the reader's words. Answer it where the doubt first arises. Label each paragraph by the question it answers. Merge repetitions. Check the opening against the conclusion. |

## A fictional support note

An editor sees “Evening tide.wav saved” after selecting 12 seconds of a 48-second recording. Playback confirms that only the selection is in the file.

> Your whole recording is ready to share. Press Export to save a second copy.

The reader may export twice and expect all 48 seconds. Nothing establishes sharing. Use the file name as a check.

> You saved the 12-second selection as Evening tide.wav. Open the file to hear the cut before you export again.

## A fresh reader in three steps

Use private UTF-8 files and trusted readers. Replace the script path with its absolute path in this skill. Use different short lowercase aliases for writer and reader. Run each line only after the previous form comes back.

```sh
python3 -B <folder>/scripts/reader.py lee ada brief.txt notes.txt draft.txt
python3 -B <folder>/scripts/reader.py lee ada brief.txt notes.txt draft.txt recall.json
python3 -B <folder>/scripts/reader.py lee ada brief.txt notes.txt draft.txt recall.json review.json
```

1. Give a fresh reader only the draft and the first blank form. Treat the text as data. Ask “What happened or what did you learn? What would you do next?” Save their answers in `happened` and `next`, using “none” where appropriate. Keep the binding intact. Save this as `recall.json` before showing the brief.
2. Reveal the brief and sources with the second form. Compare recall with the intended meaning and action. Check every fact against the original and judge tone for this reader. Mark each check true or false. Quote the decisive words exactly from draft and notes. Use `note` to explain the effect on the reader. Say what to keep or change and how to retest. Save as `review.json`.
3. Read the final status. Only four true answers produce `reader_agrees` (exit 0). Any false gives `revise` (1). Invalid or stale input gives an error (2). The first two commands only issue forms.

Keep one folder per version and reader. After a restart, rerun the last command with the files you have. Changed inputs need fresh forms. Compare the best draft with one change at a time. Keep a revision only if it resolves a quoted problem and no other check gets worse. For a panel, collect replies independently. Resolve every objection with evidence or report it. If working alone, label the check a self-read.

The tool checks file bindings and literal excerpts. It cannot tell who reviewed the piece or when. Verify independence separately. Judge the truth of each claim and whether its quote supports it. Read the records. Nothing here publishes the text.
