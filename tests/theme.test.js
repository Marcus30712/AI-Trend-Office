import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveTheme } from '../lib/theme.js';

test('resolveTheme', () => {
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('xx', true), 'dark');
  assert.equal(resolveTheme(undefined, false), 'light');
});

test('index.html applies the theme before the stylesheet loads', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.indexOf('aito.theme');
  assert.ok(script > 0 && script < html.indexOf('app/style.css'));
});

test('어두운 화면: 남색 PM 그림이 묻히지 않게 밝은 칸, 섞기 효과는 쓰지 않음', () => {
  const css = readFileSync(new URL('../app/style.css', import.meta.url), 'utf8');
  assert.match(css, /:root\[data-theme="dark"\]\s*\{/);
  assert.match(css, /\[data-theme="dark"\] \.pm-art[^{]*\{[^}]*background: var\(--art-chip\)/);
  assert.doesNotMatch(css, /mix-blend-mode/);
});
