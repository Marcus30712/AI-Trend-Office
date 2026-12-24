import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  renderHome, renderNav, renderReport, renderReports, renderDrawers, renderDrawer, renderBot, renderIdeas,
  renderAdvice, renderInterviews, renderSettings, renderTour, renderItem, renderCardList, renderCardMaker,
} from '../app/views.js';
import { reportMarkdown } from '../app/markdown.js';
import { setLang } from '../app/copy.js';
import { buildIndex } from '../lib/windows.js';
import { allIdeas } from '../lib/feed.js';
import { loadData } from '../tools/data-io.mjs';
import { hasHangul, overlay } from '../lib/i18n.js';
import { localizeConfig } from '../lib/config-lang.js';
import { config as koConfig, item, fakeEnglish } from './helpers.js';

afterEach(() => setLang('ko'));

const fakeEn = (v) => (typeof v === 'string' ? (hasHangul(v) ? fakeEnglish(v) : v)
  : Array.isArray(v) ? v.map(fakeEn) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fakeEn(x)])) : v);
const en = (x) => overlay(x, fakeEn(x));

const data = loadData(fileURLToPath(new URL('fixtures/data', import.meta.url)));
const items = data.items.map(en);
const reports = data.reports.map(en);
const byId = new Map(items.map((it) => [it.id, it]));
const now = new Date('2026-12-05T09:30:00+09:00');
const config = localizeConfig(koConfig, 'en');
const index = buildIndex(data.itemFiles, data.reports, koConfig, now);
const enIndex = overlay(index, fakeEn(index));
const rep = (id) => reports.find((r) => r.id === id);
const home = (over = {}) => renderHome({
  config, index: enIndex, lastSeen: {}, industry: 'all', now, callName: 'Boss',
  latestReport: rep('2026-12-05-weekly'), today: { report: rep('2026-12-05-briefing'), itemsById: byId }, ...over,
});
// lang="ko"로 표시한 곳(한국어로 바꾸는 버튼 등)은 일부러 한국어
const visible = (html) => html.replace(/<(\w+)[^>]*\slang="ko"[^>]*>[^<]*<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');
const noHangul = (name, html) => {
  const m = visible(html).match(/.{0,30}[ㄱ-ㆎ가-힣].{0,30}/);
  assert.ok(!m, `${name}: ${m?.[0]}`);
};

test('영어 화면: 번역이 다 있으면 모든 화면에 한글이 없다', () => {
  setLang('en');
  const adv = en(data.advice[0]);
  noHangul('nav', renderNav('home'));
  noHangul('home', home());
  noHangul('home topic', home({ industry: 'policy' }));
  noHangul('home empty', home({ index: null, latestReport: null, today: null }));
  noHangul('home stale', home({ now: new Date('2026-12-08T09:30:00+09:00') }));
  for (const r of reports) { noHangul(r.id, renderReport(r, byId, config, 'Boss')); assert.ok(!hasHangul(reportMarkdown(r, byId, config)), `${r.id} md`); }
  noHangul('missing report', renderReport(undefined, byId, config));
  noHangul('report without items', renderReport(rep('2026-12-05-briefing'), new Map(), config));
  noHangul('reports', renderReports(enIndex));
  noHangul('drawers', renderDrawers(config, items));
  for (const t of config.industries) noHangul(`drawer ${t.id}`, renderDrawer(t.id, items, config));
  for (const b of koConfig.bots) noHangul(`bot ${b.id}`, renderBot(b.id, items, enIndex, config, { share: true }));
  noHangul('ideas', renderIdeas(allIdeas(reports)));
  noHangul('advice', renderAdvice({ config, list: [adv], current: adv, itemsById: byId, role: 'teamlead', missing: '1999-01-01' }).replaceAll('[내 경험 한 줄]', ''));
  noHangul('advice empty', renderAdvice({ config, list: [], current: null, itemsById: new Map(), role: '' }));
  for (const state of [{ hasKey: false }, { hasKey: true, error: true }, { hasKey: true, cards: [] }]) noHangul('interviews', renderInterviews({ config, ...state }));
  for (const state of [{ hasKey: false }, { hasKey: true, items: [] }, { hasKey: true, items }]) noHangul('cards', renderCardList(state));
  noHangul('card maker', renderCardMaker({ hasKey: true, item: items[0] }));
  noHangul('settings', renderSettings({ config, index: enIndex, items, prefs: { name: '', theme: 'system', role: '' }, offline: 'ready', standalone: false, now, appVersion: '1a2b3c4d' }));
  for (let i = 0; i < 4; i++) noHangul(`tour ${i}`, renderTour(i, 'Boss'));
});

test('영어 화면: 아직 번역 없는 소식은 한국어 그대로에 "Translation coming soon"', () => {
  setLang('en');
  const html = renderItem(item(), config);
  assert.match(html, /예시 회사, 새 모델 공개/);
  assert.match(html, /class="pending-en">Translation coming soon</);
  assert.doesNotMatch(renderItem(en(item()), config), /pending-en/);
  setLang('ko');
  assert.doesNotMatch(renderItem(item(), koConfig), /pending-en/);
});

test('영어 화면: 번역 전인 오늘 소식에도 꼬리표 하나', () => {
  setLang('en');
  const raw = new Map(data.items.map((it) => [it.id, it]));
  const html = home({ today: { report: data.reports.find((r) => r.id === '2026-12-05-briefing'), itemsById: raw } });
  const today = html.slice(html.indexOf('class="today"'), html.indexOf('<!--today-->'));
  assert.equal((today.match(/Translation coming soon/g) ?? []).length, 1);
  assert.doesNotMatch(home().slice(home().indexOf('class="today"')), /Translation coming soon/);
});

test('영어 화면: 번역 전인 보고서, 흐름, 아이디어, 자문에도 표시', () => {
  setLang('en');
  const raw = data.reports.find((r) => r.type === 'weekly');
  assert.match(renderReport(raw, byId, config, 'Boss'), /<header class="top is-pending"><span class="pending-en">/);
  assert.match(renderReport(raw, new Map(), config, 'Boss'), /<li class="is-pending"><span class="pending-en">/);
  assert.match(renderIdeas(allIdeas([raw])), /<li class="is-pending"><span class="pending-en">Translation coming soon<\/span>/);
  assert.match(renderAdvice({ config, list: data.advice, current: data.advice[0], itemsById: new Map(), role: '' }), /adv-block is-pending/);
  assert.doesNotMatch(renderIdeas(allIdeas(reports)), /is-pending/);
});

test('언어 고르기: 홈 머리에 드롭다운과 지금 언어의 국기', () => {
  setLang('en');
  const h = home();
  assert.match(h, /<label class="lang-pick"><span class="lang-flag" aria-hidden="true">🇺🇸<\/span><select id="lang-select" aria-label="Language">/);
  assert.match(h, /<option value="ko" lang="ko">한국어<\/option><option value="en" lang="en" selected>English<\/option><\/select><\/label>/);
  setLang('ko');
  const k = renderHome({ config: koConfig, index, lastSeen: {}, industry: 'all', now });
  assert.match(k, /<span class="lang-flag" aria-hidden="true">🇰🇷<\/span><select id="lang-select" aria-label="언어">/);
  assert.match(k, /<option value="ko" lang="ko" selected>한국어<\/option><option value="en" lang="en">English<\/option>/);
});

test('설정: 언어 고르기 줄', () => {
  setLang('en');
  const s = renderSettings({ config, index: enIndex, items, prefs: { name: '', theme: 'system', role: '', lang: 'en' }, offline: 'ready', standalone: false, now });
  assert.match(s, /data-lang-pick="en"[^>]*aria-checked="true"/);
  assert.match(s, /data-lang-pick="ko"[^>]*>한국어</);
});

test('영어 홈: 얼굴 밑 이름은 짧게, 메뉴의 분야 서랍은 Topics', () => {
  setLang('en');
  const names = [...home().matchAll(/<span class="name">([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(names, ['Models', 'Research', 'Tools', 'Money', 'Safety']);
  assert.match(renderNav('drawers'), /aria-current="page">.*?<\/svg>Topics<\/a>/);
  assert.deepEqual([...home().matchAll(/<span class="adv-name">([^<]+)<\/span>/g)].map((m) => m[1]), ['Big Picture', 'Action', 'Risk']);
});
