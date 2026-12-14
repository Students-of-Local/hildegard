// SPDX-License-Identifier: AGPL-3.0-only
// Exercise the real CLI, upload, payload and WAV paths. Replace only transports and file conversion.
import assert from 'node:assert/strict';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';

const dir = mkdtempSync(join(tmpdir(), 'hg-adapters-'));
const { HILDEGARD_VOICE_CACHE: oldCache, PATH: oldPath } = process.env;
after(() => {
  if (oldCache === undefined) delete process.env.HILDEGARD_VOICE_CACHE;
  else process.env.HILDEGARD_VOICE_CACHE = oldCache;
  if (oldPath === undefined) delete process.env.PATH;
  else process.env.PATH = oldPath;
  rmSync(dir, { recursive: true, force: true });
});
// audio_io binds its cache at import time. Prevent even an accidental npm or ffmpeg invocation.
process.env.HILDEGARD_VOICE_CACHE = dir;
process.env.PATH = '';
const io = await import('../skills/hildegard-sound/scripts/audio_io.mjs');
assert.equal(io.CACHE_DIR, dir);
const voice = await import('../skills/hildegard-sound/scripts/voice.mjs');
const sfx = await import('../skills/hildegard-sound/scripts/sfx.mjs');
const client = join(dir, 'node_modules', '@gradio', 'client');
mkdirSync(join(client, 'dist'), { recursive: true });
writeFileSync(
  join(client, 'package.json'),
  JSON.stringify({ type: 'module', version: io.GRADIO_CLIENT['@gradio/client'] }),
);
writeFileSync(
  join(client, 'dist', 'index.js'),
  `
  export const calls = [];
  export const connections = [];
  export const handle_file = async blob => ({ uploaded: Buffer.from(await blob.arrayBuffer()) });
  export const Client = {
    async connect(space) {
      connections.push(space);
      return { async predict(endpoint, body) {
        calls.push({space, endpoint, body});
        const file = {url: 'https://fixture.invalid/result'};
        return {data: [space === 'hkchengrex/MMAudio' ? {video: file} : file]};
      }};
    }
  };
`,
);
const { calls, connections } = await io.importFromCache('@gradio/client/dist/index.js');
const wav = (rate) => io.encodeWav(Float32Array.of(-0.5, 0, 0.5), rate);
const reference = wav(16000);
const ref = join(dir, 'reference.wav');
writeFileSync(ref, reference);
const url = 'http://127.0.0.1:9876/v1/audio/speech';
const requests = [];
const rates = [];
beforeEach((t) => {
  connections.length = calls.length = requests.length = rates.length = 0;
  t.mock.method(globalThis, 'fetch', async (target, init) => {
    requests.push({ target, init });
    assert.ok(target === url || target === 'https://fixture.invalid/result');
    return new Response(wav(rates.shift() ?? 22050));
  });
});

async function run(mod, flags, expected = io.EXIT.OK, engines) {
  const args = Object.entries(flags).flatMap(([key, value]) => [`--${key}`, String(value)]);
  let stdout = '';
  const write = process.stdout.write;
  try {
    process.stdout.write = (chunk) => {
      stdout += chunk;
      return true;
    };
    const code = await mod.main(args, {
      log() {},
      engines,
      tmp: dir,
      env: {},
      convert: (src, dest) => copyFileSync(src, dest),
    });
    assert.equal(code, expected, stdout);
    return JSON.parse(stdout);
  } finally {
    process.stdout.write = write;
  }
}

