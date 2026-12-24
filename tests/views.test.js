import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { paragraphs } from '../lib/text.js';
import { escapeHtml, renderHome, renderNav, reportKind } from '../app/views.js';
import { buildIndex } from '../lib/windows.js';
import { loadData } from '../tools/data-io.mjs';
import { config, TOPICS } from './helpers.js';

const data = loadData(fileURLToPath(new URL('fixtures/data', import.meta.url)));
const index = buildIndex(data.itemFiles, data.reports, config, new Date('2026-12-05T09:30:00+09:00'));
const itemsById = new Map(data.items.map((it) => [it.id, it]));
const rep = (id) => data.reports.find((r) => r.id === id);
const saturday = new Date('2026-12-05T09:30:00+09:00');
const home = (over = {}) => renderHome({
  config, index, lastSeen: {}, industry: 'all', now: saturday,
  latestReport: rep('2026-12-05-weekly'), today: { report: rep('2026-12-05-briefing'), itemsById }, ...over,
});
// 12월 2일(수)에 연 화면: 브리핑 하나뿐
const wedIndex = buildIndex(data.itemFiles.filter((f) => f.name <= '2026-12-02.json'), [rep('2026-12-02-briefing')], config, new Date('2026-12-02T09:00:00+09:00'));
const wednesday = (over = {}) => home({
  index: wedIndex, now: new Date('2026-12-02T09:00:00+09:00'),
  latestReport: rep('2026-12-02-briefing'), today: { report: rep('2026-12-02-briefing'), itemsById }, ...over,
});
const between = (html, from, to) => { const a = html.indexOf(from); assert.ok(a >= 0, from); const b = html.indexOf(to, a); return html.slice(a, b < 0 ? undefined : b); };
const todayOf = (html) => between(html, '<section class="today"', '</section><!--today-->');

test('escapeHtml removes markup', () => {
  const out = escapeHtml('<img onerror=x>"&\'');
  assert.ok(!out.includes('<') && !out.includes('"'));
});

test('메뉴 여섯 칸, CX 오피스와 같은 순서', () => {
  const html = renderNav('ideas');
  assert.deepEqual([...html.matchAll(/<\/svg>([^<]+)<\/a>/g)].map((m) => m[1]), ['홈', '보고서', '분야 서랍', '아이디어', '자문실', '설정']);
  assert.match(html, /href="#\/ideas"[^>]*aria-current="page"/);
});

test('홈 순서: PM 카드 → 조사팀 → 자문단 → 고르기 단추 → 오늘 소식 → 지난 보고서', () => {
  const html = home();
  const at = ['class="pm-card"', 'class="bots"', 'class="advisors"', 'class="chips"', 'class="today"', '지난 보고서'].map((s) => html.indexOf(s));
  assert.ok(at.every((p) => p >= 0), String(at));
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  assert.match(html, /<h1>AI 트렌드 오피스<\/h1>/);
});

test('조사 로봇 다섯, 새 소식이 있으면 초록 테두리', () => {
  const html = home();
  assert.deepEqual([...html.matchAll(/data-bot="(\w+)"/g)].map((m) => m[1]), TOPICS);
  assert.match(html, /data-bot="business"[^>]*class="[^"]*is-new/);
  assert.doesNotMatch(html, /data-bot="policy"[^>]*class="[^"]*is-new/, '그날 0건');
  assert.doesNotMatch(home({ lastSeen: { business: '2026-12-05T09:00:00+09:00' } }), /data-bot="business"[^>]*class="[^"]*is-new/);
});

test('고르기 단추: 전체와 다섯 분야', () => {
  const html = home({ industry: 'tools' });
  assert.deepEqual([...html.matchAll(/data-industry="(\w+)"/g)].map((m) => m[1]), ['all', ...TOPICS]);
  assert.match(html, /data-industry="tools" aria-pressed="true"/);
  assert.match(html, /data-industry="all" aria-pressed="false"/);
});

test('오늘 소식: 다섯 분야가 설정 순서로, 분야마다 최대 세 줄', () => {
  const html = todayOf(wednesday());
  assert.match(html, /수요일 브리핑 · 12월 2일/);
  assert.match(html, /작고 싼 모델이 휴대폰 안으로 들어온다/);
  assert.deepEqual([...html.matchAll(/data-topic="(\w+)"/g)].map((m) => m[1]), TOPICS);
  for (const block of html.split('data-topic=').slice(1)) assert.ok((block.match(/<li>/g) ?? []).length <= 3);
  const research = between(html, 'data-topic="research"', 'data-topic="tools"');
  assert.match(research, /AI가 AI 코드를 고치는 시험 공개/);
  assert.match(research, /AI가 혼자 하는 실험이 길어졌다/);
  assert.match(html, /새 소식 8 · 만들 것 1/);
});

test('오늘 소식: 소식이 없는 분야도 숨기지 않고 한 줄로 알린다', () => {
  const html = todayOf(wednesday());
  assert.match(between(html, 'data-topic="business"', 'data-topic="policy"'), /<p class="today-none">오늘은 큰 소식이 없어요<\/p>/);
  assert.equal((html.match(/오늘은 큰 소식이 없어요/g) ?? []).length, 1);
});

test('오늘 소식: 줄을 누르면 보고서의 그 소식으로', () => {
  const html = todayOf(wednesday());
  assert.ok(html.includes('href="#/reports/2026-12-02-briefing/2026-12-02-models-01"'));
  assert.match(html, /<a class="today-more" href="#\/reports\/2026-12-02-briefing">자세히 보기 ›<\/a>/);
});

