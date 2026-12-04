# Contributing to Hildegard

Thank you for helping. Hildegard is a set of craft skills and scripts for AI agents, so the most useful things are
reports of a skill that led an agent wrong, fixes to the scripts, and skill changes that win the evals.

## Before you start

- **Bugs and ideas:** open an issue with the form that fits. For a skill, the "A skill" form asks which skill and
  model, and what happened.
- **A bigger change:** open an issue first and say what you want to make, so the work fits where Hildegard is going.
- **Security problems:** never in a public issue. See [SECURITY.md](SECURITY.md).

## Working on the code

[AGENTS.md](AGENTS.md) is the map: what lives where, and the rules every change follows. Before you push:

```sh
npm ci
npm run lint && npm run check && npm test
```

- Node 22.18 or later. Some tests run `python3` with PyAV, numpy, Pillow and soundfile, as CI installs them:
  `python3 -m pip install av==19.0.1 numpy==2.5.3 pillow==12.3.0 soundfile==0.13.1`.
- A skill change keeps its copy in `local-studio/hildegard` in step: run `node scripts/sync-local-studio-skills.mjs`.
- A change to how a skill works should win its blind head-to-head in [`evals/`](evals/) before it ships.
- Pull requests need every CI check green. Add or change a test with each change in behaviour.
- Write for people: short sentences, plain words, no em-dashes, curly quotes in anything a person reads.

## Licenses

By contributing, you agree that your work is released under the license of the part you change: AGPL-3.0-only for
the skills, scripts and tests, Apache-2.0 for the web skill's site templates and design tokens. See
[LICENSING.md](LICENSING.md).

Be kind: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
