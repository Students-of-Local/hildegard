// Offline tests for voice.mjs, sfx.mjs and audio_io.mjs. Engines are mocked; nothing touches the network.
// Run: node --test skills/hildegard-sound/scripts/test/
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { CliError, decodeWav, EXIT, encodeWav, joinClips, parseFlags } from '../audio_io.mjs';
import * as sfx from '../sfx.mjs';
import * as voice from '../voice.mjs';

const dir = mkdtempSync(join(tmpdir(), 'hg-voice-test-'));
after(() => rmSync(dir, { recursive: true, force: true }));

/** Runs main() with stdout captured; returns { code, summary, logs }. */
async function runCli(mod, argv, deps = {}) {
  const logs = [];
  const chunks = [];
  const write = process.stdout.write;
  process.stdout.write = (s) => {
    chunks.push(String(s));
    return true;
  };
  let code;
  try {
    code = await mod.main(argv, { log: (m) => logs.push(m), ...deps });
  } finally {
    process.stdout.write = write;
  }
  return { code, summary: JSON.parse(chunks.join('')), logs };
}

const tone = (seconds, rate = 24000) =>
  Float32Array.from(
    { length: Math.round(seconds * rate) },
    (_, i) => 0.3 * Math.sin((i / rate) * 2 * Math.PI * 220),
  );

describe('parseFlags', () => {
  const spec = { text: 'string', speed: 'number', 'list-voices': 'boolean' };
  test('space and equals forms, numbers, booleans', () => {
    assert.deepEqual(parseFlags(['--text', 'hi', '--speed=1.5', '--list-voices'], spec), {
      text: 'hi',
      speed: 1.5,
      'list-voices': true,
    });
  });
  for (const [argv, msg] of [
    [['--nope', 'x'], /unknown flag/],
    [['--text'], /needs a value/],
    [['--text', '--speed', '1'], /needs a value/],
    [['--speed', 'fast'], /must be a number/],
    [['stray'], /unexpected argument/],
    [['--list-voices=yes'], /takes no value/],
  ])
    test(`rejects ${argv.join(' ')}`, () => {
      assert.throws(
        () => parseFlags(argv, spec),
        (e) => e instanceof CliError && e.code === EXIT.ARGS && msg.test(e.message),
      );
    });
});

describe('voice parseArgs', () => {
  const ok = ['--text', 'Hi.', '--out', 'a.wav'];
  test('defaults: kokoro, af_heart, speed 1', () => {
    const o = voice.parseArgs(ok);
    assert.equal(o.engine, 'kokoro');
    assert.equal(o.voice, 'af_heart');
    assert.equal(o.speed, 1);
  });
  const bad = [
    [['--out', 'a.wav'], /exactly one of --text or --file/],
    [['--text', 'a', '--file', 'b', '--out', 'a.wav'], /exactly one/],
    [['--text', 'a'], /--out is required/],
    [['--text', 'a', '--out', 'a.mp3'], /must end in \.wav/],
    [[...ok, '--engine', 'bark'], /unknown engine/],
    [[...ok, '--voice', 'zz_nobody'], /unknown Kokoro voice/],
    [[...ok, '--speed', '3'], /between 0.5 and 2/],
    [[...ok, '--ref-text', 'x'], /--ref-text needs --ref/],
    [[...ok, '--ref', 'me.wav', '--consent', 'mine'], /does not clone/],
    [[...ok, '--engine', 'f5'], /give --ref/],
  ];
  for (const [argv, msg] of bad)
    test(`exit 2 for ${argv.join(' ')}`, () => {
      assert.throws(
        () => voice.parseArgs(argv),
        (e) => e.code === EXIT.ARGS && msg.test(e.message),
      );
    });
  test('edge gets its own default voice', () => {
    assert.equal(voice.parseArgs([...ok, '--engine', 'edge']).voice, 'en-US-AndrewMultilingualNeural');
  });
  test('list voices needs no text', () => {
    assert.deepEqual(voice.parseArgs(['--list-voices']), { listVoices: true, engine: 'kokoro' });
  });
});

