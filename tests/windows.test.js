import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  briefingWindow, weeklyWindow, itemsInWindow, collectContext, pastIdeaTitles,
} from '../lib/windows.js';
import { item } from './helpers.js';

const rep = (date, type, ideas = []) => ({ id: `${date}-${type}`, type, date, ideas });

test('briefingWindow: 지난 브리핑 다음 날부터, 주간 보고는 세지 않는다', () => {
  const reports = [rep('2026-12-04', 'briefing'), rep('2026-12-05', 'weekly')];
  assert.deepEqual(briefingWindow('2026-12-07', reports), { from: '2026-12-04', to: '2026-12-07' });
});

test('briefingWindow: 첫 브리핑은 사흘 전부터, 같은 날 다시 돌려도 기간이 같다', () => {
  assert.deepEqual(briefingWindow('2026-12-02', []), { from: '2026-11-29', to: '2026-12-02' });
  const reports = [rep('2026-12-04', 'briefing'), rep('2026-12-07', 'briefing')];
  assert.deepEqual(briefingWindow('2026-12-07', reports), { from: '2026-12-04', to: '2026-12-07' });
});

test('weeklyWindow: 지난 주간 보고부터, 없으면 이레 전부터', () => {
  assert.deepEqual(weeklyWindow('2026-12-12', [rep('2026-12-05', 'weekly'), rep('2026-12-11', 'briefing')]), { from: '2026-12-05', to: '2026-12-12' });
  assert.deepEqual(weeklyWindow('2026-12-12', []), { from: '2026-12-05', to: '2026-12-12' });
});

test('itemsInWindow: 시작 날은 빼고 끝 날은 넣는다', () => {
  const on = (id, collected) => item({ id, collected });
  const got = itemsInWindow([on('a', '2026-12-04'), on('b', '2026-12-05'), on('c', '2026-12-07')], { from: '2026-12-04', to: '2026-12-07' });
  assert.deepEqual(got.map((x) => x.id), ['b', 'c']);
});

test('collectContext: 최근 2주에 모은 링크와 제목 (더 오래된 같은 링크는 검사가 잡는다)', () => {
  const old = item({ id: 'old', url: 'https://x.com/old', title: '옛날', collected: '2026-11-17' }); // 15일 전
  const recent = item({ id: 'new', url: 'https://x.com/new', title: '최근', collected: '2026-11-18' });
  const ctx = collectContext([old, recent], ['2026-11-18'], '2026-12-02');
  assert.deepEqual(ctx.knownUrls, ['https://x.com/new']);
  assert.deepEqual(ctx.knownTitles, ['최근']);
});

test('collectContext: 어디부터 찾을지. 보통 사흘 전, 멈춘 날이 있으면 그날부터, 가장 멀어도 이레 전', () => {
  const from = (dates) => collectContext([], dates, '2026-12-20').searchFrom;
  assert.equal(from(['2026-12-18', '2026-12-19']), '2026-12-17');
  assert.equal(from(['2026-12-15']), '2026-12-15');
  assert.equal(from(['2026-11-30']), '2026-12-13');
  assert.equal(from([]), '2026-12-17');
  assert.equal(from(['2026-12-20']), '2026-12-17', '같은 날 두 번째 실행');
  assert.equal(collectContext([], ['2026-12-18', '2026-12-19'], '2026-12-20').lastCollected, '2026-12-19');
  assert.equal(collectContext([], [], '2026-12-20').lastCollected, null);
});

test('pastIdeaTitles: 앞선 보고서와 같은 날의 다른 보고서. 토요일 주간 보고가 그날 아침 브리핑의 아이디어를 되풀이하지 않게', () => {
  const reports = [rep('2026-12-05', 'weekly', [{ title: '전' }]), rep('2026-12-12', 'briefing', [{ title: '아침' }]), rep('2026-12-12', 'weekly', [{ title: '오늘' }]), rep('2026-12-13', 'briefing', [{ title: '나중' }])];
  assert.deepEqual(pastIdeaTitles(reports, '2026-12-12', '2026-12-12-weekly'), ['전', '아침']);
  assert.deepEqual(pastIdeaTitles(reports, '2026-12-12', '2026-12-12-briefing'), ['전', '오늘']);
});
