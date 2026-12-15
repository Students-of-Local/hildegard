// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { encodeWav } from '../skills/hildegard-sound/scripts/audio_io.mjs';
import { synthesize } from '../skills/hildegard-sound/scripts/connected_voice.mjs';

const spoken = 'SCRIPT_CANARY: Zoë, wait!\n';
const keyCanary = 'INJECTED_CANARY';
const upstream = 'SERVICE_CANARY';
const wave = (hz = 300, amp = 0.23) =>
  encodeWav(
    Float32Array.from({ length: 24000 }, (_, i) => amp * Math.sin((2 * Math.PI * i * hz) / 24000)),
    24000,
  );
const script = resolve(import.meta.dirname, '../skills/hildegard-sound/scripts');
function setup(t, provider = 'fish') {
  const dir = mkdtempSync(join(tmpdir(), 'takes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'spoken.txt'),
    out = join(dir, 'take.wav');
  writeFileSync(file, spoken);
  const model = provider === 'fish' ? 's3-pro' : 'eleven_multilingual_v2';
  const args = [
    '--file',
    file,
    '--voice',
    'stock',
    '--model',
    model,
    '--provider',
    provider,
    '--out',
    out,
    '--speed',
    '0.93',
  ];
  const env = provider === 'fish' ? { FISH_API_KEY: keyCanary } : { ELEVENLABS_API_KEY: keyCanary };
  return { args, dir, env, file, model, out };
}
async function approval(args) {
  const preview = await synthesize(
    args,
    new Proxy(
      {},
      {
        get() {
          throw Error('read a key in preview');
        },
      },
    ),
    assert.fail,
  );
  assert.ok(!JSON.stringify(preview).includes('CANARY'));
  return [...args, '--approve', preview.digest, '--allow-credits'];
}
for (const provider of ['elevenlabs', 'fish']) {
  test(`${provider} preserves exact inputs, isolates auth and publishes just once`, async (t) => {
    const { args, env, model, out } = setup(t, provider);
    const approved = await approval(args);
    let calls = 0;
    const send = async (url, opt) => {
      calls++;
      const fish = provider === 'fish';
      assert.equal(
        url,
        fish
          ? 'https://api.fish.audio/v1/tts'
          : 'https://api.elevenlabs.io/v1/text-to-speech/stock?output_format=wav_24000',
      );
      assert.equal(opt.method, 'POST');
      assert.ok(opt.signal instanceof AbortSignal);
      assert.deepEqual(opt.headers, {
        'Content-Type': 'application/json',
        ...(fish ? { Authorization: `Bearer ${keyCanary}`, model } : { 'xi-api-key': keyCanary }),
      });
      assert.deepEqual(
        JSON.parse(opt.body),
        fish
          ? {
              text: spoken,
              reference_id: 'stock',
              format: 'wav',
              sample_rate: 24000,
              prosody: { speed: 0.93 },
            }
          : { text: spoken, model_id: model, voice_settings: { speed: 0.93 } },
      );
      return new Response(wave());
    };
    const results = await Promise.allSettled([
      synthesize(approved, env, send),
      synthesize(approved, env, send),
    ]);
    assert.equal(calls, 1);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.deepEqual(readFileSync(out), wave());
    await assert.rejects(synthesize(approved, env, send));
    assert.equal(calls, 1);
    const cli = spawnSync(process.execPath, [join(script, 'connected_voice.mjs'), ...args], {
      encoding: 'utf8',
      env,
    });
    assert.notEqual(cli.status, 0);
    assert.doesNotMatch(cli.stdout + cli.stderr, /CANARY/);
  });
}
test('declines drift, unsupported controls and unapproved charges before sending', async (t) => {
  const { args, env, file, out } = setup(t);
  const all = await approval(args);
  let calls = 0;
  async function reject(a, e = env) {
    await assert.rejects(
      synthesize(a, e, () => {
        calls++;
        throw Error(upstream);
      }),
    );
  }
  await reject(all.slice(0, -1));
  await reject([...args, '--allow-credits']);
  await reject(all, {});
  for (const flags of [
    { NODE_TLS_REJECT_UNAUTHORIZED: '0' },
    { NODE_OPTIONS: '--tls-keylog=trace' },
    { NODE_OPTIONS: '--tls_keylog=trace' },
    { NODE_OPTIONS: '--tls"-keylog"=trace' },
  ])
    await reject(all, { ...env, ...flags });
  await reject(args.map((x) => (x === 's3-pro' ? 'typo' : x)));
  writeFileSync(file, 'a'.repeat(2001));
  await reject(args);
  writeFileSync(file, spoken);
  await reject(all, { ...env, NODE_DEBUG: '*' });
  for (const extra of [
    ['--speed', '1'],
    ['--style', 'free'],
    ['--voice', 'another'],
    ['--reference', 'private.wav'],
  ])
    await reject([...all, ...extra]);
  for (const [from, to] of [
    ['stock', 'another'],
    ['s3-pro', 's2-pro'],
    ['s3-pro', 'typo'],
    [out, `${out}2.wav`],
    ['0.93', '1'],
    ['0.93', '1e-3'],
  ])
    await reject(all.map((x) => (x === from ? to : x)));
  for (const input of ['altered', 'a'.repeat(2001), Buffer.from([0xff])]) {
    writeFileSync(file, input);
    await reject(all);
  }
  writeFileSync(file, spoken);
  writeFileSync(out, 'preserved');
  await reject(all);
  assert.equal(readFileSync(out, 'utf8'), 'preserved');
  assert.equal(calls, 0);
});
test('ambiguous and corrupt replies reserve the destination and disclose no upstream content', async (t) => {
  const clipped = wave();
  clipped.writeInt16LE(-32768, 48);
  const dc = wave(300, 0),
    click = wave(300, 0);
  dc.fill(4, 44);
  click.writeInt16LE(30000, 200);
  const burst = wave(300, 0);
  for (let i = 0; i < 30; i++) burst.writeInt16LE(30000, 44 + 2 * i);
  const badFormat = Buffer.concat([wave().subarray(0, 36), Buffer.alloc(2), wave().subarray(36)]);
  badFormat.writeUInt32LE(17, 16);
  badFormat.writeUInt32LE(badFormat.length - 8, 4);
  const oversized = Buffer.concat([wave(), Buffer.from('JUNK'), Buffer.alloc(4 + 16777216)]);
  oversized.writeUInt32LE(oversized.length - 8, 4);
  oversized.writeUInt32LE(16777216, wave().length + 4);
  const wrong = wave();
  wrong.writeUInt32LE(48000, 24);
  for (const bad of [
    () => {
      throw Error(upstream);
    },
    () => new Response(upstream, { status: 401 }),
    () => new Response(null, { status: 302 }),
    ...[wave().subarray(0, -2), wave(500, 0), dc, click, wrong, clipped, burst, badFormat, oversized].map(
      (b) => () => new Response(b),
    ),
  ]) {
    const { args, env, out } = setup(t);
    const approved = await approval(args);
    let count = 0;
    const send = () => {
      count++;
      return bad();
    };
    await assert.rejects(
      synthesize(approved, env, send),
      (e) => !e.message.includes('CANARY') && e.message.includes('reserved'),
    );
    await assert.rejects(synthesize(approved, env, send));
    assert.equal(count, 1);
    assert.equal(existsSync(out), false);
  }
});
test('a linked installation previews and refuses HTTP 421 without a second POST or log disclosure', async (t) => {
  const { args, env, dir, out } = setup(t);
  const link = join(dir, 'linked');
  symlinkSync(script, link, 'junction');
  const entry = join(link, 'connected_voice.mjs');
  const preview = spawnSync(process.execPath, [entry, ...args], { encoding: 'utf8', env });
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(JSON.parse(preview.stdout).digest, (await synthesize(args, {})).digest);
  const preload = join(dir, 'simulate.cjs');
  writeFileSync(
    preload,
    `
 const https=require('node:https');
 const {EventEmitter}=require('node:events');
 global.fetch=()=>{throw Error('unexpected transport')};
 https.request=(url, options, next)=>{
 if(options.agent!==false || options.rejectUnauthorized!==true) throw Error('insecure');
 const r=new EventEmitter();
 r.end=()=>{console.log("post");next({statusCode:421,statusMessage:"SERVICE_CANARY",destroy(){}})};
 return r;
 };
 require('node:module').syncBuiltinESMExports();
 `,
  );
  const config = join(dir, 'options.txt');
  writeFileSync(config, 'UNRELATED=fixture');
  const flags = spawnSync(
    process.execPath,
    [`--env-file=${config}`, '--require', preload, entry, ...(await approval(args))],
    { env, encoding: 'utf8' },
  );
  assert.equal(flags.status, 1);
  assert.equal(flags.stdout, '');
  assert.match(flags.stderr, /No confirmed take/);
  const debug = spawnSync(
    process.execPath,
    [
      '--require',
      preload,
      '--input-type=module',
      '-e',
      `
     import {synthesize} from ${JSON.stringify(new URL('../skills/hildegard-sound/scripts/connected_voice.mjs', import.meta.url).href)};
     delete process.env.NODE_DEBUG;
     try { await synthesize(${JSON.stringify(await approval(args))},{FISH_API_KEY:"INJECTED_CANARY"}); }
     catch { console.log('refused'); }
  `,
    ],
    { encoding: 'utf8', env: { ...env, NODE_DEBUG: 'http' } },
  );
  assert.equal(debug.status, 0, debug.stderr);
  assert.equal(debug.stdout.trim(), 'refused');
  assert.equal(existsSync(`${out}.request`), false);
  const traced = spawnSync(process.execPath, ['--require', preload, entry, ...(await approval(args))], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...env, NODE_OPTIONS: '--tls"-keylog"=trace.log' },
  });
  assert.equal(traced.status, 1);
  assert.equal(traced.stdout, '');
  assert.match(traced.stderr, /No confirmed take/);
  assert.equal(existsSync(`${out}.request`), false);
  const cli = spawnSync(process.execPath, ['--require', preload, entry, ...(await approval(args))], {
    encoding: 'utf8',
    env,
  });
  assert.equal(cli.status, 1);
  assert.equal(cli.stdout.trim(), 'post');
  assert.doesNotMatch(cli.stdout + cli.stderr, /CANARY/);
  assert.equal(existsSync(out), false);
});
