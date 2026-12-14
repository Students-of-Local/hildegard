#!/usr/bin/env node
// Free text to speech for Hildegard. Default engine: Kokoro-82M on this computer's CPU (kokoro-js, Apache-2.0).
// Remote engines call free Hugging Face Spaces. Voice cloning (--ref) needs --consent.
//
//   node voice.mjs --text "Hello." --out hello.wav
//   node voice.mjs --file script.txt --out vo.wav --voice am_michael --speed 0.95
//   node voice.mjs --engine chatterbox --text "..." --out vo.wav
//   node voice.mjs --engine f5 --ref me.wav --ref-text "what I said" --consent "my own voice" --text "..." --out vo.wav
//   node voice.mjs --list-voices [--engine kokoro]
//
// Prints a JSON summary {ok, engine, voice, out, seconds, license, ...}. Exit codes: 0 ok, 2 bad arguments,
// 3 engine unavailable (the summary names the next engine to try), 4 remote failure.
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CliError,
  decodeWav,
  EXIT,
  encodeWav,
  ensureCache,
  failure,
  ffmpegConvert,
  finish,
  importFromCache,
  joinClips,
  parseFlags,
  run,
  spaceCall,
  toMono,
  uploadable,
  which,
} from './audio_io.mjs';
import { normalizeAmericanNarration } from './pronounce.mjs';

export const FLAGS = {
  text: 'string',
  file: 'string',
  out: 'string',
  engine: 'string',
  voice: 'string',
  speed: 'number',
  url: 'string',
  model: 'string',
  ref: 'string',
  'ref-text': 'string',
  consent: 'string',
  accent: 'string',
  lexicon: 'string',
  'no-pronounce': 'boolean',
  'audit-pronunciation': 'boolean',
  'list-voices': 'boolean',
  help: 'boolean',
};

export const CONSENT_RULE =
  'Voice cloning rule: clone only your own voice, or a voice whose owner gave you written consent for this use. ' +
  'Keep that consent on file, and label the result as an AI voice wherever it is published. ' +
  'Pass --consent "<whose voice and how they consented>" to confirm.';

export const EDGE_CAVEAT =
  'edge-tts uses the online voice service behind Microsoft Edge Read Aloud. It has no public API agreement, and ' +
  "Microsoft's terms may not allow this use or commercial use. Use it for drafts; use kokoro for anything you publish.";

/** Kokoro-82M voices with the model card's grade (A best). Same list for kokoro and space-kokoro. */
export const KOKORO_VOICES = {
  af_heart: 'en-us female A',
  af_bella: 'en-us female A-',
  af_nicole: 'en-us female B- (whispery)',
  af_aoede: 'en-us female C+',
  af_kore: 'en-us female C+',
  af_sarah: 'en-us female C+',
  af_alloy: 'en-us female C',
  af_nova: 'en-us female C',
  af_sky: 'en-us female C-',
  af_jessica: 'en-us female D',
  af_river: 'en-us female D',
  am_fenrir: 'en-us male C+',
  am_michael: 'en-us male C+',
  am_puck: 'en-us male C+',
  am_echo: 'en-us male D',
  am_eric: 'en-us male D',
  am_liam: 'en-us male D',
  am_onyx: 'en-us male D',
  am_santa: 'en-us male D-',
  am_adam: 'en-us male F+',
  bf_emma: 'en-gb female B-',
  bf_isabella: 'en-gb female C',
  bf_alice: 'en-gb female D',
  bf_lily: 'en-gb female D',
  bm_fable: 'en-gb male C',
  bm_george: 'en-gb male C',
  bm_lewis: 'en-gb male D+',
  bm_daniel: 'en-gb male D',
};

/** Recommended natural multilingual Edge CDN voices (far less robotic than legacy single-locale voices). */
export const EDGE_NATURAL_VOICES = [
  'en-US-AndrewMultilingualNeural',
  'en-US-BrianMultilingualNeural',
  'en-US-AvaMultilingualNeural',
  'en-US-EmmaMultilingualNeural',
];

/** Strict SOTA-first quality ladder used by `--engine auto`. Never degrades silently to kokoro, espeak, or Web Speech. */
export const AUTO_ORDER = ['local', 'chatterbox', 'edge'];

