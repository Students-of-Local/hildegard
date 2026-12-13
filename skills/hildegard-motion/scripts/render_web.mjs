#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Render a deterministic HTML/CSS/SVG/Canvas/WebGL scene to MP4 using local Chromium CDP and FFmpeg.
 * Zero npm dependencies (Node >= 22 built-in WebSocket).
 *
 * Usage:
 *   node scripts/render_web.mjs SCENE.html OUT.mp4 --seconds 6 [--fps 30] [--size 1920x1080] [--dpr 1]
 *                               [--audio mix.wav] [--preview sheet.jpg] [--hashes hashes.json]
 *                               [--verify-determinism] [--browser /path/to/chromium]
 *
 * The HTML page must expose `window.renderAt(t, frameIndex, fps)` (sync or async) that sets every visual
 * state purely from `t` (seconds): no Date.now(), no unseeded Math.random(), no CSS transitions, and no
 * background requestAnimationFrame loops.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function fail(msg) {
  process.stderr.write(`render_web.mjs: ${msg}\n`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = {
    fps: 30,
    size: '1920x1080',
    dpr: 1,
    seconds: null,
    audio: null,
    preview: null,
    hashes: null,
    browser: null,
    verifyDeterminism: false,
  };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      process.stdout.write(
        'Usage: node render_web.mjs SCENE.html OUT.mp4 --seconds N [--fps 30] [--size 1920x1080] [--dpr 1] [--audio FILE] [--preview FILE] [--hashes FILE] [--verify-determinism] [--browser PATH]\n',
      );
      process.exit(0);
    } else if (a === '--verify-determinism') {
      opts.verifyDeterminism = true;
    } else if (
      ['--seconds', '--fps', '--size', '--dpr', '--audio', '--preview', '--hashes', '--browser'].includes(a)
    ) {
      if (i + 1 >= argv.length) fail(`missing value for ${a}`);
      opts[a.slice(2)] = argv[++i];
    } else if (a.startsWith('-')) {
      fail(`unknown option: ${a}`);
    } else {
      pos.push(a);
    }
  }
  if (pos.length !== 2) fail('expected SCENE.html and OUT.mp4');
  const htmlPath = resolve(pos[0]);
  const outPath = resolve(pos[1]);
  if (!existsSync(htmlPath) || !statSync(htmlPath).isFile()) fail(`scene file not found: ${htmlPath}`);
  const seconds = Number(opts.seconds);
  if (!Number.isFinite(seconds) || seconds < 0.1 || seconds > 600)
    fail('--seconds must be between 0.1 and 600');
  const fps = Number(opts.fps);
  if (!Number.isInteger(fps) || fps < 1 || fps > 120) fail('--fps must be an integer between 1 and 120');
  const dpr = Number(opts.dpr);
  if (!Number.isFinite(dpr) || dpr < 1 || dpr > 3) fail('--dpr must be between 1 and 3');
  const m = /^(\d+)x(\d+)$/i.exec(String(opts.size));
  if (!m) fail('--size must be WxH, for example 1920x1080');
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (width < 64 || height < 64 || width > 4096 || height > 4096 || width % 2 || height % 2)
    fail('--size dimensions must be even integers between 64 and 4096');
  const totalFrames = Math.round(seconds * fps);
  if (totalFrames < 1 || totalFrames > 36000) fail('frame count must be between 1 and 36000');
  let audioPath = null;
  if (opts.audio !== null) {
    audioPath = resolve(opts.audio);
    if (!existsSync(audioPath) || !statSync(audioPath).isFile()) fail(`audio file not found: ${audioPath}`);
  }
  return {
    htmlPath,
    outPath,
    seconds,
    fps,
    width,
    height,
    dpr,
    totalFrames,
    audioPath,
    previewPath: opts.preview ? resolve(opts.preview) : null,
    hashesPath: opts.hashes ? resolve(opts.hashes) : null,
    browserPath: opts.browser || process.env.HILDEGARD_CHROME || null,
    verifyDeterminism: opts.verifyDeterminism,
  };
}

function which(name) {
  const cmd = process.platform === 'win32' ? 'where' : 'which';
  const r = spawnSync(cmd, [name], { encoding: 'utf8' });
  if (r.status === 0) {
    const first = r.stdout.split(/\r?\n/).find((l) => l.trim());
    if (first && existsSync(first.trim())) return first.trim();
  }
  return null;
}

