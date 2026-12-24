import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { reportMarkdown } from '../app/markdown.js';
import { loadData } from '../tools/data-io.mjs';
import { config } from './helpers.js';

const data = loadData(fileURLToPath(new URL('fixtures/data', import.meta.url)));
const byId = new Map(data.items.map((it) => [it.id, it]));
const get = (id) => data.reports.find((r) => r.id === id);
const briefing = get('2026-12-02-briefing');
const weekly = get('2026-12-05-weekly');

test('브리핑 글: 제목, 날짜, 분야 소제목 아래 소식, 아이디어, 출처. PM 한마디는 뺀다', () => {
  const md = reportMarkdown(briefing, byId, config);
  assert.ok(md.startsWith('# 수요일 브리핑 — 작고 싼 모델이 휴대폰 안으로 들어온다\n\n날짜: 2026-12-02\n'), md.slice(0, 90));
  assert.deepEqual([...md.matchAll(/^(#{2,3}) (.+)$/gm)].map((m) => `${m[1]} ${m[2]}`),
    ['## 핵심 소식', '### 새 모델', '### 연구', '### 도구·기능', '### 규제·안전', '## 만들어 볼 것', '## 출처']);
  assert.match(md, /### 새 모델\n\n- \*\*나루AI, 휴대폰에서 도는 작은 모델 출시\*\* — /);
  assert.ok(!md.includes('좋은 아침이에요'));
});

test('주간 보고 글: 흐름과 이름표, 분야별 한 줄', () => {
  const md = reportMarkdown(weekly, byId, config);
  assert.match(md, /^# 이번 주 트렌드 — /);
  assert.match(md, /## 이번 주 흐름\n\n### 작은 모델이 휴대폰으로 들어온다 \(AI-소형화\)/);
  assert.match(md, /- 규제·안전: 안전 점검 결과가 처음 공개됐다\./);
});

test('출처는 흐름과 아이디어의 근거까지, 한 번씩만', () => {
  const md = reportMarkdown(weekly, byId, config);
  for (const id of ['2026-12-02-models-01', '2026-12-02-models-02', '2026-12-01-policy-01']) {
    const it = byId.get(id);
    assert.equal(md.split(it.url).length - 1, 1, id);
    assert.ok(md.includes(`- [${it.title}](${it.url}) — ${it.source}, ${it.published}`), id);
  }
});

test('제목과 주소에 든 기호는 마크다운을 깨지 않게 바꾼다', () => {
  const id = briefing.itemIds[0];
  const map = new Map(byId);
  map.set(id, { ...byId.get(id), title: 'A [B]\nC', url: 'https://x.com/a)b' });
  assert.ok(reportMarkdown(briefing, map, config).includes('[A \\[B\\] C](https://x.com/a%29b)'));
});

test('못 받은 소식이 있어도 글이 만들어진다', () => {
  assert.match(reportMarkdown(briefing, new Map(), config), /## 만들어 볼 것/);
});
