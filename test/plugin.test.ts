// SPDX-License-Identifier: AGPL-3.0-only
// The repository as a Claude Code plugin and marketplace, and the skill packs for apps that take an upload
// (scripts/pack-skills.mjs).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { icons, packSkills, skillNames } from '../scripts/pack-skills.mjs';
import { describe, expect, it } from './support/vitest.ts';

const root = join(import.meta.dirname, '..');
const json = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));

/** The entries of a zip, by reading its central directory. */
function unzip(buf: Buffer): Map<string, Buffer> {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const out = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    expect(buf.readUInt32LE(at)).toBe(0x02014b50);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extra = buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    const offset = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString('utf8');
    const local = offset + 30 + buf.readUInt16LE(offset + 26) + buf.readUInt16LE(offset + 28);
    out.set(name, inflateRawSync(buf.subarray(local, local + size)));
    at += 46 + nameLen + extra;
  }
  return out;
}

describe('the Claude Code plugin', () => {
  const plugin = json('.claude-plugin/plugin.json');
  const market = json('.claude-plugin/marketplace.json');

  it('is a marketplace of one plugin, the repository itself', () => {
    expect(market.name).toBe('hildegard');
    expect(market.owner.name).toBeTruthy();
    expect(market.plugins).toHaveLength(1);
    expect(market.plugins[0]).toMatchObject({ name: 'hildegard', source: './' });
    expect(plugin.name).toBe('hildegard');
  });

  it('carries the release version', () => {
    expect(plugin.version).toBe(json('package.json').version);
  });

  it('is skills only: no MCP server, hooks or commands', () => {
    expect(plugin.mcpServers).toBeUndefined();
    expect(plugin.hooks).toBeUndefined();
    expect(existsSync(join(root, '.mcp.json'))).toBe(false);
    expect(existsSync(join(root, 'plugin'))).toBe(false);
  });

  it('has no top-level bin folder, which the Claude app and claude.ai refuse in a plugin', () => {
    expect(existsSync(join(root, 'bin'))).toBe(false);
  });

  it('ships an icon the plugin directory accepts', () => {
    const png = readFileSync(join(root, '.claude-plugin', 'icon.png'));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(png.readUInt32BE(20));
    expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(512);
    expect(statSync(join(root, '.claude-plugin', 'icon.png')).size).toBeLessThan(2 * 1024 * 1024);
  });
});

describe('the Codex plugin, for Codex and OpenAI’s plugin directory', () => {
  const codex = json('.codex-plugin/plugin.json');
  const claude = json('.claude-plugin/plugin.json');
  const market = json('.agents/plugins/marketplace.json');

  it('is the same plugin at the same version as the Claude one', () => {
    expect(codex.name).toBe(claude.name);
    expect(codex.version).toBe(json('package.json').version);
    expect(codex.license).toBe(claude.license);
    expect(market.plugins).toHaveLength(1);
    expect(market.plugins[0]).toMatchObject({ name: 'hildegard', source: { source: 'local', path: './' } });
  });

  it('is skills only, since the directory takes no local MCP server', () => {
    expect(codex.skills).toBe('./skills/');
    expect(codex.mcpServers).toBeUndefined();
  });

  it('fills every listing field the directory requires, within its limits', () => {
    const ui = codex.interface;
    expect(codex.description.length).toBeLessThanOrEqual(4000);
    expect(codex.author.name).toBeTruthy();
    expect(ui.displayName.length).toBeLessThanOrEqual(30);
    expect(ui.shortDescription.length).toBeLessThanOrEqual(30);
    expect(ui.longDescription.length).toBeLessThanOrEqual(4000);
    expect(ui.developerName.length).toBeLessThanOrEqual(80);
    expect(ui.category).toBeTruthy();
    expect(Array.isArray(ui.capabilities)).toBe(true);
    for (const icon of [ui.composerIcon, ui.logo]) expect(existsSync(join(root, icon))).toBe(true);
  });
});