describe('consent', () => {
  for (const engine of ['f5', 'chatterbox'])
    for (const consent of [undefined, '', '   '])
      test(`${engine} with --ref and consent ${JSON.stringify(consent)} is refused with the rule`, async () => {
        const argv = ['--engine', engine, '--text', 'Hi.', '--out', join(dir, 'x.wav'), '--ref', 'me.wav'];
        if (consent !== undefined) argv.push('--consent', consent);
        let called = false;
        const engines = {
          [engine]: async () => {
            called = true;
            return { sampleRate: 24000, samples: tone(1) };
          },
        };
        const r = await runCli(voice, argv, { engines });
        assert.equal(r.code, EXIT.ARGS);
        assert.equal(called, false);
        assert.equal(r.summary.ok, false);
        assert.match(r.summary.error, /needs --consent/);
        assert.match(r.summary.error, /written consent/);
      });
  test('chatterbox with --ref and --consent runs and records consent', async () => {
    const out = join(dir, 'clone.wav');
    const argv = [
      '--engine',
      'chatterbox',
      '--text',
      'Hi.',
      '--out',
      out,
      '--ref',
      'me.wav',
      '--consent',
      'my own',
    ];
    const engines = { chatterbox: async () => ({ sampleRate: 24000, samples: tone(1) }) };
    const r = await runCli(voice, argv, { engines });
    assert.equal(r.code, EXIT.OK);
    assert.equal(r.summary.consent, 'my own');
    assert.ok(r.logs.some((l) => /Voice cloning rule/.test(l)));
  });
});

describe('splitText', () => {
  test('one short sentence stays whole', () => {
    assert.deepEqual(voice.splitText('Hello there.', 300), ['Hello there.']);
  });
  test('sentences are merged up to the limit and split past it', () => {
    const s = 'One two three. Four five six! Seven eight nine? Ten.';
    assert.deepEqual(voice.splitText(s, 30), ['One two three. Four five six!', 'Seven eight nine? Ten.']);
  });
  test('paragraph breaks split', () => {
    assert.deepEqual(voice.splitText('First line\n\nSecond line', 300), ['First line Second line']);
    assert.deepEqual(voice.splitText('First line\n\nSecond line', 12), ['First line', 'Second line']);
  });
  test('long sentences split at commas, then at words, never past the limit', () => {
    const long = `${'word '.repeat(80)}end, ${'more '.repeat(30)}done.`;
    const chunks = voice.splitText(long, 50);
    assert.ok(chunks.length > 3);
    for (const c of chunks) assert.ok(c.length <= 50, c);
    assert.equal(chunks.join(' ').replace(/\s+/g, ' '), long.trim());
  });
  test('a word longer than the limit is cut', () => {
    for (const c of voice.splitText('x'.repeat(25), 10)) assert.ok(c.length <= 10);
  });
  test('empty text gives no chunks', () => {
    assert.deepEqual(voice.splitText('  \n ', 300), []);
  });
  test('quotes after the period stay with their sentence', () => {
    assert.deepEqual(voice.splitText('He said "go." Then left.', 14), ['He said "go."', 'Then left.']);
  });
});

describe('WAV helpers', () => {
  test('encode then decode keeps rate, length and shape', () => {
    const t = tone(0.5, 16000);
    const back = decodeWav(encodeWav(t, 16000));
    assert.equal(back.sampleRate, 16000);
    assert.equal(back.channels[0].length, t.length);
    assert.ok(Math.abs(back.channels[0][100] - t[100]) < 1e-3);
  });
  test('joinClips puts the gap between clips', () => {
    const j = joinClips([new Float32Array(10).fill(1), new Float32Array(10).fill(1)], 100, 0.05);
    assert.equal(j.length, 25);
    assert.equal(j[12], 0);
  });
  test('decodeWav rejects non-WAV data', () => {
    assert.throws(() => decodeWav(Buffer.from('not audio at all')), /not a WAV/);
  });
});

