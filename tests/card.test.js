// 카드뉴스 계산 (lib/card.js): 문장 나누기, 최근 소식, 줄바꿈, 글자 크기 단계
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitSummary, recentItems, wrapLines, layoutCard, cardFileName, TITLE_SIZES, BODY_SIZES } from '../lib/card.js';

// 가짜 글자 폭: 한 글자 = 크기 × 0.9
const measure = (s, size = 10) => [...s].length * size * 0.9;
const per = (n) => (s) => [...s].length; // 글자 수 = 폭, 폭 n = n글자

test('splitSummary: 앞 세 문장만, 빈 요약은 빈 목록', () => {
  assert.deepEqual(splitSummary('하나. 둘! 셋? 넷.'), ['하나.', '둘!', '셋?']);
  assert.deepEqual(splitSummary('하나뿐이다.'), ['하나뿐이다.']);
  assert.deepEqual(splitSummary(''), []);
  assert.deepEqual(splitSummary(undefined), []);
});

test('recentItems: collected(없으면 id 날짜) 기준 최근 30일, 최신순', () => {
  const now = new Date('2026-12-18T03:00:00Z');
  const list = [
    { id: '2026-11-10-a', collected: '2026-11-10T06:00:00+09:00' },
    { id: '2026-12-01-x' },
    { id: '2026-12-17-b', collected: '2026-12-17T06:00:00+09:00' },
  ];
  assert.deepEqual(recentItems(list, now).map((i) => i.id), ['2026-12-17-b', '2026-12-01-x']);
});

test('wrapLines 긴 낱말: 띄어쓰기 없는 긴 낱말은 글자 단위로 끊어 폭 안에', () => {
  const m = per();
  const lines = wrapLines('Supercalifragilistic', 10, m);
  assert.ok(lines.length >= 2);
  for (const l of lines) assert.ok(m(l) <= 10, l);
  assert.equal(lines.join(''), 'Supercalifragilistic');
});

test('wrapLines: 띄어쓰기에서 끊는다', () => {
  assert.deepEqual(wrapLines('가나 다라 마바', 5, per()), ['가나 다라', '마바']);
});

test('layoutCard: 짧은 글은 가장 큰 글자로', () => {
  const r = layoutCard({ title: '짧은 제목', lines: ['하나.', '둘.', '셋.'], source: 'S' }, measure);
  assert.equal(r.ok, true);
  assert.equal(r.titleSize, TITLE_SIZES[0]);
  assert.equal(r.bodySize, BODY_SIZES[0]);
  assert.equal(r.bullets.length, 3);
});

test('layoutCard: 우리 소식 길이(제목 32자, 두세 문장)는 빈 곳이 크게 남지 않게 큰 글자로', () => {
  const r = layoutCard({ title: '가'.repeat(32), lines: ['나'.repeat(45), '다'.repeat(45), '라'.repeat(45)], source: 'S' }, measure);
  assert.equal(r.ok, true);
  assert.ok(r.titleSize >= 72 && r.bodySize >= 44, `${r.titleSize}/${r.bodySize}`);
});

test('layoutCard: 긴 요약은 글자를 줄여 맞춘다', () => {
  const long = '가'.repeat(120);
  const r = layoutCard({ title: '제목', lines: [long, long, long], source: 'S' }, measure);
  assert.equal(r.ok, true);
  assert.ok(r.titleSize < TITLE_SIZES[0], `titleSize ${r.titleSize}`);
});

test('layoutCard: 가장 작은 글자로도 넘치면 ok:false, reason long', () => {
  const huge = '가'.repeat(400);
  const r = layoutCard({ title: huge, lines: [huge, huge, huge], source: 'S' }, measure);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'long');
});

test('layoutCard 빈 제목: ok:false reason empty, 빈 요약 줄은 건너뜀', () => {
  const r = layoutCard({ title: '  ', lines: ['a'], source: 'S' }, measure);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'empty');
  assert.equal(layoutCard({ title: 't', lines: ['a', '', 'c'], source: 'S' }, measure).bullets.length, 2);
});

test('cardFileName: 서울 날짜', () => {
  assert.equal(cardFileName(new Date('2026-12-18T20:00:00Z')), 'ai-trend-card-2026-12-19.png');
});
