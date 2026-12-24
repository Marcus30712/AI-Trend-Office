import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const tpl = readFileSync(new URL('../sw.js.template', import.meta.url), 'utf8');

test('precache install bypasses the HTTP cache', () => {
  assert.match(tpl, /new Request\([^)]*cache:\s*'reload'/);
});

test('network-first fallback looks in every cache (precached config too)', () => {
  const nf = tpl.slice(tpl.indexOf('async function storedCopy'), tpl.indexOf('async function cacheFirst'));
  assert.match(nf, /async function networkFirst[\s\S]*storedCopy\(request\)/);
  assert.match(nf, /caches\.match\(request/);
  assert.doesNotMatch(nf, /[^s]\bcache\.match\(/);
});

test('sw_list ignores untracked files', () => {
  const stray = `${root}assets/pm/stray-untracked.tmp`;
  writeFileSync(stray, 'x');
  try {
    const r = spawnSync('python3', ['tools/sw_list.py', '--check'], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally {
    rmSync(stray);
  }
});
