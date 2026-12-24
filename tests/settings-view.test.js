import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { renderSettings, renderTour, renderNav } from '../app/views.js';
import { buildIndex } from '../lib/windows.js';
import { loadData } from '../tools/data-io.mjs';
import { config } from './helpers.js';

const d = loadData(fileURLToPath(new URL('fixtures/data', import.meta.url)));
const index = buildIndex(d.itemFiles, d.reports, config, new Date());
const now = new Date('2026-12-05T09:30:00+09:00');
const base = { config, index, items: d.items, prefs: { name: '', theme: 'system' }, offline: 'ready', standalone: false, now };

test('renderNav: six tabs including settings', () => {
  const html = renderNav('settings');
  assert.equal((html.match(/<a /g) || []).length, 6);
  assert.match(html, /href="#\/settings"[^>]*aria-current="page"/);
  assert.match(html, /설정/);
});

test('renderSettings: name input, escaped value', () => {
  const html = renderSettings({ ...base, prefs: { name: '"><b>x', theme: 'system' } });
  assert.match(html, /<input[^>]*id="call-name"[^>]*maxlength="9"/);
  assert.ok(html.includes('value="&quot;&gt;&lt;b&gt;x"'));
});

test('renderSettings: theme buttons with current choice', () => {
  const html = renderSettings({ ...base, prefs: { name: '', theme: 'dark' } });
  for (const t of ['system', 'light', 'dark']) assert.match(html, new RegExp(`data-theme-pick="${t}"`));
  assert.match(html, /data-theme-pick="dark"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-theme-pick="dark"/);
  assert.match(html, /시스템 따라가기/);
});

test('renderSettings: office status', () => {
  const html = renderSettings(base);
  assert.match(html, /마지막 수집<\/span><span>12월 5일 \(토\) 오전 8:22/);
  assert.match(html, /다음 아침 조사 시작<\/span><span>12월 6일 \(일\) 오전 8:12/);
  assert.match(html, /다음 주간 보고 시작<\/span><span>12월 12일 \(토\) 오전 9:11/);
  assert.match(html, /최근 60일 소식 16건 · 보고서: 브리핑 2건 · 주간 1건/);
  assert.match(html, /새 모델[^<]*<\/span>\s*<span[^>]*>4건/);
  assert.doesNotMatch(html, /월간|분기/);
});

test('renderSettings: owner key box', () => {
  const empty = renderSettings(base);
  assert.match(empty, /주인 열쇠/);
  assert.match(empty, /<textarea id="owner-key"/);
  const saved = renderSettings({ ...base, prefs: { ...base.prefs, ownerKey: 'SECRET' } });
  assert.match(saved, /id="owner-key-clear"/);
  assert.ok(!saved.includes('SECRET'), '저장한 열쇠를 화면에 다시 보여 주지 않는다');
});

test('renderSettings: tour button, offline states, install, credits', () => {
  assert.match(renderSettings(base), /id="tour-replay"/);
  assert.match(renderSettings({ ...base, offline: 'ready' }), /오프라인에서도 볼 수 있어요/);
  assert.match(renderSettings({ ...base, offline: 'wait' }), /준비 중/);
  assert.match(renderSettings({ ...base, offline: 'none' }), /이 브라우저는 오프라인을 지원하지 않아요/);
  assert.match(renderSettings({ ...base, standalone: true }), /이미 홈 화면에서 열고 계세요/);
  assert.match(renderSettings(base), /아이폰/);
  assert.ok(renderSettings(base).includes('AI 트렌드 오피스 · 그림: 코드로 그린 로봇 · 글꼴: Pretendard (SIL OFL)'));
});

test('renderTour: four cards with art, callName applied, last says 시작하기', () => {
  for (let i = 0; i < 4; i++) {
    const html = renderTour(i, '민수님');
    assert.match(html, /role="dialog"/);
    assert.match(html, /assets\/pm\/(brief|ideas|waiting|weekly)\.svg/);
    assert.match(html, /id="tour-close"/);
    assert.match(html, i === 3 ? /시작하기/ : /다음/);
  }
  assert.match(renderTour(0, '민수님'), /민수님/);
  assert.doesNotMatch(renderTour(0, '민수님'), /사장님(?!들)/);
});

test('사용법 카드: 아침 보고 시각과 로봇 다섯을 소개한다', () => {
  const text = [0, 1, 2, 3].map((i) => renderTour(i)).join(' ');
  assert.match(text, /매일 아침 9시 전/);
  for (const name of config.industries.map((i) => i.name)) assert.ok(text.includes(name), name);
});
