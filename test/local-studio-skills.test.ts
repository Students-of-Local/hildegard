// SPDX-License-Identifier: AGPL-3.0-only
// The Local Studio plugin's craft skills are made from skills/ by scripts/sync-local-studio-skills.mjs, never by hand,
// and the plugin is skills only: no MCP server, no launcher.
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanSkillText } from '../scripts/skill-scan.mjs';
import {
  CRAFT,
  drift,
  EDITS,
  expected,
  FILES,
  FIRST,
  firstBlock,
  GANTREL,
  GANTREL_COMMANDS,
  LEFT_OUT,
  PLUGIN,
  sync,
} from '../scripts/sync-local-studio-skills.mjs';
import { afterEach, describe, expect, it } from './support/vitest.ts';

const root = join(import.meta.dirname, '..');
const plugin = join(root, PLUGIN);
const toml = readFileSync(join(plugin, 'plugin.toml'), 'utf8');
const commands = [...toml.matchAll(/\[\[commands\]\]\s*\nname = "([^"]+)"[\s\S]*?skill = "([^"]+)"/g)].map(
  (m) => ({
    name: m[1]!,
    skill: m[2]!,
  }),
);
const unix = process.platform !== 'win32';

/** Every file under `dir`, as paths from it. */
function files(dir: string, sub = ''): string[] {
  return readdirSync(join(dir, sub), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(dir, join(sub, e.name)) : [join(sub, e.name)],
  );
}

const temps: string[] = [];
afterEach(() => {
  for (const t of temps.splice(0)) rmSync(t, { recursive: true, force: true });
});

/** A scratch repository holding only what the sync reads and writes. */
function scratch(): string {
  const repo = mkdtempSync(join(tmpdir(), 'hildegard-ls-sync-'));
  temps.push(repo);
  for (const s of CRAFT) cpSync(join(root, 'skills', s), join(repo, 'skills', s), { recursive: true });
  cpSync(plugin, join(repo, PLUGIN), { recursive: true });
  for (const { from } of FILES as { from: string }[]) cpSync(join(root, from), join(repo, from));
  return repo;
}

/** Flips one byte of the file at `rel` in `repo`. */
function flip(repo: string, rel: string, at = 0) {
  const p = join(repo, rel);
  const b = readFileSync(p);
  b[at] = (b[at]! ^ 0x01) & 0xff;
  writeFileSync(p, b);
}

