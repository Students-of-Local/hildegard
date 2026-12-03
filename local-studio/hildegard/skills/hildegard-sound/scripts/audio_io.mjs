// Shared helpers for voice.mjs and sfx.mjs: flag parsing, exit codes, WAV read and write, the dependency cache,
// Hugging Face Space calls and ffmpeg. Node 22 or newer, no imports outside node: until a remote engine needs one.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const EXIT = { OK: 0, ARGS: 2, UNAVAILABLE: 3, REMOTE: 4 };

/** An error that carries its exit code and extra fields for the JSON summary. */
export class CliError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.code = code;
    this.extra = extra;
  }
}

/**
 * Parses `--name value`, `--name=value` and boolean `--flag`. `spec` maps a flag name to 'string', 'number' or
 * 'boolean'. Unknown flags, missing values and bad numbers throw CliError(EXIT.ARGS).
 */
export function parseFlags(argv, spec) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) throw new CliError(EXIT.ARGS, `unexpected argument: ${arg}`);
    const eq = arg.indexOf('=');
    const name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    const type = spec[name];
    if (!type) throw new CliError(EXIT.ARGS, `unknown flag: --${name}`);
    if (type === 'boolean') {
      if (eq !== -1) throw new CliError(EXIT.ARGS, `--${name} takes no value`);
      out[name] = true;
      continue;
    }
    let value;
    if (eq !== -1) value = arg.slice(eq + 1);
    else {
      value = argv[i + 1];
      if (value === undefined || value.startsWith('--'))
        throw new CliError(EXIT.ARGS, `--${name} needs a value`);
      i++;
    }
    if (type === 'number') {
      const n = Number(value);
      if (!Number.isFinite(n)) throw new CliError(EXIT.ARGS, `--${name} must be a number, got "${value}"`);
      out[name] = n;
    } else out[name] = value;
  }
  return out;
}

/** Reads a RIFF WAV (PCM 8, 16, 24 or 32 bit, or 32-bit float) into per-channel Float32Arrays. */
export function decodeWav(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  if (b.length < 12 || b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE')
    throw new Error('not a WAV file');
  let fmt = null;
  let pos = 12;
  while (pos + 8 <= b.length) {
    const id = b.toString('ascii', pos, pos + 4);
    let size = b.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === 'fmt ') {
      let format = b.readUInt16LE(body);
      if (format === 0xfffe) format = b.readUInt16LE(body + 24);
      fmt = {
        format,
        channels: b.readUInt16LE(body + 2),
        sampleRate: b.readUInt32LE(body + 4),
        bits: b.readUInt16LE(body + 14),
      };
    } else if (id === 'data') {
      if (!fmt) throw new Error('WAV data chunk before fmt chunk');
      if (size === 0xffffffff || body + size > b.length) size = b.length - body;
      const bytes = fmt.bits / 8;
      const frames = Math.floor(size / (bytes * fmt.channels));
      const channels = Array.from({ length: fmt.channels }, () => new Float32Array(frames));
      for (let f = 0; f < frames; f++) {
        for (let c = 0; c < fmt.channels; c++) {
          const o = body + (f * fmt.channels + c) * bytes;
          let v;
          if (fmt.format === 3 && fmt.bits === 32) v = b.readFloatLE(o);
          else if (fmt.format === 1 && fmt.bits === 16) v = b.readInt16LE(o) / 32768;
          else if (fmt.format === 1 && fmt.bits === 24) v = b.readIntLE(o, 3) / 8388608;
          else if (fmt.format === 1 && fmt.bits === 32) v = b.readInt32LE(o) / 2147483648;
          else if (fmt.format === 1 && fmt.bits === 8) v = (b.readUInt8(o) - 128) / 128;
          else throw new Error(`unsupported WAV encoding (format ${fmt.format}, ${fmt.bits} bit)`);
          channels[c][f] = v;
        }
      }
      return { sampleRate: fmt.sampleRate, channels };
    }
    pos = body + size + (size % 2);
  }
  throw new Error('WAV file has no data chunk');
}

/** Writes mono or multichannel Float32Arrays as a 16-bit PCM WAV. */
export function encodeWav(channels, sampleRate) {
  const chans = Array.isArray(channels) ? channels : [channels];
  const frames = chans[0].length;
  const dataSize = frames * chans.length * 2;
  const b = Buffer.alloc(44 + dataSize);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(36 + dataSize, 4);
  b.write('WAVEfmt ', 8, 'ascii');
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(chans.length, 22);
  b.writeUInt32LE(sampleRate, 24);
  b.writeUInt32LE(sampleRate * chans.length * 2, 28);
  b.writeUInt16LE(chans.length * 2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36, 'ascii');
  b.writeUInt32LE(dataSize, 40);
  let o = 44;
  for (let f = 0; f < frames; f++) {
    for (const ch of chans) {
      const v = Math.max(-1, Math.min(1, ch[f]));
      b.writeInt16LE(Math.round(v < 0 ? v * 32768 : v * 32767), o);
      o += 2;
    }
  }
  return b;
}

/** Averages channels into one. */
export function toMono(channels) {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i] += ch[i] / channels.length;
  return out;
}

