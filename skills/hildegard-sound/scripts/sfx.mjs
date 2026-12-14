#!/usr/bin/env node
// Free sound effects for Hildegard.
//
//   node sfx.mjs --prompt "door creaks open slowly" --seconds 3 --out door.wav               (TangoFlux Space)
//   node sfx.mjs --engine mmaudio --video clip.mp4 --prompt "footsteps on gravel" --out foley.wav
//   node sfx.mjs --engine freesound --prompt "rain on a tin roof" --seconds 6 --out rain.wav  (needs FREESOUND_API_KEY)
//
// Prints a JSON summary {ok, engine, out, seconds, license, commercial, attribution}. Put `attribution` in the credits.
// Exit codes: 0 ok, 2 bad arguments, 3 engine unavailable (the summary names the next engine), 4 remote failure.
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CliError,
  decodeWav,
  EXIT,
  failure,
  ffmpegConvert,
  finish,
  parseFlags,
  spaceCall,
  uploadable,
} from './audio_io.mjs';

export const FLAGS = {
  prompt: 'string',
  seconds: 'number',
  out: 'string',
  engine: 'string',
  video: 'string',
  negative: 'string',
  help: 'boolean',
};

export const ENGINES = {
  tangoflux: {
    space: 'declare-lab/TangoFlux',
    endpoint: '/predict',
    license:
      'TangoFlux checkpoints: NON-COMMERCIAL research use only (Stability AI Community License terms apply)',
    commercial: false,
    maxSeconds: 30,
    next: 'freesound',
  },
  mmaudio: {
    space: 'hkchengrex/MMAudio',
    endpoint: '/video_to_audio',
    license: 'MMAudio weights CC-BY-NC-4.0: NON-COMMERCIAL',
    commercial: false,
    maxSeconds: 30,
    next: 'tangoflux',
  },
  freesound: {
    license: 'CC0 1.0 (public domain dedication), filtered by the search',
    commercial: true,
    maxSeconds: 60,
    next: 'tangoflux',
  },
};

const USAGE = `usage: node sfx.mjs --prompt "..." --out out.wav [--seconds 4]
  [--engine ${Object.keys(ENGINES).join('|')}] [--video in.mp4 (mmaudio)] [--negative "music"]`;

export function parseArgs(argv) {
  const f = parseFlags(argv, FLAGS);
  const engine = f.engine ?? 'tangoflux';
  const spec = ENGINES[engine];
  if (!spec)
    throw new CliError(EXIT.ARGS, `unknown engine "${engine}"; choose ${Object.keys(ENGINES).join(', ')}`);
  if (f.help) return { help: true, engine };
  if (!f.prompt?.trim()) throw new CliError(EXIT.ARGS, '--prompt is required');
  if (!f.out) throw new CliError(EXIT.ARGS, '--out is required');
  const seconds = f.seconds ?? 4;
  if (seconds <= 0 || seconds > spec.maxSeconds)
    throw new CliError(EXIT.ARGS, `--seconds must be above 0 and at most ${spec.maxSeconds} for ${engine}`);
  if (engine === 'mmaudio' && !f.video?.trim())
    throw new CliError(EXIT.ARGS, 'mmaudio makes foley for a video: give --video');
  if (engine !== 'mmaudio' && f.video !== undefined)
    throw new CliError(EXIT.ARGS, '--video works only with --engine mmaudio');
  if (engine !== 'mmaudio' && f.negative !== undefined)
    throw new CliError(EXIT.ARGS, '--negative works only with --engine mmaudio');
  if (engine === 'mmaudio' ? !/\.(wav|mp4)$/i.test(f.out) : !/\.wav$/i.test(f.out))
    throw new CliError(
      EXIT.ARGS,
      engine === 'mmaudio' ? '--out must end in .wav or .mp4' : '--out must end in .wav',
    );
  return {
    engine,
    prompt: f.prompt.trim(),
    seconds,
    out: f.out,
    video: f.video,
    negative: f.negative ?? 'music',
  };
}

/** Builds the Freesound search URL: CC0 only, duration up to twice the target, best match first. */
export function freesoundUrl(prompt, seconds) {
  const u = new URL('https://freesound.org/apiv2/search/');
  u.searchParams.set('query', prompt);
  u.searchParams.set('filter', `license:"Creative Commons 0" duration:[0.3 TO ${Math.ceil(seconds * 2)}]`);
  u.searchParams.set('fields', 'id,name,username,license,url,duration,previews');
  u.searchParams.set('page_size', '5');
  return u.href;
}