function findBrowser(explicit) {
  if (explicit) {
    if (!existsSync(explicit)) fail(`browser not found: ${explicit}`);
    return explicit;
  }
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'msedge']) {
    const p = which(name);
    if (p) return p;
  }
  const fixed =
    process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]
      : process.platform === 'win32'
        ? [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          ]
        : ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  for (const p of fixed) if (existsSync(p)) return p;
  fail('no Chromium/Chrome/Edge binary found on PATH; pass --browser or install Chromium');
}

function startChromium(browser, width, height, userDataDir) {
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--mute-audio',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--force-color-profile=srgb',
    `--window-size=${width},${height}`,
    'about:blank',
  ];
  const proc = spawn(browser, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  return new Promise((resolveReady, rejectReady) => {
    let stderr = '';
    let settled = false;
    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      proc.stderr.off('data', onData);
      proc.stderr.resume();
      if (err) rejectReady(err);
      else resolveReady(val);
    };
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      finish(new Error(`Chromium did not open DevTools port within 30 s:\n${stderr.slice(-1000)}`));
    }, 30000);
    const onData = (chunk) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 16384) stderr = stderr.slice(-8192);
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr);
      if (m) {
        const u = new URL(m[1]);
        if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
          proc.kill('SIGKILL');
          finish(new Error(`refusing non-loopback DevTools endpoint: ${m[1]}`));
          return;
        }
        finish(null, { proc, wsUrl: m[1] });
      }
    };
    proc.on('error', (err) => finish(err));
    proc.on('exit', (code) => finish(new Error(`Chromium exited early (${code}):\n${stderr.slice(-1000)}`)));
    proc.stderr.on('data', onData);
  });
}

function connectCdp(wsUrl) {
  return new Promise((resolveConn, rejectConn) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();
    const rejectAll = (err) => {
      for (const { timer, rej } of pending.values()) {
        clearTimeout(timer);
        rej(err);
      }
      pending.clear();
      for (const { timer, rej } of listeners.values()) {
        clearTimeout(timer);
        rej(err);
      }
      listeners.clear();
    };
    ws.addEventListener('open', () => {
      const send = (method, params = {}, sessionId = undefined, timeoutMs = 30000) =>
        new Promise((res, rej) => {
          const id = nextId++;
          const timer = setTimeout(() => {
            pending.delete(id);
            rej(new Error(`CDP call timed out after ${timeoutMs} ms: ${method}`));
          }, timeoutMs);
          pending.set(id, { res, rej, timer });
          const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
          ws.send(JSON.stringify(payload));
        });
      const waitEvent = (method, sessionId, timeoutMs = 15000) =>
        new Promise((res, rej) => {
          const key = `${sessionId ?? ''}:${method}`;
          const timer = setTimeout(() => {
            listeners.delete(key);
            rej(new Error(`timed out waiting for ${method}`));
          }, timeoutMs);
          listeners.set(key, {
            timer,
            rej,
            cb: (params) => {
              clearTimeout(timer);
              listeners.delete(key);
              res(params);
            },
          });
        });
      resolveConn({ ws, send, waitEvent });
    });
    ws.addEventListener('error', (e) => rejectConn(new Error(`DevTools WebSocket error: ${e.message ?? e}`)));
    ws.addEventListener('close', () => rejectAll(new Error('DevTools WebSocket closed')));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej, timer } = pending.get(msg.id);
        clearTimeout(timer);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(`${msg.error.message} (${msg.error.code})`));
        else res(msg.result);
      } else if (msg.method) {
        const key = `${msg.sessionId ?? ''}:${msg.method}`;
        const entry = listeners.get(key);
        if (entry) entry.cb(msg.params);
      }
    });
  });
}

