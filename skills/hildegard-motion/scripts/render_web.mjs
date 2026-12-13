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
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      rejectReady(new Error(`Chromium did not open DevTools port within 15 s:\n${stderr.slice(-1000)}`));
    }, 15000);
    proc.on('error', (err) => {
      clearTimeout(timer);
      rejectReady(err);
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      rejectReady(new Error(`Chromium exited early (${code}):\n${stderr.slice(-1000)}`));
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr);
      if (m) {
        clearTimeout(timer);
        const u = new URL(m[1]);
        if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
          proc.kill('SIGKILL');
          rejectReady(new Error(`refusing non-loopback DevTools endpoint: ${m[1]}`));
          return;
        }
        resolveReady({ proc, wsUrl: m[1] });
      }
    });
  });
}

function connectCdp(wsUrl) {
  return new Promise((resolveConn, rejectConn) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();
    ws.addEventListener('open', () => {
      const send = (method, params = {}, sessionId = undefined) =>
        new Promise((res, rej) => {
          const id = nextId++;
          pending.set(id, { res, rej });
          const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
          ws.send(JSON.stringify(payload));
        });
      const waitEvent = (method, sessionId, timeoutMs = 15000) =>
        new Promise((res, rej) => {
          const timer = setTimeout(() => {
            listeners.delete(key);
            rej(new Error(`timed out waiting for ${method}`));
          }, timeoutMs);
          const key = `${sessionId ?? ''}:${method}`;
          listeners.set(key, (params) => {
            clearTimeout(timer);
            listeners.delete(key);
            res(params);
          });
        });
      resolveConn({ ws, send, waitEvent });
    });
    ws.addEventListener('error', (e) => rejectConn(new Error(`DevTools WebSocket error: ${e.message ?? e}`)));
    ws.addEventListener('close', () => {
      for (const { rej } of pending.values()) rej(new Error('DevTools WebSocket closed'));
      pending.clear();
    });
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(`${msg.error.message} (${msg.error.code})`));
        else res(msg.result);
      } else if (msg.method) {
        const key = `${msg.sessionId ?? ''}:${msg.method}`;
        const cb = listeners.get(key);
        if (cb) cb(msg.params);
      }
    });
  });
}

async function writeChunk(stream, buf) {
  if (!stream.write(buf))
    await new Promise((res, rej) => {
      stream.once('drain', res);
      stream.once('error', rej);
    });
}

async function main() {
  const cfg = parseArgs(process.argv.slice(2));
  const ffmpeg = which('ffmpeg');
  if (!ffmpeg) fail('ffmpeg must be on PATH');
  const browser = findBrowser(cfg.browserPath);
  const userDataDir = mkdtempSync(join(tmpdir(), 'hg-render-web-'));
  let proc = null;
  let ws = null;
  try {
    const launched = await startChromium(browser, cfg.width, cfg.height, userDataDir);
    proc = launched.proc;
    const cdp = await connectCdp(launched.wsUrl);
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
          '(async () => { if (document.fonts && document.fonts.ready) await document.fonts.ready; return typeof window.renderAt; })()',
        awaitPromise: true,
        returnByValue: true,
      },
      sessionId,
    );
    if (ready.exceptionDetails) fail(`page init threw: ${ready.exceptionDetails.text}`);
    if (ready.result?.value !== 'function')
      fail('scene HTML must define window.renderAt(t, frameIndex, fps)');

    async function captureFrame(k) {
      const t = k / cfg.fps;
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
    );
    if (cfg.audioPath)
      ffArgs.push(
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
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

    const ff = spawn(ffmpeg, ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    ff.stderr.on('data', (d) => {
      ffErr += d.toString('utf8');
    });
    const ffDone = new Promise((res, rej) => {
      ff.on('error', rej);
      ff.on('close', (code) => {
        if (code === 0) res();
        else rej(new Error(`ffmpeg exited ${code}:\n${ffErr.slice(-1500)}`));
      });
    });

    const hashes = [];
    for (let k = 0; k < cfg.totalFrames; k++) {
      const png = await captureFrame(k);
      if (cfg.hashesPath) hashes.push(createHash('sha256').update(png).digest('hex'));
      await writeChunk(ff.stdin, png);
    }
    ff.stdin.end();
    await ffDone;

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
      if (p.status !== 0) fail(`preview sheet failed:\n${p.stderr}`);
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
    if (ws) {
      try {
        ws.close();
      } catch {}
    }
    if (proc && proc.exitCode === null) {
      proc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 250));
      if (proc.exitCode === null) proc.kill('SIGKILL');
    }
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => fail(err?.message || String(err)));
