// SPDX-License-Identifier: AGPL-3.0-only
// Self-contained for Playwright page.evaluateHandle().
export function sampleFrames() {
  let signal;
  const ready = new Promise((resolve) => {
    signal = resolve;
  });
  const done = new Promise((resolve, reject) => {
    const times = [];
    let frame;
    function stop() {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', stop);
      signal(false);
      reject(new Error('Keep the playtest in the foreground'));
    }
    function tick(time) {
      if (!times.length) signal(true);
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
  // A backgrounded page can fail before the caller awaits the trace.
  done.catch(() => {});
  return { ready, done };
}

export function pacing(times, fps = 60, window = times) {
  if (!Number.isFinite(fps) || fps < 1 || !Array.isArray(times) || times.length < 121) {
    throw new RangeError('Supply a positive target FPS and at least 121 frame timestamps');
  }
  const gaps = [];
  for (const [i, time] of times.entries()) {
    if (!Number.isFinite(time) || (i && time <= times[i - 1])) throw new Error('Invalid frame trace');
    if (i) gaps.push(time - times[i - 1]);
  }
  const start = window[0],
    end = window.at(-1);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > times[0] || end < times.at(-1))
    throw new RangeError('Draw timestamps must fall inside the measured window');
  if (start < times[0]) gaps.push(times[0] - start);
  if (end > times.at(-1)) gaps.push(end - times.at(-1));
  gaps.sort((a, b) => a - b);
  const p95 = gaps[Math.ceil(gaps.length * 0.95) - 1];
  const stalls = gaps.filter((ms) => ms >= 3000 / fps).length;
  return { p95, stalls, ok: p95 <= 1100 / fps && stalls === 0 };
}
