# The install page

The page at `https://dbaney.com/hildegard/` that describes the skill pack: the 17 skills, how to install them, what
each needs, the free voice and effects engines and their licenses, how the skills are tested, and what happened to the
retired app. It is static, with no build step: `index.html`, `styles.css`, `main.js`, and the fonts and logo files
beside them. Every path is relative, so it works from any folder.

## Serving it

- dbaney.com keeps its own copy of this folder in its repository's `hildegard/` folder, and lists each served file in
  that repository's `public-files.json`. Merging here changes nothing there: to publish, copy this folder over that one,
  update `public-files.json` to match, and merge that change to dbaney.com's main branch.
- `og:url`, `og:image` and the canonical link in `index.html` name `https://dbaney.com/hildegard/`. Change them if
  the page moves.
- `.github/workflows/pages.yml` can publish only the redirects to dbaney.com, by hand. It never uploads this folder.

## Changing it

- Every fact on the page comes from the repository: the skill list and install commands from `README.md`, the engines
  from `skills/hildegard-sound/references/free-voice-and-sfx.md`, fframes from
  `skills/hildegard-motion/references/fframes.md`, and the test results from `evals/`. Change the page when they change.
- The FAQPage data in `<head>` repeats the questions and answers in `#faq` word for word; `test/listing.test.ts`
  checks that, along with the links, the in-page anchors, the absence of retired app commands, and dashes.
- Colours, type and spacing follow the Hildegard design system; the tokens are at the top of `styles.css`.
- `node scripts/site-images.mjs` renders `img/og.jpg` (the link preview) and `brand/social-preview.jpg` (the GitHub
  repository's, uploaded by hand in Settings › Social preview). Bump the `?v=` on the `og:image` links in all three
  pages when the card changes. `favicon.svg` and `img/apple-touch-icon.png` are kept as they are.

`privacy/` and `terms/` are the privacy policy and terms that stores listing the skills ask for; the page's footer links
both.

The fonts are subsets under the SIL Open Font License; their licenses are in `fonts/`.
