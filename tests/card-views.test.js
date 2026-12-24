// 카드뉴스 화면 HTML (app/views.js): 탭, 잠금, 목록, 만들기 화면, 로고 파일
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { renderIdeas, renderCardList, renderCardMaker } from '../app/views.js';

const it = {
  id: '2026-12-18-tools-01', title: '피클, <b>에이전트</b> 규약 채택', source: 'CX Today', published: '2026-12-17', url: 'https://example.com/a',
  summary: '첫 문장이다. 둘째 문장이다. 셋째 문장이다. 넷째 문장이다.', industries: ['tools'],
};

test('아이디어 탭: 만들거리 다음에 카드뉴스', () => {
  const html = renderIdeas([]);
  assert.match(html, /<a href="#\/ideas" aria-current="page">만들거리<\/a><a href="#\/ideas\/card">카드뉴스<\/a>/);
});

test('카드뉴스 목록: 열쇠 없으면 잠금, 비면 안내, 있으면 카드 만들기', () => {
  assert.match(renderCardList({ hasKey: false, items: [it] }), /오피스 주인만/);
  assert.match(renderCardList({ hasKey: true, items: [] }), /최근 30일/);
  const html = renderCardList({ hasKey: true, items: [it] });
  assert.ok(html.includes('href="#/ideas/card/2026-12-18-tools-01"'));
  assert.ok(html.includes('카드 만들기'));
  assert.ok(html.includes('&lt;b&gt;'), '제목 이스케이프');
  assert.match(html, /aria-current="page">카드뉴스/);
});

test('만들기 화면: 없는 소식은 안내와 목록 링크', () => {
  const html = renderCardMaker({ hasKey: true, item: null });
  assert.match(html, /소식을 찾을 수 없어요/);
  assert.ok(html.includes('href="#/ideas/card"'));
  assert.match(renderCardMaker({ hasKey: false, item: it }), /오피스 주인만/);
});

test('만들기 화면: 캔버스 1080×1350, 제목 칸, 요약 칸 셋(앞 세 문장), 출처', () => {
  const html = renderCardMaker({ hasKey: true, item: it });
  assert.ok(html.includes('id="card-canvas" width="1080" height="1350"'));
  assert.ok(html.includes('id="card-title"') && html.includes('value="피클, &lt;b&gt;에이전트&lt;/b&gt; 규약 채택"'));
  const lines = [...html.matchAll(/<textarea class="card-line" data-line="(\d)"[^>]*>([^<]*)<\/textarea>/g)].map((m) => m[2]);
  assert.deepEqual(lines, ['첫 문장이다.', '둘째 문장이다.', '셋째 문장이다.']);
  assert.ok(html.includes('출처: CX Today'));
  assert.ok(html.includes('id="card-save"') && html.includes('그림 저장'));
  assert.ok(html.includes('data-item="2026-12-18-tools-01"'));
});

test('로고 파일: 말풍선 로봇, 오피스 남색과 초록', () => {
  const p = new URL('../assets/logo/logo.svg', import.meta.url);
  assert.ok(existsSync(p));
  const svg = readFileSync(p, 'utf8');
  assert.ok(svg.includes('#18212E') && svg.includes('#3CC58A'));
});
