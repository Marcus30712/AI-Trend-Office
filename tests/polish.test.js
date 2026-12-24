import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { normalizeName, applyName } from '../lib/prefs.js';
import { precacheKey } from '../lib/cache.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const tpl = read('sw.js.template');

test('call name: "$" patterns are literal, "님" alone means default', () => {
  assert.equal(applyName('사장님, 안녕하세요', "$&"), '$&, 안녕하세요');
  assert.equal(applyName('사장님, 안녕하세요', "$'님"), "$'님, 안녕하세요");
  assert.equal(normalizeName('님'), '사장님');
  assert.equal(normalizeName(' 님 '), '사장님');
});

test('sw prunes only for the real data/index.json under the scope', () => {
  assert.match(tpl, /new URL\('data\/index\.json', self\.registration\.scope\)/);
  assert.doesNotMatch(tpl, /endsWith\('\/data\/index\.json'\)/);
});

test('sw serves the app shell only for the scope root and index.html', () => {
  assert.match(tpl, /function isAppPage\(/);
  assert.match(tpl, /req\.mode === 'navigate' && isAppPage\(url\)/);
});

test('sw network-first falls back to a stored copy after a timeout', () => {
  assert.match(tpl, /NETWORK_TIMEOUT_MS = 4000/);
});

test('manifest has separate any and maskable icons that exist', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  const purposes = m.icons.map((i) => i.purpose);
  assert.ok(purposes.includes('any') && purposes.includes('maskable'));
  assert.ok(!purposes.some((p) => p.includes(' ')));
  for (const i of m.icons) assert.ok(existsSync(new URL(`../${i.src}`, import.meta.url)), i.src);
});

test('index.html marks iOS home-screen app mode', () => {
  const html = read('index.html');
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/);
  assert.match(html, /<meta name="mobile-web-app-capable" content="yes">/);
});

test('precacheKey ignores the data cache', () => {
  assert.equal(precacheKey(['aito-data']), null);
  assert.equal(precacheKey(['aito-data', 'aito-1a2b3c4d']), 'aito-1a2b3c4d');
  assert.equal(precacheKey([]), null);
});
