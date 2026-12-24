import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pmState } from '../lib/pm.js';

const fresh = new Date('2026-12-02T09:00:00+09:00');
const late = new Date('2026-12-04T09:00:00+09:00');
const idx = (reports) => ({ lastCollectedAt: '2026-12-02T06:48:00+09:00', reports });
const b = { id: '2026-12-02-briefing', type: 'briefing', headline: 'H-b' };
const w = { id: '2026-12-05-weekly', type: 'weekly', headline: 'H-w' };

test('pmState: no reports → waiting with a greeting', () => {
  const s = pmState({ index: idx([]), latestReport: null, now: fresh });
  assert.equal(s.pose, 'waiting');
  assert.equal(s.text, '사장님, 안녕하세요! 조사팀이 매일 아침 AI 소식을 모아요. 첫 브리핑은 곧 들고 올게요.');
  assert.equal(s.reportId, null);
});

test('pmState: 목차를 못 받았으면 첫 브리핑을 기다리라고 하지 않고, 못 불러왔다고 말한다', () => {
  const s = pmState({ index: null, latestReport: null, now: fresh });
  assert.equal(s.pose, 'alert');
  assert.match(s.text, /불러오지 못했어요/);
  assert.match(pmState({ index: null, latestReport: null, now: fresh, lang: 'en' }).text, /couldn't load/);
});

test('pmState: latest briefing → brief with pmNote; weekly → weekly', () => {
  const s = pmState({ index: idx([b]), latestReport: { ...b, pmNote: '사장님, 좋은 아침이에요!' }, now: fresh });
  assert.deepEqual(s, { pose: 'brief', text: '사장님, 좋은 아침이에요!', reportId: b.id });
  assert.equal(pmState({ index: idx([w, b]), latestReport: { ...w, pmNote: 'x' }, now: fresh }).pose, 'weekly');
});

test('pmState: report file missing → headline', () => {
  assert.equal(pmState({ index: idx([b]), latestReport: null, now: fresh }).text, 'H-b');
});

test('pmState: stale collection wins over reports', () => {
  const s = pmState({ index: idx([b]), latestReport: { ...b, pmNote: 'x' }, now: late });
  assert.equal(s.pose, 'alert');
  assert.equal(s.text, '사장님, 조사팀 수집이 하루 넘게 멈춰 있어요. 마지막 수집은 12월 2일이에요. 확인 부탁드려요!');
  assert.equal(s.reportId, b.id);
});
