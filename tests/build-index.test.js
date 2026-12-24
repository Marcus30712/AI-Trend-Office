import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildIndex } from '../lib/windows.js';
import { loadData } from '../tools/data-io.mjs';
import { config } from './helpers.js';

const fixtures = fileURLToPath(new URL('fixtures/data', import.meta.url));
const now = new Date('2026-12-05T09:30:00+09:00');
const data = loadData(fixtures);

test('buildIndex: 파일과 보고서를 새것부터, 개수와 함께', () => {
  const idx = buildIndex(data.itemFiles, data.reports, config, now);
  assert.deepEqual(idx.itemFiles, ['2026-12-05.json', '2026-12-02.json', '2026-12-01.json']);
  assert.deepEqual(idx.reports.map((r) => r.id), ['2026-12-05-weekly', '2026-12-05-briefing', '2026-12-02-briefing']);
  const b = idx.reports[2];
  assert.equal(b.headline, '작고 싼 모델이 휴대폰 안으로 들어온다');
  assert.equal(b.itemCount, 8);
  assert.equal(b.ideaCount, 1);
  assert.deepEqual([...b.industries].sort(), ['models', 'policy', 'research', 'tools']);
  assert.equal(idx.generatedAt, now.toISOString());
});

test('buildIndex: 마지막 수집 시각과 로봇별 새 소식 수는 가장 새 파일에서', () => {
  const idx = buildIndex(data.itemFiles, data.reports, config, now);
  assert.equal(idx.lastCollectedAt, '2026-12-05T08:22:00+09:00');
  assert.deepEqual(idx.bots.business, { lastRun: '2026-12-05T08:22:00+09:00', newCount: 2 });
  assert.deepEqual(idx.bots.policy, { lastRun: '2026-12-05T08:22:00+09:00', newCount: 0 });
  assert.deepEqual(idx.bots.editor, { lastRun: '2026-12-05T09:16:00+09:00', newCount: 1 });
});

test('buildIndex: 아무것도 없을 때', () => {
  const idx = buildIndex([], [], config, now);
  assert.equal(idx.lastCollectedAt, null);
  assert.deepEqual([idx.itemFiles, idx.reports, idx.adviceFiles, idx.interviewFiles, idx.en], [[], [], [], [], []]);
  for (const bot of config.bots) assert.deepEqual(idx.bots[bot.id], { lastRun: null, newCount: 0 });
});

test('buildIndex: 새 소식이 없던 날도 수집 시각은 새로워진다', () => {
  const files = [
    { name: '2026-12-01.json', collectedAt: '2026-12-01T08:20:00+09:00', items: [] },
    { name: '2026-12-02.json', collectedAt: '2026-12-02T08:20:00+09:00', items: [] },
  ];
  assert.equal(buildIndex(files, [], config, now).lastCollectedAt, '2026-12-02T08:20:00+09:00');
});

test('buildIndex: 자문과 면접 파일 이름, 영어 제목', () => {
  const en = new Map([['reports/2026-12-02-briefing.json', { headline: 'Small, cheap models move into phones' }]]);
  const idx = buildIndex(data.itemFiles, data.reports, config, now, { adviceFiles: ['2026-12-05.json'], interviewFiles: ['2026-12-06-1.json'], en });
  assert.deepEqual(idx.adviceFiles, ['2026-12-05.json']);
  assert.deepEqual(idx.interviewFiles, ['2026-12-06-1.json']);
  assert.deepEqual(idx.en, ['reports/2026-12-02-briefing.json']);
  assert.equal(idx.reports[2].enHeadline, 'Small, cheap models move into phones');
  assert.equal(idx.reports[0].enHeadline, undefined);
});

test('buildIndex: 숫자가 어긋난 영어 제목은 쓰지 않는다', () => {
  const reports = [{ id: 'r', type: 'briefing', date: '2026-12-02', headline: '매출의 12~15%', itemIds: [] }];
  const idx = (headline) => buildIndex([], reports, config, now, { en: new Map([['reports/r.json', { headline }]]) }).reports[0].enHeadline;
  assert.equal(idx('about 12-16%'), undefined);
  assert.equal(idx('12-15% of revenue'), '12-15% of revenue');
});
