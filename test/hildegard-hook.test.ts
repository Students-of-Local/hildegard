// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const hookScript = resolve(import.meta.dirname, '../hooks/hildegard_hook.py');
const hooksJson = resolve(import.meta.dirname, '../hooks/hooks.json');

test('hooks/hooks.json parses cleanly and wires hildegard_hook.py', () => {
  const cfg = JSON.parse(readFileSync(hooksJson, 'utf8'));
  assert.ok(Array.isArray(cfg.hooks.PreToolUse));
  assert.ok(Array.isArray(cfg.hooks.PostToolUse));
  assert.match(JSON.stringify(cfg), /hildegard_hook\.py/);
});

test('PreToolUse blocks unbounded lavfi FFmpeg sources and retired CLI commands while allowing capped commands', () => {
  const unbounded = spawnSync(py, ['-B', hookScript], {
    input: JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'ffmpeg -f lavfi -i color=c=white:s=1920x1080 -i in.mp4 out.mp4' },
    }),
    encoding: 'utf8',
  });
  assert.equal(unbounded.status, 2);
  const uOut = JSON.parse(unbounded.stdout);
  assert.equal(uOut.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(uOut.hookSpecificOutput.permissionDecisionReason, /Infinite-FFmpeg-Guard/);

  const capped = spawnSync(py, ['-B', hookScript], {
    input: JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'ffmpeg -f lavfi -i color=c=white:s=1920x1080:d=0.14 -t 5 out.mp4' },
    }),
    encoding: 'utf8',
  });
  assert.equal(capped.status, 0);

  const retired = spawnSync(py, ['-B', hookScript], {
    input: JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'hildegard cloud runpod up' },
    }),
    encoding: 'utf8',
  });
  assert.equal(retired.status, 2);
  assert.match(retired.stdout, /Retired-App-Guard/);
});

test('PostToolUse runs check_design.py on HTML writes and hands small models JSON builder nudges', () => {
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
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