/** Joins mono clips with `gapSeconds` of silence between them. */
export function joinClips(clips, sampleRate, gapSeconds = 0.12) {
  const gap = Math.round(gapSeconds * sampleRate);
  const total = clips.reduce((n, c) => n + c.length, 0) + gap * Math.max(0, clips.length - 1);
  const out = new Float32Array(total);
  let o = 0;
  clips.forEach((c, i) => {
    out.set(c, o);
    o += c.length + (i < clips.length - 1 ? gap : 0);
  });
  return out;
}

/** Finds an executable on PATH, or null. */
export function which(cmd, env = process.env) {
  for (const dir of (env.PATH || '').split(delimiter)) {
    if (!dir) continue;
    const p = join(dir, cmd);
    if (existsSync(p)) return p;
  }
  return null;
}

/** Runs a program and resolves with stdout; rejects with stderr in the message. */
export function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 64 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      if (err)
        reject(
          new Error(
            `${cmd} failed: ${String(stderr || err.message)
              .trim()
              .slice(-600)}`,
          ),
        );
      else resolve(stdout);
    });
  });
}

/** Converts any media file ffmpeg reads into a WAV (or the format `out`'s extension names). */
export async function ffmpegConvert(input, out, extra = []) {
  if (!which('ffmpeg')) throw new CliError(EXIT.UNAVAILABLE, 'ffmpeg is not on PATH; install ffmpeg first');
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, ...extra, out]);
}

export const CACHE_DIR = process.env.HILDEGARD_VOICE_CACHE || join(homedir(), '.cache', 'hildegard-voice');

/**
 * Makes sure `pkgs` (name -> exact version) are installed in the cache folder, installing them with npm on first use.
 * `--ignore-scripts` skips native builds no engine here needs (sharp); onnxruntime-node ships its CPU library.
 */
export async function ensureCache(pkgs, log, dir = CACHE_DIR) {
  const missing = Object.entries(pkgs).filter(([name, version]) => {
    const p = join(dir, 'node_modules', name, 'package.json');
    return !existsSync(p) || JSON.parse(readFileSync(p, 'utf8')).version !== version;
  });
  if (missing.length === 0) return dir;
  if (!which('npm'))
    throw new CliError(EXIT.UNAVAILABLE, 'npm is not on PATH, so the engine cannot be installed');
  mkdirSync(dir, { recursive: true });
  const pj = join(dir, 'package.json');
  if (!existsSync(pj))
    writeFileSync(
      pj,
      `${JSON.stringify({ name: 'hildegard-voice-cache', private: true, type: 'module' })}\n`,
    );
  const specs = missing.map(([n, v]) => `${n}@${v}`);
  log(`First run: installing ${specs.join(', ')} into ${dir} (npm, one time).`);
  try {
    await run('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', '--prefix', dir, ...specs]);
  } catch (e) {
    throw new CliError(EXIT.UNAVAILABLE, `npm install failed: ${e.message}`);
  }
  return dir;
}

/** Imports an ES module installed in the cache folder by its package entry file. */
export async function importFromCache(relPath, dir = CACHE_DIR) {
  return import(pathToFileURL(join(dir, 'node_modules', relPath)).href);
}

export const GRADIO_CLIENT = { '@gradio/client': '2.9.0' };

/**
 * Calls a Hugging Face Space endpoint and returns the first output's file as a Buffer. A failed connection is
 * EXIT.UNAVAILABLE (the Space is asleep, paused or private); a failed prediction (quota, input, runtime) is
 * EXIT.REMOTE. Calls are anonymous: these scripts read no tokens or keys from files.
 */
export async function spaceCall(space, endpoint, payload, log) {
  await ensureCache(GRADIO_CLIENT, log);
  const { Client } = await importFromCache('@gradio/client/dist/index.js');
  let client;
  try {
    client = await Client.connect(space);
  } catch (e) {
    throw new CliError(EXIT.UNAVAILABLE, `Space ${space} is not reachable: ${e.message}`);
  }
  let result;
  try {
    result = await client.predict(endpoint, await payload(client));
  } catch (e) {
    const msg = e?.message || (typeof e === 'object' ? JSON.stringify(e) : String(e));
    throw new CliError(EXIT.REMOTE, `Space ${space}${endpoint} failed: ${msg}`);
  }
  const file = Array.isArray(result?.data) ? result.data[0] : null;
  const url = file?.url || file?.video?.url;
  if (!url) throw new CliError(EXIT.REMOTE, `Space ${space}${endpoint} returned no file`);
  const res = await fetch(url);
  if (!res.ok) throw new CliError(EXIT.REMOTE, `downloading the result failed: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Loads the cached client's handle_file, for uploading a local file to a Space. */
export async function uploadable(path) {
  const { handle_file } = await importFromCache('@gradio/client/dist/index.js');
  return handle_file(new Blob([readFileSync(path)]));
}

/** Prints the JSON summary on stdout and returns the exit code. */
export function finish(summary, code) {
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  return code;
}

/** Turns any thrown value into the failure summary and exit code. */
export function failure(e, base) {
  if (e instanceof CliError)
    return { code: e.code, summary: { ok: false, ...base, error: e.message, ...e.extra } };
  return { code: EXIT.REMOTE, summary: { ok: false, ...base, error: e?.message || String(e) } };
}