test('오늘 소식: 못 받은 소식은 줄만 빠지고, 통째로 못 받은 분야는 "소식이 없다"고 하지 않는다', () => {
  const some = new Map(itemsById); some.delete('2026-12-02-models-01');
  const one = todayOf(wednesday({ today: { report: rep('2026-12-02-briefing'), itemsById: some } }));
  assert.doesNotMatch(one, /나루AI, 휴대폰에서 도는 작은 모델 출시/);
  assert.match(one, /가온 2 사용료 절반으로 인하/);
  const none = todayOf(wednesday({ today: { report: rep('2026-12-02-briefing'), itemsById: new Map() } }));
  assert.equal((none.match(/이 분야 소식을 지금 불러올 수 없어요/g) ?? []).length, 4);
  assert.equal((none.match(/오늘은 큰 소식이 없어요/g) ?? []).length, 1);
});

test('분야를 고르면 오늘 소식과 지난 보고서가 함께 걸러진다', () => {
  const html = home({ industry: 'business' });
  assert.deepEqual([...todayOf(html).matchAll(/data-topic="(\w+)"/g)].map((m) => m[1]), ['business']);
  assert.match(html, /이 분야가 실린 지난 보고서는 아직 없어요/);
  const policy = home({ industry: 'policy' });
  assert.match(todayOf(policy), /오늘은 큰 소식이 없어요/);
  assert.match(policy, /href="#\/reports\/2026-12-02-briefing"/);
});

test('토요일: PM 카드는 주간 보고, 오늘 소식은 그날 브리핑, 아래 목록에 브리핑이 또 나오지 않는다', () => {
  const html = home();
  assert.match(between(html, 'class="pm-card"', '</section>'), /PM 로봇 · 이번 주 트렌드/);
  assert.match(html, /src="assets\/pm\/weekly\.svg"/);
  assert.match(todayOf(html), /토요일 브리핑 · 12월 5일/);
  const past = between(html, '지난 보고서', '</ul>');
  assert.deepEqual([...past.matchAll(/class="row" href="#\/reports\/([^"]+)"/g)].map((m) => m[1]), ['2026-12-05-weekly', '2026-12-02-briefing']);
});

test('첫 브리핑뿐인 날: 지난 보고서 자리에 안내', () => {
  assert.match(wednesday(), /지난 보고서가 여기에 날짜순으로 이어져요/);
});

test('브리핑 파일을 못 받으면 펼친 칸 대신 목록에 그대로 보인다', () => {
  for (const today of [null, { report: null, itemsById: new Map() }]) {
    const html = wednesday({ today, latestReport: null });
    assert.ok(!html.includes('class="today"'));
    assert.match(html, /<a class="row" href="#\/reports\/2026-12-02-briefing">/);
  }
});

test('빈 오피스: 보고서가 아직 하나도 없으면 언제 시작하는지 알려 준다', () => {
  const html = home({ index: buildIndex([], [], config, saturday), latestReport: null, today: null });
  assert.match(html, /아직 첫 보고서가 없어요\. 로봇들이 매일 아침 8시 12분쯤 조사를 시작해요\./);
  assert.match(html, /assets\/pm\/waiting\.svg/);
  assert.ok(!html.includes('지난 보고서'));
});

test('목차를 못 받았으면 보고서가 없다고 하지 않는다', () => {
  const html = home({ index: null, latestReport: null, today: null });
  assert.doesNotMatch(html, /아직 첫 보고서가 없어요/);
  assert.match(html, /지금 불러올 수 없어요\. 인터넷에 연결한 뒤 다시 열어 주세요\./);
  assert.match(html, /assets\/pm\/alert\.svg/);
});

test('26시간 넘게 멈추면 노란 띠와 경고 PM', () => {
  assert.doesNotMatch(home(), /최근 수집 없음/);
  const late = home({ now: new Date('2026-12-07T09:00:00+09:00') });
  assert.match(late, /최근 수집 없음 \(마지막: 12월 5일\)/);
  const card = between(late, 'class="pm-card"', '</section>');
  assert.match(card, /assets\/pm\/alert\.svg/);
  assert.doesNotMatch(card, /이번 주 트렌드|브리핑/);
});

test('PM 카드: 한마디 문단, 호칭, 보고서 링크', () => {
  const html = home();
  for (const part of paragraphs(rep('2026-12-05-weekly').pmNote)) assert.ok(html.includes(`<p>${part}</p>`), part);
  assert.match(html, /<a class="pm-link" href="#\/reports\/2026-12-05-weekly">/);
  assert.match(home({ callName: '민수님' }), /민수님, 한 주 동안 고생 많으셨어요!/);
  assert.ok(home({ callName: '<b>님' }).includes('&lt;b&gt;님, 한 주'));
});

test('소식 제목, 보고서 제목, 한마디에 섞인 태그는 글자로만 보인다', () => {
  const evil = '<script>alert(1)</script>';
  const idx = structuredClone(index); idx.reports[2].headline = evil;
  const items = new Map(itemsById); items.set('2026-12-05-models-01', { ...items.get('2026-12-05-models-01'), title: evil });
  const html = home({
    index: idx, latestReport: { ...rep('2026-12-05-weekly'), pmNote: evil },
    today: { report: { ...rep('2026-12-05-briefing'), headline: evil }, itemsById: items },
  });
  assert.ok(!html.includes('<script>'));
  assert.equal((html.match(/&lt;script&gt;/g) ?? []).length, 4);
});

test('reportKind', () => {
  assert.equal(reportKind({ type: 'briefing', date: '2026-12-02' }), '수요일 브리핑');
  assert.equal(reportKind({ type: 'weekly', date: '2026-12-05' }), '이번 주 트렌드');
});
