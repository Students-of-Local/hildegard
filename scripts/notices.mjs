// SPDX-License-Identifier: AGPL-3.0-only
// Writes THIRD_PARTY_NOTICES.md from the code adapted into Hildegard's own files and the OFL notices of the fonts the
// site (site/fonts) carries. Hildegard has no runtime dependencies; the dev tools (Biome, esbuild) ship nothing.
//   node scripts/notices.mjs          write the file
//   node scripts/notices.mjs --check  fail if it is out of date (CI)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const fonts = [
  [
    'Hildegard Sans',
    'a subset of Source Sans 3, renamed as its Reserved Font Name requires',
    'SourceSans3-OFL.txt',
  ],
  ['Cormorant Garamond', 'a subset', 'CormorantGaramond-OFL.txt'],
  ['DM Mono', 'a subset', 'DMMono-OFL.txt'],
];

// Code adapted into Hildegard's own files, with each file naming its source.
const vendored = [
  [
    'print3d',
    'https://github.com/mfranzon/print3d',
    'Print work follows its method: tools/review_mesh.py (parts, fits and likeness to a photo) and skills/hildegard-print (print_kit.py, from its photo and evidence tools and fit coupon, and the references, from its guides).',
    'print3d-MIT.txt',
  ],
  // Until the app's voice engine is deleted later in this series, its speaker check keeps these two notices.
  [
    'Chatterbox voice encoder',
    'https://github.com/resemble-ai/chatterbox',
    'voice-engine/hildegard_voice/speaker.py follows its speaker encoder.',
    'Chatterbox-MIT.txt',
  ],
  [
    'Real-Time-Voice-Cloning',
    'https://github.com/CorentinJ/Real-Time-Voice-Cloning',
    'Chatterbox’s speaker encoder, and so voice-engine/hildegard_voice/speaker.py, is adapted from it.',
    'Real-Time-Voice-Cloning-MIT.txt',
  ],
];

let out = `# Third-party notices

Hildegard includes the following code and fonts. Each is used under its own license, reproduced below.

`;
for (const [name, url, what, file] of vendored) {
  const text = readFileSync(join(root, 'licenses/code', file), 'utf8').trim();
  out += `## Code: ${name} (MIT)\n\n${url}\n\n${what}\n\n\`\`\`\n${text}\n\`\`\`\n\n`;
}
for (const [name, what, file] of fonts) {
  const text = readFileSync(join(root, 'licenses/fonts', file), 'utf8').trim();
  out += `## Font: ${name} (OFL-1.1)\n\n${name} is ${what}.\n\n\`\`\`\n${text}\n\`\`\`\n\n`;
}

const target = join(root, 'THIRD_PARTY_NOTICES.md');
if (process.argv.includes('--check')) {
  if (!existsSync(target) || readFileSync(target, 'utf8') !== out) {
    console.error(`Out of date: ${target}. Run node scripts/notices.mjs`);
    process.exit(1);
  }
  console.log('THIRD_PARTY_NOTICES.md is up to date.');
} else {
  writeFileSync(target, out);
  console.log(`Wrote notices for ${vendored.length} adapted code and ${fonts.length} fonts.`);
}
