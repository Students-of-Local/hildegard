// SPDX-License-Identifier: AGPL-3.0-only
// Renders the install page's share card (site/img/og.jpg) and the repository's social preview
// (brand/social-preview.jpg) with Playwright's Chromium, from the page's own fonts
// and logo files. Run after changing the card (Playwright is not a dependency of this repository):
//   npx -y -p @playwright/test node scripts/site-images.mjs   or, with it installed, node scripts/site-images.mjs

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const site = join(root, 'site');
const { chromium } = await import('@playwright/test').catch(() => {
  console.error(
    'site-images needs Playwright: npm i --no-save @playwright/test && npx playwright install chromium',
  );
  process.exit(1);
});
const base = '<!doctype html><meta charset="utf-8">';

// The card: type only, the headline over the page's own glow. `w` and `h` set its size, so one design makes both the
// page's link preview (1200 by 630) and the GitHub repository's social preview (1280 by 640). X shows only the image,
// with the site's name over its bottom-left corner, so the words sit high and that corner stays empty; every word is
// large enough to read at X's timeline width (about 500 px).
const card = (w, h) => `${base}<style>
@font-face { font-family: "Cormorant Garamond"; src: url("fonts/CormorantGaramond-500.woff2"); font-weight: 500; }
@font-face { font-family: "Cormorant Garamond"; src: url("fonts/CormorantGaramond-500-Italic.woff2"); font-weight: 500; font-style: italic; }
@font-face { font-family: "Hildegard Sans"; src: url("fonts/HildegardSans-Variable.woff2"); font-weight: 200 900; }
html, body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; }
body { position: relative; color: #f2ecdd; font-family: "Hildegard Sans", sans-serif;
  background: radial-gradient(60% 80% at 85% 20%, #15265a, transparent 70%), radial-gradient(50% 70% at 95% 100%, #12301f, transparent 70%), #0a0e13; }
.lock { position: absolute; left: 72px; top: 60px; height: 46px; }
h1 { position: absolute; left: 68px; top: 140px; margin: 0; font: 500 112px/104px "Cormorant Garamond", serif; letter-spacing: -.015em; }
h1 em { display: block; color: #e6c473; font-style: italic; }
p { position: absolute; left: 72px; top: 380px; margin: 0; width: ${w - 160}px; font-size: 30px; line-height: 40px; color: #e3dccb; }
.chips { position: absolute; left: 72px; top: 470px; display: flex; gap: 12px; }
.chips span { padding: 9px 18px; border-radius: 999px; border: 1.5px solid #e9dfc659; background: #0a0e13b3; font: 600 21px/1 "Hildegard Sans", sans-serif; letter-spacing: .02em; color: #f2ecdd; }
.chips span:first-child { background: #2c7350; border-color: #2c7350; }
</style>
<img class="lock" src="img/lockup-horizontal-vellum.svg" alt="">
<h1>Craft skills <em>for your AI agent.</em></h1>
<p>Film, sound, design, 3D and writing, checked before you see it.</p>
<div class="chips"><span>Free and open source</span><span>17 skills</span><span>Claude</span><span>Gemini</span><span>Codex</span></div>`;

const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {},
);
// The pages load the site's own files from a stand-in origin, served straight from site/.
let html = '';
const page = await browser.newPage();
await page.route('http://site.local/**', (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
  const contentType = path.endsWith('.svg')
    ? 'image/svg+xml'
    : path.endsWith('.woff2')
      ? 'font/woff2'
      : undefined;
  return route.fulfill({ contentType, body: readFileSync(join(site, decodeURIComponent(path))) });
});
for (const [w, h, out] of [
  [1200, 630, join(site, 'img', 'og.jpg')],
  [1280, 640, join(root, 'brand', 'social-preview.jpg')],
]) {
  html = card(w, h);
  await page.setViewportSize({ width: w, height: h });
  await page.goto('http://site.local/', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
  console.log(`Wrote ${out.slice(root.length)}`);
}
await browser.close();