/** Each engine: async (opts, ctx) -> { file: path of the result in ctx.dir, attribution }. */
export const realEngines = {
  async tangoflux(opts, { dir, log }) {
    const { space, endpoint } = ENGINES.tangoflux;
    log(`tangoflux: ${space}${endpoint}, ${opts.seconds} s`);
    const buf = await spaceCall(
      space,
      endpoint,
      async () => ({ prompt: opts.prompt, steps: 25, guidance: 4.5, duration: opts.seconds }),
      log,
    );
    const file = join(dir, 'tangoflux.wav');
    writeFileSync(file, buf);
    return {
      file,
      attribution: `Sound effect generated with TangoFlux (declare-lab), prompt: "${opts.prompt}"`,
    };
  },

  async mmaudio(opts, { dir, log }) {
    const { space, endpoint } = ENGINES.mmaudio;
    log(`mmaudio: ${space}${endpoint}, ${opts.seconds} s of foley for ${opts.video}`);
    const buf = await spaceCall(
      space,
      endpoint,
      async () => ({
        video: await uploadable(opts.video),
        prompt: opts.prompt,
        negative_prompt: opts.negative,
        seed: -1,
        num_steps: 25,
        cfg_strength: 4.5,
        duration: opts.seconds,
      }),
      log,
    );
    const file = join(dir, 'mmaudio.mp4');
    writeFileSync(file, buf);
    return { file, attribution: `Foley generated with MMAudio (hkchengrex), prompt: "${opts.prompt}"` };
  },

  async freesound(opts, { dir, log, env, fetchImpl }) {
    const key = env.FREESOUND_API_KEY;
    if (!key)
      throw new CliError(
        EXIT.UNAVAILABLE,
        'FREESOUND_API_KEY is not set. A free key comes from https://freesound.org/apiv2/apply; set it yourself',
      );
    const auth = { headers: { authorization: `Token ${key}` } };
    const res = await fetchImpl(freesoundUrl(opts.prompt, opts.seconds), auth);
    if (!res.ok) throw new CliError(EXIT.REMOTE, `Freesound search failed: HTTP ${res.status}`);
    const hit = (await res.json()).results?.find((r) => r.license?.includes('publicdomain/zero'));
    if (!hit) throw new CliError(EXIT.REMOTE, `no CC0 sound on Freesound matches "${opts.prompt}"`);
    log(`freesound: "${hit.name}" by ${hit.username} (${hit.url})`);
    const audio = await fetchImpl(hit.previews['preview-hq-mp3']);
    if (!audio.ok) throw new CliError(EXIT.REMOTE, `Freesound preview download failed: HTTP ${audio.status}`);
    const file = join(dir, 'freesound.mp3');
    writeFileSync(file, Buffer.from(await audio.arrayBuffer()));
    return {
      file,
      attribution: `"${hit.name}" by ${hit.username}, ${hit.url}, CC0 1.0 (credit is optional; keep the link)`,
    };
  },
};

/** Runs the CLI. `deps` lets tests swap engines, the log, the environment and conversion. */
export async function main(argv, deps = {}) {
  const engines = deps.engines ?? realEngines;
  const log = deps.log ?? ((m) => process.stderr.write(`${m}\n`));
  const convert = deps.convert ?? ffmpegConvert;
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    log(USAGE);
    const { code, summary } = failure(e, {});
    return finish(summary, code);
  }
  if (opts.help) {
    log(USAGE);
    return EXIT.OK;
  }
  const spec = ENGINES[opts.engine];
  const base = { engine: opts.engine, out: opts.out, license: spec.license, next: spec.next };
  const dir = mkdtempSync(join(deps.tmp ?? tmpdir(), 'hg-sfx-'));
  try {
    const ctx = { dir, log, env: deps.env ?? process.env, fetchImpl: deps.fetch ?? fetch };
    const { file, attribution } = await engines[opts.engine](opts, ctx);
    if (/\.mp4$/i.test(opts.out)) await convert(file, opts.out, ['-c', 'copy']);
    else await convert(file, opts.out, ['-t', String(opts.seconds), '-c:a', 'pcm_s16le']);
    let seconds = opts.seconds;
    if (/\.wav$/i.test(opts.out)) {
      const wav = decodeWav(readFileSync(opts.out));
      seconds = Math.round((wav.channels[0].length / wav.sampleRate) * 100) / 100;
    }
    if (opts.engine !== 'freesound') log(`License: ${spec.license}`);
    return finish(
      {
        ok: true,
        engine: opts.engine,
        out: opts.out,
        seconds,
        license: spec.license,
        commercial: spec.commercial,
        attribution,
      },
      EXIT.OK,
    );
  } catch (e) {
    const { code, summary } = failure(e, base);
    if (code === EXIT.UNAVAILABLE || code === EXIT.REMOTE)
      log(`${opts.engine} failed. Next engine to try: --engine ${spec.next}`);
    return finish(summary, code);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function isDirectEntry() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return fileURLToPath(import.meta.url) === resolve(process.argv[1]);
  }
}

if (isDirectEntry()) {
  process.exitCode = await main(process.argv.slice(2));
  setTimeout(() => process.exit(process.exitCode), 50).unref();
}
