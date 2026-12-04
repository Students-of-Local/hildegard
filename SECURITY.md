# Security

Hildegard's skills are instructions agents follow on people's own computers, with their files and keys at hand, and
its scripts run there. A security problem in them can reach people's machines and their work. Please report one
privately.

## Reporting

Use [Report a vulnerability](https://github.com/Students-of-Local/hildegard/security/advisories/new) on this repository's
Security tab, or email donovan@dbaney.com. Say what an attacker can do, and how. You'll get an answer as soon as possible.

Please don't open a public issue, and don't test against computers that aren't yours.

## What's in scope

- The skills in `skills/` and their copies in `local-studio/hildegard/` and the plugin manifests: a way to get a
  hostile instruction into a skill people install is a vulnerability.
- The scripts in `skills/*/scripts/`, `tools/` and `scripts/`, including the skill scan (`scripts/skill-scan.mjs`)
  and the way suggestions to skills are checked and shipped ([ROADMAP.md](ROADMAP.md)).

Programs the skills call, such as FFmpeg, Blender and OpenSCAD, have their own maintainers; report problems in them
there too. The Hildegard app was retired in 0.2.0 and gets no more fixes.

## Supported versions

Only `main`. The plugins install from it.

## Local secret scan

`.githooks/pre-commit` runs `scripts/secret-scan.py` on what you staged. The script
flags token prefixes, PEM headers, basic-auth URLs and a short list of other shapes,
and prints the file, line number and pattern name (never the matched value). Enable it
once per checkout:

```sh
git config core.hooksPath .githooks
```

When a test needs a fake credential, assemble it at runtime (`"gh" + "p_" + "x" * 36`)
so this scan and GitGuardian never see a contiguous token. End a look-alike line with
`secret-scan: allow` if you must keep one.