/** Engine facts. `maxChars` is the chunk size; `next` is what to try when this engine is unavailable. */
export const ENGINES = {
  auto: {
    license: 'Selected SOTA engine (local loopback neural TTS -> chatterbox -> edge multilingual neural)',
    commercial: false,
    defaultVoice: 'auto',
    maxChars: 280,
    clones: false,
    speed: true,
    next: 'none',
  },
  kokoro: {
    license: 'Apache-2.0 (Kokoro-82M weights and kokoro-js)',
    commercial: true,
    defaultVoice: 'af_heart',
    maxChars: 300,
    clones: false,
    speed: true,
    next: 'space-kokoro',
  },
  local: {
    license:
      'Self-hosted local OpenAI-compatible TTS endpoint (loopback only: Chatterbox, Qwen3-TTS, Orpheus 3B, F5-TTS, Dia)',
    commercial: true,
    defaultVoice: 'default',
    maxChars: 450,
    clones: false,
    speed: true,
    next: 'chatterbox',
  },
  'space-kokoro': {
    // A CPU duplicate first (no ZeroGPU quota), then a ZeroGPU one. The official hexgrad/Kokoro-TTS closes its API.
    spaces: [
      { space: 'Pendrokar/Kokoro-TTS', endpoint: '/predict' },
      { space: 'hysts-mcp/Kokoro-TTS', endpoint: '/generate' },
    ],
    license: 'Apache-2.0 (Kokoro-82M); runs on a free Hugging Face Space',
    commercial: true,
    defaultVoice: 'af_heart',
    maxChars: 400,
    clones: false,
    speed: true,
    next: 'chatterbox',
  },
  chatterbox: {
    space: 'ResembleAI/chatterbox',
    endpoint: '/generate_tts_audio',
    license: 'MIT (Resemble AI Chatterbox); output carries a Perth watermark',
    commercial: true,
    defaultVoice: 'space-default',
    maxChars: 280,
    clones: true,
    speed: false,
    next: 'edge',
  },
  f5: {
    space: 'mrfakename/E2-F5-TTS',
    endpoint: '/predict',
    license: 'CC-BY-NC-4.0 (F5-TTS weights): NON-COMMERCIAL',
    commercial: false,
    defaultVoice: 'ref',
    maxChars: 400,
    clones: true,
    needsRef: true,
    speed: false,
    next: 'chatterbox',
  },
  edge: {
    license:
      'edge-tts is LGPL-3.0; the voices are Microsoft online service output (terms unclear, see caveat)',
    commercial: false,
    defaultVoice: 'en-US-AndrewMultilingualNeural',
    maxChars: Number.POSITIVE_INFINITY,
    clones: false,
    speed: true,
    next: 'chatterbox',
  },
};

const USAGE = `usage: node voice.mjs (--text "..." | --file script.txt) --out out.wav
  [--engine ${Object.keys(ENGINES).join('|')}] [--voice af_heart] [--speed 1]
  [--accent en-US] [--lexicon custom.json] [--no-pronounce] [--audit-pronunciation]
  [--url http://127.0.0.1:8880/v1/audio/speech] [--model default]
  [--ref ref.wav --ref-text "..." --consent "I own this voice"]
  node voice.mjs --list-voices [--engine auto]`;

