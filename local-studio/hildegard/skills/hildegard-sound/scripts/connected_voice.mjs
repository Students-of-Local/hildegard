// SPDX-License-Identifier: AGPL-3.0-only
// A preview never reads credentials. A matching digest binds the request, not the user's consent.
import { createHash } from 'node:crypto';
import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:https';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { debuglog, parseArgs } from 'node:util';

function requireThat(ok) {
  if (!ok) throw new Error('Invalid request or response');
}

function plan(args) {
  const options = Object.fromEntries(
    ['provider', 'model', 'voice', 'speed', 'file', 'out', 'approve'].map((key) => [key, { type: 'string' }]),
  );
  options['allow-credits'] = { type: 'boolean' };
  const { values: v, tokens } = parseArgs({ args, options, tokens: true });
  requireThat(new Set(tokens.map((t) => t.name)).size === tokens.length);
  const { provider, model, voice, speed } = v;
  const eleven = provider === 'elevenlabs';
  requireThat(eleven || provider === 'fish');
  const models = eleven
    ? ['eleven_multilingual_v2', 'eleven_flash_v2_5', 'eleven_v3', 'eleven_v4', 'eleven_v4_turbo']
    : ['s1', 's2-pro', 's2.1-pro', 's3-pro', 's3-pro-free', 's2.1-pro-free'];
  requireThat(models.includes(model) && typeof voice === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(voice));
  requireThat(v.out?.endsWith('.wav') && v.file);
  const out = resolve(v.out);
  requireThat(!lstatSync(out, { throwIfNoEntry: false }));
  const info = lstatSync(v.file);
  requireThat(info.isFile() && info.size <= 16000);
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(v.file));
  const characters = Array.from(text).length;
  requireThat(text.trim() && characters <= 2000 && !text.includes('\0'));
  const body = eleven
    ? { text, model_id: model }
    : { text, reference_id: voice, format: 'wav', sample_rate: 24000 };
  if (speed !== undefined) {
    requireThat(!model.startsWith('eleven_v'));
    requireThat(/^(0|1)(\.\d{1,3})?$/.test(speed) && +speed >= 0.7 && +speed <= 1.2);
    body[eleven ? 'voice_settings' : 'prosody'] = { speed: Number(speed) };
  }
  const url = eleven
    ? `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=wav_24000`
    : 'https://api.fish.audio/v1/tts';
  const summary = { provider, model, voice, speed, characters };
  const digest = createHash('sha256').update(JSON.stringify({ summary, url, body, out })).digest('hex');
  return { v, out, body, url, summary, digest, eleven };
}

async function waveform(response) {
  requireThat(response.status === 200 && !response.redirected);
  const parts = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    requireThat(size <= 16 * 1024 * 1024);
    parts.push(chunk);
  }
  const b = Buffer.concat(parts);
  // Accept a finalized mono PCM16 file. Reject unbounded streaming headers and partial samples.
  const tag = (i) => b.toString('latin1', i, i + 4);
  const u32 = (i) => b.readUInt32LE(i);
  const u16 = (i) => b.readUInt16LE(i);
  requireThat(tag(0) === 'RIFF' && u32(4) === size - 8 && tag(8) === 'WAVE');
  let fmt = false,
    data = false;
  for (let i = 12; i < size; ) {
    const name = tag(i),
      length = u32(i + 4);
    const start = i + 8,
      end = start + length;
    i = end + (length % 2);
    requireThat(i <= size);
    if (name === 'fmt ') {
      requireThat(
        !fmt &&
          (length === 16 || (length === 18 && u16(start + 16) === 0)) &&
          u16(start) === 1 &&
          u16(start + 2) === 1 &&
          u32(start + 4) === 24000 &&
          u32(start + 8) === 48000 &&
          u16(start + 12) === 2 &&
          u16(start + 14) === 16,
      );
      fmt = true;
    }
    if (name === 'data') {
      requireThat(fmt && !data && length >= 12000 && length % 2 === 0);
      // Require signal in ten separate 10 ms windows. A DC offset or a single pop is not a take.
      let active = 0;
      for (let offset = start; offset < end; offset += 480) {
        let low = 32767,
          high = -32768;
        const stop = Math.min(offset + 480, end);
        for (let k = offset; k < stop; k += 2) {
          const sample = b.readInt16LE(k);
          low = Math.min(low, sample);
          high = Math.max(high, sample);
        }
        requireThat(low > -32767 && high < 32767);
        if (high - low > 64) active++;
      }
      requireThat(active >= 10);
      data = true;
    }
  }
  requireThat(data);
  return b;
}

// A fresh HTTP/1.1 request has no automatic redirect or 421 replay.
function post(url, { method, headers, signal, body }) {
  return new Promise((accept, reject) => {
    const req = request(url, { method, headers, signal, agent: false, rejectUnauthorized: true }, (res) => {
      if (res.statusCode !== 200) {
        res.destroy();
        reject(new Error('Provider refused request'));
        return;
      }
      accept({ status: res.statusCode, body: res });
    });
    req.on('error', reject);
    req.end(body);
  });
}

export async function synthesize(args, env = process.env, send = post) {
  const { v, out, body, url, summary, digest, eleven } = plan(args);
  if (v.approve === undefined && !v['allow-credits'])
    return {
      ...summary,
      digest,
      notice: 'Preview only. Sending can use credits and the provider may retain text.',
    };
  requireThat(
    v.approve === digest &&
      v['allow-credits'] &&
      [process.env, env].every(
        (runtime) =>
          !runtime.NODE_DEBUG &&
          !runtime.NODE_DEBUG_NATIVE &&
          !runtime.SSLKEYLOGFILE &&
          runtime.NODE_TLS_REJECT_UNAUTHORIZED !== '0' &&
          !runtime.NODE_OPTIONS,
      ) &&
      !['http', 'https', 'tls', 'net'].some((name) => debuglog(name).enabled) &&
      !process.execArgv.some((arg) =>
        /^--(?:tls[-_]keylog|env[-_]file(?:[-_]if[-_]exists)?)(?:=|$)/.test(arg),
      ),
  );
  const key = env[eleven ? 'ELEVENLABS_API_KEY' : 'FISH_API_KEY'];
  requireThat(key && /^[!-~]+$/.test(key));
  const headers = {
    'Content-Type': 'application/json',
    ...(eleven ? { 'xi-api-key': key } : { Authorization: `Bearer ${key}`, model: v.model }),
  };
  const reservation = `${out}.request`;
  mkdirSync(reservation, { mode: 0o700 });
  const temp = join(reservation, 'take.wav');
  try {
    const response = await send(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    const wav = await waveform(response);
    writeFileSync(temp, wav, { flag: 'wx', mode: 0o600 });
    try {
      linkSync(temp, out);
    } finally {
      unlinkSync(temp);
    }
    return { ...summary, bytes: wav.length };
  } catch {
    throw new Error('Attempt reserved. Check provider history before any further request.');
  }
}

if (
  import.meta.main ??
  (process.argv[1] &&
    existsSync(process.argv[1]) &&
    realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
) {
  try {
    console.log(JSON.stringify(await synthesize(process.argv.slice(2))));
  } catch {
    console.error(
      'No confirmed take. Check options, approvals, configuration and fresh WAV path. If reserved, check provider history before any retry.',
    );
    process.exitCode = 1;
  }
}