// These run the whole sync over every craft skill; a busy Windows runner took over vitest's 5 s default.
describe('the Local Studio plugin’s craft skills', { timeout: 60_000 }, () => {
  it('are exactly what the sync makes of skills/', () => {
    expect(drift(root)).toEqual([]);
  });

  it('check out with LF line endings on every OS, so every OS ships the bytes Local Studio hashes', () => {
    // .gitattributes holds the plugin at eol=lf; without it a Windows checkout writes CRLF.
    const all = files(plugin);
    expect(all.length).toBeGreaterThan(100);
    const crlf = all.filter((f) => {
      const b = readFileSync(join(plugin, f));
      return !b.includes(0) && b.includes('\r');
    });
    expect(crlf).toEqual([]);
  });

  it('fail the check when one byte of a plugin copy changes, and the sync puts it back', () => {
    const repo = scratch();
    expect(drift(repo)).toEqual([]);
    for (const rel of [
      `${PLUGIN}/skills/hildegard-3d/SKILL.md`, // a copy with Local Studio edits in it
      `${PLUGIN}/skills/hildegard-photo-edit/scripts/fix.py`, // a plain copy
      `${PLUGIN}/icon.png`,
    ]) {
      flip(repo, rel, 40);
      const problems = drift(repo);
      expect(problems, rel).toHaveLength(1);
      expect(problems[0], rel).toContain(`${rel} differs`);
      const { wrote, problems: after } = sync(repo);
      expect(wrote).toEqual([rel]);
      expect(after).toEqual([]);
      expect(readFileSync(join(repo, rel))).toEqual(readFileSync(join(root, rel)));
    }
  });

  it('fail the check when skills/ changes until the sync runs', () => {
    const repo = scratch();
    flip(repo, 'skills/hildegard-sound/scripts/measure.py', 10);
    expect(drift(repo).join('\n')).toContain(`${PLUGIN}/skills/hildegard-sound/scripts/measure.py differs`);
    sync(repo);
    expect(drift(repo)).toEqual([]);
  });

  it('fail on a file or a skill the sync doesn’t make; the sync removes only files in its own skills', () => {
    const repo = scratch();
    const extra = `${PLUGIN}/skills/hildegard-film/scripts/extra.py`;
    writeFileSync(join(repo, extra), 'print(1)\n');
    mkdirSync(join(repo, PLUGIN, 'skills', 'hildegard-film', '__pycache__'));
    writeFileSync(join(repo, PLUGIN, 'skills', 'hildegard-film', '__pycache__', 'x.pyc'), 'x');
    mkdirSync(join(repo, PLUGIN, 'skills', 'hildegard-print'));
    writeFileSync(
      join(repo, PLUGIN, 'skills', 'hildegard-print', 'SKILL.md'),
      '---\nname: hildegard-print\n---\n',
    );
    const problems = drift(repo).join('\n');
    expect(problems).toContain(`${extra} isn't in skills/hildegard-film`);
    expect(problems).toContain('hildegard-film/__pycache__/x.pyc isn');
    expect(problems).toContain(`${PLUGIN}/skills/hildegard-print is not a synced craft skill`);
    const { removed, problems: after } = sync(repo);
    expect(removed.sort()).toEqual([extra, `${PLUGIN}/skills/hildegard-film/__pycache__/x.pyc`].sort());
    expect(existsSync(join(repo, PLUGIN, 'skills', 'hildegard-film', '__pycache__'))).toBe(false);
    // A folder it doesn't own stays for a person to delete.
    expect(existsSync(join(repo, PLUGIN, 'skills', 'hildegard-print', 'SKILL.md'))).toBe(true);
    expect(after).toHaveLength(1);
  });

  it('stop and name the edit when skills/ changes under it', () => {
    const repo = scratch();
    const src = join(repo, 'skills', 'hildegard-3d', 'SKILL.md');
    writeFileSync(src, readFileSync(src, 'utf8').replace('**hildegard-print**', '**hildegard-parts**'));
    expect(() => expected(repo)).toThrow(/EDITS\[2\] .*matches skills\/hildegard-3d\/SKILL\.md 0 times/);
    expect(drift(repo).join('\n')).toMatch(/EDITS\[2\]/);
    expect(() => sync(repo)).toThrow(/EDITS\[2\]/);
  });

  it('read CRLF line endings in skills/ and in the copy as LF', () => {
    const repo = scratch();
    for (const rel of ['skills/hildegard-art/SKILL.md', `${PLUGIN}/skills/hildegard-sound/SKILL.md`]) {
      const p = join(repo, rel);
      // From LF first: a Windows checkout of skills/ may already be CRLF.
      writeFileSync(p, readFileSync(p, 'utf8').replaceAll('\r\n', '\n').replaceAll('\n', '\r\n'));
      expect(readFileSync(p, 'utf8'), rel).toMatch(/[^\r]\r\n/);
      expect(readFileSync(p, 'utf8'), rel).not.toMatch(/\r\r|\r(?!\n)/);
    }
    expect(drift(repo)).toEqual([]);
  });

  it.skipIf(!unix)('refuse a link in skills/ or in the plugin', () => {
    const repo = scratch();
    symlinkSync('/etc/hostname', join(repo, 'skills', 'hildegard-design', 'references', 'out.md'));
    expect(() => expected(repo)).toThrow(/skills\/hildegard-design\/references\/out\.md is a link/);
    rmSync(join(repo, 'skills', 'hildegard-design', 'references', 'out.md'));
    const copy = join(repo, PLUGIN, 'skills', 'hildegard-art', 'SKILL.md');
    rmSync(copy);
    symlinkSync(join(root, PLUGIN, 'skills', 'hildegard-art', 'SKILL.md'), copy);
    expect(drift(repo).join('\n')).toContain('hildegard-art/SKILL.md is a link');
    expect(() => sync(repo)).toThrow(/is a link/);
  });

  it('ship the craft set, and leave out printing', () => {
    const shipped = readdirSync(join(plugin, 'skills')).sort();
    expect(shipped).toEqual([...CRAFT].sort());
    for (const out of ['hildegard-print', 'hildegard-openscad']) {
      expect(shipped).not.toContain(out);
      expect(LEFT_OUT[out], out).toBeTruthy();
    }
    for (const s of readdirSync(join(root, 'skills'), { withFileTypes: true }))
      if (s.isDirectory()) expect(CRAFT.includes(s.name) || s.name in LEFT_OUT, s.name).toBe(true);
    // No shipped text sends a model to a skill the plugin leaves out.
    for (const f of files(join(plugin, 'skills'))) {
      if (!/\.(md|py|json|html|css|svg)$/.test(f)) continue;
      const text = readFileSync(join(plugin, 'skills', f), 'utf8');
      expect(text, f).not.toMatch(/hildegard-(print|openscad)\b/);
    }
  });

  it('is skills only: no MCP server, launcher or capability', () => {
    expect(toml).not.toMatch(/^\[mcp\]/m);
    expect(toml).not.toMatch(/^capabilities\b/m);
    expect(existsSync(join(plugin, 'bin'))).toBe(false);
    for (const c of commands) expect(CRAFT, c.name).toContain(c.skill);
  });

  it('ship every skill its text sends a model to', () => {
    // The router named hildegard-design, -blog, -music and -motion before the plugin shipped them: a small model
    // reached for skills that weren't there.
    const shipped = new Set(readdirSync(join(plugin, 'skills')));
    const skills = new Set(
      readdirSync(join(root, 'skills'), { withFileTypes: true })
        .filter((s) => s.isDirectory())
        .map((s) => s.name),
    );
    for (const f of files(join(plugin, 'skills'))) {
      if (!/\.(md|py|json|html|css|svg)$/.test(f)) continue;
      const text = readFileSync(join(plugin, 'skills', f), 'utf8');
      for (const [name] of text.matchAll(/hildegard-[a-z0-9]+(?:-[a-z0-9]+)*/g))
        if (skills.has(name)) expect(shipped.has(name), `${f} names ${name}`).toBe(true);
    }
    for (const s of ['hildegard-design', 'hildegard-blog', 'hildegard-music', 'hildegard-motion'])
      expect(shipped.has(s), s).toBe(true);
  });

  // Local Studio binds the person's consent to the plugin folder's hash and asks again when it changes, so no
  // shipped text may send a model to work, write or run a script from inside it.
  const shippedText = () =>
    files(join(plugin, 'skills'))
      .filter((f) => f.endsWith('.md'))
      .map((f) => ({ f, text: readFileSync(join(plugin, 'skills', f), 'utf8') }));

  it('never send a model to work from inside the plugin', () => {
    const texts = shippedText();
    expect(texts.length).toBeGreaterThan(40);
    for (const { f, text } of texts) {
      expect(text, f).not.toMatch(/from (this|the)\s+skill's\s+(`[^`]*`\s+)?folder/i);
      // A script run by a path relative to the skill folder works only from inside it.
      expect(text, f).not.toMatch(/\bpython3?(\s+-[A-Za-z]+)*\s+\.?\/?scripts\//);
      expect(text, f).not.toMatch(/\bcd\s+[^\s`]*(<folder>|<skill>|scripts)/);
    }
    // The four the review found, by name.
    const film = readFileSync(join(plugin, 'skills', 'hildegard-film', 'SKILL.md'), 'utf8');
    for (const base of [root, plugin]) {
      const route = readFileSync(join(base, 'skills', 'hildegard-film', 'SKILL.md'), 'utf8');
      expect(route).toContain('For a plan only, stop after planning on either route.');
      expect(route).toContain('Plan from the supplied material without a checkout.');
      expect(route).toContain('the event timeline, proposed quotes with source credits, and gaps to verify.');
      expect(route).toMatch(/Mark unverified quotes\s+as candidates/);
      expect(route).toContain('Review each clip before generating the next.');
      expect(route).not.toContain('For an interview documentary, use the documentary kit below.');
      expect(route).toContain('Stop before downloading, recording, generating footage or rendering.');
    }
    expect(film).toContain('For documentary production only, use the documentary kit below.');
    expect(film).toContain('python3 -B <folder>/scripts/review_media.py spec.json');
    expect(film).toMatch(/from your working folder,\s+where spec\.json and the sheet go/);
    for (const s of ['hildegard-art', 'hildegard-craft', 'hildegard-loop'])
      expect(readFileSync(join(plugin, 'skills', s, 'SKILL.md'), 'utf8'), s).toContain(
        'python3 -B <folder>/scripts/review_media.py spec.json',
      );
    expect(readFileSync(join(plugin, 'skills', 'hildegard-blog', 'SKILL.md'), 'utf8')).toContain(
      '`python3 -B <folder>/scripts/prose_lint.py draft.md`',
    );
  });

  it('run every script in the plugin with -B, so Python writes no cache into it', () => {
    let runs = 0;
    for (const { f, text } of shippedText())
      for (const m of text.matchAll(/\bpython3?((?:\s+-[A-Za-z]+)*)\s+(\S*scripts\/\S*)/g)) {
        runs++;
        expect(m[1]!.split(/\s+/), `${f}: ${m[0]}`).toContain('-B');
      }
    expect(runs).toBeGreaterThan(50);
  });

  it('import a plugin module only in a script run with -B', () => {
    // Importing mesh_kit or motion from the plugin writes __pycache__ beside it unless Python runs with -B.
    // blender_kit is copied beside build.py and imported there by Blender, never from the plugin.
    const modules = new Set(
      files(join(plugin, 'skills'))
        .filter((f) => /[\\/]scripts[\\/][^\\/]+\.py$/.test(f))
        .map((f) => f.replace(/^.*[\\/]/, '').replace(/\.py$/, ''))
        .filter((m) => m !== 'blender_kit'),
    );
    expect(modules.has('mesh_kit') && modules.has('motion')).toBe(true);
    const names = [...modules].join('|');
    const imports = new RegExp(
      `^\\s*(from\\s+(${names})\\s+import\\b|import\\s+(${names})\\b)|\`from (${names}) import`,
      'm',
    );
    const texts = [
      ...shippedText(),
      // A script's docstring is what a model reads to learn how to import it.
      ...files(join(plugin, 'skills'))
        .filter((f) => f.endsWith('.py'))
        .map((f) => ({
          f,
          text: /"""[\s\S]*?"""/.exec(readFileSync(join(plugin, 'skills', f), 'utf8'))?.[0] ?? '',
        })),
    ];
    let found = 0;
    for (const { f, text } of texts)
      for (const para of text.split(/\n[ \t]*\n/)) {
        const pluginPath = /sys\.path\.(insert|append)\((?![^)]*__file__)/.test(para);
        if (!pluginPath && !imports.test(para)) continue;
        found++;
        expect(para, f).toMatch(/python3 -B\b/);
        expect(para, f).not.toMatch(/PYTHONDONTWRITEBYTECODE/);
      }
    expect(found).toBeGreaterThanOrEqual(3); // hildegard-3d, mesh_kit.py and motion's going-further.md
    for (const s of ['hildegard-3d', 'hildegard-motion'])
      expect(FIRST[s].join('\n'), s).toContain(
        'a script of yours that imports from `<folder>/scripts` as `python3 -B',
      );
  });

  it('define <folder> wherever a skill names it', () => {
    const skills = new Map<string, string>();
    for (const { f, text } of shippedText()) {
      const skill = f.split(/[\\/]/)[0]!;
      skills.set(skill, (skills.get(skill) ?? '') + text);
    }
    for (const [skill, all] of skills) {
      if (!all.includes('<folder>')) continue;
      expect(readFileSync(join(plugin, 'skills', skill, 'SKILL.md'), 'utf8'), skill).toContain(
        '`<folder>` is the folder on the "References are relative to" line',
      );
    }
    for (const s of ['hildegard-art', 'hildegard-film'])
      expect(FIRST[s].join('\n'), s).toContain('python3 -B <folder>/scripts/<name>.py');
  });

  it('hand printing to Gantrel, else the mesh', () => {
    expect(GANTREL).toContain('Gantrel');
    expect(GANTREL).toMatch(/mesh file/);
    for (const c of GANTREL_COMMANDS) expect(GANTREL).toContain(c);
    for (const s of ['hildegard', 'hildegard-3d', 'hildegard-loop']) {
      const text = readFileSync(join(plugin, 'skills', s, 'SKILL.md'), 'utf8');
      expect(text, s).toContain('Gantrel');
      for (const c of GANTREL_COMMANDS) expect(text, s).toContain(c);
    }
  });

  it('open each craft command’s skill with what to run first', () => {
    const craftCommands = commands.filter((c) => CRAFT.includes(c.skill));
    expect(craftCommands.map((c) => c.skill).sort()).toEqual(Object.keys(FIRST).sort());
    for (const { name, skill } of craftCommands) {
      const text = readFileSync(join(plugin, 'skills', skill, 'SKILL.md'), 'utf8');
      // What the model sees: Local Studio strips the front matter.
      const body = text.replace(/^---\n[\s\S]*?\n---\n/, '').trimStart();
      const firstScreen = body.split('\n').slice(0, 12).join('\n');
      expect(firstScreen, name).toMatch(/^# .+\n\n## In Local Studio\n/);
      expect(firstScreen, name).toMatch(/\nFirst (call|run|pick|write) /);
      expect(firstScreen, name).toMatch(/`(python3 -B [^`]+|chromium --headless[^`]+)`/);
    }
  });

  it('add nothing an attack scan blocks, and no dashes', () => {
    const added = [
      ...Object.keys(FIRST).map((s) => firstBlock(s) as string),
      ...(EDITS as { replace: string }[]).map((e) => e.replace),
    ];
    for (const text of added) {
      expect(
        scanSkillText(text).filter((f) => f.severity === 'block'),
        text,
      ).toEqual([]);
      expect(text).not.toMatch(/[–—]/);
    }
  });
});
