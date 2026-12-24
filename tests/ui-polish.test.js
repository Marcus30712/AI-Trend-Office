import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paragraphs } from '../lib/text.js';
import { renderNav, renderDrawers, renderPmCard } from '../app/views.js';
import { config } from './helpers.js';

test('paragraphs: two sentences each, decimals and quotes stay whole', () => {
  const t = '사장님, 좋은 아침이에요! 평점은 4.5점이에요. 고객 66%는 사람을 원해요. 먼저 보세요.';
  assert.deepEqual(paragraphs(t), ['사장님, 좋은 아침이에요! 평점은 4.5점이에요.', '고객 66%는 사람을 원해요. 먼저 보세요.']);
  assert.deepEqual(paragraphs('한 문장뿐'), ['한 문장뿐']);
  assert.deepEqual(paragraphs(''), []);
  assert.deepEqual(paragraphs('하나. 둘. 셋.', 3), ['하나. 둘. 셋.']);
});

test('menu: the same line icons for all six, no emoji', () => {
  const html = renderNav('advice');
  assert.equal((html.match(/<svg class="ic"/g) ?? []).length, 6);
  assert.doesNotMatch(html, /[🏠📄🗂💡🏛⚙]/u);
  assert.match(html, /<a href="#\/advice" aria-current="page"><svg class="ic"[^>]*aria-hidden="true"[^>]*>.*?<\/svg>자문실<\/a>/);
});

test('drawers: a count badge, and empty drawers are marked', () => {
  const html = renderDrawers(config, [1, 2, 3].map(() => ({ industries: ['models'] })));
  assert.match(html, /<a class="drawer" href="#\/drawers\/models"><span>[^<]+<\/span><span class="n">3건<\/span><\/a>/);
  assert.match(html, /<a class="drawer is-empty" href="#\/drawers\/tools">/);
});

test('PM card: the greeting comes in short paragraphs', () => {
  const index = { reports: [{ id: '2026-12-09-briefing', type: 'briefing', date: '2026-12-09', headline: 'h', itemCount: 1, ideaCount: 0, pmNote: 'a' }] };
  const state = { pose: 'brief', text: '첫째 문장이에요. 둘째 문장이에요. 셋째 문장이에요.', reportId: '2026-12-09-briefing', kind: 'briefing' };
  const html = renderPmCard(state, config, index);
  assert.match(html, /<div class="pm-note"><p>첫째 문장이에요\. 둘째 문장이에요\.<\/p><p>셋째 문장이에요\.<\/p><\/div>/);
});

import { readFileSync } from 'node:fs';
import { DETAIL, ADVICE } from '../app/copy.js';
const css = readFileSync(new URL('../app/style.css', import.meta.url), 'utf8');

test('화면 다듬기: 머리 설명은 짧게 (한 줄 40자 안쪽)', () => {
  assert.ok(DETAIL.ideasLead.length <= 40, DETAIL.ideasLead);
  assert.ok(ADVICE.lead.length <= 40, ADVICE.lead);
});

test('화면 다듬기: 메뉴 선택 표시, 서랍 배지, 작은 글씨 13px', () => {
  assert.match(css, /\.tabbar a\[aria-current="page"\]::before/);
  assert.match(css, /\.drawer\.is-empty/);
  assert.match(css, /\.drawer \.n \{[^}]*border-radius: 999px/);
  // 회색 작은 글씨(설명·출처·메타)는 13px 아래로 내려가지 않는다. 메뉴 글자는 아이콘 밑 이름이라 예외.
  const small = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, sel, body]) => /color: var\(--muted\)/.test(body) && /font-size: 1[0-2](\.\d)?px/.test(body) && !sel.includes('.tabbar'))
    .map(([, sel]) => sel.trim());
  assert.deepEqual(small, []);
});
