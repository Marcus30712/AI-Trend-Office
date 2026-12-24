// 필요한 파일만 받는지 (app/load.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLoader, shouldRefresh, REFRESH_MS, RETRY_MS } from '../app/load.js';

const day = (d) => ({ collectedAt: `${d}T08:20:00+09:00`, items: [{ id: `${d}-models-01`, title: `${d} 소식` }] });
function setup(over = {}) {
  const files = {
    'data/index.json': { reports: [], itemFiles: ['2026-12-05.json', '2026-12-02.json', '2026-10-01.json'], en: ['items/2026-12-05.json'] },
    'data/items/2026-12-05.json': day('2026-12-05'),
    'data/items/2026-12-02.json': day('2026-12-02'),
    'data/items/2026-10-01.json': day('2026-10-01'),
    'data/en/items/2026-12-05.json': { items: [{ id: '2026-12-05-models-01', title: 'News of 2026-12-05' }] },
    'data/reports/2026-12-05-briefing.json': { id: '2026-12-05-briefing', headline: '제목' },
    ...over,
  };
  const asked = [];
  const load = makeLoader({ base: 'data', fetchJson: async (url) => { asked.push(url); return files[url] ?? null; } });
  return { load, asked, files };
}

test('목차: 있으면 그대로, 없거나 모양이 다르면 null', async () => {
  const { load } = setup();
  assert.equal((await load.index()).itemFiles.length, 3);
  assert.equal(await setup({ 'data/index.json': null }).load.index(), null);
  assert.equal(await setup({ 'data/index.json': { hello: 1 } }).load.index(), null);
});

test('소식: 달라고 한 날짜 파일만 받고, 목차에 없는 날짜는 묻지 않는다', async () => {
  const { load, asked } = setup();
  const index = await load.index();
  const got = await load.itemsForDates(index, ['2026-12-02', '2026-11-11'], 'ko');
  assert.deepEqual(got.map((x) => x.id), ['2026-12-02-models-01']);
  assert.deepEqual(asked, ['data/index.json', 'data/items/2026-12-02.json']);
});

test('받기에 실패한 날은 빈 목록이고, 다음에 다시 받아 본다', async () => {
  const { load, files } = setup({ 'data/items/2026-12-05.json': null });
  const index = await load.index();
  assert.deepEqual((await load.itemsForDates(index, ['2026-12-05', '2026-12-02'], 'ko')).map((x) => x.id), ['2026-12-02-models-01']);
  files['data/items/2026-12-05.json'] = day('2026-12-05');
  assert.equal((await load.itemsForDates(index, ['2026-12-05'], 'ko')).length, 1);
});

test('한 번 받은 파일은 다시 받지 않는다. 영어는 번역이 있을 때만 따로 받는다', async () => {
  const { load, asked } = setup();
  const index = await load.index();
  await load.itemsForDates(index, ['2026-12-05'], 'ko');
  await load.itemsForDates(index, ['2026-12-05'], 'ko');
  assert.equal(asked.filter((u) => u === 'data/items/2026-12-05.json').length, 1);
  assert.ok(!asked.some((u) => u.includes('/en/')), '한국어 화면은 영어 파일을 받지 않는다');
  const en = await load.itemsForDates(index, ['2026-12-05', '2026-12-02'], 'en');
  assert.deepEqual(en.map((x) => x.title), ['News of 2026-12-05', '2026-12-02 소식']);
  assert.ok(!asked.includes('data/en/items/2026-12-02.json'));
});

test('forget: 새 목차를 받으면 받아 둔 파일을 버리고 다시 받는다', async () => {
  const { load, asked } = setup();
  const index = await load.index();
  await load.itemsForDates(index, ['2026-12-05'], 'ko');
  load.forget();
  await load.itemsForDates(index, ['2026-12-05'], 'ko');
  assert.equal(asked.filter((u) => u === 'data/items/2026-12-05.json').length, 2);
});

test('보고서: 하나만 받고, 없으면 null', async () => {
  const { load, asked } = setup();
  const index = await load.index();
  assert.equal((await load.report(index, '2026-12-05-briefing', 'ko')).headline, '제목');
  assert.equal(await load.report(index, '../../secret', 'ko'), null);
  assert.ok(asked.includes('data/reports/2026-12-05-briefing.json'));
  assert.ok(asked.every((u) => !u.includes('../')), asked.join('\n'));
});

test('recentDates: 오늘부터 60일 안에 모은 날만, 새것부터', async () => {
  const { load } = setup();
  const index = await load.index();
  assert.deepEqual(load.recentDates(index, new Date('2026-12-05T09:00:00+09:00')), ['2026-12-05', '2026-12-02']);
  assert.ok(load.recentDates(index, new Date('2026-11-30T09:00:00+09:00')).includes('2026-10-01'), '60일째 날은 넣는다');
  assert.ok(!load.recentDates(index, new Date('2026-12-01T09:00:00+09:00')).includes('2026-10-01'), '61일째부터는 뺀다');
  assert.ok(load.recentDates(index, new Date('2026-12-04T09:00:00+09:00')).includes('2026-12-05'), '휴대폰 시계가 늦어도 새 소식은 보인다');
  assert.deepEqual(load.recentDates(null, new Date()), []);
});

test('recentReports: 최근 60일 보고서만', async () => {
  const { load } = setup();
  const index = { reports: [{ id: 'b', date: '2026-12-05' }, { id: 'a', date: '2026-09-05' }] };
  assert.deepEqual(load.recentReports(index, new Date('2026-12-05T09:00:00+09:00')).map((r) => r.id), ['b']);
  assert.deepEqual(load.recentReports(null, new Date()), []);
});

test('앱을 다시 띄우면: 오늘 브리핑이 있으면 10분에 한 번, 아직 없으면 금방 다시 묻는다', () => {
  const t = Date.parse('2026-12-05T09:00:00+09:00');
  assert.equal(REFRESH_MS, 10 * 60 * 1000);
  assert.equal(shouldRefresh(t, t + 5 * 60e3, true), false);
  assert.equal(shouldRefresh(t, t + 11 * 60e3, true), true);
  assert.ok(RETRY_MS <= 20 * 1000);
  assert.equal(shouldRefresh(t, t + 5 * 1000, false), false, '한꺼번에 여러 번 묻지 않게');
  assert.equal(shouldRefresh(t, t + 5 * 60e3, false), true, '어젯밤 화면이면 10분을 기다리지 않는다');
});

test('lost: 목차에는 있는데 받지 못한 파일 수. 없는 것과 못 받은 것을 구별한다', async () => {
  const { load, files } = setup({ 'data/items/2026-12-05.json': null });
  const index = await load.index();
  await load.itemsForDates(index, ['2026-12-05', '2026-12-02'], 'ko');
  assert.equal(load.lost(['items/2026-12-05.json', 'items/2026-12-02.json']), 1);
  files['data/items/2026-12-05.json'] = day('2026-12-05');
  await load.itemsForDates(index, ['2026-12-05'], 'ko');
  assert.equal(load.lost(['items/2026-12-05.json', 'items/2026-12-02.json']), 0);
});
