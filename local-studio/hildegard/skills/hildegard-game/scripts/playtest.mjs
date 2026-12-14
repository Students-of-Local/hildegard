// SPDX-License-Identifier: AGPL-3.0-only
// Self-contained for Playwright page.evaluate().
export function sampleFrames() {
  return new Promise((resolve, reject) => {
    const times = [];
    let frame;
    function stop() {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', stop);
      reject(new Error('Keep the playtest in the foreground'));
    }
    function tick(time) {
      times.push(time);
      if (time - times[0] < 6000) frame = requestAnimationFrame(tick);
      else {
        document.removeEventListener('visibilitychange', stop);
        resolve(times);
      }
    }
    if (document.hidden) return stop();
    document.addEventListener('visibilitychange', stop);
    frame = requestAnimationFrame(tick);
  });
}

export function pacing(times, fps = 60) {
  if (!Number.isFinite(fps) || fps < 1 || !Array.isArray(times) || times.length < 121) {
    throw new RangeError('Supply a positive target FPS and at least 121 frame timestamps');
  }
  const gaps = [];
  for (const [i, time] of times.entries()) {
    if (!Number.isFinite(time) || (i && time <= times[i - 1])) throw new Error('Invalid frame trace');
    if (i) gaps.push(time - times[i - 1]);
  }
  gaps.sort((a, b) => a - b);
  const p95 = gaps[Math.ceil(gaps.length * 0.95) - 1];
  const stalls = gaps.filter((ms) => ms >= 3000 / fps).length;
  return { p95, stalls, ok: p95 <= 1100 / fps && stalls === 0 };
}