describe('the skill packs', () => {
  const out = mkdtempSync(join(tmpdir(), 'hg-pack-'));
  const files: string[] = packSkills(out, '9.9.9');

  it('makes a .plugin with every skill and no MCP server', () => {
    const z = unzip(readFileSync(join(out, 'hildegard.plugin')));
    const manifest = JSON.parse(z.get('.claude-plugin/plugin.json')!.toString());
    expect(manifest.version).toBe('9.9.9');
    expect(manifest.mcpServers).toBeUndefined();
    expect(z.has(manifest.icon.replace(/^\.\//, ''))).toBe(true);
    expect(z.has('README.md')).toBe(true);
    for (const name of skillNames()) expect(z.has(`skills/${name}/SKILL.md`)).toBe(true);
    expect([...z.keys()].some((n) => n.startsWith('bin/') || n.includes('__pycache__'))).toBe(false);
    expect(z.get('skills/hildegard/SKILL.md')!.toString()).toBe(
      readFileSync(join(root, 'skills', 'hildegard', 'SKILL.md'), 'utf8'),
    );
  });

  it('makes a Codex plugin zip with every skill, its icon and no MCP server', () => {
    const z = unzip(readFileSync(join(out, 'hildegard-codex.zip')));
    const manifest = JSON.parse(z.get('.codex-plugin/plugin.json')!.toString());
    expect(manifest.version).toBe('9.9.9');
    expect(manifest.mcpServers).toBeUndefined();
    expect(z.has('.claude-plugin/plugin.json')).toBe(false);
    for (const icon of [manifest.interface.composerIcon, manifest.interface.logo])
      expect(z.has(icon.replace(/^\.\//, '')), icon).toBe(true);
    expect(z.has('LICENSE')).toBe(true);
    for (const name of skillNames()) expect(z.has(`skills/${name}/SKILL.md`)).toBe(true);
  });

  it('refuses icon paths that climb out of the plugin', () => {
    const repo = mkdtempSync(join(tmpdir(), 'hg-repo-'));
    for (const bad of [
      '../outside.png',
      '..\\outside.png',
      '/outside.png',
      'assets/..\\..\\outside.png',
      'C:\\outside.png',
      'C:/outside.png',
    ])
      expect(() => icons(repo, [bad]), bad).toThrow(/outside the plugin/);
  });

  it('packs the icons each manifest names, wherever they are', () => {
    const repo = mkdtempSync(join(tmpdir(), 'hg-repo-'));
    for (const p of ['.claude-plugin', 'README.md', 'LICENSE'])
      cpSync(join(root, p), join(repo, p), { recursive: true });
    mkdirSync(join(repo, 'skills', 'one'), { recursive: true });
    writeFileSync(join(repo, 'skills', 'one', 'SKILL.md'), '---\nname: one\n---\n');
    mkdirSync(join(repo, '.codex-plugin'));
    mkdirSync(join(repo, 'assets'));
    writeFileSync(join(repo, 'assets', 'composer.png'), 'composer');
    writeFileSync(join(repo, 'assets', 'logo.png'), 'logo');
    const codex = json('.codex-plugin/plugin.json');
    codex.interface = {
      ...codex.interface,
      composerIcon: './assets/composer.png',
      logo: './assets/logo.png',
    };
    writeFileSync(join(repo, '.codex-plugin', 'plugin.json'), JSON.stringify(codex));
    const at = mkdtempSync(join(tmpdir(), 'hg-pack-'));
    packSkills(at, '9.9.9', repo);
    const z = unzip(readFileSync(join(at, 'hildegard-codex.zip')));
    expect(z.get('assets/composer.png')!.toString()).toBe('composer');
    expect(z.get('assets/logo.png')!.toString()).toBe('logo');
    expect(z.has('.claude-plugin/icon.png')).toBe(false);
    expect(unzip(readFileSync(join(at, 'hildegard.plugin'))).has('.claude-plugin/icon.png')).toBe(true);
  });

  it('makes one zip per skill, with the skill’s folder at the top', () => {
    expect(files).toHaveLength(skillNames().length + 2);
    const z = unzip(readFileSync(join(out, 'skill-hildegard-3d.zip')));
    // Its own files, and the ones other skills share with it (skills/SHARED.json), so it works uploaded alone.
    expect([...z.keys()].sort()).toEqual([
      'hildegard-3d/SKILL.md',
      'hildegard-3d/references/baku.md',
      'hildegard-3d/references/blender-cinema.md',
      'hildegard-3d/references/cinema-3d-animation-craft.md',
      'hildegard-3d/references/print3d-license.md',
      'hildegard-3d/references/slop.md',
      'hildegard-3d/scripts/blender_kit.py',
      'hildegard-3d/scripts/check_game_asset.py',
      'hildegard-3d/scripts/layers.js',
      'hildegard-3d/scripts/mesh_kit.py',
      'hildegard-3d/scripts/review_mesh.py',
    ]);
    expect([...unzip(readFileSync(join(out, 'skill-hildegard-print.zip'))).keys()].sort()).toEqual([
      'hildegard-print/SKILL.md',
      'hildegard-print/references/measuring.md',
      'hildegard-print/references/parts-and-fits.md',
      'hildegard-print/references/print3d-license.md',
      'hildegard-print/scripts/mesh_kit.py',
      'hildegard-print/scripts/print_kit.py',
      'hildegard-print/scripts/review_mesh.py',
    ]);
    // The design skill carries poster research and distilled craft references so it works alone.
    const design = [...unzip(readFileSync(join(out, 'skill-hildegard-design.zip'))).keys()].sort();
    expect(design).toEqual(
      expect.arrayContaining([
        'hildegard-design/SKILL.md',
        'hildegard-design/references/editorial-heroes.md',
        'hildegard-design/references/poster-craft-distillation.md',
        'hildegard-design/scripts/check_design.py',
        'hildegard-design/scripts/poster_research.py',
      ]),
    );
  });

  it('writes the same bytes for the same files', () => {
    const again = mkdtempSync(join(tmpdir(), 'hg-pack-'));
    packSkills(again, '9.9.9');
    for (const f of ['hildegard.plugin', 'hildegard-codex.zip'])
      expect(readFileSync(join(again, f)).equals(readFileSync(join(out, f)))).toBe(true);
  });
});