function writeChunk(stream, buf) {
  return new Promise((res, rej) => {
    const onError = (err) => {
      stream.off('drain', onDrain);
      rej(err);
    };
    const onDrain = () => {
      stream.off('error', onError);
      res();
    };
    stream.once('error', onError);
    if (stream.write(buf)) {
      stream.off('error', onError);
      res();
    } else {
      stream.once('drain', onDrain);
    }
  });
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  try {
    child.kill('SIGTERM');
  } catch {
    return;
  }
  await new Promise((r) => {
    const timer = setTimeout(r, 300);
    child.once('exit', () => {
      clearTimeout(timer);
      r();
    });
  });
  if (child.exitCode === null && child.signalCode === null) {
    try {
      child.kill('SIGKILL');
    } catch {}
    await new Promise((r) => {
      const timer = setTimeout(r, 300);
      child.once('exit', () => {
        clearTimeout(timer);
        r();
      });
    });
  }
}

async function main() {
  const cfg = parseArgs(process.argv.slice(2));
  const ffmpeg = which('ffmpeg');
  if (!ffmpeg) fail('ffmpeg must be on PATH');
  const browser = findBrowser(cfg.browserPath);
  const userDataDir = mkdtempSync(join(tmpdir(), 'hg-render-web-'));
  let proc = null;
  let ff = null;
  let ws = null;
  let cdpRef = null;
  try {
    const launched = await startChromium(browser, cfg.width, cfg.height, userDataDir);
    proc = launched.proc;
    const cdp = await connectCdp(launched.wsUrl);
    cdpRef = cdp;
    ws = cdp.ws;

    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send(
      'Emulation.setDeviceMetricsOverride',
      {
        width: cfg.width,
        height: cfg.height,
        deviceScaleFactor: cfg.dpr,
        mobile: false,
      },
      sessionId,
    );

    const loaded = cdp.waitEvent('Page.loadEventFired', sessionId, 20000);
    await cdp.send('Page.navigate', { url: pathToFileURL(cfg.htmlPath).href }, sessionId);
    await loaded;

    const ready = await cdp.send(
      'Runtime.evaluate',
      {
        expression:
          '(async () => { if (document.fonts && document.fonts.ready) await document.fonts.ready; return { fn: typeof window.renderAt, canvasFast: Boolean(window.__hildegardCanvas && typeof window.__hildegardCanvas.toDataURL === "function") }; })()',
        awaitPromise: true,
        returnByValue: true,
      },
      sessionId,
    );
    if (ready.exceptionDetails) throw new Error(`page init threw: ${ready.exceptionDetails.text}`);
    if (ready.result?.value?.fn !== 'function')
      throw new Error('scene HTML must define window.renderAt(t, frameIndex, fps)');
    const canvasFast = Boolean(ready.result?.value?.canvasFast);

    async function captureFrame(k) {
      const t = k / cfg.fps;
      if (canvasFast) {
        const ev = await cdp.send(
          'Runtime.evaluate',
          {
            expression: `Promise.resolve(window.renderAt(${t.toFixed(9)}, ${k}, ${cfg.fps})).then(() => window.__hildegardCanvas.toDataURL('image/png'))`,
            awaitPromise: true,
            returnByValue: true,
          },
          sessionId,
        );
        if (ev.exceptionDetails) {
          const desc = ev.exceptionDetails.exception?.description || ev.exceptionDetails.text;
          throw new Error(`window.renderAt(${t.toFixed(4)}, ${k}) threw: ${desc}`);
        }
        const dataUrl = ev.result?.value;
        if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
          throw new Error(`window.__hildegardCanvas.toDataURL() did not return a PNG at frame ${k}`);
        }
        return Buffer.from(dataUrl.slice(22), 'base64');
      }
      const ev = await cdp.send(
        'Runtime.evaluate',
        {
          expression: `Promise.resolve(window.renderAt(${t.toFixed(9)}, ${k}, ${cfg.fps})).then(() => true)`,
          awaitPromise: true,
          returnByValue: true,
        },
        sessionId,
      );
      if (ev.exceptionDetails) {
        const desc = ev.exceptionDetails.exception?.description || ev.exceptionDetails.text;
        throw new Error(`window.renderAt(${t.toFixed(4)}, ${k}) threw: ${desc}`);
      }
      const shot = await cdp.send(
        'Page.captureScreenshot',
        {
          format: 'png',
          clip: { x: 0, y: 0, width: cfg.width, height: cfg.height, scale: 1 },
        },
        sessionId,
      );
      return Buffer.from(shot.data, 'base64');
    }

    if (cfg.verifyDeterminism) {
      const probes = [...new Set([0, Math.floor((cfg.totalFrames - 1) / 2), cfg.totalFrames - 1])];
      const first = new Map();
      for (const k of probes)
        first.set(
          k,
          createHash('sha256')
            .update(await captureFrame(k))
            .digest('hex'),
        );
      for (const k of [...probes].reverse()) {
        const h2 = createHash('sha256')
          .update(await captureFrame(k))
          .digest('hex');
        if (h2 !== first.get(k))
          throw new Error(
            `non-deterministic frame ${k}: ${first.get(k)} != ${h2} (remove Date.now, Math.random, CSS transitions, or rAF loops)`,
          );
      }
    }

    const ffArgs = [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-framerate',
      String(cfg.fps),
      '-i',
      '-',
    ];
    if (cfg.audioPath) ffArgs.push('-i', cfg.audioPath);
    ffArgs.push(
      '-vf',
      `scale=${cfg.width}:${cfg.height}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_range',
      'tv',
    );
    if (cfg.audioPath)
      ffArgs.push(
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-af',
        'apad',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ar',
        '48000',
        '-shortest',
      );
    else ffArgs.push('-an');
    ffArgs.push('-movflags', '+faststart', cfg.outPath);

    ff = spawn(ffmpeg, ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    let ffExitError = null;
    ff.stderr.on('data', (d) => {
      ffErr += d.toString('utf8');
      if (ffErr.length > 16384) ffErr = ffErr.slice(-8192);
    });
    ff.stdin.on('error', (err) => {
      if (!ffExitError) ffExitError = err;
    });
    const ffDone = new Promise((res) => {
      ff.on('error', (err) => {
        if (!ffExitError) ffExitError = err;
        res();
      });
      ff.on('close', (code) => {
        if (code !== 0 && !ffExitError)
          ffExitError = new Error(`ffmpeg exited ${code}:\n${ffErr.slice(-1500)}`);
        res();
      });
    });

    const hashes = [];
    for (let k = 0; k < cfg.totalFrames; k++) {
      if (ffExitError) break;
      const png = await captureFrame(k);
      if (ffExitError) break;
      if (cfg.hashesPath) hashes.push(createHash('sha256').update(png).digest('hex'));
      try {
        await writeChunk(ff.stdin, png);
      } catch (err) {
        if (!ffExitError) ffExitError = err;
        break;
      }
    }
    try {
      ff.stdin.end();
    } catch {}
    await ffDone;
    if (ffExitError) throw ffExitError;

    if (cfg.hashesPath) {
      writeFileSync(
        cfg.hashesPath,
        `${JSON.stringify(
          {
            width: cfg.width,
            height: cfg.height,
            fps: cfg.fps,
            frames: cfg.totalFrames,
            hashes,
          },
          null,
          2,
        )}\n`,
      );
    }

    if (cfg.previewPath) {
      const step = Math.max(1, Math.floor(cfg.totalFrames / 8));
      const p = spawnSync(
        ffmpeg,
        [
          '-hide_banner',
          '-v',
          'error',
          '-y',
          '-i',
          cfg.outPath,
          '-vf',
          `select='not(mod(n\\,${step}))',scale=480:-2,tile=4x2`,
          '-frames:v',
          '1',
          '-q:v',
          '2',
          cfg.previewPath,
        ],
        { encoding: 'utf8' },
      );
      if (p.status !== 0) throw new Error(`preview sheet failed:\n${p.stderr}`);
    }

    process.stdout.write(
      `${JSON.stringify({
        ok: true,
        output: cfg.outPath,
        width: cfg.width,
        height: cfg.height,
        fps: cfg.fps,
        frames: cfg.totalFrames,
        seconds: Number((cfg.totalFrames / cfg.fps).toFixed(3)),
        determinism_verified: cfg.verifyDeterminism,
        preview: cfg.previewPath,
      })}\n`,
    );
  } finally {
    if (cdpRef) {
      try {
        await cdpRef.send('Browser.close', {}, undefined, 2000);
      } catch {}
    }
    if (ws) {
      try {
        ws.close();
      } catch {}
    }
    await stopChild(ff);
    await stopChild(proc);
    for (let attempt = 0; attempt < 20; attempt++) {
      try {
        rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
  }
}

main().catch((err) => fail(err?.message || String(err)));
