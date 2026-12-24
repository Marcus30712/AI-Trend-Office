import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateReport } from '../lib/schema.js';
import { knownTags } from '../lib/windows.js';
import { renderReport } from '../app/views.js';
import { config, weekly } from './helpers.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const opts = { windowCount: 0, pastIdeaTitles: [] };
const withTags = (...tags) => weekly({ trends: tags.map((tag) => ({ tag, title: `흐름 ${tag}`, body: '설명', itemIds: [] })) });
const check = (r) => validateReport(r, new Map(), opts, config);

test('weekly trend needs a tag', () => {
  const r = weekly({ trends: [{ title: '흐름', body: '설명', itemIds: [] }] });
  assert.ok(check(r).some((e) => e.includes('이름표')));
});

test('tag shape: no spaces, 2~20 chars', () => {
  for (const bad of ['AI 검수', 'A', 'ㄱ'.repeat(21), '-AI', 'AI--검수']) {
    assert.ok(check(withTags(bad)).some((e) => e.includes('이름표')), bad);
  }
  assert.deepEqual(check(withTags('AI-검수자')), []);
  assert.deepEqual(check(withTags('AI-검수자', '사람-연결')), []);
});

test('same tag twice in one report fails', () => {
  assert.ok(check(withTags('AI-검수자', 'AI-검수자')).some((e) => e.includes('겹칩니다')));
});

test('knownTags: weekly reports before date, most recent first', () => {
  const w = (date, tags) => ({ ...withTags(...tags), id: `${date}-weekly`, date });
  const brief = { id: '2026-12-09-briefing', type: 'briefing', date: '2026-12-09', trends: [{ tag: '브리핑-태그', title: 'x' }] };
  const tags = knownTags([w('2026-12-05', ['AI-검수자', '사람-연결']), w('2026-12-12', ['AI-검수자']), w('2026-12-19', ['오늘-태그']), brief], '2026-12-19');
  assert.deepEqual(tags, [
    { tag: 'AI-검수자', title: '흐름 AI-검수자', lastDate: '2026-12-12', count: 2 },
    { tag: '사람-연결', title: '흐름 사람-연결', lastDate: '2026-12-05', count: 1 },
  ]);
});

test('tag chip is shown and escaped', () => {
  const ok = renderReport(withTags('AI-검수자'), new Map(), config);
  assert.match(ok, /class="flow-tag">AI-검수자</);
  const bad = renderReport(withTags('<b>x</b>'), new Map(), config);
  assert.ok(bad.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(!bad.includes('<b>x</b>'));
});

test('context weekly lists knownTags', () => {
  const r = spawnSync('node', ['tools/context.mjs', 'weekly', '--data', 'tests/fixtures/data', '--date', '2026-12-12'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.knownTags.map((t) => t.tag), ['AI-소형화', 'AI-자기개선']);
});
