// SPDX-License-Identifier: AGPL-3.0-only
// Call from an isolated Playwright test. No navigation, injection, or input replay.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function take(page, folder, story, fps = 30) {
  if (![24, 25, 30, 50, 60].includes(fps)) throw Error('Unsupported fps');
  await mkdir(folder);
  const holds = [];
  let environment, size;
  let end = 0;
  let busy = false;
  async function hold(frames, start = end) {
    if (busy) throw Error('Await each hold before starting the next one');
    busy = true;
    try {
      await capture(frames, start);
    } finally {
      busy = false;
    }
  }
  async function capture(frames, start) {
    if (
      ![start, frames].every(Number.isSafeInteger) ||
      start < end ||
      frames < fps ||
      start + frames > 300 * fps ||
      holds.length >= 60
    )
      throw Error('Use ordered holds of at least one second, up to 60 in five minutes');
    const info = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        css: [innerWidth, innerHeight],
        dpr: devicePixelRatio,
        locale: navigator.language,
        dark: matchMedia('(prefers-color-scheme: dark)').matches,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
    });
    const viewport = page.viewportSize();
    if (!viewport || !Number.isSafeInteger(info.dpr) || info.dpr < 1)
      throw Error('Use an explicit viewport and integer DPR');
    info.viewport = [viewport.width, viewport.height];
    environment ??= info;
    if (JSON.stringify(info) !== JSON.stringify(environment)) throw Error('Changed viewing conditions');
    const shot = () => page.screenshot({ type: 'png', scale: 'device', caret: 'initial' });
    const png = await shot();
    await new Promise((resolve) => setTimeout(resolve, 150));
    if (!png.equals(await shot())) throw Error('Moving UI needs a real recording');
    const native = [png.readUInt32BE(16), png.readUInt32BE(20)];
    if (native.some((n, i) => n < 16 || n > 4096 || n % 2 || n !== Math.round(info.viewport[i] * info.dpr))) {
      throw Error('PNG must match the device viewport at even dimensions in 16..4096');
    }
    size ??= native;
    const name = `${String(holds.length)}.png`;
    await writeFile(join(folder, name), png, { flag: 'wx' });
    holds.push({ start, frames, sha256: createHash('sha256').update(png).digest('hex') });
    end = start + frames;
  }
  await story(hold);
  if (busy) throw Error('Await the last hold');
  if (!holds.length) throw Error('No holds');
  await writeFile(join(folder, 'take.json'), JSON.stringify({ fps, size, environment, holds }, null, 2), {
    flag: 'wx',
  });
}
