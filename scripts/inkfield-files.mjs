// SPDX-License-Identifier: AGPL-3.0-only
// A working copy can contain customer uploads, SQLite journals or local configuration.
const files = new Set([
  'README.md',
  'booking.test.mjs',
  'i18n.md',
  'i18n.test.mjs',
  'providers/README.md',
  'providers/index.mjs',
  'providers/pages.mjs',
  'providers/providers.test.mjs',
  'server.mjs',
  'ui/app.js',
  'ui/index.html',
  'ui/poster.svg',
  'ui/style.css',
]);
export function distributable(path) {
  const parts = path.split('/');
  const i = parts.findIndex(
    (dir, index) =>
      dir === 'hildegard-web' && parts[index + 1] === 'examples' && parts[index + 2] === 'inkfield',
  );
  if (i < 0) return true;
  return files.has(parts.slice(i + 3).join('/'));
}
