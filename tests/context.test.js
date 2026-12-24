import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays } from '../lib/dates.js';
import { item, weekly, TOPICS } from './helpers.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (...args) => spawnSync('node', ['tools/context.mjs', ...args, '--data', 'tests/fixtures/data'], { cwd: root, encoding: 'utf8' });
const json = (...args) => { const r = run(...args); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };

test('collect: 이미 쌓인 링크, 어디부터 찾을지', () => {
  const out = json('collect', '--date', '2026-12-06');
  assert.equal(out.date, '2026-12-06');
  assert.equal(out.lastCollected, '2026-12-05');
  assert.equal(out.searchFrom, '2026-12-03');
  assert.equal(out.knownUrls.length, 16);
  assert.ok(out.knownTitles.includes('가온랩, 새 모델 가온 2 공개'));
});

test('briefing: 기간 소식을 분야별로 묶어서도 보여 준다', () => {
  const out = json('briefing', '--date', '2026-12-05');
  assert.deepEqual(out.window, { from: '2026-12-02', to: '2026-12-05' });
  assert.equal(out.windowCount, 5);
  assert.deepEqual(out.byTopic.map((t) => [t.topic, t.itemIds.length]), [['models', 1], ['research', 1], ['tools', 1], ['business', 2], ['policy', 0]]);
  assert.deepEqual(out.pastIdeaTitles, ['우리 집 AI 요금 비교표', '휴대폰 속 AI 고르기', 'AI 규칙 달력'], '앞선 보고서와 같은 날의 주간 보고. 자기 아이디어는 빼고');
});

test('weekly: 한 주 소식과 지난 흐름 이름표', () => {
  const out = json('weekly', '--date', '2026-12-12');
  assert.deepEqual(out.window, { from: '2026-12-05', to: '2026-12-12' });
  assert.deepEqual(out.knownTags.map((t) => t.tag), ['AI-소형화', 'AI-자기개선']);
});

test('weekly: 같은 날 아침 브리핑의 아이디어도 이미 낸 것으로 알려 준다', () => {
  assert.deepEqual(json('weekly', '--date', '2026-12-05').pastIdeaTitles, ['우리 집 AI 요금 비교표', '맡긴 일 중간 확인표']);
});

test('advice: 그날 주간 보고와 근거 소식', () => {
  const out = json('advice', '--date', '2026-12-05');
  assert.equal(out.weekly.id, '2026-12-05-weekly');
  assert.ok(out.items.some((it) => it.id === '2026-12-02-models-02'));
  assert.deepEqual(out.advisors, ['big', 'act', 'risk']);
  assert.equal(out.prevAdvice, null);
  assert.equal(json('advice', '--date', '2026-12-12').weekly, null);
});

test('몇 달 쌓여도 로봇이 읽을 맥락은 커지지 않는다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aito-many-'));
  for (const d of ['items', 'reports', 'advice']) mkdirSync(join(dir, d));
  const last = '2026-12-05';
  for (let i = 0; i < 120; i++) {
    const day = addDays(last, -i);
    const items = Array.from({ length: 20 }, (_, n) => {
      const bot = TOPICS[n % 5];
      return item({ id: `${day}-${bot}-${String(n + 1).padStart(2, '0')}`, bot, industries: [bot], collected: day, published: day, url: `https://example.com/${day}/a-rather-long-address-for-one-story-${n}`, title: `${day} ${n}번째 소식의 제목`, summary: '가'.repeat(200) });
    });
    writeFileSync(join(dir, 'items', `${day}.json`), JSON.stringify({ collectedAt: `${day}T08:20:00+09:00`, items }));
  }
  const ids = [`${last}-models-01`, `${last}-research-02`];
  writeFileSync(join(dir, 'reports', `${last}-weekly.json`), JSON.stringify(weekly({ itemIds: ids, trends: [{ tag: 'AI-소형화', title: '흐름', body: '설명', itemIds: ids }] })));
  const size = (mode, date) => {
    const r = spawnSync('node', ['tools/context.mjs', mode, '--date', date, '--data', dir], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.length;
  };
  for (const [mode, date] of [['collect', '2026-12-06'], ['advice', last]]) assert.ok(size(mode, date) < 80000, `${mode}: ${size(mode, date)}자`);
  const advice = JSON.parse(spawnSync('node', ['tools/context.mjs', 'advice', '--date', last, '--data', dir], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }).stdout);
  assert.deepEqual(advice.items.map((x) => x.id), ids, '주간 보고가 근거로 단 소식은 요약까지');
  assert.equal(advice.items[0].summary.length, 200);
  assert.deepEqual(Object.keys(advice.recentItems[0]).sort(), ['id', 'published', 'title']);
});

test('모르는 낱말이면 2로 끝난다', () => assert.equal(run('yearly').status, 2));