const text = 'A print at dawn.';
const consent = 'Synthetic fixture only';
for (const engine of ['f5', 'chatterbox']) {
  test(`${engine} requires consent before a prediction and uploads the actual reference bytes`, async () => {
    const out = join(dir, `${engine}.wav`);
    const args = { engine, text, out, ref };
    if (engine === 'f5') args['ref-text'] = 'Mei at dusk.';
    const failure = await run(voice, { ...args, consent: '  ' }, io.EXIT.ARGS);
    assert.match(failure.error, /--consent/);
    assert.equal(connections.length + calls.length + requests.length, 0);
    assert.ok(!existsSync(out));
    const result = await run(voice, { ...args, consent });
    assert.equal(result.consent, consent);
    assert.equal(io.decodeWav(readFileSync(out)).sampleRate, 22050);
    const upload = { uploaded: reference };
    const expected =
      engine === 'f5'
        ? {
            space: 'mrfakename/E2-F5-TTS',
            endpoint: '/predict',
            body: { gen_text: text, ref_audio: upload, ref_text: 'Mei at dusk.', remove_silence: false },
          }
        : {
            space: 'ResembleAI/chatterbox',
            endpoint: '/generate_tts_audio',
            body: {
              text_input: text,
              audio_prompt_path_input: upload,
              exaggeration_input: 0.5,
              temperature_input: 0.8,
              seed_num_input: 0,
              cfgw_input: 0.5,
              vad_trim_input: false,
            },
          };
    assert.deepEqual(calls, [expected]);
  });
}

test('local speech sends the reviewed reading, chosen model, voice and numeric speed', async () => {
  const lexicon = join(dir, 'pronunciation.json');
  writeFileSync(lexicon, JSON.stringify({ Mei: 'May' }));
  const out = join(dir, 'local.wav');
  await run(voice, {
    engine: 'local',
    url,
    model: 'studio',
    voice: 'alto',
    speed: 0.85,
    text: 'Mei arrived.',
    lexicon,
    out,
  });
  assert.equal(requests.length, 1);
  const [{ target, init }] = requests;
  assert.equal(target, url);
  assert.equal(init.method, 'POST');
  assert.equal(init.redirect, 'manual');
  assert.deepEqual(JSON.parse(init.body), {
    model: 'studio',
    input: 'May arrived.',
    voice: 'alto',
    speed: 0.85,
    response_format: 'wav',
  });
  assert.equal(io.decodeWav(readFileSync(out)).sampleRate, 22050);
});

for (const engine of ['local', 'chatterbox']) {
  test(`${engine} refuses to join chunks with mismatched sample rates`, async () => {
    rates.push(24000, 16000);
    const out = join(dir, `${engine}-mixed.wav`);
    const result = await run(
      voice,
      { engine, ...(engine === 'local' && { url }), text: text.repeat(40), out },
      io.EXIT.REMOTE,
    );
    assert.match(result.error, /different (sample )?rates/);
    assert.equal(requests.length, 2);
    assert.ok(!existsSync(out));
  });
}

test('MMAudio sends the picture, both prompts and fractional duration', async () => {
  const video = join(dir, 'clip.mp4');
  const bytes = Buffer.from('video upload fixture');
  writeFileSync(video, bytes);
  const prompt = 'Paper slides.';
  await run(sfx, {
    engine: 'mmaudio',
    video,
    prompt,
    negative: 'speech',
    seconds: 2.75,
    out: join(dir, 'foley.mp4'),
  });
  assert.deepEqual(calls, [
    {
      space: 'hkchengrex/MMAudio',
      endpoint: '/video_to_audio',
      body: {
        video: { uploaded: bytes },
        prompt,
        negative_prompt: 'speech',
        seed: -1,
        num_steps: 25,
        cfg_strength: 4.5,
        duration: 2.75,
      },
    },
  ]);
});

test('TangoFlux sends its own duration and generation settings', async () => {
  const prompt = 'Dry roller on paper.';
  await run(sfx, { engine: 'tangoflux', prompt, seconds: 7, out: join(dir, 'roller.wav') });
  assert.deepEqual(calls, [
    {
      space: 'declare-lab/TangoFlux',
      endpoint: '/predict',
      body: { prompt, steps: 25, guidance: 4.5, duration: 7 },
    },
  ]);
});