describe('voice main', () => {
  test('writes the joined WAV and prints the summary', async () => {
    const out = join(dir, 'ok.wav');
    const seen = [];
    const engines = {
      kokoro: async (chunks) => {
        seen.push(...chunks);
        return { sampleRate: 24000, samples: tone(2) };
      },
    };
    const r = await runCli(voice, ['--text', 'One. Two.', '--out', out], { engines });
    assert.equal(r.code, EXIT.OK);
    assert.deepEqual(seen, ['One. Two.']);
    assert.equal(r.summary.ok, true);
    assert.equal(r.summary.engine, 'kokoro');
    assert.equal(r.summary.seconds, 2);
    assert.match(r.summary.license, /Apache-2.0/);
    assert.equal(decodeWav(readFileSync(out)).sampleRate, 24000);
  });
  test('reads --file', async () => {
    const file = join(dir, 'script.txt');
    writeFileSync(file, 'From a file.');
    let got;
    const engines = {
      kokoro: async (chunks) => {
        got = chunks;
        return { sampleRate: 24000, samples: tone(1) };
      },
    };
    const r = await runCli(voice, ['--file', file, '--out', join(dir, 'f.wav')], { engines });
    assert.equal(r.code, EXIT.OK);
    assert.deepEqual(got, ['From a file.']);
  });
  test('engine unavailable: exit 3 and the next engine', async () => {
    const engines = {
      kokoro: async () => {
        throw new CliError(EXIT.UNAVAILABLE, 'npm is not on PATH');
      },
    };
    const r = await runCli(voice, ['--text', 'Hi.', '--out', join(dir, 'u.wav')], { engines });
    assert.equal(r.code, EXIT.UNAVAILABLE);
    assert.equal(r.summary.next, 'space-kokoro');
    assert.ok(r.logs.some((l) => /--engine space-kokoro/.test(l)));
  });
  test('remote failure: exit 4 and the next engine', async () => {
    const engines = {
      'space-kokoro': async () => {
        throw new CliError(EXIT.REMOTE, 'You have exceeded your ZeroGPU quota');
      },
    };
    const argv = ['--engine', 'space-kokoro', '--text', 'Hi.', '--out', join(dir, 'r.wav')];
    const r = await runCli(voice, argv, { engines });
    assert.equal(r.code, EXIT.REMOTE);
    assert.equal(r.summary.next, 'chatterbox');
    assert.match(r.summary.error, /quota/);
  });
  test('an unexpected error is a remote failure', async () => {
    const engines = {
      chatterbox: async () => {
        throw new Error('boom');
      },
    };
    const r = await runCli(voice, ['--engine', 'chatterbox', '--text', 'Hi.', '--out', join(dir, 'b.wav')], {
      engines,
    });
    assert.equal(r.code, EXIT.REMOTE);
  });
  test('bad arguments: exit 2 with JSON', async () => {
    const r = await runCli(voice, ['--text', 'Hi.']);
    assert.equal(r.code, EXIT.ARGS);
    assert.equal(r.summary.ok, false);
  });
  test('--list-voices lists Kokoro voices offline', async () => {
    const r = await runCli(voice, ['--list-voices']);
    assert.equal(r.code, EXIT.OK);
    assert.ok(r.summary.voices.af_heart);
    assert.equal(Object.keys(r.summary.voices).length, 28);
  });
  test('edge is unavailable without edge-tts on PATH', async () => {
    const save = process.env.PATH;
    process.env.PATH = dir;
    try {
      const r = await runCli(voice, ['--engine', 'edge', '--text', 'Hi.', '--out', join(dir, 'e.wav')]);
      assert.equal(r.code, EXIT.UNAVAILABLE);
      assert.equal(r.summary.next, 'chatterbox');
    } finally {
      process.env.PATH = save;
    }
  });
  test('auto walks local -> chatterbox -> edge and never degrades to kokoro', async () => {
    const tried = [];
    let kokoroCalled = false;
    const engines = {
      local: async () => {
        tried.push('local');
        throw new CliError(EXIT.UNAVAILABLE, 'no local server');
      },
      chatterbox: async () => {
        tried.push('chatterbox');
        throw new CliError(EXIT.REMOTE, 'space busy');
      },
      edge: async (_chunks, opts) => {
        tried.push(`edge:${opts.voice}`);
        return { sampleRate: 24000, samples: tone(1) };
      },
      kokoro: async () => {
        kokoroCalled = true;
        return { sampleRate: 24000, samples: tone(1) };
      },
    };
    const r = await runCli(voice, ['--engine', 'auto', '--text', 'Hi.', '--out', join(dir, 'auto.wav')], {
      engines,
    });
    assert.equal(r.code, EXIT.OK);
    assert.equal(r.summary.engine, 'edge');
    assert.equal(r.summary.voice, 'en-US-AndrewMultilingualNeural');
    assert.deepEqual(tried, ['local', 'chatterbox', 'edge:en-US-AndrewMultilingualNeural']);
    assert.equal(kokoroCalled, false);
  });
  test('auto fails loudly when all SOTA engines are unavailable instead of calling kokoro', async () => {
    let kokoroCalled = false;
    const fail = async () => {
      throw new CliError(EXIT.UNAVAILABLE, 'offline');
    };
    const engines = {
      local: fail,
      chatterbox: fail,
      edge: fail,
      kokoro: async () => {
        kokoroCalled = true;
        return { sampleRate: 24000, samples: tone(1) };
      },
    };
    const r = await runCli(
      voice,
      ['--engine', 'auto', '--text', 'Hi.', '--out', join(dir, 'auto-fail.wav')],
      { engines },
    );
    assert.equal(r.code, EXIT.UNAVAILABLE);
    assert.match(r.summary.error, /Refusing silent fallback to robotic TTS/);
    assert.equal(kokoroCalled, false);
  });
  test('auto rejects non-loopback, credentialed, malformed URLs and --model kokoro', () => {
    for (const bad of [
      ['--engine', 'auto', '--url', 'https://example.com/v1/audio/speech', '--text', 'Hi.', '--out', 'v.wav'],
      [
        '--engine',
        'auto',
        '--url',
        'http://169.254.169.254/latest/meta-data/',
        '--text',
        'Hi.',
        '--out',
        'v.wav',
      ],
      [
        '--engine',
        'auto',
        '--url',
        ['http://', 'u', ':', 'p', '@127.0.0.1:8880/v1/audio/speech'].join(''),
        '--text',
        'Hi.',
        '--out',
        'v.wav',
      ],
      ['--engine', 'auto', '--url', 'not-a-url', '--text', 'Hi.', '--out', 'v.wav'],
      ['--engine', 'auto', '--model', 'kokoro', '--text', 'Hi.', '--out', 'v.wav'],
    ]) {
      assert.throws(
        () => voice.parseArgs(bad),
        (e) => e.code === EXIT.ARGS,
        bad.join(' '),
      );
    }
    const okAuto = voice.parseArgs(['--engine', 'auto', '--text', 'Hi.', '--out', 'v.wav']);
    assert.equal(okAuto.model, 'default');
  });
  test('auto fails fast on output write error without falling back to remote engines', async () => {
    let remoteCalled = false;
    const engines = {
      local: async () => ({ sampleRate: 24000, samples: tone(1) }),
      chatterbox: async () => {
        remoteCalled = true;
        return { sampleRate: 24000, samples: tone(1) };
      },
      edge: async () => {
        remoteCalled = true;
        return { sampleRate: 24000, samples: tone(1) };
      },
    };
    const r = await runCli(
      voice,
      ['--engine', 'auto', '--text', 'Private script.', '--out', join(dir, 'missing-subdir', 'nope.wav')],
      { engines },
    );
    assert.notEqual(r.code, EXIT.OK);
    assert.equal(remoteCalled, false);
    assert.match(r.summary.error, /ENOENT/);
  });
});

