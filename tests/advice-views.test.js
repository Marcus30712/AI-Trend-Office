import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderNav, renderAdvice, renderInterviews, renderHome, renderSettings } from '../app/views.js';
import { PLACEHOLDER } from '../lib/posts.js';
import { config, item } from './helpers.js';
import { advice, draft } from './advice-fixtures.js';

const itemsById = new Map([['2026-12-02-models-01', item()], ['2026-12-02-policy-02', item({ id: '2026-12-02-policy-02', bot: 'policy', title: '규칙 소식', url: 'https://example.com/rule' })]]);
const count = (html, re) => (html.match(re) ?? []).length;

test('설정: 자문 로봇 셋의 이름, 짧은 이름, 맡은 말, 얼굴', () => {
  assert.deepEqual(config.advisors.map((a) => [a.id, a.name, a.short, a.title]), [
    ['big', '큰그림 로봇', '큰그림', '이번 주의 뜻'], ['act', '실행 로봇', '실행', '지금 써 볼 것'], ['risk', '위험 로봇', '위험', '조심할 것']]);
  for (const a of config.advisors) {
    assert.equal(a.face, `assets/team/${a.id}.svg`);
    assert.ok(a.covers.length > 5);
  }
});

test('the menu has six places, the advice room among them', () => {
  const html = renderNav('advice');
  assert.equal(count(html, /<a href=/g), 6);
  assert.match(html, /<a href="#\/advice" aria-current="page"><svg class="ic"[^>]*>.*?<\/svg>자문실<\/a>/);
});

test('advice room: two tabs, the latest advice by three advisors, past list', () => {
  const older = advice({ id: '2026-11-28-advice', date: '2026-11-28', headline: '지난주 자문' });
  const html = renderAdvice({ config, list: [advice(), older], current: advice(), itemsById, role: '' });
  assert.match(html, /<nav class="subtabs"[^>]*><a href="#\/advice" aria-current="page">이번 주 자문<\/a><a href="#\/advice\/me">내 면접<\/a><\/nav>/);
  assert.match(html, /매주 토요일, 세 로봇이 자문해요\./);
  assert.deepEqual([...html.matchAll(/data-advisor="(\w+)"/g)].map((m) => m[1]), ['big', 'act', 'risk']);
  assert.match(html, /<h2 class="adv-head"><img[^>]*src="assets\/team\/big\.svg"[^>]*><span>큰그림 로봇<\/span><\/h2>/);
  assert.match(html, new RegExp(advice().big.view));
  assert.equal(count(html, /<details class="role"[^>]*data-role=/g), 3, 'role tips');
  assert.equal(count(html, /<details class="role" open/g), 0, 'no role chosen');
  assert.equal(count(html, /data-interview-role=/g), 3);
  assert.match(html, /<mark>\[내 경험 한 줄\]<\/mark>/);
  assert.match(html, /<a href="https:\/\/example\.com\/rule" target="_blank" rel="noopener">규칙 소식<\/a>/);
  assert.match(html, /<a class="row" href="#\/advice\/2026-11-28">[^<]*지난주 자문<\/a>/);
  assert.doesNotMatch(html, /href="#\/advice\/2026-12-05"/, 'the shown one is not repeated in the list');
});

test('자문이나 면접 자문을 못 받았으면 아직 없다고 하지 않는다', () => {
  const week = renderAdvice({ config, list: [], current: null, itemsById, role: '', lost: 1 });
  assert.match(week, /지금 불러올 수 없어요/);
  assert.doesNotMatch(week, /첫 자문은 토요일/);
  const me = renderInterviews({ config, hasKey: true, cards: [], lost: 1 });
  assert.match(me, /지금 불러올 수 없어요/);
  assert.doesNotMatch(me, /채팅으로 회사/);
});

test('role pref opens that role first; an odd value opens none', () => {
  const html = renderAdvice({ config, list: [advice()], current: advice(), itemsById, role: 'teamlead' });
  assert.match(html, /<details class="role" open data-role="teamlead"/);
  assert.equal(count(html, /<details class="role" open/g), 2, 'the tip and the interview card of that role');
  const odd = renderAdvice({ config, list: [advice()], current: advice(), itemsById, role: 'ceo' });
  assert.equal(count(odd, /<details class="role" open/g), 0);
});

test('empty advice room and an old advice date that is missing', () => {
  const html = renderAdvice({ config, list: [], current: null, itemsById, role: '' });
  assert.match(html, /첫 자문은 토요일 주간 보고 뒤에 올라와요\./);
  assert.match(html, /이번 주 자문<\/a>/);
});