/** Validates flags into options. Throws CliError(EXIT.ARGS) with the reason. */
export function parseArgs(argv, env = process.env) {
  const f = parseFlags(argv, FLAGS);
  const engine = f.engine ?? 'kokoro';
  const spec = ENGINES[engine];
  if (!spec)
    throw new CliError(EXIT.ARGS, `unknown engine "${engine}"; choose ${Object.keys(ENGINES).join(', ')}`);
  if (f.help) return { help: true, engine };
  if (f['list-voices']) return { listVoices: true, engine };
  if ((f.text === undefined) === (f.file === undefined))
    throw new CliError(EXIT.ARGS, 'give exactly one of --text or --file');
  if (!f['audit-pronunciation']) {
    if (!f.out) throw new CliError(EXIT.ARGS, '--out is required');
    if (!/\.wav$/i.test(f.out)) throw new CliError(EXIT.ARGS, '--out must end in .wav');
  }
  if (f.speed !== undefined && !spec.speed)
    throw new CliError(EXIT.ARGS, `engine ${engine} does not support --speed`);
  const speed = f.speed ?? 1;
  if (speed < 0.5 || speed > 2) throw new CliError(EXIT.ARGS, '--speed must be between 0.5 and 2');
  if (f['ref-text'] !== undefined && f.ref === undefined)
    throw new CliError(EXIT.ARGS, '--ref-text needs --ref');
  if (f['ref-text'] !== undefined && engine !== 'f5')
    throw new CliError(EXIT.ARGS, '--ref-text works only with --engine f5');
  if (f.ref !== undefined) {
    if (!f.ref.trim()) throw new CliError(EXIT.ARGS, '--ref needs a nonempty file path');
    if (!spec.clones)
      throw new CliError(EXIT.ARGS, `engine ${engine} does not clone voices; use chatterbox or f5`);
    if (!f.consent?.trim())
      throw new CliError(EXIT.ARGS, `--ref clones a voice and needs --consent. ${CONSENT_RULE}`);
  }
  if (spec.needsRef && f.ref === undefined)
    throw new CliError(
      EXIT.ARGS,
      `engine ${engine} clones a reference voice: give --ref and --consent, optionally --ref-text`,
    );
  for (const key of ['voice', 'model']) {
    if (f[key] !== undefined && !f[key].trim()) throw new CliError(EXIT.ARGS, `--${key} must not be empty`);
  }
  const voice = f.voice ?? spec.defaultVoice;
  if (spec.clones && voice !== spec.defaultVoice)
    throw new CliError(EXIT.ARGS, `engine ${engine} does not select named voices with --voice`);
  if ((engine === 'kokoro' || engine === 'space-kokoro') && !KOKORO_VOICES[voice])
    throw new CliError(EXIT.ARGS, `unknown Kokoro voice "${voice}"; run with --list-voices`);
  const localOnly = f.url !== undefined || f.model !== undefined;
  if (localOnly && engine !== 'local' && engine !== 'auto')
    throw new CliError(EXIT.ARGS, '--model and --url work only with --engine local or auto');
  let url = f.url ?? env.HILDEGARD_LOCAL_TTS_URL ?? 'http://127.0.0.1:8880/v1/audio/speech';
  if (engine === 'local' || engine === 'auto') {
    url = validateLocalTtsUrl(url);
  }
  const model = f.model ?? env.HILDEGARD_LOCAL_TTS_MODEL ?? 'default';
  if (engine === 'auto' && model.trim().toLowerCase() === 'kokoro') {
    throw new CliError(
      EXIT.ARGS,
      '--engine auto refuses --model kokoro; use a local SOTA neural model or pass --engine local explicitly',
    );
  }
  return {
    engine,
    text: f.text,
    file: f.file,
    out: f.out,
    voice,
    speed,
    url,
    model,
    localOnly,
    ref: f.ref,
    refText: f['ref-text'] ?? '',
    consent: f.consent?.trim(),
    accent: f.accent ?? 'en-US',
    lexicon: f.lexicon,
    noPronounce: Boolean(f['no-pronounce']),
    auditPronunciation: Boolean(f['audit-pronunciation']),
  };
}

/**
 * Splits text into chunks of at most `maxChars`: first at sentence ends and blank lines, then long sentences at
 * commas, semicolons and colons, then at spaces. Neighboring short sentences share a chunk.
 */

function validateLocalTtsUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new CliError(EXIT.ARGS, `invalid --url "${url}"`);
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.username || parsed.password) {
    throw new CliError(EXIT.ARGS, '--url for local TTS must not contain credentials');
  }
  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    (host !== '127.0.0.1' && host !== 'localhost' && host !== '[::1]' && host !== '::1')
  ) {
    throw new CliError(
      EXIT.ARGS,
      `--url for local TTS must point to loopback (127.0.0.1 or localhost), got "${url}"`,
    );
  }
  return parsed.href;
}
export function splitText(text, maxChars = 300) {
  const clean = text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (!clean) return [];
  const sentences = clean
    .split(/\n\s*\n|(?<=[.!?…]["')\]”’]*)\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const pieces = [];
  for (const s of sentences) {
    if (s.length <= maxChars) {
      pieces.push(s);
      continue;
    }
    for (const clause of s.split(/(?<=[,;:])\s+/)) {
      if (clause.length <= maxChars) {
        pieces.push(clause);
        continue;
      }
      let cur = '';
      for (const word of clause.split(' ')) {
        if (cur && cur.length + 1 + word.length > maxChars) {
          pieces.push(cur);
          cur = '';
        }
        cur = cur ? `${cur} ${word}` : word;
        while (cur.length > maxChars) {
          pieces.push(cur.slice(0, maxChars));
          cur = cur.slice(maxChars);
        }
      }
      if (cur) pieces.push(cur);
    }
  }
  const chunks = [];
  for (const p of pieces) {
    const last = chunks.length - 1;
    if (last >= 0 && chunks[last].length + 1 + p.length <= maxChars) chunks[last] = `${chunks[last]} ${p}`;
    else chunks.push(p);
  }
  return chunks;
}

/** Each engine: async (chunks, opts, log) -> { sampleRate, samples: Float32Array }. */
export const realEngines = {
  async kokoro(chunks, opts, log) {
    await ensureCache({ 'kokoro-js': '1.2.1' }, log);
    let KokoroTTS;
    try {
      ({ KokoroTTS } = await importFromCache('kokoro-js/dist/kokoro.js'));
    } catch (e) {
      throw new CliError(EXIT.UNAVAILABLE, `kokoro-js did not load: ${e.message}`);
    }
    log('Loading Kokoro-82M (q8, CPU). The first run downloads about 90 MB from Hugging Face.');
    const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
      dtype: 'q8',
      device: 'cpu',
    });
    const clips = [];
    let sampleRate = 24000;
    for (const [i, chunk] of chunks.entries()) {
      log(`kokoro: chunk ${i + 1}/${chunks.length}`);
      const audio = await tts.generate(chunk, { voice: opts.voice, speed: opts.speed });
      sampleRate = audio.sampling_rate;
      clips.push(audio.audio);
    }
    return { sampleRate, samples: joinClips(clips, sampleRate) };
  },

  async local(chunks, opts, log) {
    const safeUrl = validateLocalTtsUrl(opts.url);
    const clips = [];
    let sampleRate = 0;
    for (const [i, chunk] of chunks.entries()) {
      log(`local: chunk ${i + 1}/${chunks.length} via ${safeUrl}`);
      let resp;
      try {
        resp = await fetch(safeUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: opts.model,
            input: chunk,
            voice: opts.voice,
            speed: opts.speed,
            response_format: 'wav',
          }),
          redirect: 'manual',
          signal: AbortSignal.timeout(60000),
        });
      } catch (e) {
        throw new CliError(EXIT.UNAVAILABLE, `local TTS server unreachable at ${safeUrl}: ${e.message}`);
      }
      if (resp.status >= 300 && resp.status < 400) {
        throw new CliError(EXIT.REMOTE, 'local TTS server attempted a redirect');
      }
      if (!resp.ok) {
        throw new CliError(EXIT.REMOTE, `local TTS server returned HTTP ${resp.status}`);
      }
      const buf = Buffer.from(await resp.arrayBuffer());
      const wav = decodeWav(buf);
      if (sampleRate && wav.sampleRate !== sampleRate)
        throw new CliError(EXIT.REMOTE, 'local TTS chunks came back at different sample rates');
      sampleRate = wav.sampleRate;
      clips.push(toMono(wav.channels));
    }
    return { sampleRate, samples: joinClips(clips, sampleRate) };
  },

  'space-kokoro': (chunks, opts, log) =>
    spaceChunks('space-kokoro', chunks, log, async () => ({ voice: opts.voice, speed: opts.speed }), 'text'),

  chatterbox: (chunks, opts, log) =>
    spaceChunks(
      'chatterbox',
      chunks,
      log,
      async () => ({
        audio_prompt_path_input: opts.ref ? await uploadable(opts.ref) : null,
        exaggeration_input: 0.5,
        temperature_input: 0.8,
        seed_num_input: 0,
        cfgw_input: 0.5,
        vad_trim_input: false,
      }),
      'text_input',
    ),

  f5: (chunks, opts, log) =>
    spaceChunks(
      'f5',
      chunks,
      log,
      async () => ({ ref_audio: await uploadable(opts.ref), ref_text: opts.refText, remove_silence: false }),
      'gen_text',
    ),

  async edge(chunks, opts, log) {
    if (!which('edge-tts'))
      throw new CliError(
        EXIT.UNAVAILABLE,
        'edge-tts is not on PATH (pipx install edge-tts, or uv tool install edge-tts)',
      );
    log(EDGE_CAVEAT);
    const dir = mkdtempSync(join(tmpdir(), 'hg-edge-'));
    try {
      const mp3 = join(dir, 'edge.mp3');
      const wav = join(dir, 'edge.wav');
      const pct = Math.round((opts.speed - 1) * 100);
      const args = ['--voice', opts.voice, '--text', chunks.join(' '), '--write-media', mp3];
      if (pct !== 0) args.push(`--rate=${pct > 0 ? '+' : ''}${pct}%`);
      try {
        await run('edge-tts', args);
      } catch {
        throw new CliError(EXIT.REMOTE, 'Edge synthesis failed. Check network and edge-tts version.');
      }
      await ffmpegConvert(mp3, wav, ['-ac', '1']);
      const { sampleRate, channels } = decodeWav(readFileSync(wav));
      return { sampleRate, samples: channels[0] };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
};

async function spaceChunks(engine, chunks, log, extra, textKey) {
  const spec = ENGINES[engine];
  const candidates = spec.spaces ?? [{ space: spec.space, endpoint: spec.endpoint }];
  let lastError;
  for (const { space, endpoint } of candidates) {
    try {
      return await oneSpace(engine, space, endpoint, chunks, log, extra, textKey);
    } catch (e) {
      lastError = e;
      if (candidates.length > 1) log(`${space} failed (${e.message}); trying the next Space`);
    }
  }
  throw lastError;
}

async function oneSpace(engine, space, endpoint, chunks, log, extra, textKey) {
  const clips = [];
  let sampleRate = 0;
  for (const [i, chunk] of chunks.entries()) {
    log(`${engine}: chunk ${i + 1}/${chunks.length} via ${space}${endpoint}`);
    const buf = await spaceCall(space, endpoint, async () => ({ [textKey]: chunk, ...(await extra()) }), log);
    const wav = decodeWav(buf);
    if (sampleRate && wav.sampleRate !== sampleRate)
      throw new CliError(EXIT.REMOTE, 'chunks came back at different rates');
    sampleRate = wav.sampleRate;
    clips.push(toMono(wav.channels));
  }
  return { sampleRate, samples: joinClips(clips, sampleRate) };
}

/** Runs the CLI. `deps` lets tests swap engines, the log and file writes. Returns the exit code. */
export async function main(argv, deps = {}) {
  const engines = deps.engines ?? realEngines;
  const log = deps.log ?? ((m) => process.stderr.write(`${m}\n`));
  const write = deps.writeFile ?? writeFileSync;
  const read = deps.readFile ?? ((p) => readFileSync(p, 'utf8'));
  let opts;
  try {
    opts = parseArgs(argv, deps.env);
  } catch (e) {
    log(USAGE);
    const { code, summary } = failure(e, {});
    return finish(summary, code);
  }
  const spec = ENGINES[opts.engine];
  if (opts.help) {
    log(USAGE);
    return EXIT.OK;
  }
  if (opts.listVoices) {
    let voices;
    if (opts.engine === 'kokoro' || opts.engine === 'space-kokoro') voices = KOKORO_VOICES;
    else if (opts.engine === 'auto')
      voices =
        'auto ladder: local loopback SOTA TTS (voice=default) -> chatterbox -> edge (en-US-AndrewMultilingualNeural)';
    else if (opts.engine === 'local')
      voices =
        'depends on your local OpenAI-compatible TTS server (pass --model and --voice for multi-model servers)';
    else if (opts.engine === 'edge')
      voices = which('edge-tts')
        ? (await run('edge-tts', ['--list-voices'])).trim().split('\n')
        : 'edge-tts not on PATH';
    else
      voices = 'clones the voice in --ref (with --consent); chatterbox also has one built-in default voice';
    return finish({ ok: true, engine: opts.engine, voices }, EXIT.OK);
  }
  const base = {
    engine: opts.engine,
    voice: opts.voice,
    out: opts.out,
    license: spec.license,
    next: spec.next,
  };
  const prepareText = (raw) => {
    if (opts.noPronounce) return { text: raw, accent: opts.accent, replacements: [], warnings: [] };
    if (opts.lexicon) {
      try {
        const lexicon = JSON.parse(read(opts.lexicon));
        return normalizeAmericanNarration(raw, { accent: opts.accent, lexicon });
      } catch (err) {
        throw new CliError(EXIT.ARGS, `invalid --lexicon "${opts.lexicon}": ${err?.message ?? err}`);
      }
    }
    return normalizeAmericanNarration(raw, { accent: opts.accent });
  };
  if (opts.auditPronunciation) {
    try {
      const raw = opts.text ?? read(opts.file);
      const prep = prepareText(raw);
      return finish(
        {
          ok: true,
          mode: 'audit-pronunciation',
          accent: prep.accent,
          text: prep.text,
          replacements: prep.replacements,
          warnings: prep.warnings,
        },
        EXIT.OK,
      );
    } catch (e) {
      const { code, summary } = failure(e, base);
      return finish(summary, code);
    }
  }
  if (opts.engine === 'auto') {
    const errors = [];
    try {
      const prep = prepareText(opts.text ?? read(opts.file));
      const text = prep.text;
      if (prep.warnings.length > 0) {
        log(
          `pronunciation audit: ${prep.warnings.length} warning(s): ${prep.warnings.map((w) => w.token).join(', ')}`,
        );
      }
      let winner = null;
      for (const candidate of opts.localOnly ? ['local'] : AUTO_ORDER) {
        if (candidate === 'chatterbox' && (opts.voice !== 'auto' || opts.speed !== 1)) continue;
        const cspec = ENGINES[candidate];
        const chunks = splitText(text, cspec.maxChars);
        if (chunks.length === 0) throw new CliError(EXIT.ARGS, 'the text is empty');
        const cvoice = opts.voice === 'auto' ? cspec.defaultVoice : opts.voice;
        const copts = { ...opts, engine: candidate, voice: cvoice };
        try {
          const { sampleRate, samples } = await engines[candidate](chunks, copts, log);
          if (!samples?.length) throw new CliError(EXIT.REMOTE, 'the engine returned no audio');
          winner = { candidate, cspec, cvoice, chunks, sampleRate, samples };
          break;
        } catch (err) {
          if (opts.localOnly || (err instanceof CliError && err.code === EXIT.ARGS)) throw err;
          errors.push(`${candidate}: ${err?.message ?? err}`);
          log(`auto: ${candidate} unavailable (${err?.message ?? err}); trying next SOTA engine`);
        }
      }
      if (!winner) {
        throw new CliError(
          EXIT.UNAVAILABLE,
          `no SOTA voice engine succeeded (${errors.join('; ')}). Start a free local SOTA server (Chatterbox, Qwen3-TTS, Orpheus 3B, F5-TTS, or Dia 1.6B) on loopback or install edge-tts. Refusing silent fallback to robotic TTS.`,
        );
      }
      write(opts.out, encodeWav(winner.samples, winner.sampleRate));
      const summary = {
        ok: true,
        engine: winner.candidate,
        voice: winner.cvoice,
        accent: prep.accent,
        out: opts.out,
        seconds: Math.round((winner.samples.length / winner.sampleRate) * 100) / 100,
        license: winner.cspec.license,
        commercial: winner.cspec.commercial,
        chunks: winner.chunks.length,
        label: 'AI-generated voice: say so in the credits or description.',
      };
      if (prep.replacements.length) summary.pronunciationReplacements = prep.replacements.length;
      if (prep.warnings.length) summary.pronunciationWarnings = prep.warnings;
      return finish(summary, EXIT.OK);
    } catch (e) {
      const { code, summary } = failure(e, base);
      return finish(summary, code);
    }
  }
  try {
    const prep = prepareText(opts.text ?? read(opts.file));
    const text = prep.text;
    if (prep.warnings.length > 0) {
      log(
        `pronunciation audit: ${prep.warnings.length} warning(s): ${prep.warnings.map((w) => w.token).join(', ')}`,
      );
    }
    const chunks = splitText(text, spec.maxChars);
    if (chunks.length === 0) throw new CliError(EXIT.ARGS, 'the text is empty');
    if (opts.ref) log(`Cloning with consent recorded as: "${opts.consent}". ${CONSENT_RULE}`);
    const { sampleRate, samples } = await engines[opts.engine](chunks, opts, log);
    if (!samples?.length) throw new CliError(EXIT.REMOTE, 'the engine returned no audio');
    write(opts.out, encodeWav(samples, sampleRate));
    const summary = {
      ok: true,
      engine: opts.engine,
      voice: opts.voice,
      accent: prep.accent,
      out: opts.out,
      seconds: Math.round((samples.length / sampleRate) * 100) / 100,
      license: spec.license,
      commercial: spec.commercial,
      chunks: chunks.length,
      label: 'AI-generated voice: say so in the credits or description.',
    };
    if (prep.replacements.length) summary.pronunciationReplacements = prep.replacements.length;
    if (prep.warnings.length) summary.pronunciationWarnings = prep.warnings;
    if (opts.ref) summary.consent = opts.consent;
    return finish(summary, EXIT.OK);
  } catch (e) {
    const { code, summary } = failure(e, base);
    if (code === EXIT.UNAVAILABLE || code === EXIT.REMOTE)
      log(`${opts.engine} failed. Next engine to try: --engine ${spec.next}`);
    return finish(summary, code);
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
  // onnxruntime and the Gradio client can keep handles open; the work is done.
  setTimeout(() => process.exit(process.exitCode), 50).unref();
}