describe('sfx', () => {
  test('parseArgs defaults and limits', () => {
    const o = sfx.parseArgs(['--prompt', 'door creak', '--out', 'd.wav']);
    assert.equal(o.engine, 'tangoflux');
    assert.equal(o.seconds, 4);
    for (const [argv, msg] of [
      [['--out', 'd.wav'], /--prompt is required/],
      [['--prompt', 'x'], /--out is required/],
      [['--prompt', 'x', '--out', 'd.wav', '--seconds', '0'], /above 0/],
      [['--prompt', 'x', '--out', 'd.wav', '--seconds', '31'], /at most 30/],
      [['--prompt', 'x', '--out', 'd.wav', '--engine', 'mmaudio'], /give --video/],
      [['--prompt', 'x', '--out', 'd.wav', '--video', 'v.mp4'], /only with --engine mmaudio/],
      [['--prompt', 'x', '--out', 'd.mp3'], /must end in \.wav/],
    ])
      assert.throws(
        () => sfx.parseArgs(argv),
        (e) => e.code === EXIT.ARGS && msg.test(e.message),
      );
    assert.equal(
      sfx.parseArgs(['--prompt', 'x', '--out', 'f.mp4', '--engine', 'mmaudio', '--video', 'v.mp4']).out,
      'f.mp4',
    );
  });
  test('freesound URL filters CC0 and duration', () => {
    const u = new URL(sfx.freesoundUrl('rain on a roof', 3));
    assert.equal(u.pathname, '/apiv2/search/');
    assert.equal(u.searchParams.get('query'), 'rain on a roof');
    assert.equal(u.searchParams.get('filter'), 'license:"Creative Commons 0" duration:[0.3 TO 6]');
    assert.ok(!u.href.includes('token'));
  });
  test('freesound without a key: exit 3, next engine, no request', async () => {
    let fetched = false;
    const r = await runCli(sfx, ['--engine', 'freesound', '--prompt', 'rain', '--out', join(dir, 'fs.wav')], {
      env: {},
      fetch: async () => {
        fetched = true;
      },
    });
    assert.equal(r.code, EXIT.UNAVAILABLE);
    assert.equal(r.summary.next, 'tangoflux');
    assert.equal(fetched, false);
  });
  test('freesound with a key picks a CC0 hit and returns attribution', async () => {
    const calls = [];
    const fake = async (url, init) => {
      calls.push({ url: String(url), init });
      if (String(url).includes('/search/'))
        return {
          ok: true,
          json: async () => ({
            results: [
              {
                name: 'rain.wav',
                username: 'someone',
                url: 'https://freesound.org/s/1/',
                license: 'http://creativecommons.org/publicdomain/zero/1.0/',
                previews: { 'preview-hq-mp3': 'https://example.com/1.mp3' },
              },
            ],
          }),
        };
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    };
    const out = join(dir, 'fs-ok.wav');
    const convert = async (_in, o) => writeFileSync(o, encodeWav(tone(1, 44100), 44100));
    const r = await runCli(sfx, ['--engine', 'freesound', '--prompt', 'rain', '--out', out], {
      env: { FREESOUND_API_KEY: 'test-key' },
      fetch: fake,
      convert,
    });
    assert.equal(r.code, EXIT.OK);
    assert.match(r.summary.attribution, /"rain.wav" by someone, https:\/\/freesound.org\/s\/1\/, CC0/);
    assert.equal(r.summary.commercial, true);
    assert.equal(calls[0].init.headers.authorization, 'Token test-key');
    assert.equal(r.summary.seconds, 1);
  });
  test('tangoflux remote failure: exit 4, next freesound', async () => {
    const engines = {
      tangoflux: async () => {
        throw new CliError(EXIT.REMOTE, 'quota');
      },
    };
    const r = await runCli(sfx, ['--prompt', 'door', '--out', join(dir, 't.wav')], { engines });
    assert.equal(r.code, EXIT.REMOTE);
    assert.equal(r.summary.next, 'freesound');
    assert.match(r.summary.license, /NON-COMMERCIAL/);
  });
  test('tangoflux success writes a trimmed WAV and labels it non-commercial', async () => {
    const out = join(dir, 'door.wav');
    const engines = {
      tangoflux: async (_o, { dir: d }) => {
        const f = join(d, 'x.wav');
        writeFileSync(f, encodeWav(tone(3, 44100), 44100));
        return { file: f, attribution: 'TangoFlux' };
      },
    };
    const convert = async (i, o, extra) => {
      assert.deepEqual(extra, ['-t', '3', '-c:a', 'pcm_s16le']);
      writeFileSync(o, readFileSync(i));
    };
    const r = await runCli(sfx, ['--prompt', 'door', '--seconds', '3', '--out', out], { engines, convert });
    assert.equal(r.code, EXIT.OK);
    assert.equal(r.summary.seconds, 3);
    assert.equal(r.summary.commercial, false);
  });
});