test('my interviews: locked, wrong key, empty, and cards nearest date first', () => {
  assert.match(renderInterviews({ config, hasKey: false }), /이 칸은 오피스 주인만 볼 수 있어요\./);
  assert.doesNotMatch(renderInterviews({ config, hasKey: false }), /설정/);
  assert.match(renderInterviews({ config, hasKey: true, error: true, cards: [] }), /열쇠가 맞지 않아요/);
  assert.match(renderInterviews({ config, hasKey: true, cards: [] }), /채팅으로 회사, 직급, 면접 날짜를 알려 주시면/);
  const a = { id: '2026-12-08-1', date: '2026-12-08', content: draft({ company: 'A사', interviewDate: '2026-12-30' }) };
  const b = { id: '2026-12-08-2', date: '2026-12-08', content: draft({ company: 'B사', interviewDate: '2026-12-15' }) };
  const c = { id: '2026-12-08-3', date: '2026-12-08', content: draft({ company: '<C사>', interviewDate: '' }) };
  const html = renderInterviews({ config, hasKey: true, cards: [a, b, c], itemsById });
  assert.deepEqual([...html.matchAll(/<h2 class="iv-company">([^<]+)<\/h2>/g)].map((m) => m[1]), ['B사', 'A사', '&lt;C사&gt;']);
  assert.match(html, /<a href="#\/advice\/me" aria-current="page">내 면접<\/a>/);
  assert.match(html, /고객센터 운영 매니저 · 12월 15일 면접/);
  assert.equal(count(html, /class="iv-q"/g), 15);
  assert.match(html, /<li class="iv-q" data-by="risk">/);
  assert.match(html, /그 회사에 던질 질문/);
  assert.match(html, /조심할 함정/);
  assert.match(html, /<mark>\[내 경험 한 줄\]<\/mark>/);
});

test('home shows the advisors under the research team', () => {
  const index = { reports: [], lastCollectedAt: '2026-12-08T06:43:00+09:00', bots: {} };
  const html = renderHome({ config, index, lastSeen: {}, industry: 'all', now: new Date('2026-12-08T09:00:00+09:00') });
  assert.ok(html.indexOf('자문단') > html.indexOf('조사팀'));
  assert.match(html, /<a class="advisors" href="#\/advice">/);
  assert.equal(count(html, /src="assets\/team\/(big|act|risk)\.svg"/g), 3);
  assert.match(html, /<span class="adv-name">실행<\/span><span class="adv-title">지금 써 볼 것<\/span>/);
});

test('settings: my role, kept on this phone', () => {
  const base = { config, index: { reports: [], bots: {} }, items: [], offline: 'ready', standalone: true, now: new Date('2026-12-08T09:00:00+09:00') };
  const html = renderSettings({ ...base, prefs: { name: '', theme: 'system', role: 'submanager' } });
  assert.match(html, /내 직급/);
  assert.match(html, /<button type="button" role="radio" data-role-pick="submanager" aria-checked="true">부매니저<\/button>/);
  assert.match(html, /<button type="button" role="radio" data-role-pick="" aria-checked="false">고르지 않음<\/button>/);
  const none = renderSettings({ ...base, prefs: { name: '', theme: 'system', role: 'ceo' } });
  assert.match(none, /data-role-pick="" aria-checked="true"/);
});

test('review: an unknown date says so and shows the latest advice', () => {
  const html = renderAdvice({ config, list: [advice()], current: advice(), itemsById, role: '', missing: '1999-01-01' });
  assert.match(html, /1999-01-01 자문은 없어요\. 가장 최근 자문을 보여 드려요\./);
});

test('my interviews: past interview dates move to a folded "past" box, newest first', () => {
  const card = (id, company, interviewDate) => ({ id, date: '2026-12-01', content: draft({ company, interviewDate }) });
  const cards = [card('a', '지난A', '2026-12-01'), card('b', '다음B', '2026-12-20'), card('c', '오늘C', '2026-12-08'), card('d', '지난D', '2026-12-05'), card('e', '날짜없음', '')];
  const html = renderInterviews({ config, hasKey: true, cards, itemsById, today: '2026-12-08' });
  const [upcoming, past] = html.split('<details class="iv-past"');
  assert.ok(past, 'a past box');
  const names = (s) => [...s.matchAll(/<h2 class="iv-company">([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(names(upcoming), ['오늘C', '다음B', '날짜없음']);
  assert.deepEqual(names(past), ['지난D', '지난A']);
  assert.match(html, /<details class="iv-past"><summary>지난 면접 2건<\/summary>/);
  const none = renderInterviews({ config, hasKey: true, cards: [card('b', '다음B', '2026-12-20')], itemsById, today: '2026-12-08' });
  assert.doesNotMatch(none, /iv-past/);
  const onlyPast = renderInterviews({ config, hasKey: true, cards: [card('a', '지난A', '2026-12-01')], itemsById, today: '2026-12-08' });
  assert.match(onlyPast, /다가오는 면접이 없어요/);
});
