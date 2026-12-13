// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const hookScript = resolve(import.meta.dirname, '../hooks/hildegard_hook.py');
const hooksJson = resolve(import.meta.dirname, '../hooks/hooks.json');

function runPreBash(command: string) {
  return spawnSync(py, ['-B', hookScript], {
    input: JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command },
    }),
    encoding: 'utf8',
  });
}

test('hooks/hooks.json parses cleanly and resolves via CLAUDE_PLUGIN_ROOT', () => {
  const cfg = JSON.parse(readFileSync(hooksJson, 'utf8'));
  assert.ok(Array.isArray(cfg.hooks.PreToolUse));
  assert.ok(Array.isArray(cfg.hooks.PostToolUse));
  const raw = JSON.stringify(cfg);
  assert.match(raw, /\$\{CLAUDE_PLUGIN_ROOT:-\.\}\/hooks\/hildegard_hook\.py/);
});

test('PreToolUse allows valid duration-capped lavfi commands and blocks unbounded/bypass forms', () => {
  const allowed = [
    'ffmpeg -f lavfi -i color=c=white:s=1920x1080 -t 5 out.mp4',
    'ffmpeg -f lavfi -i color=c=white:s=1920x1080 -to 10 out.mp4',
    'ffmpeg -f lavfi -i color=c=white:s=1920x1080 -frames:v 100 out.mp4',
    'ffmpeg -i in.mp4 -f lavfi -i anullsrc=r=48000:cl=stereo -shortest out.mp4',
    'ffmpeg -f lavfi -i color=d=5:c=white out.mp4',
    'ffmpeg -f lavfi -i anullsrc=duration=5 out.wav',
    'ffmpeg -f lavfi -i color=c=white:s=1920x1080 -filter_complex "[0:v]scale=640:360;[0:v]null" -t 5 out.mp4',
    'ffmpeg -f lavfi -i color=c=white:s=1920x1080 \\\n  -t 5 out.mp4',
    'ffmpeg -f lavfi -i color=c=#16324f:s=1920x1080:d=5 out.mp4',
    'ffmpeg -f lavfi -i color=c=#16324f:s=1920x1080 -t 5 out.mp4',
    'ffmpeg -f lavfi -i "anoisesrc=color=pink:amplitude=0.004:sample_rate=$SR:duration=$DUR" out.wav',
    'ffmpeg -f lavfi -i "anoisesrc=duration=${DUR}:sample_rate=48000" out.wav',
    'echo "note; hildegard cloud runpod up"',
  ];
  for (const cmd of allowed) {
    const res = runPreBash(cmd);
    assert.equal(res.status, 0, `expected allow for: ${cmd}\ngot: ${res.stdout}${res.stderr}`);
  }

  const denied = [
    'ffmpeg -f lavfi -i color=c=white:s=1920x1080 -i in.mp4 out.mp4',
    'ffmpeg -i "a;b.mp4" -f lavfi -i color=c=white:s=1920x1080 out.mp4',
    'ffmpeg -f lavfi -i color=c=white:s=1920x1080:d=1 -f lavfi -i anullsrc=r=48000:cl=stereo out.mp4',
    'ffmpeg -t 5 -i in.mp4 -f lavfi -i anullsrc=r=48000:cl=stereo out.mp4',
    'ffmpeg -f lavfi -i anullsrc out.wav',
    'ffmpeg -f "lavfi" -i color=c=white:s=1920x1080 out.mp4',
    'ffmpeg -f lavfi -i color=c=white -shortest out.mp4',
    'ffmpeg -i in.mp4 \\\n  -f lavfi -i color=c=white:s=1920x1080 out.mp4',
    'mkdir -p out # setup\nffmpeg -f lavfi -i color=c=white:s=1920x1080 out.mp4',
  ];
  for (const cmd of denied) {
    const res = runPreBash(cmd);
    assert.equal(res.status, 2, `expected deny for: ${cmd}\ngot: ${res.stdout}${res.stderr}`);
    const out = JSON.parse(res.stdout);
    assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(out.hookSpecificOutput.permissionDecisionReason, /Infinite-FFmpeg-Guard/);
    assert.match(res.stderr, /Infinite-FFmpeg-Guard/);
  }

  for (const retiredCmd of [
    'hildegard cloud runpod up',
    '  hildegard serve',
    'echo hi\nhildegard studio',
    'mkdir -p out # setup\nhildegard serve',
  ]) {
    const retired = runPreBash(retiredCmd);
    assert.equal(retired.status, 2, `expected retired deny for: ${retiredCmd}`);
    assert.match(retired.stdout, /Retired-App-Guard/);
    assert.match(retired.stderr, /Retired-App-Guard/);
  }
});

