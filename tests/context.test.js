import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
  assert.deepEqual(out.pastIdeaTitles, ['우리 집 AI 요금 비교표']);
});

test('weekly: 한 주 소식과 지난 흐름 이름표', () => {
  const out = json('weekly', '--date', '2026-12-12');
  assert.deepEqual(out.window, { from: '2026-12-05', to: '2026-12-12' });
  assert.deepEqual(out.knownTags.map((t) => t.tag), ['AI-소형화', 'AI-자기개선']);
});

test('advice: 그날 주간 보고와 근거 소식', () => {
  const out = json('advice', '--date', '2026-12-05');
  assert.equal(out.weekly.id, '2026-12-05-weekly');
  assert.ok(out.items.some((it) => it.id === '2026-12-02-models-02'));
  assert.deepEqual(out.advisors, ['big', 'act', 'risk']);
  assert.equal(out.prevAdvice, null);
  assert.equal(json('advice', '--date', '2026-12-12').weekly, null);
});

test('모르는 낱말이면 2로 끝난다', () => assert.equal(run('yearly').status, 2));
