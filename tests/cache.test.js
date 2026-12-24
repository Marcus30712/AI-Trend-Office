import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dataKeepList, shouldPrune, precacheKey, KEEP_DATES } from '../lib/cache.js';

const nov = (n) => `2026-11-${String(n).padStart(2, '0')}`;
const oct = (n) => `2026-10-${String(n).padStart(2, '0')}`;

test('dataKeepList: 데이터가 있는 최근 30개 날짜 (빈 날이 있어도)', () => {
  const dates = [...Array.from({ length: 20 }, (_, i) => oct(i + 1)), ...Array.from({ length: 20 }, (_, i) => nov(i + 1))];
  const keep = dataKeepList({
    itemFiles: dates.map((d) => `${d}.json`).reverse(),
    reports: [{ id: `${nov(20)}-briefing`, date: nov(20) }, { id: `${oct(11)}-weekly`, date: oct(11) }, { id: `${oct(10)}-weekly`, date: oct(10) }],
  });
  assert.equal(KEEP_DATES, 30);
  assert.equal(keep[0], 'data/index.json');
  assert.equal(keep.filter((p) => p.startsWith('data/items/')).length, 30);
  assert.ok(keep.includes(`data/items/${oct(11)}.json`) && !keep.includes(`data/items/${oct(10)}.json`));
  assert.ok(keep.includes(`data/reports/${nov(20)}-briefing.json`) && keep.includes(`data/reports/${oct(11)}-weekly.json`));
  assert.ok(!keep.includes(`data/reports/${oct(10)}-weekly.json`));
  assert.equal(new Set(keep).size, keep.length);
  assert.deepEqual(dataKeepList(null), ['data/index.json']);
});

test('dataKeepList: 자문은 남기고, 잠긴 면접은 미리 받지 않으며, 남기는 파일의 영어도 남긴다', () => {
  const keep = dataKeepList({
    itemFiles: ['2026-12-02.json'],
    reports: [{ id: '2026-12-02-briefing', date: '2026-12-02' }],
    adviceFiles: ['2026-12-05.json'],
    interviewFiles: ['2026-12-06-1.json'],
    en: ['items/2026-12-02.json', 'reports/2026-12-02-briefing.json', 'advice/2026-12-05.json', 'items/2020-01-01.json'],
  });
  for (const p of ['data/advice/2026-12-05.json', 'data/en/items/2026-12-02.json', 'data/en/reports/2026-12-02-briefing.json', 'data/en/advice/2026-12-05.json']) assert.ok(keep.includes(p), p);
  assert.ok(!keep.some((p) => p.includes('interview')) && !keep.includes('data/en/items/2020-01-01.json'));
});

test('shouldPrune: 오래된 데이터 파일만 지우고 화면 파일은 건드리지 않는다', () => {
  const keep = new Set(['data/index.json', 'data/items/2026-11-29.json']);
  const base = 'https://marcus30712.github.io/AI-Trend-Office/';
  assert.equal(shouldPrune(`${base}app/main.js`, keep), false);
  assert.equal(shouldPrune(`${base}data/items/2026-11-29.json`, keep), false);
  assert.equal(shouldPrune(`${base}data/items/2026-11-01.json`, keep), true);
  assert.equal(shouldPrune(`${base}tests/fixtures/data/items/2026-11-01.json`, keep), false);
  assert.equal(shouldPrune(`${base}data/interview/2026-11-01-1.json`, keep), false, '잠긴 면접 자문은 열쇠가 있는 휴대폰만 받으므로, 면접 날 인터넷이 없어도 열리게 남긴다');
});

test('precacheKey: 내 화면 저장본만 고른다 (같은 주소를 나눠 쓰는 다른 오피스 것은 보지 않는다)', () => {
  assert.equal(precacheKey(['aito-data']), null);
  assert.equal(precacheKey(['cxto-1a2b3c4d', 'cxto-data', 'aito-data', 'aito-9f8e7d6c']), 'aito-9f8e7d6c');
  assert.equal(precacheKey(['cxto-1a2b3c4d']), null);
});

test('오프라인 장치는 aito- 로 시작하는 저장본만 지운다', () => {
  const tpl = readFileSync(new URL('../sw.js.template', import.meta.url), 'utf8');
  assert.match(tpl, /k\.startsWith\('aito-'\) && k !== CACHE && k !== DATA_CACHE/);
  assert.match(tpl, /DATA_CACHE = 'aito-data'/);
});