test('PostToolUse runs check_design.py on HTML writes, nudges small tier, and hardens malformed inputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-hook-'));
  try {
    const badHtml = join(dir, 'sloppy.html');
    const filler = Array.from({ length: 130 }, (_, i) => `<p>Line ${i}</p>`).join('\n');
    writeFileSync(
      badHtml,
      `<!doctype html><html><head><style>body { color: #ff0000; transition: all 0.3s; }</style></head><body>${filler}</body></html>`,
    );
    const res = spawnSync(py, ['-B', hookScript, '--tier', 'small'], {
      input: JSON.stringify({
        hook_event_name: 'PostToolUse',
        tool_name: 'Write',
        tool_input: { file_path: badHtml },
      }),
      encoding: 'utf8',
    });
    assert.equal(res.status, 0);
    const out = JSON.parse(res.stdout);
    const ctx = out.hookSpecificOutput.additionalContext;
    assert.match(ctx, /failed check_design\.py --html/);
    assert.match(ctx, /\[Hildegard Tier: small\]/);
    assert.match(ctx, /build_editorial\.mjs/);

    // Leading-dash relative filename must not inject CLI flags into check_design.py.
    const dashHtml = join(dir, '-dash.html');
    writeFileSync(dashHtml, '<!doctype html><html><body><p>ok</p></body></html>');
    const dashRes = spawnSync(py, ['-B', hookScript], {
      cwd: dir,
      input: JSON.stringify({
        hook_event_name: 'PostToolUse',
        tool_name: 'Write',
        tool_input: { file_path: '-dash.html' },
      }),
      encoding: 'utf8',
    });
    assert.equal(dashRes.status, 0);
    assert.doesNotMatch(dashRes.stdout, /unrecognized arguments/i);

    // Non-UTF-8 stdin must exit 0 without crashing.
    const binRes = spawnSync(py, ['-B', hookScript], {
      input: Buffer.from([0xff, 0xfe, 0x00, 0x62, 0x61, 0x64]),
    });
    assert.equal(binRes.status, 0);

    // Symlinked parent directory must be ignored (no traversal outside directory).
    if (process.platform !== 'win32') {
      const outside = join(dir, 'outside');
      const work = join(dir, 'work');
      mkdirSync(outside);
      mkdirSync(work);
      writeFileSync(
        join(outside, 'secret.html'),
        '<!doctype html><html><body style="color:#ff0000">x</body></html>',
      );
      symlinkSync(outside, join(work, 'linkdir'));
      const symRes = spawnSync(py, ['-B', hookScript], {
        cwd: work,
        input: JSON.stringify({
          hook_event_name: 'PostToolUse',
          tool_name: 'Write',
          tool_input: { file_path: 'linkdir/secret.html' },
        }),
        encoding: 'utf8',
      });
      assert.equal(symRes.status, 0);
      assert.equal(symRes.stdout.trim(), '');
    }

    // PostToolUse Bash ignores ffmpeg -i inputs when there is no media output (-f null -).
    const nullRes = spawnSync(py, ['-B', hookScript], {
      input: JSON.stringify({
        hook_event_name: 'PostToolUse',
        tool_name: 'Bash',
        tool_input: { command: 'ffmpeg -i input.mp4 -f null -' },
      }),
      encoding: 'utf8',
    });
    assert.equal(nullRes.status, 0);
    assert.equal(nullRes.stdout.trim(), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
