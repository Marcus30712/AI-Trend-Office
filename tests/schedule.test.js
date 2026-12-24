import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { nextRun, officeStats, formatSeoul } from '../lib/schedule.js';
import { buildIndex } from '../lib/windows.js';
import { loadData } from '../tools/data-io.mjs';
import { config } from './helpers.js';

const kst = (s) => new Date(`${s}+09:00`);
const iso = (d) => d.toISOString();

test('일정: 매일 아침 08:12, 토요일 09:11', () => {
  assert.deepEqual(config.schedule, { morning: { days: [0, 1, 2, 3, 4, 5, 6], time: '08:12' }, weekly: { days: [6], time: '09:11' } });
});

test('nextRun: 다음 실행 시각, 딱 그 시각이면 다음 번', () => {
  assert.equal(iso(nextRun(config.schedule.morning, kst('2026-12-01T01:00:00'))), iso(kst('2026-12-01T08:12:00')));
  assert.equal(iso(nextRun(config.schedule.morning, kst('2026-12-04T08:12:00'))), iso(kst('2026-12-05T08:12:00')), '주말에도 돈다');
  assert.equal(iso(nextRun(config.schedule.weekly, kst('2026-12-01T01:00:00'))), iso(kst('2026-12-05T09:11:00')));
  assert.equal(iso(nextRun(config.schedule.weekly, kst('2026-12-05T09:11:00'))), iso(kst('2026-12-12T09:11:00')));
});

test('formatSeoul: 한국어와 영어', () => {
  assert.equal(formatSeoul(kst('2026-12-02T08:12:00')), '12월 2일 (수) 오전 8:12');
  assert.equal(formatSeoul(kst('2026-12-05T13:05:00')), '12월 5일 (토) 오후 1:05');
  assert.equal(formatSeoul(kst('2026-12-10T12:05:00'), 'en'), 'Thu, Dec 10, 12:05 PM');
});

test('officeStats: 현황 숫자', () => {
  const d = loadData(fileURLToPath(new URL('fixtures/data', import.meta.url)));
  const index = buildIndex(d.itemFiles, d.reports, config, new Date());
  const st = officeStats(index, d.items, config, kst('2026-12-05T10:00:00'));
  assert.equal(st.itemCount, 16);
  assert.deepEqual(st.byIndustry, { models: 4, research: 3, tools: 4, business: 2, policy: 4 }); // 꼬리표가 둘인 소식은 양쪽에
  assert.deepEqual([st.briefingCount, st.weeklyCount], [2, 1]);
  assert.equal(st.stale, false);
  assert.equal(iso(st.next.morning), iso(kst('2026-12-06T08:12:00')));
  assert.equal(iso(st.next.weekly), iso(kst('2026-12-12T09:11:00')));
  const empty = officeStats(null, [], config, kst('2026-12-02T09:00:00'));
  assert.deepEqual([empty.itemCount, empty.lastCollectedAt, empty.stale], [0, null, false]);
});