test('blank references and unsupported controls fail before dispatch', async () => {
  const out = join(dir, 'invalid.wav');
  const dispatched = [];
  const engines = new Proxy({}, { get: (_, engine) => () => dispatched.push(engine) });
  const clone = { engine: 'chatterbox', text, out, ref, consent };
  const fx = { prompt: 'Wind', out };
  for (const [mod, flags, flag] of [
    [voice, { engine: 'local', text, out, voice: '  ' }, '--voice'],
    [voice, { engine: 'auto', text, out, model: '' }, '--model'],
    [voice, { ...clone, speed: 0.85 }, '--speed'],
    [voice, { ...clone, engine: 'f5', speed: 1.2 }, '--speed'],
    [voice, { ...clone, ref: '' }, '--ref'],
    [voice, { ...clone, engine: 'f5', ref: '  ' }, '--ref'],
    [voice, { ...clone, 'ref-text': 'Unused' }, '--ref-text'],
    [voice, { ...clone, voice: 'alto' }, '--voice'],
    [voice, { ...clone, engine: 'f5', voice: 'alto' }, '--voice'],
    [voice, { engine: 'edge', text, out, model: 'studio' }, '--model'],
    [voice, { engine: 'kokoro', text, out, url }, '--url'],
    [sfx, { ...fx, engine: 'mmaudio', video: '  ' }, '--video'],
    [sfx, { ...fx, video: '' }, '--video'],
    [sfx, { ...fx, negative: 'speech' }, '--negative'],
    [sfx, { ...fx, engine: 'freesound', negative: 'music' }, '--negative'],
  ]) {
    const result = await run(mod, flags, io.EXIT.ARGS, engines);
    assert.ok(result.error.includes(flag), result.error);
  }
  assert.deepEqual(dispatched, []);
  assert.ok(!existsSync(out));
});

test('optional F5 transcript and unprompted Chatterbox still work', async () => {
  const out = join(dir, 'defaults.wav');
  await run(voice, { engine: 'f5', ref, consent, text, out });
  await run(voice, { engine: 'chatterbox', text, out });
  assert.equal(calls[0].body.ref_text, '');
  assert.equal(calls[1].body.audio_prompt_path_input, null);
});

test('auto keeps explicit local model or endpoint local after a failure', async () => {
  const out = join(dir, 'local-only.wav');
  for (const choice of [{ model: 'studio' }, { url }]) {
    const attempts = [];
    const engines = {
      local: async (_, opts) => {
        attempts.push(['local', opts.model, opts.url]);
        throw new io.CliError(io.EXIT.UNAVAILABLE, 'offline');
      },
      chatterbox: () => attempts.push('chatterbox'),
      edge: () => attempts.push('edge'),
    };
    await run(voice, { engine: 'auto', text, out, ...choice }, io.EXIT.UNAVAILABLE, engines);
    assert.equal(attempts.length, 1);
    assert.equal(attempts[0][0], 'local');
    if (choice.model) assert.equal(attempts[0][1], choice.model);
    if (choice.url) assert.equal(attempts[0][2], choice.url);
    assert.ok(!existsSync(out));
  }
});

test('auto skips a fallback that cannot use the requested voice or speed', async () => {
  const out = join(dir, 'edge.wav');
  for (const choice of [{ voice: 'en-US-AvaMultilingualNeural' }, { speed: 0.85 }]) {
    const attempts = [];
    const engines = {
      local: async () => {
        attempts.push('local');
        throw new io.CliError(io.EXIT.UNAVAILABLE, 'offline');
      },
      chatterbox: () => attempts.push('chatterbox'),
      edge: async (_, opts) => {
        attempts.push(['edge', opts.voice, opts.speed]);
        return { sampleRate: 22050, samples: Float32Array.of(0.5) };
      },
    };
    const result = await run(voice, { engine: 'auto', text, out, ...choice }, io.EXIT.OK, engines);
    assert.equal(result.engine, 'edge');
    assert.deepEqual(attempts, [
      'local',
      ['edge', choice.voice ?? voice.ENGINES.edge.defaultVoice, choice.speed ?? 1],
    ]);
  }
});
