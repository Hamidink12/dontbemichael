'use strict';

/** The header shows the brand kit's horizontal lockup (owner, 2026-09-25):
 *  ink on the light theme, cream on the dark one. It used to show the old
 *  Michael portrait from docs/logo.png. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (p) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

test('the header uses the brand kit lockup, one per theme', () => {
  // Design v2: the top bar is its own component (branding/DESIGN.md 7.1).
  const app = read('src/renderer/src/shell/TopBar.tsx');
  assert.match(app, /import lockupLight from '@brandkit\/logo\/lockup\/digiens-ai-ofis-lockup-light\.svg\?url';/);
  assert.match(app, /import lockupDark from '@brandkit\/logo\/lockup\/digiens-ai-ofis-lockup-dark\.svg\?url';/);
  assert.doesNotMatch(app, /@brand\/logo\.png/);
  for (const f of ['light', 'dark']) {
    assert.ok(fs.existsSync(path.resolve(__dirname, `../branding/logo/lockup/digiens-ai-ofis-lockup-${f}.svg`)), f);
  }
  const css = read('src/renderer/src/design/tokens.css');
  assert.match(css, /:root\[data-cth-theme='dark'\] \.cth-lockup-light \{ display: none; \}/);
  assert.match(css, /:root\[data-cth-theme='dark'\] \.cth-lockup-dark \{ display: block; \}/);
  assert.match(read('electron.vite.config.ts'), /'@brandkit': resolve\(__dirname, 'branding'\)/);
});

test('the window icon, loading screen and app icon come from the brand kit', () => {
  const main = read('src/renderer/src/main.tsx');
  assert.match(main, /import brandMark from '@brandkit\/logo\/mark\/digiens-ai-ofis-mark-light\.svg\?url';/);
  assert.match(main, /import brandMarkDark from '@brandkit\/logo\/mark\/digiens-ai-ofis-mark-dark\.svg\?url';/);
  assert.match(main, /favicon\.href = brandMark;/);
  assert.match(main, /img\.src = window\.matchMedia\('\(prefers-color-scheme: dark\)'\)\.matches \? brandMarkDark : brandMark;/, 'the splash mark follows the system theme');
  assert.doesNotMatch(main, /@brand\/logo\.png/);
  assert.doesNotMatch(read('src/renderer/index.html'), /DBM|#6E1423/);
  // This fork's app icon was drawn again from its own mark (the pixel D).
  // branding/app-icon still holds upstream's Struck M icon set, so the build
  // icons are checked against the fork's mark instead: every pixel of the mark
  // is in build/icon.svg. The .icns, .ico and .png are made from that file.
  const mark = fs.readFileSync(path.resolve(__dirname, '../branding/logo/mark/digiens-ai-ofis-mark-light.svg'), 'utf8');
  const icon = fs.readFileSync(path.resolve(__dirname, '../build/icon.svg'), 'utf8');
  const pixels = mark.match(/<rect [^>]*\/>/g) ?? [];
  assert.ok(pixels.length >= 6, 'the mark is read');
  for (const px of pixels) assert.ok(icon.includes(px), `build/icon.svg has ${px}`);
  for (const f of ['icon.icns', 'icon.ico', 'icon.png']) assert.ok(fs.statSync(path.resolve(__dirname, '../build', f)).size > 0, f);
});
